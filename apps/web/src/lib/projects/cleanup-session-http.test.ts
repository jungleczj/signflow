import { afterEach, describe, expect, it, vi } from "vitest";
import {
  handleCleanupSessionRead,
  handleCleanupSessionCommand,
  type CleanupSessionHttpDependencies,
} from "./cleanup-session-http";
afterEach(() => vi.restoreAllMocks());

const workspace = {
  projectId: "41",
  organizationId: "7",
  signId: "12",
  photoVersionId: "91",
  sourceCurrent: true,
  session: null,
  jobs: [],
  candidates: [],
  versions: [],
  capabilities: {
    detect: { available: true },
    generate: { available: true },
    refine: { available: true },
  },
};
function deps(): CleanupSessionHttpDependencies {
  return {
    verifiedActorUserId: async () => "actor",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "actor",
      role: "member",
    }),
    loadWorkspace: vi.fn(async () => workspace),
    applyCommand: vi.fn(async () => ({
      sessionId: "10",
      revision: 1,
      jobId: "20",
      status: "QUEUED",
      activeCleanupVersionId: null,
      replayed: false,
    })),
    capability: () => ({ available: true, code: "AVAILABLE" }),
    writesApproved: () => true,
    traceId: () => "test-trace",
  };
}
function request(
  payload: object = {
    sessionId: null,
    expectedRevision: 0,
    photoVersionId: "91",
  },
  operation = "DETECT",
) {
  return new Request(
    "http://localhost/api/projects/41/mockup/cleanup-session",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "same-logical-operation",
      },
      body: JSON.stringify({ signId: "12", operation, payload }),
    },
  );
}
describe("cleanup session HTTP", () => {
  it("passes the verified membership to evaluator UI acceptance rather than trusting request identity", async () => {
    const d = deps();
    d.writesApproved = vi.fn(
      (context) =>
        context?.actorUserId === "actor" && context.organizationId === "7",
    );
    const r = await handleCleanupSessionCommand(request(), "41", d);
    expect(r.status).toBe(202);
    expect(d.writesApproved).toHaveBeenCalledWith({
      actorUserId: "actor",
      organizationId: "7",
      role: "member",
    });
  });
  it("queues direct generation without detection candidates or client-drawn polygons", async () => {
    const d = deps();
    const scheduleJob = vi.fn();
    d.scheduleJob = scheduleJob;
    const r = await handleCleanupSessionCommand(
      request(
        {
          sessionId: "10",
          expectedRevision: 1,
          photoVersionId: "91",
          correctionText: "Remove the remaining shadow",
        },
        "GENERATE",
      ),
      "41",
      d,
    );
    expect(r.status).toBe(202);
    expect(d.applyCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: {
          sessionId: "10",
          expectedRevision: 1,
          photoVersionId: "91",
          correctionText: "Remove the remaining shadow",
        },
      }),
    );
    expect(scheduleJob).toHaveBeenCalledWith(
      "20",
      "test-trace",
      "Remove the remaining shadow",
    );
  });
  it("upgrades a cached client's legacy DETECT command to direct generation", async () => {
    const d = deps();
    const scheduleJob = vi.fn();
    d.scheduleJob = scheduleJob;
    d.capability = vi.fn(() => ({ available: true, code: "AVAILABLE" }));

    const response = await handleCleanupSessionCommand(request(), "41", d);

    expect(response.status).toBe(202);
    expect(d.capability).toHaveBeenCalledWith("GENERATE");
    expect(d.applyCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "GENERATE",
        payload: {
          sessionId: null,
          expectedRevision: 0,
          photoVersionId: "91",
        },
      }),
    );
    expect(scheduleJob).toHaveBeenCalledWith("20", "test-trace", null);
  });
  it("rejects unauthenticated requests without loading data", async () => {
    const d = deps();
    d.verifiedActorUserId = async () => null;
    expect((await handleCleanupSessionCommand(request(), "41", d)).status).toBe(
      401,
    );
    expect(d.applyCommand).not.toHaveBeenCalled();
  });
  it("rejects cross tenant read", async () => {
    const d = deps();
    d.loadWorkspace = async () => ({ ...workspace, organizationId: "8" });
    expect(
      (
        await handleCleanupSessionRead(
          new Request("http://localhost?signId=12&photoVersionId=91"),
          "41",
          d,
        )
      ).status,
    ).toBe(403);
  });
  it("exposes a configured model without starting provider work on read", async () => {
    const d = deps();
    d.loadWorkspace = async () => ({
      ...workspace,
      capabilities: {
        detect: {
          available: true,
          reason: null,
        },
        generate: {
          available: true,
          reason: null,
        },
        refine: {
          available: true,
          reason: null,
        },
      },
    });
    const response = await handleCleanupSessionRead(
      new Request("http://localhost?signId=12&photoVersionId=91"),
      "41",
      d,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.workspace).toMatchObject({
      capability: { available: true },
      operationCapabilities: {
        detect: { available: true },
        refine: { available: true },
      },
      writesApproved: true,
    });
    expect(d.applyCommand).not.toHaveBeenCalled();
    expect(d.executeJob).toBeUndefined();
  });
  it("only starts the configured Gemini job after an explicit command", async () => {
    const d = deps();
    d.loadWorkspace = async () => ({
      ...workspace,
      capabilities: {
        detect: {
          available: true,
          reason: null,
        },
        generate: {
          available: true,
          reason: null,
        },
        refine: {
          available: true,
          reason: null,
        },
      },
    });
    d.executeJob = vi.fn(async () => ({ status: "DETECTED" }));

    const response = await handleCleanupSessionCommand(request(), "41", d);

    expect(response.status).toBe(201);
    expect(d.applyCommand).toHaveBeenCalledOnce();
    expect(d.executeJob).toHaveBeenCalledWith("20", "test-trace", null);
  });
  it("returns immediately when job execution is scheduled after the response", async () => {
    const d = deps();
    d.loadWorkspace = async () => ({
      ...workspace,
      capabilities: {
        detect: { available: true, reason: null },
        generate: { available: true, reason: null },
        refine: { available: true, reason: null },
      },
    });
    const scheduleJob = vi.fn();
    d.scheduleJob = scheduleJob;
    d.executeJob = vi.fn(async () => ({ status: "DETECTED" }));

    const response = await handleCleanupSessionCommand(request(), "41", d);

    expect(response.status).toBe(202);
    expect(scheduleJob).toHaveBeenCalledWith("20", "test-trace", null);
    expect(d.executeJob).not.toHaveBeenCalled();
  });
  it("does not expose a Cleanup action when server credentials or worker are missing", async () => {
    const makePending = () => ({
      ...workspace,
      capabilities: {
        detect: {
          available: false,
          reason: "CLEANUP_MODEL_NOT_APPROVED",
        },
        generate: {
          available: false,
          reason: "CLEANUP_MODEL_NOT_APPROVED",
        },
        refine: {
          available: false,
          reason: "CLEANUP_MODEL_NOT_APPROVED",
        },
      },
    });
    const request = new Request("http://localhost?signId=12&photoVersionId=91");

    const noServerCapability = deps();
    noServerCapability.loadWorkspace = async () => makePending();
    noServerCapability.capability = () => ({
      available: false,
      code: "CLEANUP_WORKER_UNAVAILABLE",
    });
    const unavailable = await handleCleanupSessionRead(
      request.clone(),
      "41",
      noServerCapability,
    );
    const unavailableBody = await unavailable.json();
    expect(unavailableBody.workspace.operationCapabilities.detect).toEqual({
      available: false,
      code: "CLEANUP_WORKER_UNAVAILABLE",
    });

    const available = deps();
    available.loadWorkspace = async () => makePending();
    const directEnabled = await handleCleanupSessionRead(
      request.clone(),
      "41",
      available,
    );
    const directEnabledBody = await directEnabled.json();
    expect(directEnabledBody.workspace.capability.available).toBe(true);
    expect(
      directEnabledBody.workspace.operationCapabilities.refine.available,
    ).toBe(true);
    expect(
      directEnabledBody.workspace.operationCapabilities.detect.available,
    ).toBe(false);

    available.loadWorkspace = async () => ({
      ...makePending(),
      capabilities: {
        detect: { available: true, reason: null },
        generate: { available: true, reason: null },
        refine: { available: true, reason: null },
      },
    });
    const enabled = await handleCleanupSessionRead(request, "41", available);
    const enabledBody = await enabled.json();
    expect(enabledBody.workspace.operationCapabilities.detect.available).toBe(
      true,
    );
  });
  it("denies writes until UI acceptance", async () => {
    const d = deps();
    d.writesApproved = () => false;
    expect((await handleCleanupSessionCommand(request(), "41", d)).status).toBe(
      403,
    );
    expect(d.applyCommand).not.toHaveBeenCalled();
  });
  it("runs the claimed task inline when the server provides an executor", async () => {
    const d = deps();
    d.executeJob = vi.fn(async () => ({ status: "DETECTED" }));
    const r = await handleCleanupSessionCommand(request(), "41", d);
    expect(r.status).toBe(201);
    expect(d.executeJob).toHaveBeenCalledWith("20", "test-trace", null);
    expect(d.applyCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "41",
        signId: "12",
        operation: "GENERATE",
        idempotencyKey: "same-logical-operation",
        commandHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
  });
  it("keeps a queued receipt readable when inline execution needs recovery", async () => {
    const d = deps();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.executeJob = vi.fn(async () => {
      throw new Error("database response details must not escape");
    });

    const response = await handleCleanupSessionCommand(request(), "41", d);
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body).toMatchObject({
      result: {
        sessionId: "10",
        revision: 1,
        jobId: "20",
        status: "QUEUED",
        replayed: false,
      },
      traceId: "test-trace",
    });
    expect(JSON.stringify(body)).not.toContain(
      "database response details must not escape",
    );
    expect(warning).toHaveBeenCalledWith("cleanup.session.execution_deferred", {
      traceId: "test-trace",
      jobId: "20",
      operation: "GENERATE",
      errorCode: "CLEANUP_EXECUTION_DEFERRED",
    });
    expect(d.executeJob).toHaveBeenCalledWith("20", "test-trace", null);
  });
  it("returns a specific 403 without scheduling a denied Cleanup write", async () => {
    const d = deps();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.applyCommand = vi.fn(async () => {
      throw new Error("PROJECT_ACCESS_DENIED");
    });
    d.scheduleJob = vi.fn();
    const response = await handleCleanupSessionCommand(request(undefined, "GENERATE"), "41", d);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: "CLEANUP_WRITE_DENIED",
      traceId: "test-trace",
    });
    expect(d.scheduleJob).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith("cleanup.session.command_failed", {
      traceId: "test-trace",
      operation: "GENERATE",
      errorCode: "CLEANUP_WRITE_DENIED",
    });
  });
  it("logs unexpected command failures with only safe correlation fields", async () => {
    const d = deps();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    d.applyCommand = vi.fn(async () => {
      throw new Error("private database response and user data");
    });

    const response = await handleCleanupSessionCommand(request(), "41", d);

    expect(response.status).toBe(409);
    expect(warning).toHaveBeenCalledWith("cleanup.session.command_failed", {
      traceId: "test-trace",
      errorCode: "CLEANUP_COMMAND_CONFLICT",
      operation: "GENERATE",
    });
    expect(JSON.stringify(warning.mock.calls)).not.toContain(
      "private database",
    );
  });
  it("blocks stale sources before queuing", async () => {
    const d = deps();
    d.loadWorkspace = async () => ({ ...workspace, sourceCurrent: false });
    expect((await handleCleanupSessionCommand(request(), "41", d)).status).toBe(
      409,
    );
    expect(d.applyCommand).not.toHaveBeenCalled();
  });
  it("allows restore without a model credential", async () => {
    const d = deps();
    d.capability = () => ({ available: false, code: "AI_CREDENTIAL_MISSING" });
    d.applyCommand = vi.fn(async () => ({
      sessionId: "10",
      revision: 2,
      jobId: null,
      status: "RESTORED",
      activeCleanupVersionId: null,
      replayed: false,
    }));
    expect(
      (
        await handleCleanupSessionCommand(
          request(
            { sessionId: "10", expectedRevision: 1, photoVersionId: "91" },
            "RESTORE",
          ),
          "41",
          d,
        )
      ).status,
    ).toBe(201);
  });
  it("rejects oversized notes and missing idempotency", async () => {
    const d = deps();
    expect(
      (
        await handleCleanupSessionCommand(
          request({
            sessionId: null,
            expectedRevision: 0,
            photoVersionId: "91",
            correctionText: "a".repeat(501),
          }),
          "41",
          d,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleCleanupSessionCommand(
          new Request("http://localhost", { method: "POST" }),
          "41",
          d,
        )
      ).status,
    ).toBe(400);
  });
});
