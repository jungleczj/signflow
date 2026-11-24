import { createProjectServerDependencies } from "../../../../../src/lib/projects/server-project-dependencies";
import { createServerSupabaseClient } from "../../../../../src/lib/supabase/server";
import { createServerSecretSupabaseClient } from "../../../../../src/lib/supabase/server-secret";
import {
  ARCHIVE_SCHEMA_UNAVAILABLE,
  readArchivedLocalSignCodes,
} from "../../../../../src/lib/sign-codes/archive-read";
import {
  checkArchiveOnlineIfNeeded,
  type ArchiveRefreshDependencies,
} from "../../../../../src/lib/sign-codes/archive-refresh";
import { checkKnownOfficialSources } from "../../../../../src/lib/sign-codes/official-source-check";
import { after } from "next/server";

export const dynamic = "force-dynamic";

type Context = Readonly<{ params: Promise<{ projectId: string }> }>;

export async function GET(
  request: Request,
  context: Context,
): Promise<Response> {
  const { projectId } = await context.params;
  try {
    const [projectDeps, supabase] = await Promise.all([
      createProjectServerDependencies(),
      createServerSupabaseClient(),
    ]);
    const archiveResponse = await readArchivedLocalSignCodes(
      request,
      projectId,
      {
        verifiedActorUserId: projectDeps.verifiedActorUserId,
        findActiveMembership: projectDeps.findActiveMembership,
        loadProject: (actorUserId, id) =>
          projectDeps.projectProjectionPort!.loadProject(actorUserId, id),
        async readPublished(id, jurisdictionKey) {
          const { data, error } = await supabase.rpc(
            "read_sign_code_reference",
            {
              p_project_id: id,
              p_jurisdiction_key: jurisdictionKey,
            },
          );
          if (error?.code === "PGRST202" || error?.code === "42883")
            return ARCHIVE_SCHEMA_UNAVAILABLE;
          if (error) throw error;
          return data;
        },
      },
    );
    if (archiveResponse.ok) {
      const result = await archiveResponse.clone().json();
      if (
        result.availability === "CURATED_REFERENCE_FALLBACK" &&
        !result.discoveryKey
      )
        return archiveResponse;
    }
    const onlineDependencies: ArchiveRefreshDependencies = {
      async readDiscovery(id, key) {
        const { data, error } = await supabase.rpc(
          "read_sign_code_discovery_state",
          { p_project_id: id, p_jurisdiction_key: key },
        );
        if (error) throw error;
        return data;
      },
      checkSources: checkKnownOfficialSources,
      async recordCheck(id, key, check) {
        const actor = await projectDeps.verifiedActorUserId();
        if (!actor) throw new Error("AUTHENTICATION_REQUIRED");
        const membership = await projectDeps.findActiveMembership(actor);
        if (!membership || membership.actorUserId !== actor)
          throw new Error("PROJECT_ACCESS_DENIED");
        const secret = createServerSecretSupabaseClient();
        const { error } = await secret.rpc("record_sign_code_discovery_check", {
          p_organization_id: membership.organizationId,
          p_project_id: id,
          p_jurisdiction_key: key,
          p_outcome: check.outcome,
          p_source_urls: check.sourceUrls,
          p_source_sha256: check.sourceSha256,
          p_candidate_payload: null,
          p_checked_at: check.checkedAt,
          p_next_check_at: check.nextCheckAt,
          p_actor_key: actor,
          p_idempotency_key: `sign-code-check:${id}:${key}:${crypto.randomUUID()}`,
        });
        if (error) throw error;
      },
    };
    if (new URL(request.url).searchParams.get("refresh") !== "1") {
      after(async () => {
        await checkArchiveOnlineIfNeeded(
          request,
          archiveResponse,
          projectId,
          onlineDependencies,
        );
      });
      return archiveResponse;
    }
    return checkArchiveOnlineIfNeeded(
      request,
      archiveResponse,
      projectId,
      onlineDependencies,
    );
  } catch {
    return Response.json(
      { code: "SIGN_CODES_ARCHIVE_UNAVAILABLE" },
      {
        status: 503,
        headers: { "cache-control": "no-store" },
      },
    );
  }
}
