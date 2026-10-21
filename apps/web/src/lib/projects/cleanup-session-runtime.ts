import { createHash } from "node:crypto";
import { createCleanupSessionProvider } from "./cleanup-session-provider";
import {
  cleanupEvaluationScope,
  cleanupEvaluationApplies,
  type CleanupEvaluationScope,
} from "./cleanup-evaluation";
import type {
  CleanupSessionWorkerDependencies,
  CleanupWorkerCompletion,
} from "./cleanup-session-worker";
export interface CleanupWorkerClient {
  rpc: (
    name: string,
    args: Readonly<Record<string, unknown>>,
  ) => PromiseLike<{ data: unknown; error: unknown }>;
  storage: {
    from: (bucket: string) => {
      download: (
        name: string,
      ) => PromiseLike<{ data: Blob | null; error: unknown }>;
      upload: (
        name: string,
        bytes: Uint8Array,
        options: { contentType: string; upsert: false },
      ) => PromiseLike<{ error: unknown }>;
    };
  };
}
export async function listPendingCleanupJobs(
  client: CleanupWorkerClient,
  scope?: CleanupEvaluationScope,
): Promise<string[]> {
  if (scope && !cleanupEvaluationApplies(scope, scope))
    throw new Error("CLEANUP_EVALUATION_EXPIRED");
  const result = await client.rpc(
    scope ? "pending_cleanup_evaluation_jobs" : "pending_cleanup_jobs",
    scope
      ? {
          p_organization_id: scope.organizationId,
          p_actor_user_id: scope.actorUserId,
          p_started_at: scope.startsAt,
          p_limit: 10,
        }
      : { p_limit: 10 },
  );
  if (result.error) throw new Error("CLEANUP_QUEUE_FAILED");
  if (
    !Array.isArray(result.data) ||
    result.data.length > 10 ||
    result.data.some((x) => typeof x !== "string" || !/^[1-9]\d{0,18}$/.test(x))
  )
    throw new Error("CLEANUP_QUEUE_INVALID");
  return result.data;
}
export function createCleanupWorkerRuntime(
  client: CleanupWorkerClient,
  environment: Readonly<Record<string, string | undefined>>,
  fetcher: typeof fetch = fetch,
): CleanupSessionWorkerDependencies {
  if (environment.CLEANUP_WORKER_ENABLED !== "1")
    throw new Error("CLEANUP_WORKER_DISABLED");
  const scope = cleanupEvaluationScope(environment);
  if (environment.CLEANUP_EVALUATION_ENABLED === "1" && !scope)
    throw new Error("CLEANUP_EVALUATION_CONFIG_REQUIRED");
  const trace = crypto.randomUUID();
  async function rpc(name: string, args: Record<string, unknown>) {
    const r = await client.rpc(name, args);
    if (r.error) throw new Error("CLEANUP_DATABASE_FAILED");
    return r.data;
  }
  const bucket = client.storage.from("project-assets");
  return {
    ...(scope ? { evaluationScope: scope } : {}),
    ...createCleanupSessionProvider({ environment, fetcher }),
    hash: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    claim: (jobId) => {
      if (scope && !cleanupEvaluationApplies(scope, scope))
        throw new Error("CLEANUP_EVALUATION_EXPIRED");
      return rpc(scope ? "claim_cleanup_evaluation_job" : "claim_cleanup_job", {
        p_job_id: jobId,
        p_trace_id: trace,
        ...(scope
          ? {
              p_organization_id: scope.organizationId,
              p_actor_user_id: scope.actorUserId,
              p_started_at: scope.startsAt,
            }
          : {}),
      });
    },
    async loadBlob(name) {
      if (!/^[1-9]\d{0,18}\/project-assets\/[a-f0-9]{64}$/.test(name))
        throw new Error("CLEANUP_ASSET_INVALID");
      const r = await bucket.download(name);
      if (r.error || !r.data || r.data.size > 12 * 1024 * 1024)
        throw new Error("CLEANUP_ASSET_READ_FAILED");
      return new Uint8Array(await r.data.arrayBuffer());
    },
    async storeBlob(bytes, hash, claim) {
      const name = `${claim.organizationId}/project-assets/${hash}`;
      const r = await bucket.upload(name, bytes, {
        contentType: "image/png",
        upsert: false,
      });
      if (r.error) {
        const existing = await bucket.download(name);
        if (
          existing.error ||
          !existing.data ||
          existing.data.size > 12 * 1024 * 1024 ||
          createHash("sha256")
            .update(new Uint8Array(await existing.data.arrayBuffer()))
            .digest("hex") !== hash
        )
          throw new Error("CLEANUP_ASSET_WRITE_FAILED");
      }
      return { storageObjectName: name };
    },
    async complete(jobId, lease, result) {
      return (await rpc("complete_cleanup_job", {
        p_job_id: jobId,
        p_lease_token: lease,
        p_result: result,
        p_trace_id: trace,
      })) as CleanupWorkerCompletion;
    },
  };
}
