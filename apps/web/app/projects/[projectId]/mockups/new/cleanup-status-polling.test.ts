import { afterEach, expect, it, vi } from "vitest";
import {
  CLEANUP_PROGRESS_MESSAGE,
  cleanupProgressMessage,
  cleanupStatusMessage,
  cleanupProcessingOverlayVisible,
  sanitizeCleanupFailureFeedback,
  sanitizeCleanupReadFeedback,
  startCleanupStatusPolling,
} from "./cleanup-status-polling";
import {
  nextAutomaticCleanupStep,
  type AutomaticCleanupIntent,
} from "./cleanup-automatic-flow";
import { cleanupSessionView } from "./cleanup-ui-model";
import type { CleanupWorkspace } from "../../../../../src/lib/projects/cleanup-session-contract";

afterEach(() => vi.useRealTimers());

const progressMessage = CLEANUP_PROGRESS_MESSAGE;

it.each([
  {
    name: "initial loading",
    input: {
      loading: true,
      busy: false,
      feedback: null,
      readFeedback: null,
      fallback: null,
    },
  },
  {
    name: "success feedback",
    input: {
      loading: false,
      busy: false,
      feedback: "TACO BELL detected at 99% confidence. Preview only.",
      readFeedback: null,
      fallback: null,
    },
  },
  {
    name: "normal status and capability fallback",
    input: {
      loading: false,
      busy: false,
      feedback: null,
      readFeedback: null,
      fallback: "Gemini sign detection is awaiting model evaluation.",
    },
  },
])("keeps $name out of the user interface", ({ input }) => {
  expect(cleanupStatusMessage(input)).toBeNull();
});

it("keeps ordinary pending progress out of the status message area", () => {
  expect(
    cleanupStatusMessage({
      loading: false,
      busy: true,
      feedback: null,
      readFeedback: null,
      fallback: null,
    }),
  ).toBeNull();
});

it("shows an English progress message on the image overlay", () => {
  expect(progressMessage).toBe(
    "Removing the sign… This usually takes about 1–2 minutes.",
  );
  expect(cleanupProgressMessage(0, "RESTORE")).toBe(
    "Restoring the original photo…",
  );
});

it("keeps the photo overlay while the job remains pending and updates its copy", () => {
  expect(cleanupProcessingOverlayVisible(true, 119_999)).toBe(true);
  expect(cleanupProcessingOverlayVisible(true, 120_000)).toBe(true);
  expect(cleanupProcessingOverlayVisible(false, 1_000)).toBe(false);
  expect(cleanupProgressMessage(119_999)).toBe(CLEANUP_PROGRESS_MESSAGE);
  expect(cleanupProgressMessage(120_000)).toBe(
    "Still working… Cleanup can take a little longer for detailed photos.",
  );
  expect(
    cleanupStatusMessage({
      loading: false,
      busy: true,
      elapsedMs: 120_000,
      feedback: null,
      readFeedback: null,
      fallback: null,
    }),
  ).toContain("taking longer");
});

it("shows a short real status-read error without codes, trace IDs or parser text", () => {
  const message = cleanupStatusMessage({
    loading: false,
    busy: false,
    feedback: null,
    readFeedback: `Unable to refresh Cleanup status (CLEANUP_READ_FAILED · Trace trace-123). Unexpected token '<', "<!DOCTYPE html>" is not valid JSON.`,
    fallback: null,
  });

  expect(message).toBeTruthy();
  expect(message!.length).toBeLessThan(100);
  expect(message).not.toContain("CLEANUP_READ_FAILED");
  expect(message).not.toContain("trace-123");
  expect(message).not.toContain("Trace");
  expect(message).not.toContain("Unexpected token");
  expect(message).not.toContain("DOCTYPE");
  expect(message).not.toContain("not valid JSON");
});

it("shows a short user-facing error for a failed Cleanup operation", () => {
  const message = cleanupStatusMessage({
    loading: false,
    busy: false,
    feedback:
      "Cleanup needs attention (CLEANUP_PROVIDER_TIMEOUT). Your active photo is unchanged. Trace provider-123.",
    readFeedback: null,
    fallback: null,
  });

  expect(message).toBeTruthy();
  expect(message!.length).toBeLessThan(100);
  expect(message).not.toContain("CLEANUP_PROVIDER_TIMEOUT");
  expect(message).not.toContain("provider-123");
  expect(message).not.toContain("Trace");
});

