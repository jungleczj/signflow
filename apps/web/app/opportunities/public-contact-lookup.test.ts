import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  eligibleOfficeLookups,
  PublicContactLookup,
} from "./public-contact-lookup";
import { opportunityTestRecord } from "./opportunity.test-fixture";
const clinic = {
  ...opportunityTestRecord("clinic"),
  businessName: "Example Dental Clinic",
};
describe("free public office contact lookup", () => {
  it("limits the public healthcare directory to relevant businesses with complete addresses", () => {
    expect(
      eligibleOfficeLookups([
        clinic,
        { ...clinic, id: "bakery", businessName: "Example Bakery" },
        { ...clinic, id: "missing", address: "Austin, TX" },
        {
          ...clinic,
          id: "generic",
          businessName: "Commercial project at dental clinic address",
        },
      ]).map((r) => r.id),
    ).toEqual(["clinic"]);
  });
  it("shows a deliberate lookup and its limited scope instead of auto-enriching or sending", () => {
    const html = renderToStaticMarkup(
      createElement(PublicContactLookup, {
        records: [clinic],
        onResult: () => 0,
      }),
    );
    expect(html).toContain("Find contacts");
    expect(html).not.toContain("Apollo");
    expect(html).toContain("healthcare organizations");
    expect(html).toContain("not verified as a decision-maker");
    expect(html).not.toContain("Start outreach");
  });
});
