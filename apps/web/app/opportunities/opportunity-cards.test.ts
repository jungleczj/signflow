import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OpportunityCards } from "./opportunity-cards";
import {
  opportunityTestRecord,
  withTestContact,
} from "./opportunity.test-fixture";

describe("designed opportunity cards", () => {
  function cards(
    records: Parameters<typeof OpportunityCards>[0]["records"],
    extra = {},
  ) {
    return renderToStaticMarkup(
      createElement(OpportunityCards, {
        records,
        savedIds: new Set<string>(),
        onSelect() {},
        onSave() {},
        showContactDetails: true,
        ...extra,
      }),
    );
  }
  it("shows sourced phone, email and channel in the list contact area without claiming buyer authority", () => {
    const html = cards([withTestContact(opportunityTestRecord("list"))]);
    expect(html).toContain('aria-label="Contact details"');
    expect(html).toContain("casey@example.com");
    expect(html).toContain("+1 (512) 555-0100");
    expect(html).toContain("WhatsApp");
    expect(html).toContain("Unverified");
    expect(html).not.toContain("Decision maker");
    expect(html).not.toContain('href="mailto:');
  });
  it("keeps map cards unchanged and does not expose suppressed or mismatched contacts", () => {
    const record = withTestContact(opportunityTestRecord("safe"));
    expect(cards([record], { showContactDetails: false })).not.toContain(
      "casey@example.com",
    );
    const suppressed = {
      ...record,
      contacts: record.contacts!.map((c) => ({
        ...c,
        status: "SUPPRESSED" as const,
      })),
    };
    expect(cards([suppressed])).not.toContain("casey@example.com");
    expect(cards([suppressed])).toContain("Contact not yet found");
    expect(cards([{ ...record, id: "another-opportunity" }])).not.toContain(
      "casey@example.com",
    );
    expect(
      cards([
        record,
        { ...opportunityTestRecord("other-org"), organizationId: "other-org" },
      ]),
    ).not.toContain("casey@example.com");
  });
  it("distinguishes restricted contact access from a search with no result", () => {
    const html = cards([opportunityTestRecord("guest")], {
      contactAccess: "RESTRICTED",
    });
    expect(
      html.match(/Contact details require workspace access/g),
    ).toHaveLength(1);
    expect(html).not.toContain("Contact not yet found");
    expect(
      cards([opportunityTestRecord("empty")]).match(/Contact not yet found/g),
    ).toHaveLength(1);
  });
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
