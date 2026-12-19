import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { createAppAdminSupabaseClient } from "../../../../src/lib/supabase/app-admin";
import {
  getPaddleEnvironment,
} from "../../../../src/lib/billing/paddle-runtime";
import { getPaymentProvider } from "../../../../src/lib/billing/billing-provider";
import { readCreemRuntimeConfig } from "../../../../src/lib/billing/creem-runtime";
import { createCreemCancelPort } from "../../../../src/lib/billing/creem-cancel";
import { createPaddleCancelPort } from "../../../../src/lib/billing/paddle-cancel";
import {
  handlePortalSession,
  type PortalSessionDeps,
} from "../../../../src/lib/billing/portal-session-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ACTIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

function productionDeps(
  environment: string,
  provider: "paddle" | "creem",
): PortalSessionDeps {
  const supabasePromise = createServerSupabaseClient();
  const admin = createAppAdminSupabaseClient();

  const membershipPromise = (async (): Promise<{
    organizationId: number;
    role: string;
  } | null> => {
    const supabase = await supabasePromise;
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();
    if (claimsError || typeof claimsData?.claims?.sub !== "string") return null;
    const { data, error } = await supabase
      .from("active_memberships")
      .select("organization_id, role")
      .eq("user_id", claimsData.claims.sub as string)
      .eq("status", "active")
      .order("organization_id")
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    const organizationId = Number(data.organization_id);
    if (!Number.isSafeInteger(organizationId) || organizationId <= 0)
      return null;
    return { organizationId, role: String(data.role ?? "") };
  })();

  return {
    currentOrgId: async () => (await membershipPromise)?.organizationId ?? null,
    isOwner: async () => (await membershipPromise)?.role === "owner",
    async findSubscription(organizationId) {
      // Only the caller's own active subscription for the currently selected
      // vendor; the id comes from the verified webhook projection, never from
      // client input.
      const { data, error } = await admin
        .from("paddle_subscriptions")
        .select("status, provider_subscription_id")
        .eq("environment", environment)
        .eq("provider", provider)
        .eq("organization_id", organizationId)
        .order("provider_event_id", { ascending: false });
      if (error) throw error;
      const latest = (data ?? []).find((row) =>
        ACTIVE_STATUSES.has(String(row.status ?? "").toLowerCase()),
      );
      return latest ? String(latest.provider_subscription_id ?? "") || null : null;
    },
    async cancelSubscription(subscriptionId) {
      if (provider === "creem") {
        const config = await readCreemRuntimeConfig();
        await createCreemCancelPort(config).cancel(subscriptionId);
      } else {
        await createPaddleCancelPort().cancel(subscriptionId);
      }
      // Reflect the cancellation locally right away so entitlements update
      // without waiting for the webhook. The webhook later writes the same
      // status idempotently. Best-effort: provider cancel already succeeded.
      await admin
        .from("paddle_subscriptions")
        .update({ status: "canceled" })
        .eq("environment", environment)
        .eq("provider", provider)
        .eq("provider_subscription_id", subscriptionId);
    },
  };
}

export async function POST(): Promise<Response> {
  const [environment, provider] = await Promise.all([
    getPaddleEnvironment(),
    getPaymentProvider(),
  ]);
  return handlePortalSession(productionDeps(environment, provider));
}
