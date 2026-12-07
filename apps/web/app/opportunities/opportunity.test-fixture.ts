import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

export function opportunityTestRecord(
  id: string,
  stage = "NEW",
): OpportunityRecord {
  return {
    id,
    organizationId: "test-organization",
    businessName: `Test business ${id}`,
    address: "100 Test St, Austin, TX 78701",
    signal: "Sign permit",
    signalDate: "2026-09-01T00:00:00.000Z",
    distance: null,
    score: 48,
    bucket: "NURTURE",
    scorePolicyVersion: "test-policy",
    scoreBreakdown: {
      intent: 40,
      timing: 8,
      fit: 0,
      reachability: 0,
      corroboration: 0,
      penalty: 0,
    },
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage,
    version: 1,
    latitude: 30.27,
    longitude: -97.74,
    evidence: [
      {
        signalId: `${id}-signal`,
        source: "Test source",
        sourceKey: "test.source",
        recordId: `${id}-record`,
        observedAt: "2026-09-01T01:00:00.000Z",
        url: "https://example.test/source",
        rawHash: `sha256:${"a".repeat(64)}`,
        license: "APPROVED",
        licenseUrl: null,
      },
    ],
  };
}

/** Synthetic, evidence-linked contact for component and export checks only. */
export function withTestContact(record: OpportunityRecord): OpportunityRecord {
  return {
    ...record,
    contacts: [
      {
        id: `${record.id}-contact`,
        opportunityId: record.id,
        businessName: record.businessName,
        address: record.address,
        name: "Casey Example",
        role: "Business contact",
        email: "casey@example.com",
        phone: "+1 (512) 555-0100",
        status: "UNVERIFIED",
        permission: "PUBLIC_SOURCE",
        socialLinks: [
          { platform: "WHATSAPP", url: "https://wa.me/15125550100" },
        ],
        provenance: { ...record.evidence[0]!, license: "APPROVED" },
      },
    ],
  };
}

export const opportunityTestRecords: readonly OpportunityRecord[] = [
  {
    ...opportunityTestRecord("test-hot-1"),
    businessName: "Test sign permit 1",
    distance: 2.4,
    score: 88,
    bucket: "HOT",
    latitude: 30.2672,
    longitude: -97.7431,
  },
  {
    ...opportunityTestRecord("test-hot-2"),
    businessName: "Test sign permit 2",
    distance: 4.1,
    score: 78,
    bucket: "HOT",
    latitude: 30.275,
    longitude: -97.75,
  },
  {
    ...opportunityTestRecord("test-review-1"),
    businessName: "Test sign permit 3",
    distance: 1.8,
    score: 65,
    bucket: "REVIEW",
    latitude: 30.26,
    longitude: -97.735,
  },
  {
    ...opportunityTestRecord("test-nurture-1"),
    businessName: "Test sign permit 4",
    distance: 7.8,
    score: 48,
    bucket: "NURTURE",
    latitude: 30.25,
    longitude: -97.72,
  },
];
