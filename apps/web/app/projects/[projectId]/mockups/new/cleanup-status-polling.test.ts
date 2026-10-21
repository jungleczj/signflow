import { afterEach, expect, it, vi } from "vitest";
import {
  cleanupStatusMessage,
  startCleanupStatusPolling,
} from "./cleanup-status-polling";
import {
  nextAutomaticCleanupStep,
  type AutomaticCleanupIntent,
} from "./cleanup-automatic-flow";
import { cleanupSessionView } from "./cleanup-ui-model";
import type { CleanupWorkspace } from "../../../../../src/lib/projects/cleanup-session-contract";

afterEach(() => vi.useRealTimers());

it("shows a status read failure while keeping a pending job busy", () => {
  expect(
    cleanupStatusMessage({
      loading: false,
      busy: true,
      feedback: null,
      readFeedback: "Unable to refresh Cleanup status. Retrying status…",
      fallback: null,
    }),
  ).toBe("Unable to refresh Cleanup status. Retrying status…");
});

it("shows the paused wait-limit feedback instead of indefinite processing", () => {
  expect(
    cleanupStatusMessage({
      loading: false,
      busy: true,
      feedback: null,
      readFeedback:
        "Automatic status checks paused. Refresh status to check again.",
      fallback: null,
    }),
  ).toBe("Automatic status checks paused. Refresh status to check again.");
});

it("shows an attention message even when the latest known job remains pending", () => {
  expect(
    cleanupStatusMessage({
      loading: false,
      busy: true,
      feedback: "Cleanup needs attention (CLEANUP_COMMAND_FAILED).",
      readFeedback: null,
      fallback: null,
    }),
  ).toBe("Cleanup needs attention (CLEANUP_COMMAND_FAILED).");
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
  expect(feedback[0]).toContain("CLEANUP_READ_FAILED");
  expect(feedback[0]).toContain("Retrying status");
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
  expect(reads).toBe(1);
  expect(feedback.at(-1)).toContain("Refresh status");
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
  expect(feedback.at(-1)).toEqual(
    expect.stringContaining("CLEANUP_READ_TIMEOUT"),
  );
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
    expect(feedback.at(-1)).toContain("CLEANUP_READ_FAILED");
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
