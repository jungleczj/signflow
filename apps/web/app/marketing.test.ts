import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collections, guideTopics } from "./(marketing)/catalog";
import sitemap from "./sitemap";
import { injectSeoHead } from "./landing-seo";

const html = readFileSync(
  new URL("../public/landing/index.html", import.meta.url),
  "utf8",
);
describe("search acquisition on the served home page", () => {
  const result = injectSeoHead(html);
  it("does not describe a trial as a free subscription", () => {
    expect(result.includes('"price":"0"')).toBe(false);
    expect(result.match(/rel="canonical"/g)).toHaveLength(1);
  });
  it("links to real reading and tool routes while preserving all demonstrations", () => {
    for (const path of [
      "/solutions",
      "/guides",
      "/tools",
      "/guides/permit-signals",
      "/guides/storefront-survey",
      "/guides/present-sign-mockups",
      "#discover",
      "#survey",
      "#proposals",
      "/free-trial",
    ]) {
      expect(result.includes('href="' + path + '"'), path).toBe(true);
    }
    expect(injectSeoHead(result)).toBe(result);
  });
  it("lists 41 new URLs and the original home and legal pages, with no implicit build dates", () => {
    const entries = sitemap();
    expect(entries).toHaveLength(45);
    expect(entries.some((x) => x.lastModified)).toBe(false);
  });
});

it("lists each guide once under a topic", () => {
  expect(guideTopics.flatMap((t) => t.slugs).sort()).toEqual(
    collections.guides.entries.map((e) => e.slug).sort(),
  );
});
it("only emits a valid verification code", () => {
  expect(
    injectSeoHead(html, "unit-test_example").includes(
      'name="google-site-verification" content="unit-test_example"',
    ),
  ).toBe(true);
  for (const value of ["", '" onload="x', "<tag>"])
    expect(
      injectSeoHead(html, value).includes("google-site-verification"),
    ).toBe(false);
});