it("keeps the read-only explanation when the controls sanitize a denied write twice", () => {
  const feedback = sanitizeCleanupFailureFeedback("CLEANUP_WRITE_DENIED · Trace test-trace");
  expect(feedback).toBe(
    "Cleanup could not start. Your account is read-only. Ask an owner or admin for edit access.",
  );
  expect(cleanupStatusMessage({
    loading: false,
    busy: false,
    feedback,
    readFeedback: null,
    fallback: null,
  })).toBe(feedback);
  expect(sanitizeCleanupFailureFeedback("CLEANUP_WRITE_DENIED")).toBe(feedback);
  expect(sanitizeCleanupFailureFeedback("CLEANUP_COMMAND_CONFLICT")).toBe(
    "Cleanup could not finish. Your current photo is unchanged.",
  );
});

it("explains provider account rejection without exposing the internal error code", () => {
  expect(
    sanitizeCleanupFailureFeedback(
      "Cleanup needs attention (CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED).",
    ),
  ).toBe(
    "The image service could not process this request because API billing is unavailable. Check the billing project, then try again. Your photo is unchanged.",
  );
});

it("sanitizes raw status errors before passing them to the controls", () => {
  const message = sanitizeCleanupReadFeedback(
    `Unable to refresh Cleanup status (CLEANUP_READ_FAILED · Trace trace-123). Unexpected token '<', "<!DOCTYPE html>" is not valid JSON.`,
  );

  expect(message.length).toBeLessThan(100);
  expect(message).not.toContain("CLEANUP_READ_FAILED");
  expect(message).not.toContain("trace-123");
  expect(message).not.toContain("Trace");
  expect(message).not.toContain("Unexpected token");
  expect(message).not.toContain("DOCTYPE");
  expect(message).not.toContain("not valid JSON");
});

it("keeps a transient status read failure silent while a pending job keeps its progress overlay", async () => {
  vi.useFakeTimers();
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: async () => {
      throw new SyntaxError(
        `Unexpected token '<', "<!DOCTYPE html>" is not valid JSON`,
      );
    },
    acceptRead: () => true,
    onReadFeedback: (message) => feedback.push(message),
  });

  await vi.advanceTimersByTimeAsync(0);
  const message = cleanupStatusMessage({
    loading: false,
    busy: true,
    feedback: null,
    readFeedback: feedback.at(-1) ?? null,
    fallback: null,
  });

  expect(feedback.at(-1) ?? null).toBeNull();
  expect(message).toBeNull();
  expect(progressMessage).not.toMatch(/[\u4e00-\u9fff]/);
  expect(feedback.filter(Boolean)).toEqual([]);
  stop();
});

it("gives a concise message when bounded polling pauses after a long-running job", () => {
  expect(
    cleanupStatusMessage({
      loading: false,
      busy: true,
      feedback: null,
      readFeedback:
        "Cleanup is taking longer than expected. Automatic status checks paused. Refresh status to check again.",
      fallback: null,
    }),
  ).toBe(
    "Cleanup is taking longer than expected. Refresh status to check progress.",
  );
});

it("retries a transient read failure for a known pending job and clears it after recovery", async () => {
  vi.useFakeTimers();
  let reads = 0;
  const accepted: boolean[] = [];
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: async () => {
      reads += 1;
      if (reads === 1) throw new Error("CLEANUP_READ_FAILED");
      return { pending: false };
    },
    acceptRead: (next) => {
      accepted.push(next.pending);
      return next.pending;
    },
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(2000);
  expect(reads).toBe(2);
  expect(accepted).toEqual([false]);
  expect(feedback[0]).toBeNull();
  expect(feedback.at(-1)).toBeNull();
  stop();
});

