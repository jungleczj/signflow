import { describe, expect, it } from "vitest";

import {
  MUNICIPAL_SOURCE_REGISTRY,
  municipalCheckUrlsFor,
  municipalSourcesFor,
} from "./municipal-source-registry";

describe("municipal source registry", () => {
  it("covers every reviewed city and sign-type variant", () => {
    expect(MUNICIPAL_SOURCE_REGISTRY.map((entry) => entry.jurisdictionKey)).toEqual(
      [
        "US:CA:FONTANA:GENERAL",
        "US:CA:FONTANA:COMMERCIAL_WALL",
        "US:TX:CITY:FORT_WORTH:GENERAL",
        "US:UT:CITY:SANDY:GENERAL",
        "US:UT:CITY:SANDY:FREEWAY_PYLON",
      ],
    );
  });

  it("points every source at its expected HTTPS host without credentials or private targets", () => {
    for (const source of MUNICIPAL_SOURCE_REGISTRY.flatMap(
      (entry) => entry.sources,
    )) {
      const url = new URL(source.url);
      expect(url.protocol).toBe("https:");
      expect(url.username).toBe("");
      expect(url.password).toBe("");
      expect(url.port).toBe("");
      expect(url.hostname).toBe(source.expectedHost);
      expect(
        source.hostClass === "GOV"
          ? source.expectedHost.endsWith(".gov")
          : !source.expectedHost.endsWith(".gov"),
      ).toBe(true);
    }
  });

  it("keeps discovery URLs unique per jurisdiction and excludes the Fort Worth fee PDF", () => {
    for (const entry of MUNICIPAL_SOURCE_REGISTRY) {
      const urls = municipalCheckUrlsFor(entry.jurisdictionKey);
      expect(new Set(urls).size).toBe(urls.length);
    }
    const fortWorth = municipalCheckUrlsFor(
      "US:TX:CITY:FORT_WORTH:GENERAL",
    );
    expect(fortWorth).toHaveLength(2);
    expect(fortWorth.some((url) => url.endsWith(".pdf"))).toBe(false);
    expect(
      municipalCheckUrlsFor("US:CA:FONTANA:GENERAL"),
    ).toHaveLength(4);
  });

  it("returns no municipal source for an unregistered jurisdiction", () => {
    expect(municipalSourcesFor("US:TX:CITY:AUSTIN:GENERAL")).toEqual([]);
    expect(municipalCheckUrlsFor("US:TX:STATE")).toEqual([]);
  });
});
