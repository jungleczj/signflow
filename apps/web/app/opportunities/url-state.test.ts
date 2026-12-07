import { describe, expect, it } from "vitest";

import { opportunityUrl, readOpportunityUrlState } from "./url-state";

describe("Opportunity URL state", () => {
  it("opens all registered regions when no market was explicitly chosen", () => {
    expect(readOpportunityUrlState(new URLSearchParams()).market).toBe("US");
  });

  it("keeps an explicit Austin selection when sharing or restoring the URL", () => {
    const state = readOpportunityUrlState(new URLSearchParams("market=austin"));
    const restored = readOpportunityUrlState(
      new URLSearchParams(opportunityUrl(state).split("?")[1]),
    );
    expect(opportunityUrl(state)).toContain("market=austin");
    expect(restored.market).toBe("austin");
  });

  it("restores real signal type and freshness filters from a shareable URL", () => {
    const state = readOpportunityUrlState(
      new URLSearchParams("signalType=TENANT_IMPROVEMENT&days=7"),
    );
    expect(state).toMatchObject({ signalType: "TENANT_IMPROVEMENT", days: 7 });
    expect(opportunityUrl(state)).toContain("signalType=TENANT_IMPROVEMENT");
    expect(opportunityUrl(state)).toContain("days=7");
  });
  it("keeps the current result page shareable", () => {
    const state = readOpportunityUrlState(
      new URLSearchParams("view=list&sort=newest&page=3"),
    );
    expect(state.page).toBe(3);
    expect(opportunityUrl(state)).toContain("page=3");
  });

  it("normalizes invalid pages to the first page", () => {
    expect(readOpportunityUrlState(new URLSearchParams("page=-2")).page).toBe(
      1,
    );
    expect(readOpportunityUrlState(new URLSearchParams("page=word")).page).toBe(
      1,
    );
  });
});

it("restores the Contacts tab and only requests the selected actual market", () => {
  const state = readOpportunityUrlState(
    new URLSearchParams("tab=contacts&market=seattle"),
  );
  expect(state).toMatchObject({ tab: "contacts", market: "seattle" });
  expect(opportunityUrl(state)).toContain("tab=contacts");
  expect(opportunityUrl(state)).toContain("market=seattle");
  expect(
    readOpportunityUrlState(
      new URLSearchParams("tab=follow-ups&market=unknown"),
    ),
  ).toMatchObject({ tab: "discover", market: "US" });
});
