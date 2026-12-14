import { createHash } from "node:crypto";
import { createCleanupSessionProvider } from "./cleanup-session-provider";
import { recordLocalCleanupEvent } from "./cleanup-local-diagnostics";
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
        options: {
          contentType: string;
          cacheControl: string;
          upsert: false;
        },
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
  requestTraceId?: string,
  commandCorrectionText?: string | null,
): CleanupSessionWorkerDependencies {
  if (environment.CLEANUP_WORKER_ENABLED !== "1")
    throw new Error("CLEANUP_WORKER_DISABLED");
  const trace = safeTraceId(requestTraceId) ?? crypto.randomUUID();
  async function rpc(name: string, args: Record<string, unknown>) {
    try {
      const r = await client.rpc(name, args);
      if (r.error) {
        writeRuntimeLog("warn", "cleanup.database.rpc_failed", {
          traceId: trace,
          stage: name,
          errorCode: safeDatabaseErrorCode(r.error),
        });
        throw new Error("CLEANUP_DATABASE_FAILED");
      }
      return r.data;
    } catch (error) {
      if (
        !(error instanceof Error && error.message === "CLEANUP_DATABASE_FAILED")
      )
        writeRuntimeLog("warn", "cleanup.database.transport_failed", {
          traceId: trace,
          stage: name,
          errorCode: "CLEANUP_DATABASE_TRANSPORT_FAILED",
        });
      throw new Error("CLEANUP_DATABASE_FAILED");
    }
  }
  const bucket = client.storage.from("project-assets");
  const provider = createCleanupSessionProvider({
    environment,
    fetcher,
    recordRequest: async (claim, request) => {
      const recorded = await rpc("record_ai_image_request_prompt", {
        p_job_kind: "CLEANUP",
        p_job_id: claim.jobId,
        p_lease_token: claim.leaseToken,
        p_attempt_no: null,
        p_stage: claim.operation,
        p_mode: "SOURCE",
        p_request: request,
      });
      if (recorded !== request.requestId)
        throw new Error("AI_PROMPT_WRITE_UNCONFIRMED");
    },
  });
  return {
    traceId: trace,
    async detect(source, claim, baseline) {
      return measuredProviderCall(
        trace,
        claim.jobId,
        claim.operation,
        "detect",
        () => provider.detect(source, claim, baseline),
      );
    },
    async fill(source, mask, claim) {
      return measuredProviderCall(
        trace,
        claim.jobId,
        claim.operation,
        "fill",
        () => provider.fill(source, mask, claim),
      );
    },
    hash: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    async claim(jobId) {
      const claim = await rpc("claim_cleanup_job", {
        p_job_id: jobId,
        p_trace_id: trace,
      });
      if (
        !claim ||
        typeof claim !== "object" ||
        Array.isArray(claim) ||
        !["GENERATE", "REFINE"].includes(
          String((claim as Record<string, unknown>).operation),
        )
      ) {
        if (
          claim &&
          typeof claim === "object" &&
          !Array.isArray(claim) &&
          (claim as Record<string, unknown>).operation === "DETECT" &&
          (claim as Record<string, unknown>).correctionGoal !== null &&
          typeof commandCorrectionText === "string"
        )
          return { ...claim, correctionText: commandCorrectionText };
        return claim;
      }
      const row = claim as Record<string, unknown>;
      if (
        row.jobId !== jobId ||
        typeof row.leaseToken !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          row.leaseToken,
        )
      )
        throw new Error("CLEANUP_CLAIM_INVALID");
      let correctionText: unknown;
      try {
        correctionText =
          commandCorrectionText !== undefined
            ? commandCorrectionText
            : await rpc("cleanup_job_correction_text", {
                p_job_id: jobId,
                p_lease_token: row.leaseToken,
              });
        if (
          correctionText !== null &&
          (typeof correctionText !== "string" || correctionText.length > 500)
        )
          throw new Error("CLEANUP_CLAIM_INVALID");
      } catch {
        try {
          await rpc("complete_cleanup_job", {
            p_job_id: jobId,
            p_lease_token: row.leaseToken,
            p_result: {
              status: "FAILED",
              errorCode: "CLEANUP_COMMAND_INSTRUCTION_UNAVAILABLE",
            },
            p_trace_id: trace,
          });
        } catch {
          // The original claim failure remains visible in the backend log.
        }
        throw new Error("CLEANUP_COMMAND_INSTRUCTION_UNAVAILABLE");
      }
      return { ...row, correctionText };
    },
    async loadBlob(name) {
      writeRuntimeLog("info", "cleanup.asset.read_started", {
        traceId: trace,
        stage: "load",
      });
      if (!/^[1-9]\d{0,18}\/project-assets\/[a-f0-9]{64}$/.test(name))
        throw new Error("CLEANUP_ASSET_INVALID");
      const r = await bucket.download(name);
      if (r.error || !r.data || r.data.size > 12 * 1024 * 1024)
        throw new Error("CLEANUP_ASSET_READ_FAILED");
      const bytes = new Uint8Array(await r.data.arrayBuffer());
      writeRuntimeLog("info", "cleanup.asset.read_completed", {
        traceId: trace,
        stage: "load",
      });
      return bytes;
    },
    async storeBlob(bytes, hash, claim) {
      writeRuntimeLog("info", "cleanup.asset.write_started", {
        traceId: trace,
        jobId: claim.jobId,
        operation: claim.operation,
        stage: "store",
      });
      const name = `${claim.organizationId}/project-assets/${hash}`;
      const r = await bucket.upload(name, bytes, {
        contentType: "image/png",
        cacheControl: "31536000",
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
      writeRuntimeLog("info", "cleanup.asset.write_completed", {
        traceId: trace,
        jobId: claim.jobId,
        operation: claim.operation,
        stage: "store",
      });
      return { storageObjectName: name };
    },
    async complete(jobId, lease, result) {
      writeRuntimeLog("info", "cleanup.job.complete_started", {
        traceId: trace,
        jobId,
        status: result.status,
        stage: "complete",
      });
      const args = {
        p_job_id: jobId,
        p_lease_token: lease,
        p_result: result,
        p_trace_id: trace,
      };
      const completionRpc =
        result.status === "SUCCEEDED" &&
        result.qaReport.mode === "FULL_FRAME_MODEL_EDIT"
          ? "complete_direct_cleanup_job"
          : "complete_cleanup_job";
      let completed: CleanupWorkerCompletion;
      try {
        completed = (await rpc(completionRpc, args)) as CleanupWorkerCompletion;
      } catch {
        // The first response may be lost after the database commits. The RPC
        // replays the same result idempotently, so one retry is safe.
        completed = (await rpc(completionRpc, args)) as CleanupWorkerCompletion;
      }
      writeRuntimeLog("info", "cleanup.job.complete_finished", {
        traceId: trace,
        jobId,
        status: completed.status,
        stage: "complete",
      });
      return completed;
    },
  };
}

async function measuredProviderCall<T>(
  traceId: string,
  jobId: string,
  operation: string,
  stage: "detect" | "fill",
  call: () => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  writeRuntimeLog("info", "cleanup.provider.started", {
    traceId,
    jobId,
    operation,
    stage,
  });
  try {
    const result = await call();
    writeRuntimeLog("info", "cleanup.provider.completed", {
      traceId,
      jobId,
      operation,
      stage,
      elapsedMs: Math.max(0, Date.now() - startedAt),
      ...safeUsageFields(result),
    });
    return result;
  } catch (error) {
    writeRuntimeLog("warn", "cleanup.provider.failed", {
      traceId,
      jobId,
      operation,
      stage,
      errorCode: safeProviderErrorCode(error),
      elapsedMs: Math.max(0, Date.now() - startedAt),
    });
    throw error;
  }
}

function writeRuntimeLog(
  level: "info" | "warn",
  event: string,
  fields: Readonly<Record<string, string | number>>,
): void {
  recordLocalCleanupEvent(event, fields);
  try {
    console[level](event, fields);
  } catch {
    // Diagnostics must not change the provider result.
  }
}

function safeTraceId(value: string | undefined): string | null {
  return typeof value === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(value)
    ? value
    : null;
}

function safeProviderErrorCode(error: unknown): string {
  return error instanceof Error &&
    /^CLEANUP_PROVIDER_[A-Z0-9_]{1,80}$/.test(error.message)
    ? error.message
    : "CLEANUP_PROVIDER_FAILED";
}

function safeDatabaseErrorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "CLEANUP_DATABASE_FAILED";
  const { message, code } = error as { message?: unknown; code?: unknown };
  if (typeof message === "string" && /^CLEANUP_[A-Z0-9_]{1,80}$/.test(message))
    return message;
  if (typeof code === "string" && /^[A-Z0-9]{5}$/.test(code))
    return `CLEANUP_DATABASE_${code}`;
  return "CLEANUP_DATABASE_FAILED";
}

function safeUsageFields(value: unknown): Readonly<Record<string, number>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const usage = (value as { usage?: unknown }).usage;
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return {};
  const allowed = [
    "requests",
    "estimatedCostMicros",
    "inputTokens",
    "outputTokens",
    "thinkingTokens",
    "totalTokens",
    "outputBytes",
  ] as const;
  const fields: Record<string, number> = {};
  for (const key of allowed) {
    const amount = (usage as Record<string, unknown>)[key];
    if (
      typeof amount === "number" &&
      Number.isSafeInteger(amount) &&
      amount >= 0
    )
      fields[`usage_${key}`] = amount;
  }
  return fields;
}
