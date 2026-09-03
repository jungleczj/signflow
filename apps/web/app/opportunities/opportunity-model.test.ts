import { describe, expect, it } from "vitest";

import { filterAndSortOpportunities, opportunities } from "./opportunity-data";
import { opportunityUrl, readOpportunityUrlState } from "./url-state";

describe("opportunity workspace model", () => {
  it("filters case-insensitively and orders by deterministic score", () => {
    expect(
      filterAndSortOpportunities(opportunities, {
        query: "coffee",
        bucket: "ALL",
        sort: "score-desc",
      }).map(({ id }) => id),
    ).toEqual(["opp-ritual"]);
  });

  it("keeps every review control in shareable URL state", () => {
    expect(
      opportunityUrl({
        view: "list",
        query: "Ritual",
        bucket: "HOT",
        sort: "score-desc",
        selected: "opp-ritual",
      }),
    ).toBe(
      "/opportunities?view=list&q=Ritual&bucket=HOT&sort=score-desc&selected=opp-ritual",
    );
  });

  it("reads the latest URL before a rapid follow-up interaction", () => {
    expect(
      readOpportunityUrlState(
        new URLSearchParams(
          "view=list&q=Ritual&bucket=HOT&sort=distance&selected=opp-ritual",
        ),
      ),
    ).toEqual({
      view: "list",
      query: "Ritual",
      bucket: "HOT",
      sort: "distance",
      selected: "opp-ritual",
    });
  });
});
