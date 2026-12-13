export const CLEANUP_PROGRESS_MESSAGE =
  "Removing the sign… This usually takes about 1–2 minutes.";

export const CLEANUP_OVERLAY_MAX_MS = 120_000;

export function cleanupProcessingOverlayVisible(
  busy: boolean,
  _elapsedMs: number,
): boolean {
  return busy;
}

export function cleanupProgressMessage(
  elapsedMs: number,
  operation: "CLEANUP" | "RESTORE" = "CLEANUP",
): string {
  if (operation === "RESTORE") return "Restoring the original photo…";
  return elapsedMs < CLEANUP_OVERLAY_MAX_MS
    ? CLEANUP_PROGRESS_MESSAGE
    : "Still working… Cleanup can take a little longer for detailed photos.";
}

export function cleanupStatusMessage(input: {
  loading: boolean;
  busy: boolean;
  elapsedMs?: number;
  feedback: string | null;
  readFeedback: string | null;
  fallback: string | null;
}): string | null {
  if (input.loading && !input.busy) return null;
  if (input.readFeedback)
    return sanitizeCleanupReadFeedback(input.readFeedback);
  if (input.busy && (input.elapsedMs ?? 0) >= CLEANUP_OVERLAY_MAX_MS)
    return "Cleanup is taking longer than expected. Refresh status to check progress.";
  const failure = input.feedback ?? input.fallback;
  return failure && isCleanupFailureFeedback(failure)
    ? sanitizeCleanupFailureFeedback(failure)
    : null;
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
  let initialReadRetryAvailable = !input.initiallyPending;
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
      const error = cleanupReadError(reason);
      const retry =
        (pending && attempts < 120) || (!pending && initialReadRetryAvailable);
      if (!pending && initialReadRetryAvailable)
        initialReadRetryAvailable = false;
      if (retry) {
        input.onReadFeedback(null);
        timer = setTimeout(() => void read(), 2000);
      } else {
        input.onReadFeedback(
          `Unable to refresh Cleanup status (${error}). ${
            pending
              ? paused
              : "Refresh status to retry. Your active photo is unchanged."
          }`,
        );
      }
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

function cleanupReadError(reason: unknown): string {
  if (!(reason instanceof Error)) return "CLEANUP_READ_FAILED";
  const message = reason.message;
  return /^[A-Z][A-Z0-9_]{1,99}(?: \([1-5]\d{2}\))?(?: · Trace [A-Za-z0-9-]{1,80})?$/.test(
    message,
  )
    ? message
    : "CLEANUP_READ_FAILED";
}

export function sanitizeCleanupReadFeedback(message: string): string {
  if (message.includes("Automatic status checks paused"))
    return "Cleanup is taking longer than expected. Refresh status to check progress.";
  return "Cleanup status could not be refreshed. Refresh status to check the result.";
}

const cleanupWriteDenied =
  "Cleanup could not start. Your account is read-only. Ask an owner or admin for edit access.";

export function sanitizeCleanupFailureFeedback(message: string): string {
  if (
    message === cleanupWriteDenied ||
    /^CLEANUP_WRITE_DENIED(?: · Trace [a-zA-Z0-9-]{1,80})?$/.test(message)
  )
    return cleanupWriteDenied;
  const normalized = message.toLowerCase();
  if (normalized.includes("payment_required"))
    return "The image service could not process this request because API billing is unavailable. Check the billing project, then try again. Your photo is unchanged.";
  if (normalized.includes("more than one possible sign"))
    return "More than one sign was found. Choose the sign to remove from Cleanup options.";
  if (normalized.includes("no removable sign"))
    return "No sign could be identified. Your photo is unchanged.";
  if (normalized.includes("dimension"))
    return "Cleanup could not be applied because the result does not match this photo. Discard it and retry.";
  if (
    normalized.includes("without confirming") ||
    normalized.includes("not confirming")
  )
    return "Cleanup could not be confirmed as saved. Refresh status to check the result.";
  return "Cleanup could not finish. Your current photo is unchanged.";
}

function isCleanupFailureFeedback(message: string): boolean {
  return (
    /^(?:CLEANUP|AUTHENTICATION|PROJECT_ACCESS|PROJECT_MEMBERSHIP)_[A-Z0-9_]+/.test(
      message.trim(),
    ) ||
    /^(?:cleanup needs attention|cleanup could not|cleanup failed|no removable sign|no sign could be identified|more than one possible sign|the candidate dimensions)/i.test(
      message.trim(),
    )
  );
}
