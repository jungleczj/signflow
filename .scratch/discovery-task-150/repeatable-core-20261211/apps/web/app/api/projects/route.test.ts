import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  dependencies: vi.fn(),
  localCodes: vi.fn(),
}));
vi.mock("../../../src/lib/projects/project-http", () => ({
  handleCreateProject: mocks.create,
  handleProjectList: vi.fn(),
}));
vi.mock("../../../src/lib/projects/server-project-dependencies", () => ({
  createProjectServerDependencies: mocks.dependencies,
}));
vi.mock("./[projectId]/local-sign-codes/route", () => ({
  GET: mocks.localCodes,
}));

import { POST } from "./route";

describe("new project local rule check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.dependencies.mockResolvedValue({});
    mocks.localCodes.mockResolvedValue(
      Response.json({ onlineCheck: "PENDING_REVIEW" }),
    );
  });

  it("queues the scoped source check before returning a successful create", async () => {
    mocks.create.mockResolvedValue(
      Response.json({ projectId: "12" }, { status: 201 }),
    );
    const request = new Request("http://localhost:3001/api/projects", {
      method: "POST",
      headers: { cookie: "session=example" },
    });
    const response = await POST(request);
    expect(response.status).toBe(201);
    expect(mocks.localCodes).toHaveBeenCalledOnce();
    const [checkRequest, context] = mocks.localCodes.mock.calls[0]!;
    expect(new URL(checkRequest.url).pathname).toBe(
      "/api/projects/12/local-sign-codes",
    );
    expect(checkRequest.headers.get("cookie")).toBe("session=example");
    expect(await context.params).toEqual({ projectId: "12" });
  });

  it("does not queue source work when project creation failed", async () => {
    mocks.create.mockResolvedValue(
      Response.json({ code: "ERROR" }, { status: 422 }),
    );
    await POST(
      new Request("http://localhost:3001/api/projects", { method: "POST" }),
    );
    expect(mocks.localCodes).not.toHaveBeenCalled();
  });
});
