import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { createAppAdminSupabaseClient } from "../../../../src/lib/supabase/app-admin";
import { PADDLE_ENVIRONMENT } from "../../../../src/lib/billing/paddle-projection";
import { createPaddleCancelPort } from "../../../../src/lib/billing/paddle-cancel";
import {
  handlePortalSession,
  type PortalSessionDeps,
} from "../../../../src/lib/billing/portal-session-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

function productionDeps(): PortalSessionDeps {
  const supabasePromise = createServerSupabaseClient();
  const admin = createAppAdminSupabaseClient();
  const cancelPort = createPaddleCancelPort();

  const currentOrgId = async (): Promise<number | null> => {
    const supabase = await supabasePromise;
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
      // Only the caller's own active subscription; latest event wins. The id
      // comes from the verified webhook projection, never from client input.
      const { data, error } = await admin
        .from("paddle_subscriptions")
        .select("status, provider_subscription_id")
        .eq("environment", PADDLE_ENVIRONMENT)
        .eq("organization_id", organizationId)
        .order("provider_event_id", { ascending: false });
      if (error) throw error;
      const latest = (data ?? []).find((row) =>
        ACTIVE_STATUSES.has(String(row.status ?? "").toLowerCase()),
      );
      return latest ? String(latest.provider_subscription_id ?? "") || null : null;
    },
    async cancelSubscription(subscriptionId) {
      await cancelPort.cancel(subscriptionId);
      // Reflect the cancellation locally right away so entitlements update
      // without waiting for the webhook. The webhook later writes the same
      // status idempotently. Best-effort: Paddle cancel already succeeded.
      await admin
        .from("paddle_subscriptions")
        .update({ status: "canceled" })
        .eq("environment", PADDLE_ENVIRONMENT)
        .eq("provider_subscription_id", subscriptionId);
    },
  };
}

export async function POST(): Promise<Response> {
  return handlePortalSession(productionDeps());
}
