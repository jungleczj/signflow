import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processSurveyPhoto } from "./survey-photo-processing";

async function fixture(): Promise<Buffer> {
  const pixels = Buffer.alloc(8 * 8 * 3);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const index = (y * 8 + x) * 3;
      pixels[index] = x * 30;
      pixels[index + 1] = y * 30;
      pixels[index + 2] = 90;
    }
  }
  return sharp(pixels, { raw: { width: 8, height: 8, channels: 3 } }).png().toBuffer();
}

describe("processSurveyPhoto", () => {
  it("returns the original bytes and hashes a deterministic JPEG output", async () => {
    const source = await fixture();
    const first = await processSurveyPhoto(source, { kind: "enhance" });
    const second = await processSurveyPhoto(source, { kind: "enhance" });

    expect(first.source.bytes.equals(source)).toBe(true);
    expect(first.source.sha256).toBe(createHash("sha256").update(source).digest("hex"));
    expect(first.source.width).toBe(8);
    expect(first.source.height).toBe(8);
    expect(first.output.mimeType).toBe("image/jpeg");
    expect(first.output.sha256).toBe(createHash("sha256").update(first.output.bytes).digest("hex"));
    expect(first.output.bytes.equals(second.output.bytes)).toBe(true);
    expect(first.output.width).toBe(8);
    expect(first.output.height).toBe(8);
  });

  it("crops normalized image coordinates and changes pixels for perspective controls", async () => {
    const source = await fixture();
    const crop = { left: 0.25, top: 0.25, width: 0.5, height: 0.5 };
    const plain = await processSurveyPhoto(source, {
      kind: "square-up", straightenDegrees: 0, vertical: 0, horizontal: 0, crop,
    });
    const warped = await processSurveyPhoto(source, {
      kind: "square-up", straightenDegrees: 0, vertical: 0.8, horizontal: -0.7, crop,
    });
    expect(plain.output.width).toBe(4);
    expect(plain.output.height).toBe(4);
    expect(warped.output.width).toBe(4);
    expect(warped.output.height).toBe(4);
    expect(warped.output.sha256).not.toBe(plain.output.sha256);
  });

  it("applies each Square Up axis independently", async () => {
    const source = await fixture();
    const crop = { left: 0, top: 0, width: 1, height: 1 };
    const apply = (straightenDegrees: number, vertical: number, horizontal: number) =>
      processSurveyPhoto(source, { kind: "square-up", straightenDegrees, vertical, horizontal, crop });
    const plain = await apply(0, 0, 0);
    const rotated = await apply(10, 0, 0);
    const vertical = await apply(0, 0.5, 0);
    const horizontal = await apply(0, 0, 0.5);
    expect(rotated.output.sha256).not.toBe(plain.output.sha256);
    expect(vertical.output.sha256).not.toBe(plain.output.sha256);
    expect(horizontal.output.sha256).not.toBe(plain.output.sha256);
    expect(vertical.output.sha256).not.toBe(horizontal.output.sha256);
  });

  it("rejects malformed crop, controls, and unreadable source", async () => {
    const source = await fixture();
    await expect(processSurveyPhoto(source, {
      kind: "square-up", straightenDegrees: 0, vertical: 0, horizontal: 0,
      crop: { left: 0.8, top: 0, width: 0.4, height: 1 },
    })).rejects.toThrow(/crop/i);
    await expect(processSurveyPhoto(source, {
      kind: "square-up", straightenDegrees: 0, vertical: Number.NaN, horizontal: 0,
      crop: { left: 0, top: 0, width: 1, height: 1 },
    })).rejects.toThrow(/vertical/i);
    await expect(processSurveyPhoto(source, {
      kind: "square-up", straightenDegrees: 0, vertical: 1, horizontal: -1,
      crop: { left: 0, top: 0, width: 1, height: 1 },
    })).rejects.toThrow(/degenerate/i);
    await expect(processSurveyPhoto(Buffer.from("not an image"), { kind: "enhance" })).rejects.toThrow();
  });
});
