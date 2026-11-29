import { timingSafeEqual } from "node:crypto";
import { safeMockupDbCode } from "./mockup-generation-errors";

export type QueuedMockupJob = Readonly<{ id: string; traceId: string }>;

export interface MockupGenerationDispatchDependencies {
  listReadyJobs(): Promise<readonly QueuedMockupJob[]>;
  executeJob(jobId: string, traceId: string): Promise<unknown>;
}

function sameSecret(
  actual: string | null,
  expected: string | undefined,
): boolean {
  if (!expected || expected.length < 32 || !actual?.startsWith("Bearer "))
    return false;
  const provided = Buffer.from(actual.slice(7));
  const configured = Buffer.from(expected);
  return (
    provided.length === configured.length &&
    timingSafeEqual(provided, configured)
  );
}

export async function dispatchQueuedMockupGeneration(
  authorization: string | null,
  cronSecret: string | undefined,
  dependencies: MockupGenerationDispatchDependencies,
): Promise<Response> {
  if (!cronSecret || cronSecret.length < 32)
    return Response.json(
      { code: "MOCKUP_DISPATCH_NOT_CONFIGURED" },
      { status: 503 },
    );
  if (!sameSecret(authorization, cronSecret))
    return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  try {
    const jobs = await dependencies.listReadyJobs();
    if (
      jobs.length > 1 ||
      jobs.some(
        (job) =>
          !/^[1-9]\d{0,18}$/.test(job.id) || typeof job.traceId !== "string",
      )
    )
      throw new Error("MOCKUP_DISPATCH_INVALID");
    for (const job of jobs) await dependencies.executeJob(job.id, job.traceId);
    return Response.json(
      { dispatched: jobs.length },
      {
        headers: { "cache-control": "private, no-store" },
      },
    );
  } catch (error) {
    console.warn("mockup.generation.dispatch", {
      stage: "queue_recovery",
      code: safeMockupDbCode(error),
    });
    // The next scheduled call may retry only a QUEUED job. The database claim
    // excludes RUNNING and terminal jobs, so paid requests are not repeated.
    return Response.json({ code: "MOCKUP_DISPATCH_FAILED" }, { status: 503 });
  }
}
