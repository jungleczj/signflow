import { describe, expect, it, vi } from "vitest";
import {
  handleCleanupSessionRead,
  handleCleanupSessionCommand,
  type CleanupSessionHttpDependencies,
} from "./cleanup-session-http";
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
  it("queues generation by persisted automatic detection, never client-drawn polygons", async () => {
    const d = deps();
    const r = await handleCleanupSessionCommand(
      request(
        {
          sessionId: "10",
          expectedRevision: 1,
          photoVersionId: "91",
          detectionJobId: "20",
          candidateId: "sign-1",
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
          detectionJobId: "20",
          candidateId: "sign-1",
        },
      }),
    );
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
  it("denies writes until UI acceptance", async () => {
    const d = deps();
    d.writesApproved = () => false;
    expect((await handleCleanupSessionCommand(request(), "41", d)).status).toBe(
      403,
    );
    expect(d.applyCommand).not.toHaveBeenCalled();
  });
  it("returns queued task but never runs provider in HTTP", async () => {
    const d = deps();
    const r = await handleCleanupSessionCommand(request(), "41", d);
    expect(r.status).toBe(202);
    expect(d.applyCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "41",
        signId: "12",
        operation: "DETECT",
        idempotencyKey: "same-logical-operation",
        commandHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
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
