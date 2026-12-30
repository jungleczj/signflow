import { describe, expect, it } from "vitest";
import { guides, solutions } from "./content";

const topics = {
  solutions: [
    "sign-shop-software",
    "sign-business-leads",
    "sign-site-survey",
    "sign-mockup-software",
    "sign-estimating-software",
    "sign-proposal-software",
  ],
  guides: [
    "permit-signals",
    "storefront-survey",
    "present-sign-mockups",
    "verify-tenant-suite",
    "storefront-photos",
    "reference-measurements",
    "estimate-sign-costs",
    "sign-quote-scope",
    "proposal-revisions",
    "production-handoff",
    "ai-sign-proof-review",
    "sign-shop-software-trial",
    "remote-sign-estimate",
    "sign-quote-turnaround",
    "sign-design-rework",
    "multisite-sign-rollout",
    "landlord-sign-approval",
    "sign-permit-review",
    "sign-area-for-permits",
    "sign-installation-estimate",
    "sign-letter-visibility",
    "channel-letter-quote",
    "illuminated-sign-review",
    "freestanding-sign-bids",
    "tenant-panel-replacement",
    "vinyl-or-screen-printing",
    "digital-sign-scope",
    "room-sign-schedule",
    "mixed-use-wayfinding",
    "sign-proposal-template",
  ],
};
const tools = ["/tools/sign-area-calculator", "/tools/site-survey-checklist"];
const articles = [
  ...solutions.map((entry) => ({ ...entry, path: `/solutions/${entry.slug}` })),
  ...guides.map((entry) => ({ ...entry, path: `/guides/${entry.slug}` })),
];

describe("public sign shop resources", () => {
  it("keeps the published URLs and distinct titles, snippets and introductions", () => {
    for (const [group, entries] of Object.entries({ solutions, guides })) {
      const slugs = entries.map(({ slug }) => slug);
      expect(slugs.sort()).toEqual(
        [...topics[group as keyof typeof topics]].sort(),
      );
    }
    for (const field of ["title", "description", "intro"] as const) {
      const copy = articles.map((entry) => entry[field].trim().toLowerCase());
      expect(copy).not.toContain("");
      expect(new Set(copy).size, field).toBe(articles.length);
    }
  });

  it("links across the library without dead ends, self-links or duplicate destinations", () => {
    const destinations = new Set([
      ...articles.map(({ path }) => path),
      ...tools,
    ]);
    const linked = new Set<string>();
    for (const { path, related } of articles) {
      expect(related.length, path).toBeGreaterThanOrEqual(2);
      expect(related.length, path).toBeLessThanOrEqual(4);
      expect(new Set(related).size, path).toBe(related.length);
      for (const link of related) {
        expect(link, path).not.toBe(path);
        expect(destinations.has(link), `${path} links to missing ${link}`).toBe(
          true,
        );
        linked.add(link);
      }
    }
    expect(linked).toEqual(destinations);
    const reachable = new Set(["/solutions/sign-shop-software"]);
    for (const path of reachable) {
      const article = articles.find((item) => item.path === path);
      for (const link of article?.related ?? []) reachable.add(link);
    }
    expect(reachable).toEqual(destinations);
  });

  it("gives readers original sections and a practical checklist on each topic", () => {
    const paragraphs = new Set<string>();
    for (const { path, title, intro, description, sections } of articles) {
      expect(new Set([title, description, intro]).size, path).toBe(3);
      expect(title).not.toMatch(/SignFlow$/);
      expect(sections.length, path).toBeGreaterThanOrEqual(2);
      expect(
        sections.some(({ bullets }) => bullets?.length),
        path,
      ).toBe(true);
      const headings = sections.map(({ heading }) => heading.trim());
      expect(headings, path).not.toContain("");
      expect(new Set(headings).size, path).toBe(sections.length);
      for (const { body, bullets = [] } of sections) {
        expect(body.length, path).toBeGreaterThan(0);
        for (const text of [...body, ...bullets]) {
          expect(text.trim(), path).not.toBe("");
          expect(
            paragraphs.has(text),
            `Repeated copy in ${path}: ${text}`,
          ).toBe(false);
          paragraphs.add(text);
        }
      }
    }
  });
});
