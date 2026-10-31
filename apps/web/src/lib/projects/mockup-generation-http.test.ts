import { describe, expect, it, vi } from "vitest";
import {
  handleMockupGenerationRead,
  handleMockupGenerationStart,
  type MockupGenerationHttpDependencies,
} from "./mockup-generation-http";

const body = {
  signId: "39",
  photoVersionId: "19",
  cleanupVersionId: "22",
  artworkVersionId: "43",
  spec: {
    signType: "Channel Letters",
    fabrication: "Channel Letters",
    material: "Acrylic",
    mounting: "Flush Mount",
    lighting: "Front-lit",
    face: { enabled: true, color: { source: "CUSTOM", srgb: "#442288" } },
    return: { enabled: true, color: { source: "CUSTOM", srgb: "#111111" } },
    led: { enabled: true, color: { source: "CUSTOM", srgb: "#8855DD" } },
    backer: { enabled: false },
  },
  placement: {
    centerX: 0.5,
    centerY: 0.35,
    widthRatio: 0.3,
    rotationDegrees: 0,
  },
  nightView: true,
};

function deps(): MockupGenerationHttpDependencies {
  return {
    verifiedActorUserId: async () => "user-1",
    startJob: vi.fn(async () => ({
      id: "9",
      status: "QUEUED",
      replayed: false,
    })),
    readJob: vi.fn(async () => ({
      id: "9",
      cleanupVersionId: "22",
      status: "SUCCEEDED" as const,
      dayUrl: "https://example.test/day",
      nightUrl: "https://example.test/night",
      errorCode: null,
    })),
    scheduleJob: vi.fn(),
    traceId: () => "test-trace",
  };
}

function request(value: unknown = body) {
  return new Request(
    "https://signflow.test/api/projects/11/mockup/generation",
    {
      method: "POST",
      headers: { "idempotency-key": "create-mockup-1" },
      body: JSON.stringify(value),
    },
  );
}

describe("mockup generation HTTP", () => {
  it("freezes selected spec and queues one background job", async () => {
    const d = deps();
    const r = await handleMockupGenerationStart(request(), "11", d);
    expect(r.status).toBe(202);
    expect(await r.json()).toEqual({
      jobId: "9",
      status: "QUEUED",
      traceId: "test-trace",
    });
    expect(d.startJob).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "user-1",
        projectId: "11",
        command: body,
        dayPrompt: expect.stringContaining("#442288"),
        nightPrompt: expect.stringContaining("#8855DD"),
        commandHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    );
    expect(d.scheduleJob).toHaveBeenCalledOnce();
  });

  it("does not schedule a paid call on idempotent replay", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => ({
      id: "9",
      status: "RUNNING",
      replayed: true,
    }));
    expect((await handleMockupGenerationStart(request(), "11", d)).status).toBe(
      202,
    );
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("rejects missing auth and malformed spec before persistence", async () => {
    const d = deps();
    d.verifiedActorUserId = async () => null;
    expect((await handleMockupGenerationStart(request(), "11", d)).status).toBe(
      401,
    );
    expect(d.startJob).not.toHaveBeenCalled();
    const e = deps();
    expect(
      (
        await handleMockupGenerationStart(
          request({ ...body, placement: { ...body.placement, widthRatio: 2 } }),
          "11",
          e,
        )
      ).status,
    ).toBe(400);
    expect(e.startJob).not.toHaveBeenCalled();
  });

  it("scopes read to verified actor and project", async () => {
    const d = deps();
    const r = await handleMockupGenerationRead(
      new Request(
        "https://signflow.test/api/projects/11/mockup/generation?jobId=9",
      ),
      "11",
      d,
    );
    expect(r.status).toBe(200);
    expect(d.readJob).toHaveBeenCalledWith({
      traceId: "test-trace",
      actorUserId: "user-1",
      projectId: "11",
      jobId: "9",
      signId: null,
      photoVersionId: null,
    });
  });

  it("returns null current version without treating a new photo as an error", async () => {
    const d = deps();
    d.readJob = vi.fn(async () => null);
    const r = await handleMockupGenerationRead(
      new Request(
        "https://signflow.test/api/projects/11/mockup/generation?signId=39&photoVersionId=19",
      ),
      "11",
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ job: null, traceId: "test-trace" });
    expect(d.readJob).toHaveBeenCalledWith({
      traceId: "test-trace",
      actorUserId: "user-1",
      projectId: "11",
      jobId: null,
      signId: "39",
      photoVersionId: "19",
    });
  });

  it("reports an undeployed database RPC without leaking the database response", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => {
      throw new Error("MOCKUP_SCHEMA_NOT_DEPLOYED");
    });
    const started = await handleMockupGenerationStart(request(), "11", d);
    expect(started.status).toBe(503);
    expect(await started.json()).toEqual({
      code: "MOCKUP_SCHEMA_NOT_DEPLOYED",
      traceId: "test-trace",
    });
    expect(d.scheduleJob).not.toHaveBeenCalled();

    d.readJob = vi.fn(async () => {
      throw new Error("MOCKUP_SCHEMA_NOT_DEPLOYED");
    });
    const read = await handleMockupGenerationRead(
      new Request(
        "https://signflow.test/api/projects/11/mockup/generation?jobId=9",
      ),
      "11",
      d,
    );
    expect(read.status).toBe(503);
    expect(await read.json()).toEqual({
      code: "MOCKUP_SCHEMA_NOT_DEPLOYED",
      traceId: "test-trace",
    });
  });

  it.each([
    ["MOCKUP_MODEL_NOT_APPROVED", 503],
    ["MOCKUP_JOB_ALREADY_RUNNING", 409],
    ["MOCKUP_PREVIOUS_RESULT_UNCONFIRMED", 409],
  ])("returns the safe start failure %s", async (code, status) => {
    const d = deps();
    d.startJob = vi.fn(async () => {
      throw new Error(code);
    });
    const started = await handleMockupGenerationStart(request(), "11", d);
    expect(started.status).toBe(status);
    expect(await started.json()).toEqual({ code, traceId: "test-trace" });
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("logs the failed start stage without actor, prompt, artwork or raw error", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const d = deps();
      d.startJob = vi.fn(async () => {
        throw new Error("MOCKUP_MODEL_NOT_APPROVED");
      });
      await handleMockupGenerationStart(request(), "11", d);
      expect(warning).toHaveBeenCalledWith("mockup.generation.stage", {
        traceId: "test-trace",
        jobId: null,
        stage: "start_rpc",
        status: "failed",
        durationMs: expect.any(Number),
        code: "MOCKUP_MODEL_NOT_APPROVED",
      });
      const logged = JSON.stringify(warning.mock.calls);
      expect(logged).not.toContain("user-1");
      expect(logged).not.toContain("#442288");
      expect(logged).not.toContain("ARTWORK");
    } finally {
      warning.mockRestore();
    }
  });
});
