import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { signatureImageHasInk } from "./signature-image";

const WIDTH = 400;
const HEIGHT = 200;

async function pngFromRaw(
  pixels: Buffer,
  channels: 3 | 4,
): Promise<Uint8Array> {
  return sharp(pixels, {
    raw: { width: WIDTH, height: HEIGHT, channels },
  })
    .png()
    .toBuffer();
}

function whiteCanvas(): Buffer {
  return Buffer.alloc(WIDTH * HEIGHT * 3, 255);
}

function drawThinStroke(pixels: Buffer, value: number): void {
  for (let x = 24; x < WIDTH - 24; x += 1) {
    const y = Math.round(HEIGHT / 2 + Math.sin(x / 14) * 18);
    const offset = (y * WIDTH + x) * 3;
    pixels[offset] = value;
    pixels[offset + 1] = value;
    pixels[offset + 2] = value;
  }
}

describe("signatureImageHasInk", () => {
  it("rejects a blank white image", async () => {
    expect(await signatureImageHasInk(await pngFromRaw(whiteCanvas(), 3))).toBe(
      false,
    );
  });

  it("accepts thin light-gray handwriting that survives preview scaling", async () => {
    const pixels = whiteCanvas();
    drawThinStroke(pixels, 190);
    expect(await signatureImageHasInk(await pngFromRaw(pixels, 3))).toBe(true);
  });

  it("accepts a black stroke on a transparent PNG", async () => {
    const pixels = Buffer.alloc(WIDTH * HEIGHT * 4, 0);
    for (let x = 24; x < WIDTH - 24; x += 1) {
      const y = Math.round(HEIGHT / 2 + Math.sin(x / 14) * 18);
      const offset = (y * WIDTH + x) * 4;
      pixels[offset] = 20;
      pixels[offset + 1] = 20;
      pixels[offset + 2] = 20;
      pixels[offset + 3] = 255;
    }
    expect(await signatureImageHasInk(await pngFromRaw(pixels, 4))).toBe(true);
  });

  it("rejects a fully black image", async () => {
    const pixels = Buffer.alloc(WIDTH * HEIGHT * 3, 0);
    expect(await signatureImageHasInk(await pngFromRaw(pixels, 3))).toBe(false);
  });
});
