import { createServerSupabaseClient } from "../supabase/server";
import type { SurveyorRosterHttpDependencies } from "./surveyor-roster-http";
import {
  createSupabaseSurveyorRosterPort,
  type SupabaseSurveyorRosterClientLike,
} from "./supabase-surveyor-roster-port";

export async function createSurveyorRosterServerDependencies(): Promise<SurveyorRosterHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  return {
    rosterPort: createSupabaseSurveyorRosterPort(
      supabase as unknown as SupabaseSurveyorRosterClientLike,
    ),
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership(actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
        role: String(data.role),
      };
    },
  };
}
