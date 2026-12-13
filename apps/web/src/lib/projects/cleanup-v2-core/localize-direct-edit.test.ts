import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { localizeDirectEdit } from "./localize-direct-edit";

async function fixture() {
  const width = 360, height = 260;
  const original = Buffer.alloc(width * height * 4);
  const generated = Buffer.alloc(original.length);
  const expected = Buffer.alloc(original.length);
  const boxes = [
    { left: 12, top: 16, right: 144, bottom: 54, shift: 36 },
    { left: 216, top: 202, right: 348, bottom: 240, shift: 20 },
  ];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const panel = boxes.find(b => x >= b.left && x < b.right && y >= b.top && y < b.bottom);
    const texture = (x + y) % 5 - 2;
    const paint = panel ? [74 + texture, 84 + texture, 97 + texture] : [140 + texture, 130 + texture, 110 + texture];
    const letter = panel && x >= panel.left + 12 && x < panel.right - 12 &&
      (x - panel.left - 12) % 22 < 7 && y >= panel.top + 7 && y < panel.bottom - 9;
    const shadow = panel && x >= panel.left + 15 && x < panel.right - 9 &&
      (x - panel.left - 15) % 22 < 7 && y >= panel.top + 10 && y < panel.bottom - 6;
    const i = (y * width + x) * 4;
    original.set([...(letter ? [240, 241, 242] : shadow ? [31, 37, 44] : paint), 255], i);
    expected.set([...paint, 255], i);
    const unrelatedPatch = x >= 162 && x < 198 && y >= 104 && y < 138;
    generated.set([...paint.map(n => n + (panel?.shift ?? (unrelatedPatch ? 70 : 2))), 255], i);
  }
  const encode = (pixels: Buffer) => sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return { width, height, original, expected, source: await encode(original), candidate: await encode(generated) };
}

describe("local direct Cleanup compositing", () => {
  it("removes separated signs without including the large unchanged gap or changing either fascia", async () => {
    const f = await fixture();
    const result = await localizeDirectEdit(f.source, f.candidate, f.width, f.height, true);
    expect(result.accepted).toBe(true);
    if (!result.accepted) throw new Error(result.reason);
    const pixels = await sharp(result.bytes).ensureAlpha().raw().toBuffer();
    let protectedChanges = 0, residualPixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const covered = [0, 1, 2].some(c => f.original[i + c] !== f.expected[i + c]);
      if (covered) residualPixels += Number([0, 1, 2].some(c => Math.abs(pixels[i + c] - f.expected[i + c]) > 2));
      else protectedChanges += Number(!pixels.subarray(i, i + 4).equals(f.original.subarray(i, i + 4)));
    }
    expect(residualPixels).toBe(0);
    expect(protectedChanges).toBe(0);
  });

  it("does not publish an unchanged image as a successful cleanup", async () => {
    const f = await fixture();
    expect(await localizeDirectEdit(f.source, f.source, f.width, f.height, true)).toEqual({
      accepted: false, reason: "NO_LOCAL_REGION",
    });
  });
});
