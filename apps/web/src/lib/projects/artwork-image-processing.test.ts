import { describe, expect, it } from "vitest";

import {
  cropArtworkRgba,
  extractChromaticLogoForeground,
  extractLuminanceForeground,
  removeEdgeConnectedBackground,
  removeSampledBackground,
  type ArtworkRgbaImage,
} from "./artwork-image-processing";

function image(
  width: number,
  height: number,
  color: readonly [number, number, number, number],
): ArtworkRgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data.set(color, index * 4);
  }
  return { width, height, data };
}

function pixel(image: ArtworkRgbaImage, x: number, y: number) {
  const offset = (y * image.width + x) * 4;
  return [...image.data.slice(offset, offset + 4)];
}

describe("artwork image processing", () => {
  it("crops an RGBA image to normalized bounds without changing pixels", () => {
    const source = image(4, 3, [0, 0, 0, 255]);
    source.data.set([255, 0, 0, 255], (1 * source.width + 2) * 4);

    const cropped = cropArtworkRgba(source, {
      x: 0.25,
      y: 1 / 3,
      width: 0.5,
      height: 2 / 3,
    });

    expect(cropped).toEqual({
      width: 2,
      height: 2,
      data: expect.any(Uint8ClampedArray),
    });
    expect(pixel(cropped, 1, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(cropped, 0, 0)).toEqual([0, 0, 0, 255]);
  });

  it("removes only edge-connected near-background pixels and preserves enclosed white artwork", () => {
    const source = image(5, 5, [250, 250, 250, 255]);
    for (let y = 1; y < 4; y += 1) {
      for (let x = 1; x < 4; x += 1) {
        source.data.set([20, 40, 80, 255], (y * source.width + x) * 4);
      }
    }
    source.data.set([250, 250, 250, 255], (2 * source.width + 2) * 4);

    const result = removeEdgeConnectedBackground(source);

    expect(result.removedPixelCount).toBe(16);
    expect(pixel(result.image, 0, 0)[3]).toBe(0);
    expect(pixel(result.image, 2, 2)).toEqual([250, 250, 250, 255]);
    expect(pixel(result.image, 1, 1)).toEqual([20, 40, 80, 255]);
  });

  it("removes a textured dark backdrop around bright lettering", () => {
    const size = 40;
    const source = image(size, size, [70, 52, 38, 255]);
    // Vary the backdrop so edge-connected fill cannot treat it as flat.
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const grain = (x * 7 + y * 11) % 5;
        source.data.set(
          [70 + grain, 52 + grain, 38 + grain, 255],
          (y * size + x) * 4,
        );
      }
    }
    // Bright logo lettering band across the middle rows.
    for (let y = 18; y <= 20; y += 1) {
      for (let x = 10; x <= 30; x += 1) {
        source.data.set([235, 228, 214, 255], (y * size + x) * 4);
      }
    }

    const result = extractLuminanceForeground(source);

    expect(result.removedPixelCount).toBeGreaterThan(source.width * source.height * 0.5);
    expect(result.image.data[(19 * size + 20) * 4 + 3]).toBe(255);
    expect(result.image.data[0]).toBe(70);
    expect(result.image.data[3]).toBe(0);
  });

  it("leaves an already transparent artwork unchanged when no opaque edge background exists", () => {
    const source = image(2, 2, [0, 0, 0, 0]);

    const result = removeEdgeConnectedBackground(source);

    expect(result.removedPixelCount).toBe(0);
    expect(result.image).toEqual(source);
  });

  it("does not turn opaque edge content into background when the edge has no uniform color", () => {
    const source = image(3, 3, [0, 0, 0, 255]);
    for (let y = 0; y < source.height; y += 1) {
      for (let x = 0; x < source.width; x += 1) {
        const offset = (y * source.width + x) * 4;
        source.data.set(
          [x * 80 + 15, y * 80 + 15, (x + y) * 20 + 15, 255],
          offset,
        );
      }
    }
    source.data.set([0, 0, 255, 255], 4 * 4);

    const result = removeEdgeConnectedBackground(source, { tolerance: 8 });

    expect(pixel(result.image, 0, 0)).toEqual([15, 15, 15, 255]);
    expect(pixel(result.image, 1, 1)).toEqual([0, 0, 255, 255]);
    expect(result.removedPixelCount).toBe(0);
  });

  it("removes an opaque remnant selected after cropping transparent artwork without erasing the white mark", () => {
    const source = image(8, 6, [0, 0, 0, 0]);
    for (let y = 1; y < 5; y += 1) {
      for (let x = 1; x < 6; x += 1) {
        source.data.set([218, 218, 218, 255], (y * source.width + x) * 4);
      }
    }
    source.data.set([255, 255, 255, 255], (2 * source.width + 3) * 4);
    source.data.set([255, 255, 255, 255], (3 * source.width + 3) * 4);
    const cropped = cropArtworkRgba(source, {
      x: 0,
      y: 0,
      width: 0.875,
      height: 1,
    });
    expect(removeEdgeConnectedBackground(cropped).removedPixelCount).toBe(0);

    const result = removeSampledBackground(cropped, { x: 1, y: 1 });

    expect(result.removedPixelCount).toBe(18);
    expect(pixel(result.image, 1, 1)[3]).toBe(0);
    expect(pixel(result.image, 3, 2)).toEqual([255, 255, 255, 255]);
    expect(pixel(result.image, 0, 0)[3]).toBe(0);
  });

  it("mattes a white-on-black logo including enclosed black counters and gray antialiasing", () => {
    const source = image(10, 10, [2, 2, 2, 255]);
    for (let y = 2; y <= 7; y += 1) {
      for (let x = 2; x <= 7; x += 1) {
        source.data.set([255, 255, 255, 255], (y * 10 + x) * 4);
      }
    }
    source.data.set([0, 0, 0, 255], (4 * 10 + 4) * 4);
    source.data.set([128, 128, 128, 255], (4 * 10 + 2) * 4);
    source.data.set([8, 8, 8, 255], (1 * 10 + 1) * 4);

    const result = removeEdgeConnectedBackground(source);

    expect(pixel(result.image, 0, 0)[3]).toBe(0);
    expect(pixel(result.image, 4, 4)[3]).toBe(0);
    expect(pixel(result.image, 2, 4)).toEqual([255, 255, 255, 127]);
    expect(pixel(result.image, 3, 3)).toEqual([255, 255, 255, 255]);
    expect(pixel(result.image, 1, 1)[3]).toBe(0);
  });

  it("keeps a small colored accent instead of whitening it as a monochrome logo", () => {
    const source = image(100, 100, [0, 0, 0, 255]);
    for (let y = 40; y < 60; y += 1) {
      for (let x = 40; x < 60; x += 1) {
        source.data.set([255, 255, 255, 255], (y * 100 + x) * 4);
      }
    }
    source.data.set([255, 0, 0, 255], (50 * 100 + 50) * 4);

    const result = removeEdgeConnectedBackground(source);

    expect(pixel(result.image, 50, 50)).toEqual([255, 0, 0, 255]);
    expect(pixel(result.image, 0, 0)[3]).toBe(0);
  });
});

