import { describe, expect, it } from "vitest";

import {
  assembleOpportunityWorkspace,
  evidenceDataPageUrl,
  type OpportunityEvidenceApiRow,
} from "./read-model";

describe("assembleOpportunityWorkspace", () => {
  it("keeps each opportunity's own score breakdown and immutable evidence", () => {
    const result = assembleOpportunityWorkspace({
      organization: {
        organization_id: 7,
        organization_name: "Northstar Signs",
        organization_slug: "northstar-signs",
        user_id: "user-a",
        role: "owner",
        status: "active",
      },
      opportunities: [
        {
          id: 41,
          organization_id: 7,
          business_name: "Ritual Coffee",
          stage: "REVIEW",
          assignee_user_id: null,
          next_action: "Verify storefront",
          next_action_due_at: "2026-09-05T16:00:00Z",
          merged_into_opportunity_id: null,
          version: 3,
          created_at: "2026-09-01T08:00:00Z",
          updated_at: "2026-09-04T08:00:00Z",
          total_score: 76,
          score_bucket: "HOT",
          score_policy_version: "phase1-v1",
          score_calculated_at: "2026-09-04T08:00:00Z",
          score_breakdown: {
            intent: 25,
            timing: 20,
            fit: 15,
            reachability: 6,
            corroboration: 10,
            penalty: 0,
          },
          primary_signal_type: "TENANT_IMPROVEMENT",
          address_line_1: "1700 S Lamar Blvd",
          city: "Austin",
          state: "TX",
          postal_code: "78704",
          latitude: 30.252,
          longitude: -97.77,
          evidence_count: 1,
          source_count: 1,
        },
      ],
      evidence: [
        {
          organization_id: 7,
          opportunity_id: 41,
          signal_id: 91,
          signal_type: "TENANT_IMPROVEMENT",
          business_name: "Ritual Coffee",
          source_key: "austin.construction_permits.commercial",
          source_provider: "City of Austin",
          source_record_id: "13730818",
          source_url: "https://data.austintexas.gov/d/3syk-w9eu/13730818",
          observed_at: "2026-09-02T13:16:00Z",
          effective_at: null,
          raw_hash: "sha256:91e976ad",
          license_decision: "PUBLIC_DOMAIN",
          license_url: "https://data.austintexas.gov/terms",
          address_line_1: "1700 S Lamar Blvd",
          city: "Austin",
          state: "TX",
          postal_code: "78704",
          latitude: 30.252,
          longitude: -97.77,
          evidence: {
            permitType: "Tenant improvement",
            permitNumber: "2026-108035 BP",
            issueDate: "2026-08-28",
          },
          linked_at: "2026-09-02T13:18:00Z",
        },
      ],
      sourceHealth: [],
    });

    expect(result.opportunities[0]).toMatchObject({
      id: "41",
      signalDate: "2026-08-28T00:00:00.000Z",
      score: 76,
      bucket: "HOT",
      scorePolicyVersion: "phase1-v1",
      scoreBreakdown: {
        intent: 25,
        timing: 20,
        fit: 15,
        reachability: 6,
        corroboration: 10,
        penalty: 0,
      },
      version: 3,
      sourceCount: 1,
    });
    expect(result.opportunities[0]?.evidence).toEqual([
      expect.objectContaining({
        recordId: "13730818",
        url: "https://data.austintexas.gov/Building-and-Development/Issued-Construction-Permits/3syk-w9eu/data_preview?q=13730818",
        apiUrl: "https://data.austintexas.gov/d/3syk-w9eu/13730818",
        rawHash: "sha256:91e976ad",
        source: "City of Austin",
        publishedAt: "2026-08-28",
        applicationDecision: "Issued",
        recordStatus: "Issued",
        permitNumber: "2026-108035 BP",
      }),
    ]);
  });

  it.each([
    [
      "austin.sign_banner_permits",
      "13710051",
      "https://data.austintexas.gov/City-Infrastructure/Issued-Sign-Banner-Permits/8wgz-z8nv/data_preview?q=13710051",
    ],
    [
      "austin.construction_permits.commercial",
      "13730818",
      "https://data.austintexas.gov/Building-and-Development/Issued-Construction-Permits/3syk-w9eu/data_preview?q=13730818",
    ],
    [
      "austin.certificates_of_occupancy",
      "2026-001234",
      "https://data.austintexas.gov/Building-and-Development/Certificates-Of-Occupancy/f9mz-m6dy/data_preview?q=2026-001234",
    ],
    [
      "texas.sales_tax_locations.austin",
      "32001234567:00001",
      "https://data.texas.gov/dataset/All-Permitted-Sales-Tax-Locations-and-Local-Sales-/3kx8-uryv/data_preview?q=32001234567%3A00001",
    ],
  ])(
    "opens %s in a human-readable Data tab scoped to record %s",
    (sourceKey, recordId, expected) => {
      expect(
        evidenceDataPageUrl(
          sourceKey,
          recordId,
          "https://example.test/resource.json?record=exact",
        ),
      ).toBe(expected);
    },
  );

  it("does not invent a score, distance, or evidence when rows are absent", () => {
    const result = assembleOpportunityWorkspace({
      organization: {
        organization_id: 7,
        organization_name: "Northstar Signs",
        organization_slug: "northstar-signs",
        user_id: "user-a",
        role: "owner",
        status: "active",
      },
      opportunities: [
        {
          id: 42,
          organization_id: 7,
          business_name: "Unscored Store",
          stage: "NEW",
          assignee_user_id: null,
          next_action: null,
          next_action_due_at: null,
          merged_into_opportunity_id: null,
          version: 1,
          created_at: "2026-09-04T08:00:00Z",
          updated_at: "2026-09-04T08:00:00Z",
          total_score: null,
          score_bucket: null,
          score_policy_version: null,
          score_calculated_at: null,
          score_breakdown: null,
          primary_signal_type: null,
          address_line_1: null,
          city: null,
          state: null,
          postal_code: null,
          latitude: null,
          longitude: null,
          evidence_count: 0,
          source_count: 0,
        },
      ],
      evidence: [],
      sourceHealth: [],
    });

    expect(result.opportunities[0]).toMatchObject({
      score: null,
      bucket: "UNSCORED",
      distance: null,
      evidence: [],
      sourceCount: 0,
    });
  });

  it("keeps verified evidence usable when an older projection omits optional raw facts", () => {
    const legacyEvidence = {
      organization_id: 7,
      opportunity_id: 42,
      signal_id: 92,
      source_key: "austin.sign_banner_permits",
      source_provider: "City of Austin",
      source_record_id: "13710051",
      source_url:
        "https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_number=13710051",
      observed_at: "2026-09-04T08:00:00Z",
      raw_hash: "sha256:legacy",
      license_decision: "PUBLIC_DOMAIN",
      license_url: "https://data.austintexas.gov/terms",
    } as unknown as OpportunityEvidenceApiRow;

    const result = assembleOpportunityWorkspace({
      organization: {
        organization_id: 7,
        organization_name: "Northstar Signs",
        organization_slug: "northstar-signs",
        user_id: "user-a",
        role: "owner",
        status: "active",
      },
      opportunities: [
        {
          id: 42,
          organization_id: 7,
          business_name: "Verified Store",
          stage: "NEW",
          assignee_user_id: null,
          next_action: null,
          next_action_due_at: null,
          merged_into_opportunity_id: null,
          version: 1,
          created_at: "2026-09-04T08:00:00Z",
          updated_at: "2026-09-04T08:00:00Z",
          total_score: 72,
          score_bucket: "REVIEW",
          score_policy_version: "phase1-v1",
          score_calculated_at: "2026-09-04T08:00:00Z",
          score_breakdown: null,
          primary_signal_type: "SIGN_PERMIT",
          address_line_1: "100 Congress Ave",
          city: "Austin",
          state: "TX",
          postal_code: "78701",
          latitude: 30.26,
          longitude: -97.74,
          evidence_count: 1,
          source_count: 1,
        },
      ],
      evidence: [legacyEvidence],
      sourceHealth: [],
    });

    expect(result.opportunities[0]?.evidence[0]).toMatchObject({
      recordId: "13710051",
      applicationDecision: "Source data did not provide",
      recordStatus: "Source data did not provide",
      publishedAt: null,
      permitNumber: null,
    });
  });
});
