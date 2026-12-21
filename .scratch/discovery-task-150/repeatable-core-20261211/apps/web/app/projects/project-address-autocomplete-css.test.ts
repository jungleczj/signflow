import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../globals.css", import.meta.url), "utf8");

describe("project address autocomplete styling", () => {
  it("left-aligns every visible part of an address suggestion", () => {
    expect(css).toMatch(
      /\.project-address-menu\s*>\s*button\s*{[^}]*text-align:\s*left;[^}]*}/s,
    );
    expect(css).toMatch(
      /\.project-address-menu\s*>\s*button\s*{[^}]*justify-items:\s*stretch;[^}]*}/s,
    );
    expect(css).toMatch(
      /\.project-address-menu\s*>\s*button\s*>\s*span\s*{[^}]*width:\s*100%;[^}]*justify-content:\s*flex-start;[^}]*text-align:\s*left;[^}]*}/s,
    );
    expect(css).toMatch(
      /\.project-address-menu\s+(?:strong|strong,\s*\.project-address-menu\s+small)[^{]*{[^}]*text-align:\s*left;[^}]*}/s,
    );
  });
});
