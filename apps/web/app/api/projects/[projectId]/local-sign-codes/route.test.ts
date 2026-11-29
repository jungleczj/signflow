import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  archived: vi.fn(),
  after: vi.fn(),
  dependencies: vi.fn(),
  rpc: vi.fn(),
  executeJob: vi.fn(),
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("../../../../../src/lib/projects/server-project-dependencies", () => ({
  createProjectServerDependencies: mocks.dependencies,
}));
vi.mock("../../../../../src/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({ rpc: mocks.rpc }),
}));
vi.mock("../../../../../src/lib/sign-codes/archive-read", () => ({
  ARCHIVE_SCHEMA_UNAVAILABLE: Symbol("unavailable"),
  readArchivedLocalSignCodes: mocks.archived,
}));
vi.mock("../../../../../src/lib/sign-codes/discovery-worker", () => ({
  executeSignCodeDiscoveryJob: mocks.executeJob,
}));

import { GET } from "./route";

const request = (search = "") =>
  new Request(`http://localhost/api/projects/12/local-sign-codes${search}`);
const context = { params: Promise.resolve({ projectId: "12" }) };
const fallback = (availability = "CURATED_REFERENCE_FALLBACK") =>
  Response.json({
    availability,
    discoveryKey: "US:TX:CITY:FORT_WORTH:GENERAL",
    codes: null,
  });

describe("durable project local rule check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.executeJob.mockResolvedValue(true);
    mocks.archived.mockImplementation(async () => fallback());
    mocks.dependencies.mockResolvedValue({
      verifiedActorUserId: async () => "actor",
      findActiveMembership: async () => ({
        actorUserId: "actor",
        organizationId: "25",
      }),
      projectProjectionPort: { loadProject: vi.fn() },
    });
    mocks.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "enqueue_sign_code_discovery_job"
          ? { status: "QUEUED", jobId: "7" }
          : null,
      error: null,
    }));
  });

  it("commits a job before returning the fetch placeholder", async () => {
    const result = await GET(request(), context);
    expect((await result.json()).onlineCheck).toBe("CHECKING");
    expect(mocks.rpc).toHaveBeenCalledWith(
      "enqueue_sign_code_discovery_job",
      expect.objectContaining({
        p_project_id: "12",
        p_jurisdiction_key: "US:TX:CITY:FORT_WORTH:GENERAL",
        p_force: false,
      }),
    );
    expect(mocks.after).toHaveBeenCalledOnce();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.executeJob).toHaveBeenCalledWith("7");
  });

  it("reads a fresh stored outcome without enqueueing", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_sign_code_discovery_state"
          ? { outcome: "PENDING_REVIEW", nextCheckAt: "2099-01-01T00:00:00Z" }
          : null,
      error: null,
    }));
    const result = await GET(request(), context);
    expect((await result.json()).onlineCheck).toBe("PENDING_REVIEW");
    expect(
      mocks.rpc.mock.calls.some(
        ([name]) => name === "enqueue_sign_code_discovery_job",
      ),
    ).toBe(false);
  });

  it("polls a queued job without creating another", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_sign_code_discovery_job"
          ? { status: "RUNNING", jobId: "7" }
          : null,
      error: null,
    }));
    const result = await GET(request("?status=1"), context);
    expect((await result.json()).onlineCheck).toBe("CHECKING");
    expect(
      mocks.rpc.mock.calls.some(
        ([name]) => name === "enqueue_sign_code_discovery_job",
      ),
    ).toBe(false);
  });

  it("reports a failed job without starting unlimited automatic retries", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_sign_code_discovery_job"
          ? { status: "FAILED", jobId: "7", errorCode: "SIGN_CODE_CHECK_EXPIRED" }
          : null,
      error: null,
    }));
    const result = await GET(request(), context);
    expect((await result.json()).onlineCheck).toBe("CHECK_UNAVAILABLE");
    expect(
      mocks.rpc.mock.calls.some(
        ([name]) => name === "enqueue_sign_code_discovery_job",
      ),
    ).toBe(false);
  });

  it("returns a clear error when enqueue fails", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: null,
      error:
        name === "enqueue_sign_code_discovery_job"
          ? { code: "PGRST202" }
          : null,
    }));
    const result = await GET(request(), context);
    expect(result.status).toBe(503);
  });

  it("keeps the stored reference visible before the queue migration deploys", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: null,
      error:
        name === "read_sign_code_discovery_job"
          ? { code: "PGRST202" }
          : null,
    }));
    const result = await GET(request(), context);
    expect(result.status).toBe(200);
    expect((await result.json()).onlineCheck).toBe("CHECK_UNAVAILABLE");
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("reads a published city snapshot directly", async () => {
    mocks.archived.mockImplementation(async () => fallback("PUBLISHED"));
    const result = await GET(request(), context);
    expect((await result.json()).availability).toBe("PUBLISHED");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
