import { beforeEach, expect, it, vi } from "vitest";

vi.mock(
  "../../../../../../src/lib/projects/server-project-dependencies",
  () => ({
    createCleanupSessionServerDependencies: vi.fn(),
  }),
);

import { createCleanupSessionServerDependencies } from "../../../../../../src/lib/projects/server-project-dependencies";
import { GET } from "./route";

beforeEach(() => vi.resetAllMocks());

it("returns a safe JSON error if Cleanup status dependencies fail to initialize", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(createCleanupSessionServerDependencies).mockRejectedValue(
    new Error("private configuration detail"),
  );

  const response = await GET(
    new Request(
      "http://localhost/api/projects/11/mockup/cleanup-session?signId=12&photoVersionId=91",
    ),
    { params: Promise.resolve({ projectId: "11" }) },
  );

  expect(response.status).toBe(500);
  expect(response.headers.get("content-type")).toContain("application/json");
  const body = await response.json();
  expect(body.code).toBe("CLEANUP_SERVER_UNAVAILABLE");
  expect(body.traceId).toEqual(expect.any(String));
  expect(JSON.stringify(body)).not.toContain("private configuration detail");
  expect(error).toHaveBeenCalledWith("cleanup.session.route_unavailable", {
    traceId: body.traceId,
    operation: "GET",
    stage: "server_request",
    errorCode: "CLEANUP_SERVER_UNAVAILABLE",
  });
  expect(JSON.stringify(error.mock.calls)).not.toContain(
    "private configuration detail",
  );
});
