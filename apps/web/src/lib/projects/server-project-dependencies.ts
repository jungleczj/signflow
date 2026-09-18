import type { ProjectHttpDependencies } from "./project-http";
import {
  createSupabaseProjectPort,
  type SupabaseProjectClientLike,
} from "./supabase-project-port";
import { createServerSupabaseClient } from "../supabase/server";

export async function createProjectServerDependencies(): Promise<ProjectHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const projectPort = createSupabaseProjectPort(
    supabase as unknown as SupabaseProjectClientLike,
  );
  return {
    projectCreationPort: projectPort,
    projectProjectionPort: projectPort,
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