it("limits all successful pending reads and exposes a meaningful paused status", async () => {
  vi.useFakeTimers();
  let reads = 0;
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: async () => {
      reads += 1;
      return { pending: true };
    },
    acceptRead: (next) => next.pending,
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(300000);
  expect(reads).toBe(120);
  expect(feedback.at(-1)).toContain("Automatic status checks paused");
  expect(feedback.at(-1)).toContain("Refresh status");
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("counts transient failures toward the same finite status read limit", async () => {
  vi.useFakeTimers();
  let reads = 0;
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: async () => {
      reads += 1;
      throw new Error("CLEANUP_READ_FAILED");
    },
    acceptRead: () => true,
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(300000);
  expect(reads).toBe(120);
  expect(feedback.at(-1)).toContain("CLEANUP_READ_FAILED");
  expect(feedback.at(-1)).toContain("Automatic status checks paused");
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("does not treat an initial history read failure as a pending job or retry a write", async () => {
  vi.useFakeTimers();
  let reads = 0;
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: false,
    isCurrent: () => true,
    read: async () => {
      reads += 1;
      throw new Error("CLEANUP_READ_FAILED");
    },
    acceptRead: () => false,
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(300000);
  expect(reads).toBe(2);
  expect(feedback.at(-1)).toContain("Refresh status");
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("retries one failed initial history read and stops once the status is available", async () => {
  vi.useFakeTimers();
  let reads = 0;
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: false,
    isCurrent: () => true,
    read: async () => {
      reads += 1;
      if (reads === 1) throw new Error("CLEANUP_READ_FAILED");
      return { pending: false };
    },
    acceptRead: () => false,
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(2000);
  expect(reads).toBe(2);
  expect(feedback[0]).toBeNull();
  expect(feedback.at(-1)).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("restores the overlay when returning to a still-pending job and removes it after completion", async () => {
  vi.useFakeTimers();
  let reads = 0;
  let pending = false;
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: false,
    isCurrent: () => true,
    read: async () => ({ pending: ++reads === 1 }),
    acceptRead: (next) => {
      pending = next.pending;
      return next.pending;
    },
    onReadFeedback: (message) => feedback.push(message),
  });

  await vi.advanceTimersByTimeAsync(0);
  expect(reads).toBe(1);
  expect(cleanupProcessingOverlayVisible(pending, 0)).toBe(true);
  expect(feedback.at(-1)).toBeNull();

  await vi.advanceTimersByTimeAsync(2000);
  expect(reads).toBe(2);
  expect(cleanupProcessingOverlayVisible(pending, 0)).toBe(false);
  expect(feedback.at(-1)).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("does not restore the overlay when the job completed while the photo was away", async () => {
  vi.useFakeTimers();
  let reads = 0;
  let pending = true;
  const stop = startCleanupStatusPolling({
    initiallyPending: false,
    isCurrent: () => true,
    read: async () => {
      reads += 1;
      return { pending: false };
    },
    acceptRead: (next) => {
      pending = next.pending;
      return next.pending;
    },
    onReadFeedback: () => {},
  });

  await vi.advanceTimersByTimeAsync(0);
  expect(reads).toBe(1);
  expect(cleanupProcessingOverlayVisible(pending, 0)).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("ignores an obsolete response and stops scheduled reads when invalidated", async () => {
  vi.useFakeTimers();
  let current = true;
  let reads = 0;
  const accepted: boolean[] = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => current,
    read: async () => {
      reads += 1;
      return { pending: true };
    },
    acceptRead: (next) => {
      accepted.push(next.pending);
      return next.pending;
    },
    onReadFeedback: () => {},
  });
  await vi.advanceTimersByTimeAsync(0);
  current = false;
  await vi.advanceTimersByTimeAsync(4000);
  expect(reads).toBe(1);
  expect(accepted).toEqual([true]);
  stop();
});

it("does not accept a response after the photo canvas has unmounted", async () => {
  let resolveRead: (value: { pending: boolean }) => void = () => {};
  let accepted = false;
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: () =>
      new Promise<{ pending: boolean }>((resolve) => {
        resolveRead = resolve;
      }),
    acceptRead: () => {
      accepted = true;
      return false;
    },
    onReadFeedback: () => {},
  });
  stop();
  resolveRead({ pending: false });
  await Promise.resolve();
  expect(accepted).toBe(false);
});

it("times out a hanging read, retries status and ignores its late response", async () => {
  vi.useFakeTimers();
  let reads = 0;
  let resolveLate: (value: { pending: boolean }) => void = () => {};
  const signals: AbortSignal[] = [];
  const accepted: boolean[] = [];
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: (signal: AbortSignal) => {
      signals.push(signal);
      reads += 1;
      if (reads === 1)
        return new Promise<{ pending: boolean }>((resolve) => {
          resolveLate = resolve;
        });
      return Promise.resolve({ pending: false });
    },
    acceptRead: (next) => {
      accepted.push(next.pending);
      return next.pending;
    },
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(14999);
  expect(feedback).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(feedback.at(-1) ?? null).toBeNull();
  expect(signals[0].aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(2000);
  expect(reads).toBe(2);
  expect(accepted).toEqual([false]);
  expect(feedback.at(-1)).toBeNull();
  resolveLate({ pending: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(accepted).toEqual([false]);
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("applies the same finite attempt limit when every status read hangs", async () => {
  vi.useFakeTimers();
  let reads = 0;
  const signals: AbortSignal[] = [];
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: (signal: AbortSignal) => {
      reads += 1;
      signals.push(signal);
      return new Promise<never>(() => {});
    },
    acceptRead: () => true,
    onReadFeedback: (message) => feedback.push(message),
  });
  await vi.advanceTimersByTimeAsync(3000000);
  expect(reads).toBe(120);
  expect(signals.every((signal) => signal.aborted)).toBe(true);
  expect(feedback.at(-1)).toContain("Automatic status checks paused");
  expect(vi.getTimerCount()).toBe(0);
  stop();
});

it("aborts an in-flight status read and clears its deadline when stopped", async () => {
  vi.useFakeTimers();
  let signal: AbortSignal | undefined;
  const feedback: Array<string | null> = [];
  const stop = startCleanupStatusPolling({
    initiallyPending: true,
    isCurrent: () => true,
    read: (nextSignal: AbortSignal) => {
      signal = nextSignal;
      return new Promise<never>(() => {});
    },
    acceptRead: () => true,
    onReadFeedback: (message) => feedback.push(message),
  });
  stop();
  expect(signal?.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(30000);
  expect(feedback).toEqual([]);
});

it.each([false, true])(
  "continues the authorized detection exactly once after a transient read failure (manual refresh: %s)",
  async (manualRefresh) => {
    vi.useFakeTimers();
    const workspace: CleanupWorkspace = {
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: {
        id: "10",
        revision: 1,
        status: "DETECTED",
        baselinePhotoVersionId: "91",
        baselineContentHash: "a".repeat(64),
        baselineAssetUrl: "/original.png",
        activeCleanupVersionId: null,
        sourceCurrent: true,
      },
      jobs: [
        {
          id: "30",
          sessionId: "10",
          operation: "DETECT",
          status: "DETECTED",
          sessionRevision: 1,
          cleanupVersionId: null,
          errorCode: null,
        },
      ],
      candidates: [
        {
          jobId: "30",
          id: "sign",
          label: "Current sign",
          confidence: 0.95,
          ambiguous: false,
          removeMask: [
            [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
            ],
          ],
          keepMask: [],
        },
      ],
      versions: [],
      capability: { available: true, code: "AVAILABLE" },
      operationCapabilities: {
        detect: { available: true, code: "AVAILABLE" },
        refine: { available: true, code: "AVAILABLE" },
      },
      writesApproved: true,
    };
    let intent: AutomaticCleanupIntent | null = {
      sessionId: "10",
      revision: 1,
      jobId: "30",
    };
    let reads = 0;
    const generated: Array<{ jobId: string; candidateId: string }> = [];
    const feedback: Array<string | null> = [];
    const begin = () =>
      startCleanupStatusPolling({
        initiallyPending: true,
        isCurrent: () => true,
        read: async () => {
          reads += 1;
          if (reads === 1) throw new Error("CLEANUP_READ_FAILED");
          return workspace;
        },
        acceptRead: (next) => {
          const step = nextAutomaticCleanupStep(next, intent);
          if (step.kind !== "wait") intent = null;
          if (step.kind === "generate") generated.push(step.detection);
          return Boolean(
            cleanupSessionView(next, "/original.png").pendingJobId,
          );
        },
        onReadFeedback: (message) => feedback.push(message),
      });
    let stop = begin();
    await vi.advanceTimersByTimeAsync(0);
    expect(feedback.at(-1) ?? null).toBeNull();
    expect(generated).toEqual([]);
    if (manualRefresh) {
      stop();
      stop = begin();
    }
    await vi.advanceTimersByTimeAsync(2000);
    expect(generated).toEqual([{ jobId: "30", candidateId: "sign" }]);
    expect(feedback.at(-1)).toBeNull();
    stop();
    stop = begin();
    await vi.advanceTimersByTimeAsync(2000);
    expect(generated).toEqual([{ jobId: "30", candidateId: "sign" }]);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  },
);

it("keeps a cleanup job running offscreen and resumes the same job status when its photo returns", async () => {
  vi.useFakeTimers();
  const statuses = new Map([["job-20", "RUNNING"]]);
  const reads: string[] = [];
  const accepted: Array<{ jobId: string; pending: boolean }> = [];
  const startForPhotoA = () =>
    startCleanupStatusPolling({
      initiallyPending: true,
      isCurrent: () => true,
      read: async () => {
        reads.push("job-20");
        return { jobId: "job-20", status: statuses.get("job-20")! };
      },
      acceptRead: (job) => {
        const pending = job.status === "QUEUED" || job.status === "RUNNING";
        accepted.push({ jobId: job.jobId, pending });
        return pending;
      },
      onReadFeedback: () => {},
    });

  const leavePhotoA = startForPhotoA();
  await vi.advanceTimersByTimeAsync(0);
  expect(accepted).toEqual([{ jobId: "job-20", pending: true }]);

  // Unmounting the photo canvas stops only its status reader; it does not
  // cancel or mutate the server-side job.
  leavePhotoA();
  expect(statuses.get("job-20")).toBe("RUNNING");
  expect(vi.getTimerCount()).toBe(0);

  // While another photo is selected the job continues in the backend. When
  // photo A returns, a new reader attaches to the same persisted job ID.
  statuses.set("job-20", "SUCCEEDED");
  const returnToPhotoA = startForPhotoA();
  await vi.advanceTimersByTimeAsync(0);
  expect(accepted.at(-1)).toEqual({ jobId: "job-20", pending: false });
  expect(reads).toEqual(["job-20", "job-20"]);
  expect(vi.getTimerCount()).toBe(0);
  returnToPhotoA();
});
