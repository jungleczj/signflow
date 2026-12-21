type Status = "SKIPPED" | "QUEUED" | "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";

/** Keep one explicitly started job moving in next dev; production uses Cron. */
export function runMockupWithLocalContinuation(input: Readonly<{
  jobId: string;
  traceId: string;
  development: boolean;
  execute: (jobId: string, traceId: string) => Promise<Status>;
  onError: (error: unknown) => void;
  schedule?: (callback: () => void, delayMs: number) => void;
}>): Promise<Status> {
  const schedule = input.schedule ?? ((callback, delayMs) => {
    const timer = setTimeout(callback, delayMs);
    timer.unref();
  });
  const run = async (attempt: number): Promise<Status> => {
    const status = await input.execute(input.jobId, input.traceId);
    if (input.development && status === "QUEUED" && attempt < 4) {
      schedule(() => {
        void run(attempt + 1).catch(input.onError);
      }, 5_000);
    }
    return status;
  };
  return run(1);
}
