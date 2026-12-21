import { randomUUID, timingSafeEqual } from "node:crypto";

import { createMockupGenerationWorkerDependencies } from "../../../../../src/lib/projects/mockup-generation-server";
import { reviewExistingMockupJob } from "../../../../../src/lib/projects/mockup-generation-worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer "))
    return false;
  const expected = Buffer.from(secret);
  const received = Buffer.from(header.slice(7));
  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

/** A scoped recovery trigger for frozen candidates; never regenerates images. */
export async function POST(request: Request): Promise<Response> {
  if (!authorized(request))
    return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    jobId?: unknown;
  } | null;
  if (!body || typeof body.jobId !== "string" || !/^[1-9]\d{0,18}$/.test(body.jobId))
    return Response.json({ code: "INVALID_JOB_ID" }, { status: 400 });

  try {
    const dependencies = createMockupGenerationWorkerDependencies();
    if (
      !dependencies.claimExistingReview ||
      !dependencies.beginExistingReview ||
      !dependencies.completeExistingReview
    )
      throw new Error("MOCKUP_REVIEW_NOT_CONFIGURED");
    const status = await reviewExistingMockupJob(body.jobId, randomUUID(), {
      apiKey: dependencies.apiKey,
      loadBlob: dependencies.loadBlob,
      claimExistingReview: dependencies.claimExistingReview,
      beginExistingReview: dependencies.beginExistingReview,
      completeExistingReview: dependencies.completeExistingReview,
    });
    return Response.json(
      { jobId: body.jobId, status },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      { code: "MOCKUP_REVIEW_UNAVAILABLE" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
