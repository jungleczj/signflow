import { timingSafeEqual } from "node:crypto";

import { createServerSecretSupabaseClient } from "../../../../../src/lib/supabase/server-secret";
import { executeSignCodeDiscoveryJob } from "../../../../../src/lib/sign-codes/discovery-worker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

type QueuedJob = Readonly<{ jobId: string }>;
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization");
  if (!secret || !supplied) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(supplied);
  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

export async function GET(request: Request): Promise<Response> {
  if (!authorized(request))
    return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
  try {
    const client = createServerSecretSupabaseClient();
    const listed = await client.rpc("list_ready_sign_code_discovery_jobs", {
      p_limit: 2,
    });
    if (listed.error || !Array.isArray(listed.data))
      throw new Error("SIGN_CODE_JOB_LIST_FAILED");
    let completed = 0;
    for (const pending of listed.data as QueuedJob[]) {
      if (await executeSignCodeDiscoveryJob(String(pending?.jobId))) completed++;
    }
    return Response.json({ checked: completed }, {
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return Response.json(
      { code: "SIGN_CODE_DISPATCH_UNAVAILABLE" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
