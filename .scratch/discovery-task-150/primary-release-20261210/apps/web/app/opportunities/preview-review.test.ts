import { describe, expect, it } from "vitest";

import { applyPreviewOpportunityCommand } from "./preview-review";
import { opportunityTestRecord } from "./opportunity.test-fixture";

describe("preview human review simulator", () => {
  it("supports the full review lifecycle without mutating the frozen source", () => {
    const original = opportunityTestRecord("review-one");
    const reviewing = applyPreviewOpportunityCommand(
      original,
      "START_REVIEW",
      {},
    );
    const assigned = applyPreviewOpportunityCommand(reviewing, "ASSIGN", {});
    const planned = applyPreviewOpportunityCommand(assigned, "NEXT_ACTION", {
      nextAction: "Call the permit applicant",
      nextActionDueAt: "2026-09-10T09:30:00.000Z",
    });
    const confirmed = applyPreviewOpportunityCommand(planned, "CONFIRM", {});
    const suppressed = applyPreviewOpportunityCommand(
      confirmed,
      "SUPPRESS",
      {},
    );

    expect(original.stage).toBe("NEW");
    expect(reviewing.stage).toBe("REVIEW");
    expect(assigned.assigneeUserId).toBe("preview-user");
    expect(planned.nextAction).toBe("Call the permit applicant");
    expect(confirmed.stage).toBe("CONFIRMED");
    expect(suppressed.stage).toBe("SUPPRESSED");
    expect(original.stage).toBe("NEW");
  });

  it.each([
    ["REJECT", "REJECTED"],
    ["MERGE", "MERGED"],
  ] as const)(
    "supports %s as an explicit human outcome",
    (action, expected) => {
      const reviewing = applyPreviewOpportunityCommand(
        opportunityTestRecord(
          "review-outcome",
          action === "MERGE" ? "REVIEW" : "NEW",
        ),
        action,
        {},
      );
      expect(reviewing.stage).toBe(expected);
    },
  );
});
