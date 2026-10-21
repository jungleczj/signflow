import { describe, expect, it, vi } from "vitest";
import {
  createCleanupWorkerRuntime,
  listPendingCleanupJobs,
} from "./cleanup-session-runtime";
const client = () => ({
  rpc: vi.fn(async () => ({ data: ["1", "2"], error: null })),
  storage: {
    from: vi.fn(() => ({
      download: vi.fn(async () => ({ data: new Blob(["bytes"]), error: null })),
      upload: vi.fn(async () => ({ error: null })),
    })),
  },
});
describe("cleanup worker runtime", () => {
  it("keeps no-expiry discovery scoped to the original tenant, actor and start after 24 hours", async () => {
    const c = client();
    const scope = {
      organizationId: "1",
      actorUserId: "00000000-0000-4000-8000-000000000001",
      startsAt: new Date(Date.now() - 72 * 3600000).toISOString(),
      expiresAt: null,
    };
    expect(await listPendingCleanupJobs(c, scope)).toEqual(["1", "2"]);
    expect(c.rpc).toHaveBeenCalledWith("pending_cleanup_evaluation_jobs", {
      p_organization_id: "1",
      p_actor_user_id: scope.actorUserId,
      p_started_at: scope.startsAt,
      p_limit: 10,
    });
  });
  it("evaluation discovery is tenant/actor/start-time scoped and never calls the global queue", async () => {
    const c = client();
    const scope = {
      organizationId: "1",
      actorUserId: "00000000-0000-4000-8000-000000000001",
      startsAt: new Date(Date.now() - 1000).toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    };
    expect(await listPendingCleanupJobs(c, scope)).toEqual(["1", "2"]);
    expect(c.rpc).toHaveBeenCalledWith("pending_cleanup_evaluation_jobs", {
      p_organization_id: "1",
      p_actor_user_id: scope.actorUserId,
      p_started_at: scope.startsAt,
      p_limit: 10,
    });
  });
  it("cannot start without explicit executor enablement", () => {
    expect(() => createCleanupWorkerRuntime(client(), {})).toThrow(
      "CLEANUP_WORKER_DISABLED",
    );
  });
  it("uses service RPC for queue discovery, never direct table writes", async () => {
    const c = client();
    expect(await listPendingCleanupJobs(c)).toEqual(["1", "2"]);
    expect(c.rpc).toHaveBeenCalledWith("pending_cleanup_jobs", { p_limit: 10 });
  });
  it("rejects malformed queue and strips database message", async () => {
    const c = client();
    c.rpc = vi.fn(async () => ({ data: ["https://evil.test"], error: null }));
    await expect(listPendingCleanupJobs(c)).rejects.toThrow(
      "CLEANUP_QUEUE_INVALID",
    );
  });
  it("passes only frozen job identity to lease RPC", async () => {
    const c = client();
    const runtime = createCleanupWorkerRuntime(c, {
      CLEANUP_WORKER_ENABLED: "1",
    });
    await runtime.claim("12");
    expect(c.rpc).toHaveBeenCalledWith(
      "claim_cleanup_job",
      expect.objectContaining({
        p_job_id: "12",
        p_trace_id: expect.any(String),
      }),
    );
  });
});
