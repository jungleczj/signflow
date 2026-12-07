import { describe, expect, it, vi } from "vitest";

import {
  confirmOpportunityForProject,
  isReadOnlyArchiveOpportunity,
} from "./opportunity-project-confirmation";
import type { OpportunityRecord } from "./read-model";

function record(
  overrides: Partial<OpportunityRecord> & { discovery?: unknown } = {},
): OpportunityRecord & { discovery?: unknown } {
  return {
    id: "1",
    organizationId: "7",
    businessName: "Example",
    address: "1 Main St, Austin, TX 78701",
    signal: "Tenant improvement",
    signalDate: "2026-12-02",
    distance: null,
    score: 61,
    bucket: "REVIEW",
    scorePolicyVersion: "phase1-v2",
    scoreBreakdown: null,
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "REVIEW",
    version: 1,
    latitude: null,
    longitude: null,
    evidence: [],
    ...overrides,
  };
}

describe("isReadOnlyArchiveOpportunity", () => {
  it("detects the read-only discovery archive projection", () => {
    expect(
      isReadOnlyArchiveOpportunity(
        record({ discovery: { readOnly: true } }),
      ),
    ).toBe(true);
    expect(isReadOnlyArchiveOpportunity(record())).toBe(false);
  });
});

describe("confirmOpportunityForProject", () => {
  it("rejects read-only archive rows before calling the review endpoint", async () => {
    const review = vi.fn();

    await expect(
      confirmOpportunityForProject(
        record({ id: "discovery:1", discovery: { readOnly: true } }),
        review,
      ),
    ).rejects.toMatchObject({
      code: "ARCHIVE_READ_ONLY",
      status: 409,
    });
    expect(review).not.toHaveBeenCalled();
  });

  it("still confirms a writable REVIEW opportunity", async () => {
    const review = vi.fn(async (opportunity: OpportunityRecord) =>
      record({ ...opportunity, stage: "CONFIRMED", version: opportunity.version + 1 }),
    );

    const result = await confirmOpportunityForProject(record(), review);

    expect(review).toHaveBeenCalledTimes(1);
    expect(result.stage).toBe("CONFIRMED");
    expect(result.version).toBe(2);
  });
});
