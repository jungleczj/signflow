import { describe, expect, it } from "vitest";
import {
  eraseQualityAccepted,
  eraseQualityLimits,
  scoreErase,
} from "./pixels";

const square = [
  { x: 0.25, y: 0.25 },
  { x: 0.75, y: 0.25 },
  { x: 0.75, y: 0.75 },
  { x: 0.25, y: 0.75 },
];

describe("Cleanup fill quality gate", () => {
  it("uses bounded seam, tone, and texture thresholds", () => {
    const limits = eraseQualityLimits({
      seamJump: 6,
      toneStep: 8,
      texture: 0.8,
    });
    expect(limits.seamJump).toBeCloseTo(7.8);
    expect(limits).toMatchObject({ toneStep: 4, texture: 0.55 });
    expect(
      eraseQualityAccepted(
        { seamJump: 7, toneStep: -3, texture: 0.6 },
        limits,
      ),
    ).toBe(true);
    expect(
      eraseQualityAccepted(
        { seamJump: 8, toneStep: 0, texture: 0.8 },
        limits,
      ),
    ).toBe(false);
    expect(
      eraseQualityAccepted(
        { seamJump: 2, toneStep: 4, texture: 0.8 },
        limits,
      ),
    ).toBe(false);
    expect(
      eraseQualityAccepted(
        { seamJump: 2, toneStep: 0, texture: 0.5 },
        limits,
      ),
    ).toBe(false);
  });

  it("does not demand texture when the source boundary has no measurable texture", () => {
    const limits = eraseQualityLimits({
      seamJump: 0,
      toneStep: 0,
      texture: 0,
    });
    expect(limits.texture).toBe(0);
    expect(
      eraseQualityAccepted(
        { seamJump: 0, toneStep: 0, texture: 0 },
        limits,
      ),
    ).toBe(true);
  });

  it("scores all polygons in a cumulative cleanup mask", () => {
    const width = 32;
    const height = 32;
    const rgba = Buffer.alloc(width * height * 4, 120);
    for (let offset = 3; offset < rgba.length; offset += 4) rgba[offset] = 255;
    const single = scoreErase({
      rgba,
      width,
      height,
      polygon: square,
      marginPx: 2,
    });
    const cumulative = scoreErase({
      rgba,
      width,
      height,
      polygons: [square, square],
      marginPx: 2,
    });
    expect(cumulative).toEqual(single);
  });
});
