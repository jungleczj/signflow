import { describe, expect, it } from "vitest";

import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { opportunitiesToCsv } from "./opportunity-export";

const record = {
  id: "opportunity-1",
  organizationId: "organization-1",
  businessName: 'Acme "Market", LLC',
  address: "100 Main St, Austin, TX",
  signal: "Sign permit",
  signalDate: "2026-09-01T00:00:00.000Z",
  distance: null,
  score: 72,
  bucket: "REVIEW",
  sourceCount: 1,
  scorePolicyVersion: "phase1-v1",
  scoreBreakdown: null,
  assigneeUserId: null,
  nextAction: null,
  nextActionDueAt: null,
  stage: "NEW",
  version: 1,
  latitude: 30.2672,
  longitude: -97.7431,
  evidence: [{
    signalId: "signal-1",
    source: "City of Austin",
    sourceKey: "austin.sign_banner_permits",
    recordId: "record-1",
    observedAt: "2026-09-01T00:00:00.000Z",
    url: "https://data.austintexas.gov/example?id=1",
    rawHash: "sha256:example",
    license: "PUBLIC_DOMAIN",
    licenseUrl: "https://data.austintexas.gov/",
  }],
} satisfies OpportunityRecord;

describe("Opportunity CSV export", () => {
  it("exports the current result with escaped text and provenance URLs", () => {
    expect(opportunitiesToCsv([record])).toBe(
      [
        "Business,Address,Signal,Signal date,Score,Bucket,Sources,Evidence URLs",
        '"Acme ""Market"", LLC","100 Main St, Austin, TX",Sign permit,2026-09-01T00:00:00.000Z,72,REVIEW,1,https://data.austintexas.gov/example?id=1',
      ].join("\r\n"),
    );
  });
});
