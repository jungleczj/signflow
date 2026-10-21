import { describe, expect, it } from "vitest";

import {
  OpportunityAccessDeniedError,
  loadOpportunityWorkspace,
  type OpportunityQueryPort,
} from "./query-service";

function port(
  overrides: Partial<OpportunityQueryPort> = {},
): OpportunityQueryPort {
  return {
    findActiveMembership: async () => ({
      organization_id: 7,
      organization_name: "Northstar Signs",
      organization_slug: "northstar-signs",
      user_id: "user-a",
      role: "owner",
      status: "active",
    }),
    listOpportunities: async () => [],
    listEvidence: async () => [],
    listSourceHealth: async () => [],
    ...overrides,
  };
}

const membership = {
  organization_id: 7,
  organization_name: "Northstar Signs",
  organization_slug: "northstar-signs",
  user_id: "user-a",
  role: "owner",
  status: "active" as const,
};

function opportunityRow(organizationId = 7, id = 41) {
  return {
    id,
    organization_id: organizationId,
    business_name: "Ritual Coffee",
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
  };
}

function evidenceRow(organizationId = 7, opportunityId = 41) {
  return {
    organization_id: organizationId,
    opportunity_id: opportunityId,
    signal_id: 101,
    signal_type: "SIGN_PERMIT",
    business_name: "Ritual Coffee",
    source_key: "austin.sign_banner_permits",
    source_provider: "City of Austin",
    source_record_id: "permit-101",
    source_url: "https://data.austintexas.gov/resource/8wgz-z8nv.json",
    observed_at: "2026-09-04T08:00:00Z",
    effective_at: null,
    raw_hash: `sha256:${"a".repeat(64)}`,
    license_decision: "PUBLIC_DOMAIN" as const,
    license_url: null,
    address_line_1: "100 Congress Ave",
    city: "Austin",
    state: "TX",
    postal_code: "78701",
    latitude: 30.27,
    longitude: -97.74,
    evidence: {},
    linked_at: "2026-09-04T08:00:00Z",
  };
}

function sourceHealthRow(organizationId = 7) {
  return {
    id: 1,
    organization_id: organizationId,
    source_definition_id: 11,
    source_key: "austin.sign_banner_permits",
    provider: "City of Austin",
    source_status: "enabled" as const,
    license_decision: "PUBLIC_DOMAIN" as const,
    status: "HEALTHY" as const,
    last_attempt_at: "2026-09-04T08:00:00Z",
    last_success_at: "2026-09-04T08:00:00Z",
    last_trace_id: "trace-1",
    consecutive_failures: 0,
    last_error_code: null,
    updated_at: "2026-09-04T08:00:00Z",
  };
}

describe("loadOpportunityWorkspace", () => {
  it("fails closed when the verified actor has no active membership", async () => {
    await expect(
      loadOpportunityWorkspace(
        port({ findActiveMembership: async () => null }),
        "user-a",
        100,
      ),
    ).rejects.toBeInstanceOf(OpportunityAccessDeniedError);
  });

  it("reports source-disabled without inventing opportunity fixtures", async () => {
    const result = await loadOpportunityWorkspace(
      port({
        listSourceHealth: async () => [
          {
            id: 1,
            organization_id: 7,
            source_definition_id: 11,
            source_key: "austin-sign-permits",
            provider: "City of Austin",
            source_status: "disabled",
            license_decision: "DISABLED",
            status: "NEVER_RUN",
            last_attempt_at: null,
            last_success_at: null,
            last_trace_id: null,
            consecutive_failures: 0,
            last_error_code: null,
            updated_at: "2026-09-04T08:00:00Z",
          },
        ],
      }),
      "user-a",
      100,
    );

    expect(result.state).toBe("SOURCE_DISABLED");
    expect(result.workspace.opportunities).toEqual([]);
  });

  it("queries evidence only for returned opportunity ids", async () => {
    const seen: string[][] = [];
    await loadOpportunityWorkspace(
      port({
        listOpportunities: async () => [
          {
            id: 41,
            organization_id: 7,
            business_name: "Ritual Coffee",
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
        listEvidence: async (_organizationId, opportunityIds) => {
          seen.push([...opportunityIds]);
          return [];
        },
      }),
      "user-a",
      100,
    );

    expect(seen).toEqual([["41"]]);
  });

  it("fails closed when the opportunity projection contains another organization's row", async () => {
    await expect(
      loadOpportunityWorkspace(
        port({
          listOpportunities: async () => [
            {
              id: 41,
              organization_id: 8,
              business_name: "Foreign tenant record",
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
        }),
        "user-a",
        100,
      ),
    ).rejects.toThrow("opportunities returned a row outside organization 7");
  });

  it.each([
    {
      name: "evidence organization",
      projection: {
        organization: membership,
        opportunities: [opportunityRow()],
        evidence: [evidenceRow(8)],
        sourceHealth: [],
      },
      message: "evidence returned a row outside organization 7",
    },
    {
      name: "source health organization",
      projection: {
        organization: membership,
        opportunities: [opportunityRow()],
        evidence: [],
        sourceHealth: [sourceHealthRow(8)],
      },
      message: "source_health returned a row outside organization 7",
    },
    {
      name: "evidence opportunity range",
      projection: {
        organization: membership,
        opportunities: [opportunityRow()],
        evidence: [evidenceRow(7, 99)],
        sourceHealth: [],
      },
      message: "evidence returned a row outside organization 7",
    },
  ])("fails closed for an invalid $name", async ({ projection, message }) => {
    await expect(
      loadOpportunityWorkspace(
        port({ loadWorkspace: async () => projection }),
        "user-a",
        100,
      ),
    ).rejects.toThrow(message);
  });
});
