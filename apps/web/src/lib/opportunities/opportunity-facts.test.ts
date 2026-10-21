import { describe, expect, it } from "vitest";

import { extractOpportunityEvidenceFacts } from "./opportunity-facts";

describe("extractOpportunityEvidenceFacts", () => {
  it("shows a pending sign application without inventing approval", () => {
    expect(
      extractOpportunityEvidenceFacts({
        sourceKey: "austin.sign_banner_permits",
        evidence: {
          permitNumber: "2026-066184 SB",
          inDate: "2026-05-26T12:09:20",
          status: "Internet Pending",
        },
      }),
    ).toEqual({
      publishedAt: "2026-05-26T12:09:20",
      applicationDecision: "Pending review",
      recordStatus: "Internet Pending",
      permitNumber: "2026-066184 SB",
    });
  });

  it("uses an issue date as an issued decision for an issued-permit dataset", () => {
    expect(
      extractOpportunityEvidenceFacts({
        sourceKey: "austin.construction_permits.commercial",
        evidence: {
          permitNumber: "2026-108035 BP",
          issueDate: "2026-08-28",
        },
      }),
    ).toMatchObject({
      publishedAt: "2026-08-28",
      applicationDecision: "Issued",
      recordStatus: "Issued",
    });
  });

  it("marks missing source facts explicitly", () => {
    expect(
      extractOpportunityEvidenceFacts({
        sourceKey: "unknown",
        evidence: {},
        effectiveAt: null,
      }),
    ).toEqual({
      publishedAt: null,
      applicationDecision: "Source data did not provide",
      recordStatus: "Source data did not provide",
      permitNumber: null,
    });
  });
});
