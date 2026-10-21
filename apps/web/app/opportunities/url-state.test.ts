import { describe, expect, it } from "vitest";

import { opportunityUrl, readOpportunityUrlState } from "./url-state";

describe("Opportunity URL state", () => {
  it("keeps the current result page shareable", () => {
    const state = readOpportunityUrlState(
      new URLSearchParams("view=list&sort=newest&page=3"),
    );
    expect(state.page).toBe(3);
    expect(opportunityUrl(state)).toContain("page=3");
  });

  it("normalizes invalid pages to the first page", () => {
    expect(readOpportunityUrlState(new URLSearchParams("page=-2")).page).toBe(1);
    expect(readOpportunityUrlState(new URLSearchParams("page=word")).page).toBe(1);
  });
});
