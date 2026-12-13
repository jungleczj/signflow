import "server-only";

import { createAppAdminSupabaseClient } from "../supabase/app-admin";
import { getPaddleEnvironment } from "./paddle-runtime";
import type { EntitlementDeps } from "./entitlements";

/** Production deps: plan is read from server-verified COMPLETED intents only. */
export function createEntitlementDeps(): EntitlementDeps {
  const admin = createAppAdminSupabaseClient();
  return {
    async readCompletedPlan(organizationId) {
      const { data, error } = await admin
        .from("paddle_purchase_intents")
        .select("plan_key")
        .eq("organization_id", organizationId)
        .eq("environment", await getPaddleEnvironment())
        .eq("status", "COMPLETED")
        .order("completed_at", { ascending: false })
        .limit(1);
      if (error) throw new Error("BILLING_PLAN_READ_FAILED");
      const row = (data ?? [])[0];
      return typeof row?.plan_key === "string" ? row.plan_key : null;
    },
    async readSubscriptionStatus(organizationId) {
      const { data, error } = await admin
        .from("paddle_subscriptions")
        .select("status, current_period_end, provider_event_id")
        .eq("organization_id", organizationId)
        .eq("environment", await getPaddleEnvironment())
        .order("provider_event_id", { ascending: false });
      if (error) throw new Error("BILLING_SUBSCRIPTION_READ_FAILED");
      const rows = data ?? [];
      if (rows.length === 0) return null; // no record => no-lockout
      // A scheduled cancellation is reported as status=active with a scheduled
      // change; ignore that nuance here and honour the status Paddle persists
      // on subscription.canceled/updated. Fall back to the earliest row when
      // provider_event_id ordering is unavailable.
      const latest = rows[0]!;
      const status = String(latest.status ?? "active");
      // Honor an ended billing period if Paddle has not yet flipped status.
      const periodEnd = latest.current_period_end
        ? Date.parse(String(latest.current_period_end))
        : Number.NaN;
      if (Number.isFinite(periodEnd) && periodEnd <= Date.now()) return "canceled";
      return status;
    },
  };
}
