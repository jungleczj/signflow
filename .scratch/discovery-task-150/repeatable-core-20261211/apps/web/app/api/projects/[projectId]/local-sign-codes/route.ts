import { after } from "next/server";

import { createProjectServerDependencies } from "../../../../../src/lib/projects/server-project-dependencies";
import { createServerSupabaseClient } from "../../../../../src/lib/supabase/server";
import {
  ARCHIVE_SCHEMA_UNAVAILABLE,
  readArchivedLocalSignCodes,
} from "../../../../../src/lib/sign-codes/archive-read";
import { executeSignCodeDiscoveryJob } from "../../../../../src/lib/sign-codes/discovery-worker";
import { checkKnownOfficialSources } from "../../../../../src/lib/sign-codes/official-source-check";
import {
  liveCandidateToCodes,
  officialSourceFetch,
} from "../../../../../src/lib/sign-codes/live-source-codes";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Context = Readonly<{ params: Promise<{ projectId: string }> }>;
type CheckState = Readonly<{
  status?: string;
  outcome?: string;
  nextCheckAt?: string;
  jobId?: string;
}>;

function state(value: unknown): CheckState | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as CheckState)
    : null;
}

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
    const archived = await readArchivedLocalSignCodes(request, projectId, {
      verifiedActorUserId: projectDeps.verifiedActorUserId,
      findActiveMembership: projectDeps.findActiveMembership,
      loadProject: (actorUserId, id) =>
        projectDeps.projectProjectionPort!.loadProject(actorUserId, id),
      async readPublished(id, jurisdictionKey) {
        const { data, error } = await supabase.rpc("read_sign_code_reference", {
          p_project_id: id,
          p_jurisdiction_key: jurisdictionKey,
        });
        if (error?.code === "PGRST202" || error?.code === "42883")
          return ARCHIVE_SCHEMA_UNAVAILABLE;
        if (error) throw error;
        return data;
      },
      async readMunicipalSources(id, jurisdictionKey) {
        const { data, error } = await supabase.rpc(
          "read_municipal_source_registry",
          {
            p_project_id: id,
            p_jurisdiction_key: jurisdictionKey,
          },
        );
        if (error) return [];
        const registry = data as {
          sources?: readonly {
            url?: unknown;
            isOfficial?: unknown;
            isAccessible?: unknown;
          }[];
        } | null;
        return (registry?.sources ?? []).flatMap((source) =>
          typeof source.url === "string" &&
          source.isOfficial === true &&
          source.isAccessible === true
            ? [source.url]
            : [],
        );
      },
      async liveParse(jurisdictionKey, sourceUrls) {
        const check = await checkKnownOfficialSources(
          jurisdictionKey,
          officialSourceFetch,
          new Date(),
          sourceUrls,
        );
        return check.candidatePayload
          ? liveCandidateToCodes(check.candidatePayload)
          : null;
      },
    });
    if (!archived.ok) return archived;
    const result = (await archived.clone().json()) as {
      availability?: string;
      discoveryKey?: string;
      [key: string]: unknown;
    };
    if (result.availability === "PUBLISHED" || !result.discoveryKey)
      return archived;

    const key = result.discoveryKey;
    const search = new URL(request.url).searchParams;
    const manual = search.get("refresh") === "1";
    const statusOnly = search.get("status") === "1";
    const [discoveryRead, jobRead] = await Promise.all([
      supabase.rpc("read_sign_code_discovery_state", {
        p_project_id: projectId,
        p_jurisdiction_key: key,
      }),
      supabase.rpc("read_sign_code_discovery_job", {
        p_project_id: projectId,
        p_jurisdiction_key: key,
      }),
    ]);
    if (discoveryRead.error) throw discoveryRead.error;
    if (jobRead.error) {
      if (jobRead.error.code === "PGRST202" || jobRead.error.code === "42883")
        return Response.json(
          {
            ...result,
            onlineCheck:
              state(discoveryRead.data)?.outcome ?? "CHECK_UNAVAILABLE",
          },
          { headers: archived.headers },
        );
      throw jobRead.error;
    }
    const discovery = state(discoveryRead.data);
    const job = state(jobRead.data);
    const send = (onlineCheck: string) =>
      Response.json(
        { ...result, onlineCheck },
        { headers: archived.headers },
      );

    if (job?.status === "QUEUED" || job?.status === "RUNNING")
      return send("CHECKING");
    if (job?.status === "FAILED" && !manual)
      return send("CHECK_UNAVAILABLE");
    const recent =
      discovery &&
      typeof discovery.nextCheckAt === "string" &&
      Date.parse(discovery.nextCheckAt) > Date.now();
    if (recent && !manual && typeof discovery.outcome === "string")
      return send(discovery.outcome);
    if (statusOnly)
      return send(job?.status === "FAILED" ? "CHECK_UNAVAILABLE" : "NOT_STARTED");

    // The tenant-scoped job commits before CHECKING. Wake this exact job now;
    // the scheduled worker recovers it if the request process stops.
    const enqueued = await supabase.rpc("enqueue_sign_code_discovery_job", {
      p_project_id: projectId,
      p_jurisdiction_key: key,
      p_idempotency_key: `sign-code-discovery:${projectId}:${key}:${crypto.randomUUID()}`,
      p_force: manual,
    });
    if (enqueued.error) throw enqueued.error;
    const queued = state(enqueued.data);
    if (queued?.status === "QUEUED" && queued.jobId) {
      after(async () => {
        await executeSignCodeDiscoveryJob(String(queued.jobId)).catch(() => {});
      });
    }
    if (queued?.status === "QUEUED" || queued?.status === "RUNNING")
      return send("CHECKING");
    if (queued?.status === "RECENTLY_CHECKED" && discovery?.outcome)
      return send(discovery.outcome);
    return send("CHECK_UNAVAILABLE");
  } catch {
    return Response.json(
      { code: "SIGN_CODES_ARCHIVE_UNAVAILABLE" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
