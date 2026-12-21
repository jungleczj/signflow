import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  dependencies: vi.fn(),
  review: vi.fn(),
}));
vi.mock("../../../../../src/lib/projects/mockup-generation-server", () => ({
  createMockupGenerationWorkerDependencies: mocks.dependencies,
}));
vi.mock("../../../../../src/lib/projects/mockup-generation-worker", () => ({
  reviewExistingMockupJob: mocks.review,
}));

import { POST } from "./route";

const secret = "a".repeat(32);
function request(jobId: unknown, authorized = true): Request {
  return new Request("http://localhost/api/internal/mockup-generation/review", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(authorized ? { authorization: `Bearer ${secret}` } : {}),
    },
    body: JSON.stringify({ jobId }),
  });
}

describe("frozen mockup candidate review recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", secret);
    mocks.dependencies.mockReturnValue({
      apiKey: "test-key",
      loadBlob: vi.fn(),
      claimExistingReview: vi.fn(),
      beginExistingReview: vi.fn(),
      completeExistingReview: vi.fn(),
    });
    mocks.review.mockResolvedValue("SUCCEEDED");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects unauthenticated recovery before loading assets", async () => {
    expect((await POST(request("79", false))).status).toBe(401);
    expect(mocks.dependencies).not.toHaveBeenCalled();
  });

  it("rejects an invalid job id before loading assets", async () => {
    expect((await POST(request("79 OR 1=1"))).status).toBe(400);
    expect(mocks.dependencies).not.toHaveBeenCalled();
  });

  it("reviews only the requested frozen job and returns its terminal status", async () => {
    const response = await POST(request("79"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ jobId: "79", status: "SUCCEEDED" });
    expect(mocks.review).toHaveBeenCalledWith(
      "79",
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      expect.objectContaining({ apiKey: "test-key" }),
    );
  });
});
