import "server-only";

import { createAppAdminSupabaseClient } from "../supabase/app-admin";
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
        .eq("environment", "sandbox")
        .eq("status", "COMPLETED")
        .order("completed_at", { ascending: false })
        .limit(1);
      if (error) throw new Error("BILLING_PLAN_READ_FAILED");
      const row = (data ?? [])[0];
      return typeof row?.plan_key === "string" ? row.plan_key : null;
    },
  };
}
