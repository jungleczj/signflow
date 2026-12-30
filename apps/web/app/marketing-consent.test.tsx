import React from "react";
import { readFile } from "node:fs/promises";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { injectConsent, MarketingConsent } from "./marketing-consent";

const page = "<html><head></head><body><main>SignFlow</main></body></html>";

describe("marketing consent bootstrap", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the same first-party bootstrap on the frozen home and public pages", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-TEST123456");
    const home = injectConsent(page);
    expect(injectConsent(home)).toBe(home);
    expect(home).toContain("<main>SignFlow</main>");
    expect(injectConsent("missing head")).toBe("missing head");
    for (const html of [home, renderToStaticMarkup(<MarketingConsent />)]) {
      expect(html).toContain("/seo/analytics.js");
      expect(html).toContain("/seo/consent.css");
      expect(html).toContain("G-TEST123456");
      expect(html).not.toMatch(/googletagmanager|google-analytics/);
    }
  });

  it.each(["", 'G-TEST123456"><script>', "UA-12345"])(
    "rejects invalid configuration %s",
    (id) => {
      vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", id);
      const html = injectConsent(page);
      expect(html).toContain("/seo/analytics.js");
      expect(html).not.toMatch(/G-TEST|UA-12345|<script>/);
    },
  );

  it("provides a permanent control on the privacy page", async () => {
    const source = await readFile(
      new URL("./privacy/page.tsx", import.meta.url),
      "utf8",
    );
    expect(source).toContain('id="cookie-settings"');
    expect(source).toContain("data-cookie-settings");
    expect(source).toContain("Google Analytics");
    expect(source).toContain("<MarketingConsent");
  });
});
