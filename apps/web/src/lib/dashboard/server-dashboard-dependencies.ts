import { createServerSupabaseClient } from "../supabase/server";
import type { DashboardMetricsHttpDependencies } from "./dashboard-metrics-http";

export async function createDashboardMetricsServerDependencies(): Promise<DashboardMetricsHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string"
        ? data.claims.sub
        : null;
    },
    async findActiveMembership(actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
      };
    },
    async readMetrics(actorUserId, periodDays) {
      const { data, error } = await supabase.rpc("dashboard_metrics", {
        p_actor_user_id: actorUserId,
        p_period_days: periodDays,
      });
      if (error) throw error;
      return data;
    },
  };
}
