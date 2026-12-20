import { describe, expect, it } from "vitest";
import sharp from "sharp";

import { findArtworkAlphaBounds } from "./artwork-alpha-bounds";

async function findBoundsInEncodedArtwork(bytes: Buffer) {
  const decoded = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return findArtworkAlphaBounds({
    width: decoded.info.width,
    height: decoded.info.height,
    data: Uint8ClampedArray.from(decoded.data),
  });
}

describe("findArtworkAlphaBounds", () => {
  it("returns the tight normalized rectangle around visible pixels", () => {
    const data = new Uint8ClampedArray(6 * 4 * 4);
    data[(1 * 6 + 2) * 4 + 3] = 255;
    data[(2 * 6 + 4) * 4 + 3] = 255;

    expect(findArtworkAlphaBounds({ width: 6, height: 4, data })).toEqual({
      left: 2 / 6,
      top: 1 / 4,
      width: 3 / 6,
      height: 2 / 4,
    });
  });

  it("finds the visible bounds inside a transparent PNG canvas", async () => {
    const width = 120;
    const height = 60;
    const raw = Buffer.alloc(width * height * 4);

    for (let y = 15; y < 45; y += 1) {
      for (let x = 20; x < 100; x += 1) {
        const offset = (y * width + x) * 4;
        raw[offset] = 32;
        raw[offset + 1] = 96;
        raw[offset + 2] = 224;
        raw[offset + 3] = 255;
      }
    }
    raw[(15 * width + 20) * 4 + 3] = 16;

    const png = await sharp(raw, {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toBuffer();

    await expect(findBoundsInEncodedArtwork(png)).resolves.toEqual({
      left: 20 / width,
      top: 15 / height,
      width: 80 / width,
      height: 30 / height,
    });
  });

  it("bounds all visible vector pieces inside a transparent SVG canvas", async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><circle cx="45" cy="40" r="15" fill="#2060e0"/><path fill="#2060e0" d="M80 25h90v30H80z"/></svg>',
    );

    await expect(findBoundsInEncodedArtwork(svg)).resolves.toEqual({
      left: 30 / 200,
      top: 25 / 80,
      width: 140 / 200,
      height: 30 / 80,
    });
  });

  it("includes every partially transparent pixel by default, even alpha 1", () => {
    const data = new Uint8ClampedArray(8 * 6 * 4);
    for (let y = 2; y <= 3; y += 1) {
      for (let x = 2; x <= 5; x += 1) {
        data[(y * 8 + x) * 4 + 3] = 255;
      }
    }
    data[3] = 1;
    data[(5 * 8 + 7) * 4 + 3] = 16;

    expect(findArtworkAlphaBounds({ width: 8, height: 6, data })).toEqual({
      left: 0,
      top: 0,
      width: 1,
      height: 1,
    });
  });

  it("returns no visible bounds when all pixels are transparent", () => {
    expect(
      findArtworkAlphaBounds({
        width: 2,
        height: 2,
        data: new Uint8ClampedArray(2 * 2 * 4),
      }),
    ).toBeNull();
  });

  it("retains faint graphics unless an explicit threshold excludes them", () => {
    const data = new Uint8ClampedArray(2 * 2 * 4);
    for (let pixel = 0; pixel < 4; pixel += 1) data[pixel * 4 + 3] = 16;

    expect(findArtworkAlphaBounds({ width: 2, height: 2, data })).toEqual({
      left: 0,
      top: 0,
      width: 1,
      height: 1,
    });
    expect(findArtworkAlphaBounds({ width: 2, height: 2, data }, 16)).toBeNull();
  });

  it("excludes alpha values at or below the requested threshold", () => {
    const data = new Uint8ClampedArray(3 * 2 * 4);
    data[3] = 16;
    data[(1 * 3 + 2) * 4 + 3] = 17;

    expect(findArtworkAlphaBounds({ width: 3, height: 2, data }, 16)).toEqual({
      left: 2 / 3,
      top: 1 / 2,
      width: 1 / 3,
      height: 1 / 2,
    });
  });

  it("rejects malformed or missing decoded pixel buffers", () => {
    for (const data of [new Uint8ClampedArray(3), new Uint8ClampedArray(0)]) {
      expect(() =>
        findArtworkAlphaBounds({ width: 2, height: 2, data }),
      ).toThrow("ARTWORK_ALPHA_IMAGE_INVALID");
    }
  });
});
