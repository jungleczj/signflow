const queuePaths = new Set([
  "/rest/v1/rpc/pending_cleanup_jobs",
  "/rest/v1/rpc/pending_cleanup_evaluation_jobs",
]);
const completionPath = "/rest/v1/rpc/complete_cleanup_job";
const transportCodes = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPERM",
  "EACCES",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
]);
const databaseCodes = new Set([
  "22023",
  "23503",
  "40001",
  "42501",
  "55000",
  "57014",
  "PGRST202",
  "PGRST203",
  "PGRST301",
  "PGRST302",
]);
const queueCodes = new Set([
  "CLEANUP_QUEUE_FAILED",
  "CLEANUP_QUEUE_INVALID",
  "CLEANUP_EVALUATION_EXPIRED",
]);
export function cleanupQueueErrorCode(error) {
  return error instanceof Error && queueCodes.has(error.message)
    ? error.message
    : "CLEANUP_QUEUE_FAILED";
}
// Capture transport codes before PostgREST turns them into message/details.
// Only discovery requests get the timeout; storage and job writes are untouched.
export function createCleanupQueueDiagnostics(
  fetcher = fetch,
  timeoutMs = 15000,
) {
  let httpStatus = null,
    transportCode = null,
    databaseCode = null,
    completionHttpStatus = null,
    completionTransportCode = null;
  function knownTransport(error) {
    let cause = error;
    for (let depth = 0; cause && depth < 3; depth += 1, cause = cause.cause) {
      if (transportCodes.has(cause.code)) return cause.code;
    }
    return null;
  }
  return {
    reset() {
      httpStatus = null;
      transportCode = null;
      databaseCode = null;
    },
    recordResult(result) {
      if (
        Number.isInteger(result.status) &&
        result.status >= 0 &&
        result.status <= 599
      )
        httpStatus = result.status;
      databaseCode = databaseCodes.has(result.error?.code)
        ? result.error.code
        : null;
    },
    snapshot() {
      return { httpStatus, transportCode, databaseCode };
    },
    completionSnapshot() {
      return {
        httpStatus: completionHttpStatus,
        transportCode: completionTransportCode,
      };
    },
    async fetch(input, init = {}) {
      const url = new URL(
        typeof input === "string" ? input : (input.url ?? input.href),
      );
      if (url.pathname === completionPath) {
        completionHttpStatus = 0;
        completionTransportCode = null;
        try {
          const response = await fetcher(input, init);
          completionHttpStatus = response.status;
          return response;
        } catch (error) {
          completionTransportCode = knownTransport(error);
          throw error;
        }
      }
      if (!queuePaths.has(url.pathname)) return fetcher(input, init);
      httpStatus = 0;
      const timeout = AbortSignal.timeout(timeoutMs);
      const previousSignal =
        init.signal ?? (input instanceof Request ? input.signal : undefined);
      const signal = previousSignal
        ? AbortSignal.any([previousSignal, timeout])
        : timeout;
      try {
        const response = await fetcher(input, { ...init, signal });
        httpStatus = response.status;
        return response;
      } catch (error) {
        transportCode = knownTransport(error);
        if (timeout.aborted && !previousSignal?.aborted)
          transportCode = "ETIMEDOUT";
        throw error;
      }
    },
  };
}
