import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  checkSources: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../supabase/server-secret", () => ({
  createServerSecretSupabaseClient: () => ({ rpc: mocks.rpc }),
}));
vi.mock("./official-source-check", () => ({
  checkKnownOfficialSources: mocks.checkSources,
}));

import { executeSignCodeDiscoveryJob } from "./discovery-worker";

const claim = {
  jobId: "12",
  jurisdictionKey: "US:TX:CITY:FORT_WORTH:GENERAL",
  status: "RUNNING",
  leaseToken: "00000000-0000-4000-8000-000000000001",
};
const candidate = {
  status: "UNREVIEWED",
  jurisdictionKey: claim.jurisdictionKey,
  sourceSha256: "a".repeat(64),
  fields: {},
};

describe("sign code discovery worker completion", () => {
  beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.checkSources.mockReset();
    mocks.rpc.mockImplementation(async (name: string) =>
      name === "claim_sign_code_discovery_job"
        ? { data: claim, error: null }
        : { data: { status: "SUCCEEDED" }, error: null },
    );
  });

  it("persists an extracted candidate through the atomic completion RPC", async () => {
    mocks.checkSources.mockResolvedValue({
      outcome: "PENDING_REVIEW",
      sourceUrls: ["https://official.example/sign"],
      sourceSha256: candidate.sourceSha256,
      candidatePayload: candidate,
      checkedAt: "2026-11-27T00:00:00Z",
      nextCheckAt: "2026-11-28T00:00:00Z",
    });
    expect(await executeSignCodeDiscoveryJob("12")).toBe(true);
    expect(mocks.rpc).toHaveBeenNthCalledWith(
      2,
      "complete_sign_code_discovery_with_candidate",
      expect.objectContaining({ p_candidate_payload: candidate }),
    );
  });

  it("keeps the deployed completion path for an unavailable official source", async () => {
    mocks.checkSources.mockResolvedValue({
      outcome: "SOURCE_UNAVAILABLE",
      sourceUrls: [],
      sourceSha256: null,
      candidatePayload: null,
      checkedAt: "2026-11-27T00:00:00Z",
      nextCheckAt: "2026-11-28T00:00:00Z",
    });
    expect(await executeSignCodeDiscoveryJob("12")).toBe(true);
    expect(mocks.rpc).toHaveBeenNthCalledWith(
      2,
      "complete_sign_code_discovery_job",
      expect.objectContaining({ p_error_code: "OFFICIAL_SOURCE_UNAVAILABLE" }),
    );
  });
});
