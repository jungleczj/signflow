import { DEFAULT_CABINET } from "@signflow/vertical-signage/mockup-cabinet";
import { expect, it } from "vitest";
import type { TextLine } from "./mockup-text-lines-model";
import { createTextLine } from "./mockup-text-lines-model";
import {
  textLinePreviewArtwork,
  textPreviewCanvasLayout,
  stackedTextPreviewLayout,
  textDraftOverlayIds,
} from "./mockup-text-preview";

function line(text: string): TextLine {
  return { ...createTextLine("local-line"), text, fontFamily: "Arial" };
}

it("keeps negative glyph bearings, tall accents and descenders inside the preview", () => {
  const layout = textPreviewCanvasLayout(
    [{ advance: 80, left: 16, right: 91, ascent: 115, descent: 29 }],
    10,
    0,
  );
  expect(layout.originX - 16 - 5).toBeGreaterThanOrEqual(0);
  expect(layout.baseline - 115 - 5).toBeGreaterThanOrEqual(0);
  expect(layout.originX + 91 + 5).toBeLessThanOrEqual(layout.width);
  expect(layout.baseline + 29 + 5).toBeLessThanOrEqual(layout.height);
});

it("adds spacing only between glyphs and preserves negative tracking bounds", () => {
  const glyph = { advance: 80, left: 0, right: 80, ascent: 90, descent: 20 };
  const regular = textPreviewCanvasLayout([glyph, glyph], 0, 0);
  const spaced = textPreviewCanvasLayout([glyph, glyph], 0, 10);
  const tight = textPreviewCanvasLayout([glyph, glyph], 0, -20);
  expect(spaced.width - regular.width).toBe(10);
  expect(tight.width - regular.width).toBe(-20);
  expect(spaced.positions).toEqual([0, 90]);
});

it("caps visual preview pixels without inventing physical dimensions", () => {
  const glyph = { advance: 150, left: 0, right: 155, ascent: 100, descent: 20 };
  const layout = textPreviewCanvasLayout(
    Array.from({ length: 200 }, () => glyph),
    8,
    30,
  );
  expect(layout.width).toBeLessThanOrEqual(4096);
  expect(layout.scale).toBeLessThan(1);
  expect(layout.height).toBeGreaterThan(0);
  expect(layout).not.toHaveProperty("widthInches");
  expect(layout).not.toHaveProperty("pixelsPerInch");
});

it("returns no artwork for empty text without needing a browser", async () => {
  expect(await textLinePreviewArtwork(line(" \t\n "))).toBeNull();
});

it("fails explicitly for real text when browser rendering is unavailable", async () => {
  await expect(textLinePreviewArtwork(line("Real sign"))).rejects.toThrow(
    "TEXT_PREVIEW_CANVAS_UNAVAILABLE",
  );
});

it("centers vertical letters and scales long layouts without changing tracking", () => {
  const glyph = { advance: 80, left: 0, right: 80, ascent: 75, descent: 5 };
  const narrow = { ...glyph, advance: 30, right: 30 };
  const stack = stackedTextPreviewLayout([glyph, narrow, glyph], 0, 120);
  expect(stack.positions).toEqual([-40, -15, -40]);
  expect(stack.width).toBe(88);
  expect(stack.height).toBe(328);
  const long = stackedTextPreviewLayout(
    Array.from({ length: 200 }, () => glyph),
    0,
    240,
  );
  expect(long.height).toBeLessThanOrEqual(4096);
  expect(long.scale).toBeLessThan(1);
  const original = line("MUSE");
  const changed = { ...original, stackSpacing: 1.2 };
  expect(textDraftOverlayIds([changed], [original])).toEqual([
    "text-line:local-line",
  ]);
  expect(textDraftOverlayIds([changed], [{ ...changed }])).toEqual([]);
});

it("only overlays actual text, ink or active cabinet changes after generation", () => {
  const draft: TextLine = {
    ...line("Muse Coffee"),
    signType: "Cabinet/Lightbox Sign",
    faceColor: "#599aca",
  };
  const saved = {
    ...draft,
    faceColor: "#599ACA",
    returnColor: "#38434F",
    ledColor: "#FFFFFF",
    lighting: "Front-lit" as const,
    cabinet: DEFAULT_CABINET,
  };
  const id = "text-line:local-line";
  const layers = (width: number) =>
    new Map([
      [
        id,
        {
          value: {
            ...DEFAULT_CABINET,
            faceColor: "#ffffff",
            width,
            railWidth: 95,
          },
        },
      ],
    ]);
  expect(textDraftOverlayIds([draft], [saved])).toEqual([]);
  expect(textDraftOverlayIds([draft], [saved], layers(72))).toEqual([]);
  expect(textDraftOverlayIds([draft], [saved], layers(80))).toEqual([id]);
  expect(textDraftOverlayIds([{ ...draft, text: "Muse" }], [saved])).toEqual([
    id,
  ]);
  expect(
    textDraftOverlayIds([{ ...draft, faceColor: "#fff5de" }], [saved]),
  ).toEqual([id]);
});
