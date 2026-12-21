import { describe, expect, it } from "vitest";
import type { OpportunityQueryPort } from "./query-service";
import type {
  OpportunityApiRow,
  OpportunityEvidenceApiRow,
} from "./read-model";
import { loadDiscoveryWorkspace } from "./discovery-service";
const membership = {
  organization_id: 7,
  organization_name: "Example Signs",
  organization_slug: "example",
  user_id: "actor",
  role: "owner",
  status: "active" as const,
};
function row(id = 41): OpportunityApiRow {
  return {
    id,
    organization_id: 7,
    business_name: "Sign opportunity at 100 Example St",
    stage: "NEW",
    assignee_user_id: null,
    next_action: null,
    next_action_due_at: null,
    merged_into_opportunity_id: null,
    version: 1,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-12-03T00:00:00Z",
    total_score: 51,
    score_bucket: "NURTURE",
    score_policy_version: "phase1-v1",
    score_calculated_at: null,
    score_breakdown: null,
    primary_signal_type: "SIGN_PERMIT",
    address_line_1: "100 Example St",
    city: "Austin",
    state: "TX",
    postal_code: "78701",
    latitude: 30.27,
    longitude: -97.74,
    evidence_count: 1,
    source_count: 1,
  };
}
function evidence(
  id = 41,
  date = "2026-12-02T00:00:00Z",
): OpportunityEvidenceApiRow {
  return {
    organization_id: 7,
    opportunity_id: id,
    signal_id: id + 100,
    signal_type: "SIGN_PERMIT",
    business_name: null,
    source_key: "austin.sign_banner_permits",
    source_provider: "City of Austin",
    source_record_id: String(id),
    source_url: "https://data.austintexas.gov/resource/8wgz-z8nv.json",
    observed_at: "2026-12-03T00:00:00Z",
    effective_at: date,
    raw_hash: `sha256:${"a".repeat(64)}`,
    license_decision: "PUBLIC_DOMAIN",
    license_url: null,
    address_line_1: "100 Example St",
    city: "Austin",
    state: "TX",
    postal_code: "78701",
    latitude: 30.27,
    longitude: -97.74,
    evidence: {
      inDate: date,
      status: "Pending",
      zip: "78701",
      addressLine1: "100 Example St",
      city: "Austin",
      state: "TX",
      description: "Example Store",
      latitude: 30.27,
      longitude: -97.74,
    },
    linked_at: "2026-12-03T00:00:00Z",
  };
}
function port(
  rows: OpportunityApiRow[],
  records: OpportunityEvidenceApiRow[],
): OpportunityQueryPort {
  return {
    loadWorkspace: async () => ({
      organization: membership,
      opportunities: rows,
      evidence: [],
      sourceHealth: [],
      nextCursor: null,
    }),
    findActiveMembership: async () => membership,
    listOpportunities: async () => rows,
    listEvidence: async () => records,
    listSourceHealth: async () => [],
    loadDiscoveryEvidence: async () => records,
  };
}
const now = () => new Date("2026-12-03T12:00:00Z");
describe("current member discovery", () => {
  it("does not resurrect an older pending version when a later record version is final", async () => {
    const old = evidence(41),
      newer = {
        ...evidence(42),
        source_record_id: old.source_record_id,
        observed_at: "2026-12-03T11:00:00Z",
        raw_hash: `sha256:${"b".repeat(64)}`,
        evidence: { ...evidence(42).evidence, status: "Final" },
      };
    expect(
      (
        await loadDiscoveryWorkspace(
          port([row(41), row(42)], [old, newer]),
          "actor",
          now,
        )
      ).workspace.opportunities,
    ).toEqual([]);
  });
  it("excludes an old event even if the opportunity and fetch timestamps are recent", async () => {
    const r = await loadDiscoveryWorkspace(
      port([row()], [evidence(41, "2026-09-21T00:00:00Z")]),
      "actor",
      now,
    );
    expect(r.workspace.opportunities).toEqual([]);
  });
  it("requalifies and recalculates while retaining the real tenant id, review state and source ids", async () => {
    const r = await loadDiscoveryWorkspace(
      port([{ ...row(), stage: "REVIEW", version: 4 }], [evidence()]),
      "actor",
      now,
    );
    expect(r.workspace.opportunities[0]).toMatchObject({
      id: "41",
      organizationId: "7",
      stage: "REVIEW",
      version: 4,
      scorePolicyVersion: "phase1-v3",
      signalDate: "2026-12-02T00:00:00.000Z",
    });
    expect(r.workspace.opportunities[0]?.score).not.toBe(51);
    expect(r.workspace.opportunities[0]?.evidence[0]?.signalId).toBe("141");
  });
  it("rejects completed sign work and maintenance noise", async () => {
    const sign = evidence();
    const r = await loadDiscoveryWorkspace(
      port(
        [row()],
        [{ ...sign, evidence: { ...sign.evidence, status: "Final" } }],
      ),
      "actor",
      now,
    );
    expect(r.workspace.opportunities).toHaveLength(0);
  });
  it("never treats a recent CO as a fresh primary demand or restores rejected opportunities", async () => {
    const e = evidence();
    const r = await loadDiscoveryWorkspace(
      port([{ ...row(), stage: "REJECTED" }], [e]),
      "actor",
      now,
    );
    expect(r.workspace.opportunities).toHaveLength(0);
    const co = {
      ...e,
      source_key: "austin.certificates_of_occupancy",
      signal_type: "CERTIFICATE_OF_OCCUPANCY",
      evidence: { ...e.evidence, issueDate: e.effective_at },
    };
    expect(
      (await loadDiscoveryWorkspace(port([row()], [co]), "actor", now))
        .workspace.opportunities,
    ).toHaveLength(0);
  });
  it("fails closed for missing evidence, foreign evidence and unverified membership", async () => {
    await expect(
      loadDiscoveryWorkspace(port([row()], []), "actor", now),
    ).rejects.toThrow("DISCOVERY_EVIDENCE_INCOMPLETE");
    await expect(
      loadDiscoveryWorkspace(
        port([row()], [{ ...evidence(), organization_id: 8 }]),
        "actor",
        now,
      ),
    ).rejects.toThrow();
    await expect(
      loadDiscoveryWorkspace(port([row()], [evidence()]), "other", now),
    ).rejects.toThrow();
  });
  it("does not collapse independent tenants sharing an address or overwrite durable facts", async () => {
    const rows = [row(), row(42)];
    const p = port(rows, [
      evidence(),
      {
        ...evidence(42),
        evidence: { ...evidence(42).evidence, description: "Another Store" },
      },
    ]);
    const r = await loadDiscoveryWorkspace(p, "actor", now);
    expect(r.workspace.opportunities.map((x) => x.id)).toEqual(["41", "42"]);
    expect(rows[0]?.total_score).toBe(51);
  });
});
