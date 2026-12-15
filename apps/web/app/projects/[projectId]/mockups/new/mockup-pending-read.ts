import { loadMockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";

import type { GeneratedMockupGeneration } from "../../../../../src/lib/projects/mockup-read-model";

const validId = /^[1-9]\d{0,18}$/;

// The server snapshot survives a new tab or lost POST response. A newer local
// submission can also legitimately postdate that snapshot.
export function resolvePendingMockupId(
  summary:
    | Pick<
        GeneratedMockupGeneration,
        | "photoVersionId"
        | "activeCleanupVersionId"
        | "latestJobId"
        | "latestStatus"
      >
    | undefined,
  photoId: string,
  cleanupId: string | null,
  stored: string | null,
  completedId: string | null,
): string | null {
  let id = stored && validId.test(stored) ? stored : null;
  if (
    summary?.photoVersionId === photoId &&
    summary.activeCleanupVersionId === cleanupId &&
    summary.latestJobId &&
    validId.test(summary.latestJobId) &&
    (!id || BigInt(summary.latestJobId) > BigInt(id))
  ) {
    id =
      summary.latestStatus === "RUNNING" || summary.latestStatus === "QUEUED"
        ? summary.latestJobId
        : null;
  }
  return id && completedId && BigInt(id) <= BigInt(completedId) ? null : id;
}

export function readAutomaticParent(
  jobId: string | null,
  stored: string | null,
) {
  const match = /^([1-9]\d{0,18}):([1-9]\d{0,18}):([a-f0-9]{32})$/.exec(
    stored ?? "",
  );
  return match && match[1] === jobId && BigInt(match[2]!) < BigInt(jobId)
    ? { parentId: match[2]!, candidateId: match[3]! }
    : null;
}

const STATUS_READ_TIMEOUT_MS = 15_000;

export function createPendingMockupRead(
  projectId: string,
  jobId: string,
  photoKey: string,
) {
  const controller = new AbortController();
  let wakeInFlight = false;
  let wakeRequests = 0;
  let nextWakeAt = 0;
  const failedUrls = new Map<string, Set<string>>();
  return {
    signal: controller.signal,
    abort: () => controller.abort(),
    rejectPreview(id: string, url: string) {
      const failures = failedUrls.get(id) ?? new Set<string>();
      failures.add(url);
      failedUrls.set(id, failures);
    },
    invalidate(key: string, options?: { preserveSaved?: boolean }) {
      // Refreshing an old signed image must not invalidate a newer job.
      if (key === photoKey && !options?.preserveSaved) controller.abort();
    },
    async read() {
      // Only expire this GET. The existing polling loop still owns retries.
      const deadline = new AbortController();
      const timer = setTimeout(() => deadline.abort(), STATUS_READ_TIMEOUT_MS);
      try {
        const result = await loadMockupGenerationJob(projectId, jobId, {
          signal: AbortSignal.any([controller.signal, deadline.signal]),
        });
        // Only the original actor sees this flag after a confirmed idle
        // queue. A separate POST may wake the existing lease; GET never does.
        if (result.job.status === "RUNNING") {
          wakeRequests = 0;
          nextWakeAt = 0;
        }
        if (
          result.job.canResume &&
          !wakeInFlight &&
          !controller.signal.aborted &&
          wakeRequests < 3 &&
          Date.now() >= nextWakeAt
        ) {
          nextWakeAt = Date.now() + 5_000 * 2 ** wakeRequests;
          wakeRequests++;
          wakeInFlight = true;
          void fetch(
            `/api/projects/${projectId}/mockup/generation?resume=${jobId}`,
            {
              method: "POST",
              credentials: "same-origin",
              cache: "no-store",
              headers: { "idempotency-key": `resume:${jobId}` },
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(10_000),
              ]),
            },
          )
            .then((response) => {
              if (!response.ok) throw new Error("MOCKUP_RESUME_FAILED");
            })
            .catch(() => {
              // An acknowledgement can be lost after the lease has been
              // claimed. Only the next authorized status read may retry.
              if (!controller.signal.aborted)
                console.warn("mockup.resume.unconfirmed");
            })
            .finally(() => {
              wakeInFlight = false;
            });
        }
        // A fresh signature for the same image can recover a transient
        // failure. Bound retries and forget failed links when this job ends.
        const preview = result.job.preview;
        if (preview) {
          const failed = failedUrls.get(preview.candidateId);
          if (
            failed &&
            (failed.size >= 2 ||
              (preview.dayUrl && failed.has(preview.dayUrl)) ||
              (preview.nightUrl && failed.has(preview.nightUrl)))
          ) {
            return { ...result, job: { ...result.job, preview: null } };
          }
        }
        return result;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
