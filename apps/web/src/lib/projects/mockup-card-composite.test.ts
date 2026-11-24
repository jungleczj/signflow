import sharp from "sharp";
import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { mergeMockupCard } from "./mockup-card-composite";

const frame = { width: 8, height: 4 };
const oldRegion = { left: 2, top: 1, width: 2, height: 2 };
const newRegion = { left: 5, top: 1, width: 2, height: 2 };
const artworkRegion = { left: 0, top: 0, width: 2, height: 2 };

function fill(pixels: Buffer, region: typeof oldRegion, value: number) {
  for (let y = region.top; y < region.top + region.height; y++) {
    pixels.fill(
      value,
      (y * frame.width + region.left) * 3,
      (y * frame.width + region.left + region.width) * 3,
    );
  }
}

function png(pixels: Buffer, size = frame) {
  return sharp(pixels, { raw: { ...size, channels: 3 } })
    .png()
    .toBuffer();
}

it.each(["DAY", "NIGHT"] as const)(
  "adds then moves text on the saved %s Artwork frame",
  async (mode) => {
    const clean = mode === "DAY" ? 175 : 24;
    const artwork = Buffer.alloc(frame.width * frame.height * 3, clean);
    fill(artwork, artworkRegion, 91);
    const candidate = Buffer.alloc(artwork.length, 200);
    const first = await mergeMockupCard({
      ...frame,
      previous: await png(artwork),
      rendered: await png(candidate),
      nextRegion: oldRegion,
      protectedRegions: [artworkRegion],
    });
    const expected = Buffer.from(artwork);
    fill(expected, oldRegion, 200);
    expect(await sharp(first.image).raw().toBuffer()).toEqual(expected);

    candidate.fill(105);
    const second = await mergeMockupCard({
      ...frame,
      previous: first.image,
      rendered: await png(candidate),
      replaced: { region: oldRegion, underlay: first.underlay },
      nextRegion: newRegion,
      protectedRegions: [artworkRegion],
    });
    const moved = Buffer.from(artwork);
    fill(moved, newRegion, 105);
    expect(await sharp(second.image).raw().toBuffer()).toEqual(moved);
  },
);

it("does not replace a region covering an existing different card", async () => {
  const image = await png(Buffer.alloc(frame.width * frame.height * 3));
  await expect(
    mergeMockupCard({
      ...frame,
      previous: image,
      rendered: image,
      nextRegion: { left: 1, top: 1, width: 3, height: 2 },
      protectedRegions: [artworkRegion],
    }),
  ).rejects.toThrow("MOCKUP_CARD_REGION_OVERLAP");
});
