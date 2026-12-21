import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const overview = readFileSync(
  new URL("./project-overview.tsx", import.meta.url),
  "utf8",
);

describe("Project overview code archive", () => {
  it("reloads the project-level DB archive after the structured site changes", () => {
    expect(overview).toContain("/local-sign-codes");
    expect(overview).toContain('referenceType: "COMMERCIAL_WALL"');
    expect(overview).toContain("workspace.location.city");
    expect(overview).toContain("workspace.location.region");
    expect(overview).toContain("workspace.location.countryCode");
    expect(overview).toContain('cache: "no-store"');
    expect(overview).toContain('result.availability === "PUBLISHED"');
    expect(overview).toContain(
      'result.availability === "STATE_REFERENCE_FALLBACK"',
    );
    expect(overview).toContain('result.availability === "LIVE_CITY_PARSE"');
    expect(overview).toContain(
      "Live official-source parse shown; confirm before use.",
    );
  });
});
