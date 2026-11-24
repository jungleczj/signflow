import { describe, expect, it } from "vitest";

import {
  cropArtworkRgba,
  removeEdgeConnectedBackground,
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
});
