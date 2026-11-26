import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const cssPath = new URL("./globals.css", import.meta.url);

describe("shared application shell navigation", () => {
  it("keeps desktop and tablet navigation fixed while only main content scrolls", async () => {
    const css = await readFile(cssPath, "utf8");

    expect(css).toMatch(
      /\.sidebar \{\s*position: fixed;\s*left: 0;\s*top: 0;\s*bottom: 0;\s*width: 320px;\s*height: 100dvh;[\s\S]*?overflow-y: auto;/,
    );
    expect(css).toMatch(/\.app-column \{\s*grid-column: 2;\s*min-width: 0;/);
    expect(css).toMatch(
      /@media \(max-width: 1023px\)[\s\S]*?\.sidebar \{\s*width: 64px;\s*padding-inline: 9px;/,
    );
    expect(css).not.toMatch(/\.sidebar \{\s*position: sticky;/);
  });

  it("keeps the equivalent mobile navigation fixed", async () => {
    const css = await readFile(cssPath, "utf8");

    expect(css).toMatch(
      /@media \(max-width: 767px\)[\s\S]*?\.sidebar \{\s*display: none;\s*\}[\s\S]*?\.mobile-nav \{\s*position: fixed;/,
    );
  });
});
