import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OpportunityCards } from "./opportunity-cards";
import { opportunityTestRecord } from "./opportunity.test-fixture";

describe("designed opportunity cards", () => {
  it("shows sourced signal and uncertain procurement/contact facts without fictional opening dates", () => {
    const html = renderToStaticMarkup(
      createElement(OpportunityCards, {
        records: [opportunityTestRecord("card")],
        selectedId: "card",
        savedIds: new Set(["card"]),
        onSelect() {},
        onSave() {},
      }),
    );
    expect(html).toContain('data-opportunity-card="card"');
    expect(html).toContain("Supplier selection is unconfirmed");
    expect(html).toContain("Contact not yet found");
    expect(html).toContain("View details");
    expect(html).toContain("Unsave");
    expect(html).not.toContain("Opening in");
    expect(html).not.toContain("Verified email");
  });
  it("shows real archive facts on database-backed cards", () => {
    const record = {
      ...opportunityTestRecord("archive-card"),
      id: "discovery:2",
      discovery: {
        readOnly: true as const,
        leadKey: "US:TX:AUSTIN:PR:13803182",
        regionKey: "US:TX:CITY:AUSTIN",
        unit: "101",
        plannedUse: "Former planned office space converted to coffee shop",
        identityStatus: "VERIFIED" as const,
        supplierSelection: "UNKNOWN" as const,
        qualificationVersion: "austin-pr-storefront-reviewed-v1",
        renovationEvidence: {
          sourceKey: "TX-AUSTIN-PLAN-REVIEW",
          recordId: "13803182",
          url: "https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13803182",
          observedAt: "2026-12-05T08:26:06.006315+00:00",
          rawHash: `sha256:${"b".repeat(64)}`,
          permissionStatus: "PUBLIC_READ" as const,
          permissionUrl:
            "https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13803182",
        },
        signCheck: {
          status: "NO_MATCH_IN_SCOPE" as const,
          reportedStatus: "NO_MATCH_IN_SCOPE" as const,
          checkedAt: null,
          evidence: {},
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(OpportunityCards, {
        records: [record],
        savedIds: new Set<string>(),
        onSelect() {},
        onSave() {},
      }),
    );
    expect(html).toContain(
      "Former planned office space converted to coffee shop",
    );
    expect(html).toContain("Business identity verified");
    expect(html).toContain("Supplier selection unconfirmed");
  });
  it("keeps an actionable empty result instead of creating cards", () => {
    const html = renderToStaticMarkup(
      createElement(OpportunityCards, {
        records: [],
        savedIds: new Set<string>(),
        onSelect() {},
        onSave() {},
      }),
    );
    expect(html).toContain("Clear a filter");
    expect(html).not.toContain("data-opportunity-card");
  });
});
