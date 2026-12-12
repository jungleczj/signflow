type Status = "SKIPPED" | "QUEUED" | "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";

/** Keep after() alive for confirmed retries. Each execution must claim a new DB lease. */
export async function runMockupWithLocalContinuation(
  input: Readonly<{
    jobId: string;
    traceId: string;
    development: boolean;
    deadlineAt: number;
    execute: (jobId: string, traceId: string) => Promise<Status>;
  }>,
): Promise<Status> {
  for (let round = 1; round <= 3; round++) {
    const status = await input.execute(input.jobId, input.traceId);
    if (status !== "QUEUED") return status;
    // A longer round needs a new function invocation. The editor can wake
    // just this job after 5s; never abandon a paid request mid-flight.
    if (!input.development && input.deadlineAt - Date.now() < 180_000) break;
  }
  return "QUEUED";
}
