import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import robots from "./robots";
import sitemap from "./sitemap";

describe("app layout metadata", () => {
  it("sets a canonical metadataBase, title template and noindex for product screens", async () => {
    const source = await readFile(
      new URL("./layout.tsx", import.meta.url),
      "utf8",
    );
    expect(source).toContain('new URL("https://signflow.cn")');
    expect(source).toContain('template: "%s | SignFlow"');
    expect(source).toContain("index: false");
    expect(source).toContain("follow: false");
  });
});

describe("robots.txt", () => {
  const configured = robots().rules;
  const rules = Array.isArray(configured) ? configured[0]! : configured;

  it("points crawlers at the canonical sitemap", () => {
    expect(robots().sitemap).toBe("https://signflow.cn/sitemap.xml");
  });

  it("allows the public surfaces including the legal documents", () => {
    expect(rules.allow).toContain("/");
    expect(rules.allow).toContain("/opportunities");
    expect(rules.allow).toContain("/privacy");
    expect(rules.allow).toContain("/terms");
    expect(rules.allow).toContain("/refund");
  });

  it("keeps brand assets crawlable so the logo is not blocked by /landing", () => {
    const allow = Array.isArray(rules.allow)
      ? rules.allow
      : [rules.allow ?? ""];
    const disallow = Array.isArray(rules.disallow)
      ? rules.disallow
      : [rules.disallow ?? ""];
    expect(allow).toContain("/landing/assets/");
    // "/landing" as a broad Disallow would prefix-match the logo path.
    expect(disallow).not.toContain("/landing");
    expect(disallow.some((path: string) => path === "/landing/assets/")).toBe(
      false,
    );
  });

  it("blocks authenticated product screens and the API", () => {
    expect(rules.disallow).toContain("/api/");
    expect(rules.disallow).toContain("/dashboard");
    expect(rules.disallow).toContain("/projects");
    expect(rules.disallow).toContain("/settings");
    expect(rules.disallow).toContain("/billing");
  });
});

describe("sitemap.xml", () => {
  const entries = sitemap();

  it("uses the canonical origin with no trailing slash duplication", () => {
    for (const entry of entries) {
      expect(entry.url.startsWith("https://signflow.cn")).toBe(true);
    }
  });

  it("includes only public, indexable surfaces", () => {
    const urls = entries.map((entry) => entry.url);
    expect(urls).toContain("https://signflow.cn");
    // The workspace inherits noindex. Its public editorial counterpart is indexable.
    expect(urls).not.toContain("https://signflow.cn/opportunities");
    expect(urls).toContain("https://signflow.cn/solutions/sign-business-leads");
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.filter((url) => url.includes("/guides/"))).toHaveLength(30);
    const solutions = urls.filter((url) => url.includes("/solutions/"));
    expect(solutions).toContain("https://signflow.cn/solutions/compare");
    expect(
      solutions.filter((url) => url.includes("/signflow-vs-")).sort(),
    ).toEqual(
      [
        "corebridge",
        "cyrious-control",
        "shopvox",
        "signagent",
        "signtracker",
        "vuely",
      ].map((vendor) => "https://signflow.cn/solutions/signflow-vs-" + vendor),
    );
    expect(solutions).toHaveLength(13);
    expect(urls.filter((url) => url.includes("/tools/"))).toHaveLength(2);
    expect(urls).toContain("https://signflow.cn/privacy");
    expect(urls).toContain("https://signflow.cn/terms");
    expect(urls).toContain("https://signflow.cn/refund");
    // Authenticated screens and API routes must never be submitted.
    expect(urls.some((url) => url.includes("/api/"))).toBe(false);
    expect(urls.some((url) => url.includes("/dashboard"))).toBe(false);
  });

  it("ranks the landing page as the highest priority", () => {
    expect(entries[0]!.priority).toBe(1);
  });
});
