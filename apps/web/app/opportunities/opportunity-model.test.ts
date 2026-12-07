import { describe, expect, it } from "vitest";

import { filterAndSortOpportunities } from "./opportunity-data";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { opportunityUrl, readOpportunityUrlState } from "./url-state";

const opportunities: readonly OpportunityRecord[] = [
  record({ id: "41", businessName: "Ritual Coffee", score: 76 }),
  record({ id: "42", businessName: "Unscored Store", score: null }),
];

describe("opportunity workspace model", () => {
  it("filters case-insensitively and orders by deterministic score", () => {
    expect(
      filterAndSortOpportunities(opportunities, {
        query: "coffee",
        bucket: "ALL",
        sort: "score-desc",
      }).map(({ id }) => id),
    ).toEqual(["41"]);
  });

  it("sorts unscored opportunities after scored opportunities", () => {
    expect(
      filterAndSortOpportunities(opportunities, {
        query: "",
        bucket: "ALL",
        sort: "score-desc",
      }).map(({ id }) => id),
    ).toEqual(["41", "42"]);
  });

  it("keeps every review control in shareable URL state", () => {
    expect(
      opportunityUrl({
        tab: "discover",
        market: "austin",
        view: "list",
        query: "Ritual",
        bucket: "HOT",
        sort: "score-desc",
        page: 1,
        selected: "41",
      }),
    ).toBe(
      "/opportunities?market=austin&view=list&q=Ritual&bucket=HOT&sort=score-desc&selected=41",
    );
  });

  it("reads the latest URL before a rapid follow-up interaction", () => {
    expect(
      readOpportunityUrlState(
        new URLSearchParams(
          "view=list&q=Ritual&bucket=HOT&sort=distance&selected=41",
        ),
      ),
    ).toEqual({
      tab: "discover",
      market: "US",
      view: "list",
      query: "Ritual",
      bucket: "HOT",
      sort: "distance",
      page: 1,
      selected: "41",
    });
  });
});

function record(
  input: Readonly<{
    id: string;
    businessName: string;
    score: number | null;
  }>,
): OpportunityRecord {
  return {
    id: input.id,
    organizationId: "7",
    businessName: input.businessName,
    address: "Austin, TX",
    signal: "Tenant improvement",
    signalDate: "2026-09-04T08:00:00Z",
    distance: null,
    score: input.score,
    bucket: input.score === null ? "UNSCORED" : "HOT",
    scorePolicyVersion: input.score === null ? null : "phase1-v1",
    scoreBreakdown: null,
    sourceCount: 0,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "NEW",
    version: 1,
    latitude: null,
    longitude: null,
    evidence: [],
  };
}
