import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createCleanupWorkerRuntime,
  listPendingCleanupJobs,
} from "./cleanup-session-runtime";
afterEach(() => vi.restoreAllMocks());
const client = () => ({
  rpc: vi.fn(async (_name?: string, _args?: Record<string, unknown>) => ({
    data: ["1", "2"] as unknown,
    error: null,
  })),
  storage: {
    from: vi.fn(() => ({
      download: vi.fn(async () => ({ data: new Blob(["bytes"]), error: null })),
      upload: vi.fn(async () => ({ error: null })),
    })),
  },
});
describe("cleanup worker runtime", () => {
  it("stores immutable generated images with a one-year browser cache", async () => {
    const upload = vi.fn(async () => ({ error: null }));
    const c = {
      ...client(),
      storage: {
        from: vi.fn(() => ({
          download: vi.fn(async () => ({
            data: new Blob(["bytes"]),
            error: null,
          })),
          upload,
        })),
      },
    };
    const runtime = createCleanupWorkerRuntime(c, {
      CLEANUP_WORKER_ENABLED: "1",
    });
    const bytes = new Uint8Array([1, 2, 3]);
    const hash = "a".repeat(64);

    await runtime.storeBlob(bytes, hash, {
      jobId: "12",
      organizationId: "7",
      operation: "GENERATE",
    } as never);

    expect(upload).toHaveBeenCalledWith(`7/project-assets/${hash}`, bytes, {
      contentType: "image/png",
      cacheControl: "31536000",
      upsert: false,
    });
  });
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
  it("uses the normal claim path even if legacy evaluation mode is configured", async () => {
    const c = client();
    const runtime = createCleanupWorkerRuntime(
      c,
      {
        CLEANUP_WORKER_ENABLED: "1",
        CLEANUP_EVALUATION_ENABLED: "1",
      },
      fetch,
      "request-trace-13",
    );

    await runtime.claim("12");

    expect(c.rpc).toHaveBeenCalledWith("claim_cleanup_job", {
      p_job_id: "12",
      p_trace_id: "request-trace-13",
    });
    expect(c.rpc).not.toHaveBeenCalledWith(
      "claim_cleanup_evaluation_job",
      expect.anything(),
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
    const runtime = createCleanupWorkerRuntime(
      c,
      {
        CLEANUP_WORKER_ENABLED: "1",
      },
      fetch,
      "request-trace-12",
    );
    expect(runtime.traceId).toBe("request-trace-12");
    await runtime.claim("12");
    expect(c.rpc).toHaveBeenCalledWith(
      "claim_cleanup_job",
      expect.objectContaining({
        p_job_id: "12",
        p_trace_id: "request-trace-12",
      }),
    );
  });

  it("loads the correction text attached to the claimed command receipt", async () => {
    const c = client();
    const leaseToken = "00000000-0000-4000-8000-000000000012";
    const rawClaim = { jobId: "12", leaseToken, operation: "REFINE" };
    c.rpc = vi.fn(async (name?: string) =>
      name === "claim_cleanup_job"
        ? { data: rawClaim, error: null }
        : { data: "Remove the remaining shadow", error: null },
    );
    const runtime = createCleanupWorkerRuntime(c, {
      CLEANUP_WORKER_ENABLED: "1",
    });

    await expect(runtime.claim("12")).resolves.toMatchObject({
      ...rawClaim,
      correctionText: "Remove the remaining shadow",
    });
    expect(c.rpc).toHaveBeenNthCalledWith(2, "cleanup_job_correction_text", {
      p_job_id: "12",
      p_lease_token: leaseToken,
    });
  });

  it("uses the validated command text already carried by the local request", async () => {
    const c = client();
    const leaseToken = "00000000-0000-4000-8000-000000000012";
    const rawClaim = { jobId: "12", leaseToken, operation: "GENERATE" };
    c.rpc = vi.fn(async (name?: string) =>
      name === "claim_cleanup_job"
        ? { data: rawClaim, error: null }
        : { data: null, error: null },
    );
    const runtime = createCleanupWorkerRuntime(
      c,
      { CLEANUP_WORKER_ENABLED: "1" },
      fetch,
      "request-trace-12",
      "",
    );

    await expect(runtime.claim("12")).resolves.toMatchObject({
      ...rawClaim,
      correctionText: "",
    });
    expect(c.rpc).toHaveBeenCalledTimes(1);
  });

  it("finishes a claimed job as failed when its command text cannot be read", async () => {
    const c = client();
    const leaseToken = "00000000-0000-4000-8000-000000000012";
    c.rpc = vi.fn(async (name?: string) => {
      if (name === "cleanup_job_correction_text")
        throw new Error("CLEANUP_DATABASE_FAILED");
      return {
        data:
          name === "claim_cleanup_job"
            ? { jobId: "12", leaseToken, operation: "GENERATE" }
            : { jobId: "12", status: "FAILED" },
        error: null,
      };
    });
    const runtime = createCleanupWorkerRuntime(c, {
      CLEANUP_WORKER_ENABLED: "1",
    });

    await expect(runtime.claim("12")).rejects.toThrow(
      "CLEANUP_COMMAND_INSTRUCTION_UNAVAILABLE",
    );
    expect(c.rpc).toHaveBeenCalledWith(
      "complete_cleanup_job",
      expect.objectContaining({
        p_job_id: "12",
        p_lease_token: leaseToken,
        p_result: {
          status: "FAILED",
          errorCode: "CLEANUP_COMMAND_INSTRUCTION_UNAVAILABLE",
        },
      }),
    );
  });

  it("logs only a safe database error code when completion is rejected", async () => {
    const c = {
      ...client(),
      rpc: vi.fn(async () => ({
        data: null,
        error: {
          code: "22023",
          message: "CLEANUP_DETECTION_INVALID",
          details: "private data",
        },
      })),
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const runtime = createCleanupWorkerRuntime(
      c,
      { CLEANUP_WORKER_ENABLED: "1" },
      fetch,
      "request-trace-database",
    );

    await expect(
      runtime.complete("30", "lease", { status: "DETECTED" } as never),
    ).rejects.toThrow("CLEANUP_DATABASE_FAILED");
    expect(warn).toHaveBeenCalledWith("cleanup.database.rpc_failed", {
      traceId: "request-trace-database",
      stage: "complete_cleanup_job",
      errorCode: "CLEANUP_DETECTION_INVALID",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private data");
  });

  it("replays the same completion once when the first database response is lost", async () => {
    const c = client();
    c.rpc = vi.fn(async () => ({
      data: {
        jobId: "30",
        status: "DETECTED",
        cleanupVersionId: null,
        replayed: true,
      },
      error: null,
    }));
    c.rpc.mockRejectedValueOnce(new Error("connection lost"));
    const runtime = createCleanupWorkerRuntime(c, {
      CLEANUP_WORKER_ENABLED: "1",
    });
    const result = { status: "DETECTED" } as never;

    await expect(
      runtime.complete("30", "lease", result),
    ).resolves.toMatchObject({
      status: "DETECTED",
      replayed: true,
    });
    expect(c.rpc).toHaveBeenCalledTimes(2);
    expect(c.rpc.mock.calls[0]).toEqual(c.rpc.mock.calls[1]);
  });

  it("commits a full-frame model edit through the direct completion RPC", async () => {
    const c = client();
    c.rpc = vi.fn(async () => ({
      data: {
        jobId: "30",
        status: "SUCCEEDED",
        cleanupVersionId: "21",
        replayed: false,
      },
      error: null,
    }));
    const runtime = createCleanupWorkerRuntime(c, {
      CLEANUP_WORKER_ENABLED: "1",
    });

    await runtime.complete("30", "lease", {
      status: "SUCCEEDED",
      qaReport: { mode: "FULL_FRAME_MODEL_EDIT" },
    } as never);

    expect(c.rpc).toHaveBeenCalledWith(
      "complete_direct_cleanup_job",
      expect.objectContaining({ p_job_id: "30" }),
    );
  });

  it("replaces an unsafe request trace with a generated safe trace", async () => {
    const c = client();
    const runtime = createCleanupWorkerRuntime(
      c,
      {
        CLEANUP_WORKER_ENABLED: "1",
      },
      fetch,
      "private trace\nvalue",
    );

    await runtime.claim("12");

    expect(runtime.traceId).toMatch(/^[a-zA-Z0-9-]{1,80}$/);
    expect(c.rpc).toHaveBeenCalledWith(
      "claim_cleanup_job",
      expect.objectContaining({ p_trace_id: runtime.traceId }),
    );
  });

  it("logs provider stage duration and bounded usage without request content", async () => {
    const c = client();
    c.rpc.mockImplementation(async (name, args) =>
      name === "record_ai_image_request_prompt"
        ? {
            data: (args?.p_request as { requestId: string }).requestId,
            error: null,
          }
        : { data: null, error: null },
    );
    const traceId = "request-trace-detect";
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = new Uint8Array(
      await sharp({
        create: { width: 2, height: 2, channels: 4, background: "white" },
      })
        .png()
        .toBuffer(),
    );
    const runtime = createCleanupWorkerRuntime(
      c,
      { CLEANUP_WORKER_ENABLED: "1", GEMINI_API_KEY: "server-secret" },
      async () =>
        Response.json({
          status: "completed",
          steps: [
            {
              type: "model_output",
              content: [
                { type: "text", text: JSON.stringify({ candidates: [] }) },
              ],
            },
          ],
          usage: {
            total_input_tokens: 4,
            total_output_tokens: 2,
            total_thought_tokens: 1,
            total_tokens: 7,
          },
        }),
      traceId,
    );
    const claim = {
      jobId: "12",
      sessionId: "10",
      organizationId: "7",
      projectId: "41",
      signId: "8",
      operation: "DETECT" as const,
      sessionRevision: 2,
      photoVersionId: "91",
      source: {
        contentHash: "a".repeat(64),
        storageObjectName: `7/project-assets/${"a".repeat(64)}`,
        mimeType: "image/png",
        widthPixels: 2,
        heightPixels: 2,
      },
      baseline: {
        photoVersionId: "91",
        contentHash: "a".repeat(64),
        storageObjectName: `7/project-assets/${"a".repeat(64)}`,
        mimeType: "image/png",
        widthPixels: 2,
        heightPixels: 2,
      },
      removeMask: [],
      keepMask: [],
      inheritedRemoveMask: [],
      inheritedKeepMask: [],
      correctionGoal: null,
      leaseToken: "00000000-0000-4000-8000-000000000012",
      profile: {
        routeKey: "image.cleanup.detect",
        provider: "GOOGLE",
        modelId: "gemini-3.8-flash",
        purpose: "SIGN_COMPONENT_DETECTION",
        status: "APPROVED",
        evaluatedAt: "2026-10-10T00:00:00.000Z",
        unitCostMicros: 10_000,
        promptTemplate: "Private registry prompt must not be logged",
        requestLimits: {
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/interactions",
          max_cost_micros: 10_000,
          max_input_bytes: 12 * 1024 * 1024,
          max_output_bytes: 12 * 1024 * 1024,
          max_pixels: 40_000_000,
          timeout_ms: 1000,
          max_output_tokens: 257,
        },
        outputSchema: { type: "object" },
      },
    };

    await runtime.detect(source, claim);
    expect(c.rpc).toHaveBeenCalledWith(
      "record_ai_image_request_prompt",
      expect.objectContaining({
        p_job_kind: "CLEANUP",
        p_job_id: "12",
        p_lease_token: claim.leaseToken,
        p_stage: "DETECT",
        p_mode: "SOURCE",
        p_request: expect.objectContaining({
          promptText: claim.profile.promptTemplate,
        }),
      }),
    );

    expect(info).toHaveBeenCalledWith(
      "cleanup.provider.completed",
      expect.objectContaining({
        traceId,
        jobId: "12",
        operation: "DETECT",
        stage: "detect",
        elapsedMs: expect.any(Number),
        usage_inputTokens: 4,
        usage_outputTokens: 2,
        usage_thinkingTokens: 1,
        usage_totalTokens: 7,
        usage_requests: 1,
      }),
    );
    expect(warn).not.toHaveBeenCalled();
    expect(JSON.stringify(info.mock.calls)).not.toContain("server-secret");
    expect(JSON.stringify(info.mock.calls)).not.toContain(
      "Private registry prompt",
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain("data:image");
  });
});