describe("extractChromaticLogoForeground", () => {
  it("isolates a saturated foreground hue from a textured background", () => {
    const width = 40;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    const setPixel = (x: number, y: number, r: number, g: number, b: number) => {
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = 255;
    };
    // Varied textured background (several low-saturation browns/grays).
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const shade = 70 + ((x + y) % 5) * 6;
        setPixel(x, y, shade, shade - 8, shade - 16);
      }
    }
    // A pink horizontal stroke (hue ~330) as the logo foreground.
    for (let x = 8; x < 32; x += 1) {
      for (let y = 8; y < 12; y += 1) setPixel(x, y, 230, 40, 160);
    }
    const result = extractChromaticLogoForeground({ width, height, data });
    expect(result.removedPixelCount).toBeGreaterThan(0);
    const strokeOffset = (10 * width + 20) * 4;
    expect(result.image.data[strokeOffset + 3]).toBeGreaterThan(0);
    const bgOffset = (2 * width + 2) * 4;
    expect(result.image.data[bgOffset + 3]).toBe(0);
  });

  it("returns no removal when there is no saturated foreground", () => {
    const width = 10;
    const height = 10;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let i = 0; i < width * height; i += 1) {
      data[i * 4] = 120;
      data[i * 4 + 1] = 120;
      data[i * 4 + 2] = 120;
    }
    expect(
      extractChromaticLogoForeground({ width, height, data }).removedPixelCount,
    ).toBe(0);
  });
});
