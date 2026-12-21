import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  verifyGeneratedSignColors,
  type GeneratedColorQaInput,
} from "./mockup-generated-color-qa";

const WIDTH = 100;
const HEIGHT = 80;
const PLACEMENT = { left: 30, top: 25, width: 40, height: 20 } as const;

function paint(
  pixels: Uint8Array,
  width: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
  rgb: readonly [number, number, number],
): void {
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * width + x) * 4;
      pixels[offset] = rgb[0];
      pixels[offset + 1] = rgb[1];
      pixels[offset + 2] = rgb[2];
      pixels[offset + 3] = 255;
    }
  }
}

async function png(pixels: Uint8Array, width: number, height: number) {
  return new Uint8Array(
    await sharp(Buffer.from(pixels), {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toBuffer(),
  );
}

async function fixture(
  face: readonly [number, number, number] = [82, 215, 45],
  side: readonly [number, number, number] = [188, 177, 56],
): Promise<GeneratedColorQaInput> {
  const artworkPixels = new Uint8Array(20 * 10 * 4);
  paint(artworkPixels, 20, 3, 2, 17, 8, [20, 20, 20]);
  const artwork = await png(artworkPixels, 20, 10);
  const outputPixels = new Uint8Array(WIDTH * HEIGHT * 4);
  paint(outputPixels, WIDTH, 0, 0, WIDTH, HEIGHT, [70, 70, 70]);
  paint(outputPixels, WIDTH, 36, 29, 64, 41, face);
  paint(outputPixels, WIDTH, 64, 29, 68, 41, side);
  const returnMask = new Uint8Array(WIDTH * HEIGHT);
  for (let y = 29; y < 41; y += 1) {
    for (let x = 64; x < 68; x += 1) returnMask[y * WIDTH + x] = 1;
  }
  return {
    generated: await png(outputPixels, WIDTH, HEIGHT),
    artwork,
    placement: PLACEMENT,
    faceSrgb: "#52D72D",
    returnSrgb: "#BCB138",
    returnMask,
  };
}

describe("generated dimensional sign color QA", () => {
  it("passes only when the distinct Face and Return surfaces match their own selected colors", async () => {
    const result = await verifyGeneratedSignColors(await fixture());
    expect(result.status).toBe("PASS");
    expect(result.face).toMatchObject({ status: "PASS", reason: null });
    expect(result.return).toMatchObject({ status: "PASS", reason: null });
  });

  it("reports a definite wrong Face color independently of Return", async () => {
    const result = await verifyGeneratedSignColors(
      await fixture([220, 45, 45]),
    );
    expect(result).toMatchObject({
      status: "FAIL",
      face: { status: "FAIL", reason: "FACE_COLOR_MISMATCH" },
      return: { status: "PASS" },
    });
  });

  it("reports a definite wrong Return color independently of Face", async () => {
    const result = await verifyGeneratedSignColors(
      await fixture(undefined, [45, 80, 220]),
    );
    expect(result).toMatchObject({
      status: "FAIL",
      face: { status: "PASS" },
      return: { status: "FAIL", reason: "RETURN_COLOR_MISMATCH" },
    });
  });

  it("cannot pass a Return color without an independently supplied sidewall mask", async () => {
    const { returnMask: _returnMask, ...withoutMask } = await fixture();
    expect(await verifyGeneratedSignColors(withoutMask)).toMatchObject({
      status: "INDETERMINATE",
      face: { status: "PASS" },
      return: { status: "INDETERMINATE", reason: "RETURN_MASK_REQUIRED" },
    });
  });

  it("does not infer a front face from opaque artwork", async () => {
    const input = await fixture();
    const opaqueArtwork = new Uint8Array(20 * 10 * 4);
    paint(opaqueArtwork, 20, 0, 0, 20, 10, [255, 255, 255]);
    paint(opaqueArtwork, 20, 3, 2, 17, 8, [20, 20, 20]);
    expect(
      await verifyGeneratedSignColors({
        ...input,
        artwork: await png(opaqueArtwork, 20, 10),
      }),
    ).toMatchObject({
      status: "INDETERMINATE",
      face: { reason: "ARTWORK_MASK_UNRELIABLE" },
    });
  });

  it("rejects an unrelated or overlapping Return mask as indeterminate", async () => {
    const input = await fixture();
    const distant = new Uint8Array(WIDTH * HEIGHT);
    for (let y = 0; y < 10; y += 1) {
      for (let x = 0; x < 10; x += 1) distant[y * WIDTH + x] = 1;
    }
    expect(
      await verifyGeneratedSignColors({ ...input, returnMask: distant }),
    ).toMatchObject({
      status: "INDETERMINATE",
      return: { reason: "RETURN_MASK_INVALID" },
    });
    const overlapping = new Uint8Array(WIDTH * HEIGHT);
    for (let y = 30; y < 40; y += 1) {
      for (let x = 38; x < 43; x += 1) overlapping[y * WIDTH + x] = 1;
    }
    expect(
      await verifyGeneratedSignColors({ ...input, returnMask: overlapping }),
    ).toMatchObject({
      status: "INDETERMINATE",
      return: { reason: "RETURN_MASK_INVALID" },
    });
  });

  it("does not claim separation when requested Face and Return hues are similar", async () => {
    const input = await fixture();
    expect(
      await verifyGeneratedSignColors({ ...input, returnSrgb: "#56D52F" }),
    ).toMatchObject({
      status: "INDETERMINATE",
      face: { reason: "COMPONENT_COLORS_NOT_SEPARABLE" },
    });
  });

  it("does not pass a mostly gray Face because a tiny patch happens to match", async () => {
    const input = await fixture();
    const { data } = await sharp(input.generated)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    paint(data, WIDTH, 36, 29, 64, 41, [75, 75, 75]);
    paint(data, WIDTH, 40, 32, 45, 37, [82, 215, 45]);
    const result = await verifyGeneratedSignColors({
      ...input,
      generated: await png(data, WIDTH, HEIGHT),
    });
    expect(result).toMatchObject({
      status: "INDETERMINATE",
      face: { status: "INDETERMINATE", reason: "FACE_COLOR_UNDETERMINED" },
      return: { status: "PASS" },
    });
  });

  it("returns indeterminate for a dim gray region, malformed image, or invalid placement", async () => {
    const gray = await fixture([30, 30, 30], [40, 40, 40]);
    expect(await verifyGeneratedSignColors(gray)).toMatchObject({
      status: "INDETERMINATE",
      face: { reason: "FACE_COLOR_UNDETERMINED" },
      return: { reason: "RETURN_COLOR_UNDETERMINED" },
    });
    const input = await fixture();
    expect(
      await verifyGeneratedSignColors({
        ...input,
        generated: new Uint8Array([1, 2, 3]),
      }),
    ).toMatchObject({
      status: "INDETERMINATE",
      face: { reason: "IMAGE_INVALID" },
    });
    expect(
      await verifyGeneratedSignColors({
        ...input,
        placement: { ...PLACEMENT, left: 99 },
      }),
    ).toMatchObject({
      status: "INDETERMINATE",
      face: { reason: "PLACEMENT_INVALID" },
    });
  });
});
