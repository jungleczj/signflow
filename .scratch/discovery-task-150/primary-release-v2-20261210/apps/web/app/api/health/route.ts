import { handleHealthCheck } from "../../../src/lib/health/health-http";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const supabase = await createServerSupabaseClient();

  return handleHealthCheck({
    buildId:
      process.env.VERCEL_GIT_COMMIT_SHA ??
      process.env.npm_package_version ??
      "local",
    schemaVersion: "20260904193000",
    async readSourceHealth() {
      const { data: claimsData, error: claimsError } =
        await supabase.auth.getClaims();
      const actorUserId = claimsData?.claims?.sub;
      if (claimsError || typeof actorUserId !== "string") return null;

      const { data: membership, error: membershipError } = await supabase
        .from("active_memberships")
        .select("organization_id")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      if (membershipError) throw new Error("membership health query failed");
      if (!membership) return null;

      const { data: sources, error: sourceError } = await supabase
        .from("source_health")
        .select("status,source_status")
        .eq("organization_id", membership.organization_id);
      if (sourceError) throw new Error("source health query failed");

      return (sources ?? []).map((source) => ({
        status: String(source.status),
        sourceStatus: String(source.source_status),
      }));
    },
  });
}
