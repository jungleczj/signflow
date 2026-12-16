import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

describe("public legal pages", () => {
  const pages = [
    { file: "./privacy/page.tsx", title: "Privacy Policy", canonical: "https://signflow.cn/privacy" },
    { file: "./terms/page.tsx", title: "Terms of Use", canonical: "https://signflow.cn/terms" },
    { file: "./refund/page.tsx", title: "Refund Policy", canonical: "https://signflow.cn/refund" },
  ];

  it("renders each document with a heading and an indexable canonical", async () => {
    for (const page of pages) {
      const source = await readFile(new URL(page.file, import.meta.url), "utf8");
      expect(source).toContain(`title: "${page.title}"`);
      expect(source).toContain(`alternates: { canonical: "${page.canonical}" }`);
      expect(source).toContain("robots: { index: true, follow: true }");
      expect(source).toContain(`active="${page.file.split("/")[1]}"`);
      expect(source).toContain("<LegalLayout");
    }
  });

  it("renders the three legal documents from a shared, themed layout", async () => {
    const layout = await readFile(
      new URL("./legal/legal-layout.tsx", import.meta.url),
      "utf8",
    );
    for (const route of ["privacy", "terms", "refund"]) {
      expect(layout).toContain(`key: "${route}"`);
      expect(layout).toContain(`href: "/${route}"`);
    }
    expect(layout).toContain("href={doc.href}");
    expect(layout).toContain('aria-current={doc.key === active ? "page" : undefined}');
    expect(layout).toContain("Back to home");

    for (const page of pages) {
      const source = await readFile(new URL(page.file, import.meta.url), "utf8");
      expect(source).toContain("mailto:support@signflow.app");
    }

    const css = await readFile(
      new URL("./legal/legal.module.css", import.meta.url),
      "utf8",
    );
    expect(css).toContain("var(--canvas)");
    expect(css).toContain("var(--text-primary)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("a:focus-visible");
  });

  it("grounds the copy in the real billing and data model", async () => {
    const privacy = await readFile(new URL("./privacy/page.tsx", import.meta.url), "utf8");
    const terms = await readFile(new URL("./terms/page.tsx", import.meta.url), "utf8");
    const refund = await readFile(new URL("./refund/page.tsx", import.meta.url), "utf8");
    const flat = (source: string) => source.replace(/\s+/g, " ");
    for (const source of [privacy, terms, refund]) {
      expect(flat(source)).toContain("merchant of record");
      expect(source).toContain("support@signflow.app");
    }
    expect(privacy).toContain("Supabase");
    expect(flat(privacy)).toContain("full payment card details");
    expect(terms).toContain("visual-only");
    expect(flat(refund)).toContain("merchant of record");
  });
});
