import { describe, expect, it } from "vitest";

import { extractSignCodeCandidate } from "./candidate-extract";

const key = "US:TX:CITY:FORT_WORTH:GENERAL";
const sha = "a".repeat(64);
const checked = {
  outcome: "PENDING_REVIEW" as const,
  sourceSha256: sha,
  allSourcesFetched: true,
};
const sources = [
  {
    url: "https://www.fortworthtexas.gov/departments/development-services/permits/sign",
    text: "City of Fort Worth sign permits are required for covered signs. Check current fees with Development Services.",
  },
  {
    url: "https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831",
    text: "Attached on-premise signs may occupy no more than 10 percent of the facade with a cap of 500 square feet. Roof signs may extend no more than 4 feet above the roof.",
  },
] as const;

describe("source-bound sign code candidates", () => {
  it("extracts three conditional, unpublished Fort Worth fields with source excerpts", () => {
    const candidate = extractSignCodeCandidate(key, checked, sources);
    expect(candidate).toMatchObject({
      status: "UNREVIEWED",
      jurisdictionKey: key,
      sourceSha256: sha,
    });
    expect(candidate?.fields.maxArea.proposedValue).toContain("500 sq ft");
    expect(candidate?.fields.height.condition).toContain(
      "Live source parse",
    );
    for (const field of Object.values(candidate!.fields)) {
      expect(sources.map((source) => source.url)).toContain(field.sourceUrl);
      expect(field.excerpt.length).toBeGreaterThanOrEqual(20);
    }
  });

  it("does not extract from incomplete, unavailable, or unknown city sources", () => {
    expect(
      extractSignCodeCandidate(
        key,
        { ...checked, allSourcesFetched: false },
        sources,
      ),
    ).toBeNull();
    expect(
      extractSignCodeCandidate(
        key,
        { ...checked, outcome: "SOURCE_UNAVAILABLE" },
        sources,
      ),
    ).toBeNull();
    expect(
      extractSignCodeCandidate(
        "US:TX:CITY:ARLINGTON:GENERAL",
        checked,
        sources,
      )?.jurisdictionKey,
    ).toBe("US:TX:CITY:ARLINGTON:GENERAL");
    expect(
      extractSignCodeCandidate(key, checked, sources.slice(0, 1)),
    ).toBeNull();
  });

  it("does not invent a numeric rule when the fetched text lacks the relevant clause", () => {
    expect(
      extractSignCodeCandidate(key, checked, [
        sources[0],
        { ...sources[1], text: "General sign administration." },
      ]),
    ).toBeNull();
  });

  it("recognizes the current section's spelled-out roof height wording", () => {
    const actualWording = [
      "The signs may have a total area of 10% of the area of the facade, with a maximum aggregate area of 500 square feet per facade.",
      "Signs may be installed upon the roof subject to the following conditions:",
      "The area of the sign shall not exceed 10% of the closest wall.",
      "The sign shall not exceed four feet above the roof or parapet wall.",
    ].join(" ");
    const candidate = extractSignCodeCandidate(key, checked, [
      sources[0],
      { ...sources[1], text: actualWording },
    ]);
    expect(candidate?.fields.height.excerpt).toContain("four feet");
  });
});
