import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  check: vi.fn(),
}));
vi.mock("../../../../../src/lib/supabase/server-secret", () => ({
  createServerSecretSupabaseClient: () => ({ rpc: mocks.rpc }),
}));
vi.mock("../../../../../src/lib/sign-codes/official-source-check", () => ({
  checkKnownOfficialSources: mocks.check,
}));

import { GET } from "./route";

const request = (authorized = true) =>
  new Request("http://localhost/api/internal/sign-code-discovery/dispatch", {
    headers: authorized ? { authorization: "Bearer test-cron-secret" } : {},
  });

describe("sign code discovery dispatcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    mocks.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "list_ready_sign_code_discovery_jobs"
          ? [{ jobId: "7" }]
          : name === "claim_sign_code_discovery_job"
            ? {
                jobId: "7",
                projectId: "12",
                jurisdictionKey: "US:TX:CITY:FORT_WORTH:GENERAL",
                status: "RUNNING",
                leaseToken: "00000000-0000-4000-8000-000000000001",
              }
            : { status: "SUCCEEDED" },
      error: null,
    }));
    mocks.check.mockResolvedValue({
      outcome: "PENDING_REVIEW",
      sourceUrls: ["https://www.fortworthtexas.gov/signs"],
      sourceSha256: "a".repeat(64),
      checkedAt: "2026-11-27T00:00:00Z",
      nextCheckAt: "2026-11-28T00:00:00Z",
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("rejects a request without the cron secret before DB access", async () => {
    expect((await GET(request(false))).status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("claims, fetches and records only the scoped job", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ checked: 1 });
    expect(mocks.check).toHaveBeenCalledWith("US:TX:CITY:FORT_WORTH:GENERAL");
    expect(mocks.rpc).toHaveBeenCalledWith(
      "complete_sign_code_discovery_job",
      expect.objectContaining({
        p_job_id: "7",
        p_lease_token: "00000000-0000-4000-8000-000000000001",
        p_outcome: "PENDING_REVIEW",
        p_source_sha256: "a".repeat(64),
      }),
    );
  });

  it("records source unavailability instead of publishing a legal value", async () => {
    mocks.check.mockRejectedValue(new Error("network"));
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith(
      "complete_sign_code_discovery_job",
      expect.objectContaining({
        p_outcome: "SOURCE_UNAVAILABLE",
        p_source_sha256: null,
        p_error_code: "OFFICIAL_SOURCE_UNAVAILABLE",
      }),
    );
  });
});
