import { describe, expect, it } from "vitest";

import { opportunityTestRecord } from "../../../app/opportunities/opportunity.test-fixture";
import { mergePublicOpportunityRecords } from "./public-opportunity-catalog";

describe("mergePublicOpportunityRecords", () => {
  it("deduplicates a mirrored record across catalog batches before counting sources", () => {
    const current = opportunityTestRecord("mirrored-project");
    const incoming = {
      ...current,
      evidence: [
        {
          ...current.evidence[0]!,
          signalId: "mirrored-project-occupancy-signal",
          source: "City of Austin",
          sourceKey: "austin.certificates_of_occupancy",
          url: "https://data.austintexas.gov/d/f9mz-m6dy",
        },
      ],
    };

    const merged = mergePublicOpportunityRecords(current, incoming);

    expect(merged.evidence).toHaveLength(1);
    expect(merged.sourceCount).toBe(1);
    expect(merged.scoreBreakdown?.corroboration).toBe(0);
  });
});
