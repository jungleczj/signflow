import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { createAppAdminSupabaseClient } from "../../../../src/lib/supabase/app-admin";
import { PADDLE_ENVIRONMENT } from "../../../../src/lib/billing/paddle-projection";
import {
  createPaddlePortalSessionPort,
} from "../../../../src/lib/billing/paddle-portal";
import {
  handlePortalSession,
  type PortalSessionDeps,
} from "../../../../src/lib/billing/portal-session-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

async function productionDeps(): Promise<PortalSessionDeps> {
  const supabase = await createServerSupabaseClient();
  const admin = createAppAdminSupabaseClient();

  const currentOrgId = async (): Promise<number | null> => {
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();
    if (claimsError || typeof claimsData?.claims?.sub !== "string") return null;
    const { data, error } = await supabase
      .from("active_memberships")
      .select("organization_id")
      .eq("user_id", claimsData.claims.sub as string)
      .eq("status", "active")
      .order("organization_id")
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    const org = Number(data.organization_id);
    return Number.isSafeInteger(org) && org > 0 ? org : null;
  };

  return {
    currentOrgId,
    async findSubscription(organizationId) {
      const { data, error } = await admin
        .from("paddle_subscriptions")
        .select("provider_customer_id, provider_subscription_id, status")
        .eq("environment", PADDLE_ENVIRONMENT)
        .eq("organization_id", organizationId)
        .order("provider_event_id", { ascending: false });
      if (error) throw error;
      // Only the newest subscription row reflects the current state. Scanning
      // for any historical "active" row would wrongly reopen a canceled plan.
      const latest = (data ?? [])[0];
      if (
        !latest ||
        !ACTIVE_STATUSES.has(String(latest.status ?? "").toLowerCase())
      )
        return null;
      const customerId = String(latest.provider_customer_id ?? "");
      const subscriptionId = String(latest.provider_subscription_id ?? "");
      if (!/^ctm_/.test(customerId) || !/^sub_/.test(subscriptionId)) return null;
      return { customerId, subscriptionId };
    },
    portal: createPaddlePortalSessionPort(),
  };
}

export async function POST(): Promise<Response> {
  return handlePortalSession(await productionDeps());
}
