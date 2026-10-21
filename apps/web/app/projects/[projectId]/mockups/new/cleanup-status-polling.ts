export function cleanupStatusMessage(input: {
  loading: boolean;
  busy: boolean;
  feedback: string | null;
  readFeedback: string | null;
  fallback: string | null;
}): string | null {
  return input.loading
    ? "Loading Cleanup history…"
    : (input.readFeedback ??
        input.feedback ??
        (input.busy ? "Cleanup is processing…" : input.fallback));
}

export function startCleanupStatusPolling<T>(input: {
  read: (signal: AbortSignal) => Promise<T>;
  isCurrent: () => boolean;
  acceptRead: (next: T) => boolean;
  onReadFeedback: (message: string | null) => void;
  initiallyPending: boolean;
}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let attempts = 0;
  let pending = input.initiallyPending;
  let abortRead: (() => void) | undefined;
  const paused =
    "Cleanup is taking longer than expected. Automatic status checks paused. Refresh status to check again. Your active photo is unchanged.";
  const read = async () => {
    if (stopped || !input.isCurrent()) return;
    ++attempts;
    const controller = new AbortController();
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;
    abortRead = () => {
      if (deadline) clearTimeout(deadline);
      controller.abort();
    };
    try {
      const next = await new Promise<T>((resolve, reject) => {
        onAbort = () => reject(new Error("CLEANUP_READ_ABORTED"));
        controller.signal.addEventListener("abort", onAbort, { once: true });
        deadline = setTimeout(() => {
          reject(new Error("CLEANUP_READ_TIMEOUT"));
          controller.abort();
        }, 15000);
        void input.read(controller.signal).then(resolve, reject);
      });
      if (stopped || !input.isCurrent()) return;
      pending = input.acceptRead(next);
      input.onReadFeedback(null);
      if (pending) {
        if (attempts < 120) timer = setTimeout(() => void read(), 2000);
        else input.onReadFeedback(paused);
      }
    } catch (reason) {
      if (stopped || !input.isCurrent()) return;
      const error =
        reason instanceof Error ? reason.message : "CLEANUP_READ_FAILED";
      const retry = pending && attempts < 120;
      input.onReadFeedback(
        `Unable to refresh Cleanup status (${error}). ${
          retry
            ? "The last known job is pending. Retrying status…"
            : pending
              ? paused
              : "Refresh status to retry. Your active photo is unchanged."
        }`,
      );
      if (retry) timer = setTimeout(() => void read(), 2000);
    } finally {
      if (deadline) clearTimeout(deadline);
      if (onAbort) controller.signal.removeEventListener("abort", onAbort);
      abortRead = undefined;
    }
  };
  void read();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    abortRead?.();
  };
}
