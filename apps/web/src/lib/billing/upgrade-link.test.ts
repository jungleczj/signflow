import { describe, expect, it } from "vitest";

import { PRICING_URL, pricingUrl, safeReturnPath } from "./upgrade-link";

describe("upgrade link", () => {
  it("returns the canonical pricing URL without a return target", () => {
    expect(pricingUrl()).toBe(PRICING_URL);
    expect(pricingUrl(null)).toBe(PRICING_URL);
  });

  it("encodes an internal return path before the pricing fragment", () => {
    expect(pricingUrl("/opportunities")).toBe(
      "https://signflow.cn/?next=%2Fopportunities#pricing",
    );
  });

  it("preserves query and hash in the return path", () => {
    expect(safeReturnPath("/projects/42?tab=map#top")).toBe(
      "/projects/42?tab=map#top",
    );
  });

  it("rejects absolute and protocol-relative URLs (open redirect)", () => {
    expect(safeReturnPath("https://evil.example")).toBeNull();
    expect(safeReturnPath("//evil.example/path")).toBeNull();
    expect(safeReturnPath("javascript:alert(1)")).toBeNull();
  });

  it("rejects backslashes and control characters", () => {
    expect(safeReturnPath("/\\evil.example")).toBeNull();
    expect(safeReturnPath("/path\nheader")).toBeNull();
  });

  it("does not append an unsafe return target", () => {
    expect(pricingUrl("//evil.example")).toBe(PRICING_URL);
  });
});
