import { describe, expect, it } from "vitest";

import { verifyG1CloudProjection } from "./g1-cloud-projection";

const sourceKeys = [
  "austin.sign_banner_permits",
  "austin.construction_permits.commercial",
  "austin.certificates_of_occupancy",
  "texas.sales_tax_locations.austin",
] as const;

function opportunities(count = 500) {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index + 1),
    organization_id: "24",
    business_name: `Public business ${index + 1}`,
    stage: index === 0 ? "NEW" : index === 1 ? "REVIEW" : "CONFIRMED",
    version: 1,
  }));
}

function evidence(count = 500) {
  return Array.from({ length: count }, (_, index) => ({
    organization_id: "24",
    opportunity_id: String(index + 1),
    signal_id: String(index + 1001),
    source_key: sourceKeys[index % sourceKeys.length],
    source_provider: "City of Austin",
    source_record_id: `record-${index + 1}`,
    source_url: `https://data.austintexas.gov/resource/test.json?id=${index + 1}`,
    observed_at: "2026-09-08T00:00:00.000Z",
    raw_hash: `sha256:${"a".repeat(64)}`,
    license_decision: "PUBLIC_DOMAIN",
    license_url: "https://www.usa.gov/government-copyright",
  }));
}

function sourceHealth() {
  return sourceKeys.map((source_key) => ({ source_key, status: "HEALTHY" }));
}

describe("verifyG1CloudProjection", () => {
  it("accepts an exact four-source, 500-record tenant projection and lists isolation candidates", () => {
    expect(
      verifyG1CloudProjection({
        organizationId: "24",
        enabledSourceKeys: sourceKeys,
        sourceHealth: sourceHealth(),
        opportunities: opportunities(),
        evidence: evidence(),
      }),
    ).toMatchObject({
      opportunityCount: 500,
      evidenceCount: 500,
      isolationCandidates: [
        {
          id: "1",
          businessName: "Public business 1",
          stage: "NEW",
          version: 1,
        },
        {
          id: "2",
          businessName: "Public business 2",
          stage: "REVIEW",
          version: 1,
        },
      ],
    });
  });

  it("fails closed for a wrong source set, cross-tenant rows, or incomplete provenance", () => {
    const obsoleteSourceKeys = [
      "austin.sign_banner_permits",
      "austin.construction_permits",
      "austin.certificates_of_occupancy",
      "texas.sales_tax_permits.austin",
    ];
    expect(() =>
      verifyG1CloudProjection({
        organizationId: "24",
        enabledSourceKeys: obsoleteSourceKeys,
        sourceHealth: obsoleteSourceKeys.map((source_key) => ({
          source_key,
          status: "HEALTHY",
        })),
        opportunities: opportunities(),
        evidence: evidence().map((row, index) => ({
          ...row,
          source_key: obsoleteSourceKeys[index % obsoleteSourceKeys.length]!,
        })),
      }),
    ).toThrow("G1_REAL_SOURCE_HEALTH_SET_MISMATCH");

    expect(() =>
      verifyG1CloudProjection({
        organizationId: "24",
        enabledSourceKeys: sourceKeys,
        sourceHealth: sourceHealth().slice(0, 3),
        opportunities: opportunities(),
        evidence: evidence(),
      }),
    ).toThrow("G1_REAL_SOURCE_HEALTH_SET_MISMATCH");

    const crossTenant = opportunities();
    crossTenant[0] = { ...crossTenant[0], organization_id: "25" };
    expect(() =>
      verifyG1CloudProjection({
        organizationId: "24",
        enabledSourceKeys: sourceKeys,
        sourceHealth: sourceHealth(),
        opportunities: crossTenant,
        evidence: evidence(),
      }),
    ).toThrow("G1_REAL_OPPORTUNITY_TENANT_MISMATCH");

    const incompleteEvidence = evidence();
    incompleteEvidence[0] = {
      ...incompleteEvidence[0],
      raw_hash: "sha256:not-a-real-content-hash",
    };
    expect(() =>
      verifyG1CloudProjection({
        organizationId: "24",
        enabledSourceKeys: sourceKeys,
        sourceHealth: sourceHealth(),
        opportunities: opportunities(),
        evidence: incompleteEvidence,
      }),
    ).toThrow("G1_REAL_EVIDENCE_PROVENANCE_INVALID");
  });
});
