import { createServerSecretSupabaseClient } from "../../../../../src/lib/supabase/server-secret";
import { safeMockupDbCode } from "../../../../../src/lib/projects/mockup-generation-errors";
import { createMockupGenerationWorkerDependencies } from "../../../../../src/lib/projects/mockup-generation-server";
import { executeMockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-worker";
import {
  dispatchQueuedMockupGeneration,
  type QueuedMockupJob,
} from "../../../../../src/lib/projects/mockup-generation-dispatch";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  return dispatchQueuedMockupGeneration(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
    {
      async listReadyJobs(): Promise<readonly QueuedMockupJob[]> {
        const client = createServerSecretSupabaseClient();
        const { data, error } = await client.rpc(
          "list_ready_mockup_generation",
          { p_limit: 1 },
        );
        if (error) throw new Error(safeMockupDbCode(error));
        if (!Array.isArray(data)) throw new Error("MOCKUP_DISPATCH_INVALID");
        return data;
      },
      async executeJob(jobId, traceId) {
        return executeMockupGenerationJob(
          jobId,
          traceId,
          createMockupGenerationWorkerDependencies(),
        );
      },
    },
  );
}
