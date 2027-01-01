import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { MockupTextLineInput } from "@signflow/vertical-signage";

import { renderMockupTextPath } from "./mockup-text-path";
import { prepareMockupTextComposition } from "./mockup-text-prepare";

function line(patch: Partial<MockupTextLineInput> = {}): MockupTextLineInput {
  return {
    id: "line-1",
    text: "SignFlow",
    signType: "Channel Letters",
    fontFamily: "Inter",
    fontWeight: 400,
    outline: 0,
    spacing: 0,
    lighting: "Halo",
    mount: "Flush Mount",
    material: "Acrylic",
    faceColor: "#12AB34",
    returnColor: "#000000",
    ledColor: "#FFFFFF",
    placement: {
      centerX: 0.5,
      centerY: 0.35,
      widthRatio: 0.4,
      rotationDegrees: 0,
    },
    ...patch,
  };
}

async function raster(svg: string) {
  return sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}

describe("deterministic Mockup text paths", () => {
  const displayFonts = [
    ["Anton", "anton/Anton-Regular.ttf"],
    ["Bebas Neue", "bebas-neue/BebasNeue-Regular.ttf"],
    ["Lobster", "lobster/Lobster-Regular.ttf"],
    ["Pacifico", "pacifico/Pacifico-Regular.ttf"],
    ["Alfa Slab One", "alfa-slab-one/AlfaSlabOne-Regular.ttf"],
  ] as const;

  it.each(displayFonts)(
    "publishes the real bundled %s Regular outlines with its exact font hash",
    async (fontFamily, file) => {
      const input = line({ fontFamily, text: "AV Signs jg", outline: 2 });
      const result = await renderMockupTextPath(input);
      const bytes = await readFile(resolve("public/fonts", file));
      expect(result.fontHash).toBe(
        createHash("sha256").update(bytes).digest("hex"),
      );
      expect(result.svg).toContain("<path ");
      expect(result.svg).not.toMatch(/<(?:text|font|image)\b|(?:href|style)=/i);
      const { data, info } = await raster(result.svg);
      expect(info.width).toBe(result.widthPixels);
      expect(info.height).toBe(result.heightPixels);
      expect(data.some((value, index) => index % 4 === 3 && value > 0)).toBe(
        true,
      );
      expect(await renderMockupTextPath(input)).toEqual(result);
      const tracked = await renderMockupTextPath({ ...input, spacing: 0.1 });
      expect(tracked.widthPixels).toBeGreaterThan(result.widthPixels);
      expect(tracked.fontHash).toBe(result.fontHash);
    },
  );

  it.each(displayFonts)(
    "resolves every requested weight for %s to its one real bundled cut without synthesis",
    async (fontFamily, file) => {
      const regular = await renderMockupTextPath(line({ fontFamily }));
      const bytes = await readFile(resolve("public/fonts", file));
      const regularHash = createHash("sha256").update(bytes).digest("hex");
      for (const fontWeight of [300, 500, 600, 700, 800, 900] as const) {
        const result = await renderMockupTextPath(
          line({ fontFamily, fontWeight }),
        );
        expect(result.fontHash).toBe(regularHash);
        expect(result.pathHash).toBe(regular.pathHash);
        expect(result.svg).toContain("<path ");
      }
    },
  );

  it.each(displayFonts)(
    "prepares %s as consumable path artwork with the selected family frozen",
    async (fontFamily) => {
      const prepared = await prepareMockupTextComposition({
        photoWidth: 1000,
        photoHeight: 600,
        textLines: [line({ fontFamily, text: "SIGN SHOP" })],
        artworkElements: [],
      });
      expect(prepared.composition.textLines[0].fontFamily).toBe(fontFamily);
      expect(prepared.composition.textLines[0].fontWeight).toBe(400);
      expect(prepared.composition.textLines[0].fontHash).toMatch(
        /^[a-f0-9]{64}$/,
      );
      expect(prepared.svg).toContain("<path ");
      expect(prepared.svg).not.toContain("<text");
      expect((await raster(prepared.svg)).info.width).toBe(
        prepared.composition.widthPixels,
      );
    },
  );

  it("publishes a real rasterizable path-only SVG with the chosen face color", async () => {
    const result = await renderMockupTextPath(line());
    expect(result.svg).toContain("<path ");
    expect(result.svg).not.toMatch(
      /<(?:text|font|script|image|foreignObject)\b|(?:href|style)=|url\(/i,
    );
    const { data, info } = await raster(result.svg);
    expect(info.width).toBe(result.widthPixels);
    expect(info.height).toBe(result.heightPixels);
    const opaque = Array.from(
      { length: info.width * info.height },
      (_, pixel) => pixel * 4,
    ).find((offset) => data[offset + 3] === 255);
    expect(opaque).toBeDefined();
    expect([...data.subarray(opaque!, opaque! + 3)]).toEqual([18, 171, 52]);
  });

  it("binds hashes to the exact existing font bytes and published SVG", async () => {
    const first = await renderMockupTextPath(line());
    const again = await renderMockupTextPath(line());
    expect(again).toEqual(first);
    expect(first.fontHash).toBe(
      "1b08e7fc267a5c7e1d614100f604b83e7e8a0be241f0f288faa2b3ac93a683ba",
    );
    expect(first.pathHash).toBe(
      createHash("sha256").update(first.svg).digest("hex"),
    );
    const changed = await renderMockupTextPath(line({ text: "SignFlow!" }));
    expect(changed.fontHash).toBe(first.fontHash);
    expect(changed.pathHash).not.toBe(first.pathHash);
  });

  it.each([
    [400, "1b08e7fc267a5c7e1d614100f604b83e7e8a0be241f0f288faa2b3ac93a683ba"],
    [500, "8c883f63b2c4157d997319f2c8bc6995ed4357ef371940d31ca159004a4aae63"],
    [600, "e7a1aaf7eda9f2fad4131725fa556265ec75ca7b2d756260173a040363e8d4f7"],
    [700, "b37284b5701b6b168dfc770aa1a4ac492106422fd3ba76bc7641e37434e8019c"],
  ] as const)(
    "loads the actual %i font rather than synthesizing its weight",
    async (fontWeight, fontHash) => {
      expect((await renderMockupTextPath(line({ fontWeight }))).fontHash).toBe(
        fontHash,
      );
    },
  );

  it.each(["../../private-font", "Inter; serif", "Comic Sans MS"])(
    "rejects unbundled family %s without a cross-family substitute",
    async (fontFamily) => {
      await expect(
        Reflect.apply(renderMockupTextPath, undefined, [
          { ...line(), fontFamily },
        ]),
      ).rejects.toThrow("MOCKUP_TEXT_FONT_UNAVAILABLE");
    },
  );

  const bundledFamilies = [
    ["Arial", "arial/Arial-Regular.ttf", "arial/Arial-Bold.ttf", "arial/Arial-Black.ttf"],
    ["Georgia", "georgia/Georgia-Regular.ttf", "georgia/Georgia-Bold.ttf", null],
  ] as const;

  it.each(bundledFamilies)(
    "publishes real bundled %s outlines for the selected family",
    async (fontFamily, regularFile, boldFile, blackFile) => {
      const result = await renderMockupTextPath(line({ fontFamily }));
      const bytes = await readFile(resolve("public/fonts", regularFile));
      expect(result.fontHash).toBe(
        createHash("sha256").update(bytes).digest("hex"),
      );
      expect(result.svg).toContain("<path ");
      expect(result.svg).not.toMatch(/<(?:text|font|image)\b|(?:href|style)=/i);
      const regularHash = result.fontHash;
      const bold = await renderMockupTextPath(line({ fontFamily, fontWeight: 700 }));
      const boldBytes = await readFile(resolve("public/fonts", boldFile));
      expect(bold.fontHash).toBe(
        createHash("sha256").update(boldBytes).digest("hex"),
      );
      expect(bold.fontHash).not.toBe(regularHash);
      if (blackFile) {
        const black = await renderMockupTextPath(
          line({ fontFamily, fontWeight: 900 }),
        );
        const blackBytes = await readFile(resolve("public/fonts", blackFile));
        expect(black.fontHash).toBe(
          createHash("sha256").update(blackBytes).digest("hex"),
        );
      }
      expect((await renderMockupTextPath(line({ fontFamily }))).fontHash).toBe(
        regularHash,
      );
    },
  );

  it.each([
    ["Inter", 300, 400],
    ["Inter", 800, 700],
    ["Inter", 900, 700],
    ["Arial", 500, 400],
    ["Arial", 600, 700],
    ["Arial", 800, 900],
    ["Georgia", 500, 400],
    ["Georgia", 900, 700],
  ] as const)(
    "falls back %s weight %i to the nearest real cut %i",
    async (fontFamily, fontWeight, realWeight) => {
      const result = await renderMockupTextPath(line({ fontFamily, fontWeight }));
      const exact = await renderMockupTextPath(
        line({ fontFamily, fontWeight: realWeight }),
      );
      expect(result.fontHash).toBe(exact.fontHash);
      expect(result.pathHash).toBe(exact.pathHash);
      expect(result.svg).toContain("<path ");
    },
  );

  it.each(["中", "😀"])(
    "rejects absent glyphs in %s instead of publishing a fallback or .notdef",
    async (text) => {
      await expect(renderMockupTextPath(line({ text }))).rejects.toThrow(
        "MOCKUP_TEXT_GLYPH_UNAVAILABLE",
      );
    },
  );

  it.each(["سلام", "שלט", "shop سلام"])(
    "rejects unverified RTL layout for %s",
    async (text) => {
      await expect(renderMockupTextPath(line({ text }))).rejects.toThrow(
        "MOCKUP_TEXT_DIRECTION_UNSUPPORTED",
      );
    },
  );

  it.each(["A\u200dB", "A\u202eB", "A\nB", "A\tB"])(
    "rejects invisible formatting or control characters in %j",
    async (text) => {
      await expect(renderMockupTextPath(line({ text }))).rejects.toThrow(
        "MOCKUP_TEXT_CONTROL_UNSUPPORTED",
      );
    },
  );

  it.each(["", "   ", "x".repeat(201)])(
    "rejects an empty or over-limit line",
    async (text) => {
      await expect(renderMockupTextPath(line({ text }))).rejects.toThrow(
        "MOCKUP_TEXT_INPUT_INVALID",
      );
    },
  );

  it.each([
    { outline: Number.NaN },
    { outline: -1 },
    { outline: 11 },
    { spacing: Number.POSITIVE_INFINITY },
    { spacing: -0.051 },
    { spacing: 0.151 },
    { stackSpacing: Number.NaN },
    { stackSpacing: 0.799 },
    { stackSpacing: 2.501 },
    { faceColor: '#000000"><script>' },
  ])("rejects malformed path parameters %j", async (patch) => {
    await expect(renderMockupTextPath(line(patch))).rejects.toThrow(
      "MOCKUP_TEXT_INPUT_INVALID",
    );
  });

  it("keeps full-run AV kerning rather than summing separately shaped letters", async () => {
    const [av, a, v] = await Promise.all([
      renderMockupTextPath(line({ text: "AV" })),
      renderMockupTextPath(line({ text: "A" })),
      renderMockupTextPath(line({ text: "V" })),
    ]);
    expect(av.widthPixels).toBeLessThan(a.widthPixels + v.widthPixels - 10);
  });

  it("centers upright letters on one axis with the selected baseline spacing", async () => {
    const input = line({ text: "WI", stackSpacing: 1.2 });
    const stack = await renderMockupTextPath(input);
    const wide = await renderMockupTextPath(line({ text: "W" }));
    expect(stack.widthPixels).toBe(wide.widthPixels);
    expect(stack.heightPixels).toBe(wide.heightPixels + 120);
    expect(stack.fontHash).toBe(wide.fontHash);
    expect(await renderMockupTextPath({ ...input, spacing: 0.1 })).toEqual(
      stack,
    );
    const { data, info } = await raster(stack.svg);
    const rowCenter = (top: number) => {
      const columns = [];
      for (let y = top; y < top + wide.heightPixels; y++) {
        for (let x = 0; x < info.width; x++) {
          if (data[(y * info.width + x) * 4 + 3]) columns.push(x);
        }
      }
      return (Math.min(...columns) + Math.max(...columns)) / 2;
    };
    expect(Math.abs(rowCenter(0) - rowCenter(120))).toBeLessThanOrEqual(1);
  });

  it("keeps combining marks attached and gives a space its own blank row", async () => {
    const first = await renderMockupTextPath(line({ text: "x\u0301" }));
    const compact = await renderMockupTextPath(
      line({ text: "x\u0301x", stackSpacing: 0.8 }),
    );
    const blank = await renderMockupTextPath(
      line({ text: "x\u0301 x", stackSpacing: 2.5 }),
    );
    expect(compact.heightPixels).toBe(first.heightPixels + 80);
    expect(blank.heightPixels).toBe(first.heightPixels + 500);
    expect(blank.widthPixels).toBe(first.widthPixels);
    expect(blank.pathHash).not.toBe(compact.pathHash);
    const padded = await renderMockupTextPath(
      line({ text: " x\u0301 ", stackSpacing: 1.2 }),
    );
    expect(padded.heightPixels).toBe(first.heightPixels + 240);
  });

  it("keeps the last letter when a tall stack is scaled and embedded", async () => {
    const input = line({
      text: "W".repeat(200),
      stackSpacing: 2.5,
      placement: { ...line().placement, widthRatio: 0.01, centerY: 0.5 },
    });
    const prepared = await prepareMockupTextComposition({
      photoWidth: 1000,
      photoHeight: 6000,
      textLines: [input],
      artworkElements: [],
    });
    const stack = prepared.linePreviews[0];
    expect(stack.heightPixels).toBe(4096);
    expect(stack.widthPixels).toBeGreaterThan(0);
    expect(prepared.composition.textLines[0].stackSpacing).toBe(2.5);
    const { data, info } = await raster(prepared.svg);
    const lastRows = data.subarray(-info.width * 4 * 8);
    expect(lastRows.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
  });

  it("adds tracking once between grapheme clusters and keeps a combining mark attached", async () => {
    const [plain, accented, tracked] = await Promise.all([
      renderMockupTextPath(line({ text: "xx" })),
      renderMockupTextPath(line({ text: "x\u0301x" })),
      renderMockupTextPath(line({ text: "x\u0301x", spacing: 0.1 })),
    ]);
    expect(accented.widthPixels).toBe(plain.widthPixels);
    expect(accented.heightPixels).toBeGreaterThan(plain.heightPixels);
    expect(tracked.widthPixels - accented.widthPixels).toBe(10);
    const firstCluster = async (svg: string) =>
      sharp(Buffer.from(svg))
        .extract({ left: 0, top: 0, width: 50, height: accented.heightPixels })
        .ensureAlpha()
        .raw()
        .toBuffer();
    expect(await firstCluster(tracked.svg)).toEqual(
      await firstCluster(accented.svg),
    );
  });

  it("preserves an outline, bearings and descenders without touching image borders", async () => {
    const [plain, outlined] = await Promise.all([
      renderMockupTextPath(line({ text: "jÁg" })),
      renderMockupTextPath(line({ text: "jÁg", outline: 10 })),
    ]);
    expect(outlined.widthPixels).toBeGreaterThan(plain.widthPixels);
    expect(outlined.heightPixels).toBeGreaterThan(plain.heightPixels);
    const { data, info } = await raster(outlined.svg);
    for (let x = 0; x < info.width; x++) {
      expect(data[x * 4 + 3]).toBe(0);
      expect(data[((info.height - 1) * info.width + x) * 4 + 3]).toBe(0);
    }
    for (let y = 0; y < info.height; y++) {
      expect(data[y * info.width * 4 + 3]).toBe(0);
      expect(data[(y * info.width + info.width - 1) * 4 + 3]).toBe(0);
    }
  });

  it("shrinks a long line proportionally within the 4096-pixel limit", async () => {
    const result = await renderMockupTextPath(
      line({ text: "W".repeat(200), outline: 10, spacing: 0.15 }),
    );
    expect(result.widthPixels).toBe(4096);
    expect(result.heightPixels).toBeGreaterThan(0);
    expect(result.heightPixels).toBeLessThan(40);
    expect((await raster(result.svg)).info.width).toBe(4096);
  });

  it("treats XML punctuation as glyph geometry and never emits user markup", async () => {
    const result = await renderMockupTextPath(line({ text: "<&\"'>" }));
    expect(result.svg).not.toContain("&quot;");
    expect(result.svg).not.toMatch(/<(?:text|script)\b/);
    expect((await raster(result.svg)).data.some((channel) => channel > 0)).toBe(
      true,
    );
  });
});
