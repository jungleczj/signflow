// Standalone image worker: never import or run this from an HTTP handler.
import { registerHooks, createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  cleanupQueueErrorCode,
  createCleanupQueueDiagnostics,
} from "./queue-diagnostics.mjs";
const taskRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const taskRequire = createRequire(path.join(taskRoot, "package.json"));
const ts = taskRequire("typescript");
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (
        context.parentURL &&
        (specifier.startsWith("./") || specifier.startsWith("../"))
      ) {
        const base = new URL(specifier, context.parentURL);
        if (existsSync(fileURLToPath(base) + ".ts"))
          return { url: base.href + ".ts", shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".ts")) {
      const source = readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        source: ts.transpileModule(source, {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            verbatimModuleSyntax: true,
          },
        }).outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});
const args = new Set(process.argv.slice(2));
const checkQueue = args.has("--check-queue");
if (args.has("--check")) {
  await import(
    pathToFileURL(
      path.join(
        taskRoot,
        "apps/web/src/lib/projects/cleanup-session-runtime.ts",
      ),
    ).href
  );
  await import(
    pathToFileURL(
      path.join(
        taskRoot,
        "apps/web/src/lib/projects/cleanup-session-worker.ts",
      ),
    ).href
  );
  console.log(
    "Cleanup worker modules loaded; no credentials, network, queue or paid calls executed.",
  );
  process.exit(0);
}
if (!args.has("--run") && !checkQueue) {
  console.log(
    "Cleanup worker is not running. Configure server credentials, approved registry profiles and CLEANUP_WORKER_ENABLED=1. Explicit --run starts billable user-requested jobs; add --once to process one batch.",
  );
  process.exit(0);
}
if (!checkQueue && process.env.CLEANUP_WORKER_ENABLED !== "1") {
  console.error("CLEANUP_WORKER_DISABLED");
  process.exit(1);
}
const { cleanupEvaluationScope } = await import(
  pathToFileURL(
    path.join(taskRoot, "apps/web/src/lib/projects/cleanup-evaluation.ts"),
  ).href
);
const evaluationScope = cleanupEvaluationScope(process.env);
if (args.has("--evaluation") && !evaluationScope) {
  console.error("CLEANUP_EVALUATION_CONFIG_REQUIRED");
  process.exit(1);
}
if (
  !args.has("--evaluation") &&
  (checkQueue || process.env.CLEANUP_EVALUATION_ENABLED === "1")
) {
  console.error("CLEANUP_EVALUATION_ARGUMENT_REQUIRED");
  process.exit(1);
}
const url = process.env.SUPABASE_URL,
  key = process.env.SUPABASE_SECRET_KEY;
let endpoint;
try {
  endpoint = url ? new URL(url) : null;
} catch {
  endpoint = null;
}
if (
  !endpoint ||
  !key ||
  endpoint.protocol !== "https:" ||
  endpoint.username ||
  endpoint.password ||
  endpoint.port ||
  endpoint.hostname !== "cqgahycxekkmjgowwldo.supabase.co" ||
  endpoint.pathname !== "/" ||
  endpoint.search ||
  endpoint.hash
) {
  console.error("CLEANUP_SERVER_CONFIG_INVALID");
  process.exit(1);
}
const webRequire = createRequire(path.join(taskRoot, "apps/web/package.json"));
const { createClient } = webRequire("@supabase/supabase-js");
const diagnostics = createCleanupQueueDiagnostics();
const traceId = randomUUID();
const mode = evaluationScope ? "USER_EVALUATION" : "APPROVED_MODELS";
const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
  db: { schema: "api" },
  global: { fetch: diagnostics.fetch },
});
const { createCleanupWorkerRuntime, listPendingCleanupJobs } = await import(
  pathToFileURL(
    path.join(taskRoot, "apps/web/src/lib/projects/cleanup-session-runtime.ts"),
  ).href
);
async function readQueue() {
  diagnostics.reset();
  return listPendingCleanupJobs(
    {
      async rpc(name, parameters) {
        const result = await client.rpc(name, parameters);
        diagnostics.recordResult(result);
        return result;
      },
    },
    evaluationScope ?? undefined,
  );
}
function reportQueueFailure(error) {
  console.error(
    JSON.stringify({
      code: cleanupQueueErrorCode(error),
      traceId,
      mode,
      ...diagnostics.snapshot(),
    }),
  );
}
if (checkQueue) {
  try {
    const pending = await readQueue();
    console.log(
      JSON.stringify({
        status: "QUEUE_CHECK_OK",
        traceId,
        mode,
        pendingCount: pending.length,
        ...diagnostics.snapshot(),
      }),
    );
  } catch (error) {
    reportQueueFailure(error);
    process.exitCode = 1;
  }
  process.exit(process.exitCode ?? 0);
}
const { executeCleanupSessionJob } = await import(
  pathToFileURL(
    path.join(taskRoot, "apps/web/src/lib/projects/cleanup-session-worker.ts"),
  ).href
);
const workerRuntime = createCleanupWorkerRuntime(client, process.env);
const transientCompletionCodes = new Set([
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);
const runtime = {
  ...workerRuntime,
  async complete(jobId, lease, result) {
    // Never log prompts, image data, masks, provider bodies or credentials.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      console.log(
        JSON.stringify({
          status: "WORKER_COMPLETION_ATTEMPT",
          jobId,
          resultStatus: result.status,
          errorCode:
            typeof result.errorCode === "string" &&
            /^CLEANUP_[A-Z0-9_]{1,80}$/.test(result.errorCode)
              ? result.errorCode
              : null,
          attempt,
        }),
      );
      try {
        return await workerRuntime.complete(jobId, lease, result);
      } catch {
        const completion = diagnostics.completionSnapshot();
        if (
          attempt < 3 &&
          completion.httpStatus === 0 &&
          transientCompletionCodes.has(completion.transportCode)
        ) {
          await new Promise((resolve) => setTimeout(resolve, attempt * 100));
          continue;
        }
        console.error(
          JSON.stringify({
            status: "WORKER_COMPLETION_FAILED",
            jobId,
            ...completion,
          }),
        );
        throw new Error("CLEANUP_FINALIZATION_FAILED");
      }
    }
  },
};
console.log(
  JSON.stringify({
    status: "WORKER_STARTED",
    mode,
    traceId,
  }),
);
let stopped = false;
let ready = false;
process.on("SIGTERM", () => {
  stopped = true;
});
process.on("SIGINT", () => {
  stopped = true;
});
do {
  try {
    const pending = await readQueue();
    if (!ready) {
      ready = true;
      console.log(
        JSON.stringify({
          status: "WORKER_READY",
          traceId,
          mode,
          ...diagnostics.snapshot(),
        }),
      );
    }
    for (const jobId of pending) {
      if (stopped) break;
      try {
        const result = await executeCleanupSessionJob(jobId, runtime);
        console.log(
          JSON.stringify({ jobId, status: result?.status ?? "NOT_CLAIMED" }),
        );
      } catch (error) {
        const code =
          error instanceof Error && /^CLEANUP_[A-Z_]+$/.test(error.message)
            ? error.message
            : "CLEANUP_WORKER_FAILED";
        console.error(JSON.stringify({ jobId, code }));
      }
    }
  } catch (error) {
    reportQueueFailure(error);
    if (args.has("--once")) process.exitCode = 1;
  }
  if (evaluationScope && !cleanupEvaluationScope(process.env)) {
    console.error("CLEANUP_EVALUATION_EXPIRED");
    break;
  }
  if (args.has("--once")) break;
  if (!stopped) await new Promise((resolve) => setTimeout(resolve, 2000));
} while (!stopped);
