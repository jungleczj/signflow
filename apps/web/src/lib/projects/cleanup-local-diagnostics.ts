import { appendFileSync } from "node:fs";
import { resolve } from "node:path";

const allowed = new Set([
  "traceId",
  "jobId",
  "operation",
  "stage",
  "status",
  "errorCode",
  "elapsedMs",
  "cleanupVersionId",
  "provider",
  "httpStatus",
  "contentType",
  "transportCode",
  "sourceBytes",
  "requestBytes",
  "widthPixels",
  "heightPixels",
  "bodyShape",
  "googleCode",
  "googleStatus",
  "reason",
]);

export function recordLocalCleanupEvent(
  event: string,
  fields: Readonly<Record<string, string | number>>,
): void {
  if (process.env.NODE_ENV !== "development") return;
  const safe: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (
      allowed.has(key) &&
      (typeof value === "number" || /^[a-zA-Z0-9_.-]{1,100}$/.test(value))
    ) {
      safe[key] = value;
    }
  }
  try {
    appendFileSync(
      resolve(
        process.cwd(),
        "../../.scratch/cleanup-sign-removal/runtime-events.local.jsonl",
      ),
      `${JSON.stringify({ at: new Date().toISOString(), event, ...safe })}\n`,
    );
  } catch {
    // Local diagnostics must never affect Cleanup.
  }
}
