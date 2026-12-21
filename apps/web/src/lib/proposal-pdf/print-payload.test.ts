import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import {
  CJK_FONT_PATH,
  cjkFontFaceRules,
  imageFetchCredentials,
  imageInlineTargetSize,
  INLINE_IMAGE_MAX_EDGE_PX,
} from "./print-payload";

const site = "https://signflow.example";
const page = `${site}/projects/42/proposal`;

it("sends the seller session cookie to same-origin asset proxies", () => {
  expect(
    imageFetchCredentials(
      "/api/projects/42/assets/".concat("a".repeat(64)),
      page,
      site,
    ),
  ).toBe("include");
  expect(
    imageFetchCredentials(`${site}/project-assets/sign-waterdrop-mask.png`, page, site),
  ).toBe("include");
});

it("omits credentials for cross-origin signed storage URLs", () => {
  expect(
    imageFetchCredentials(
      "https://project.supabase.co/storage/v1/object/sign/assets/day.png?token=abc",
      page,
      site,
    ),
  ).toBe("omit");
  expect(
    imageFetchCredentials(
      "https://project.supabase.co/storage/v1/render/image/sign/assets/night.png?token=abc",
      page,
      site,
    ),
  ).toBe("omit");
});

it("omits credentials for a relative URL on another origin", () => {
  expect(imageFetchCredentials("//cdn.example.com/day.png", page, site)).toBe(
    "omit",
  );
});

it("omits credentials for a malformed source instead of throwing", () => {
  expect(imageFetchCredentials("http://[", page, site)).toBe("omit");
});

it("leaves images that already fit the print edge byte-for-byte unchanged", () => {
  expect(imageInlineTargetSize(800, 600)).toBeNull();
  expect(imageInlineTargetSize(1024, 1024)).toBeNull();
  expect(imageInlineTargetSize(3000, 200, 3000)).toBeNull();
});

it("bounds the longest edge while preserving the aspect ratio", () => {
  expect(imageInlineTargetSize(4032, 3024)).toEqual({
    width: INLINE_IMAGE_MAX_EDGE_PX,
    height: 768,
  });
  expect(imageInlineTargetSize(1500, 3000)).toEqual({ width: 512, height: 1024 });
  expect(imageInlineTargetSize(2000, 1000, 500)).toEqual({
    width: 500,
    height: 250,
  });
});

it("never enlarges and rejects malformed image dimensions", () => {
  expect(imageInlineTargetSize(0, 100)).toBeNull();
  expect(imageInlineTargetSize(100, -5)).toBeNull();
  expect(imageInlineTargetSize(Number.NaN, 100)).toBeNull();
  expect(imageInlineTargetSize(100, 100, 0)).toBeNull();
  expect(imageInlineTargetSize(100, 100, Number.POSITIVE_INFINITY)).toBeNull();
});

it("ships a self-hosted CJK font so printed Chinese is not tofu", () => {
  const fontPath = join(process.cwd(), "public", CJK_FONT_PATH);
  expect(CJK_FONT_PATH).toBe(
    "/fonts/cjk/noto-sans-sc-chinese-simplified-400-normal.woff2",
  );
  expect(existsSync(fontPath)).toBe(true);
  // A real Simplified Chinese face is far larger than a truncated placeholder.
  expect(statSync(fontPath).size).toBeGreaterThan(500_000);
});

it("declares the CJK face at exact weights so Chromium selects it for Chinese", () => {
  const rules = cjkFontFaceRules();
  expect(rules).toHaveLength(4);
  expect(rules.map((rule) => rule.match(/font-weight: (\d+);/)![1])).toEqual([
    "400",
    "500",
    "600",
    "700",
  ]);
  // A 100 900 range face loses to Inter's exact-weight face for body text.
  expect(rules.join("\n")).not.toContain("100 900");
  for (const rule of rules) {
    expect(rule).toContain(`url("${CJK_FONT_PATH}")`);
    expect(rule).toContain("unicode-range:");
    expect(rule).toContain("U+4E00-9FFF");
  }
});
