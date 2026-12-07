import { handleSourceSync } from "../../../../src/lib/sources/sync-http";
import { syncEnabledSources } from "../../../../src/lib/sources/sync-service";
import { createSourceSyncServerRuntime } from "../../../../src/lib/sources/server-runtime";
import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";

import { syncRecentSources } from "../../../../src/lib/sources/recent-sync-service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  const runtime = createSourceSyncServerRuntime(supabase);

  return handleSourceSync(request, {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveOrganizationId(actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return String(data.organization_id);
    },
    sync: (command) => syncEnabledSources(command, runtime),
    recentSync: (command) => syncRecentSources(command, runtime),
  });
}
