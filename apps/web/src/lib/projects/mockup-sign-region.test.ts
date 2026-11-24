import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  makeSignRegionInputs,
  mergeSignRegionDayNight,
} from "./mockup-sign-region";

const width = 100;
const height = 80;
const bounds = { left: 0.4, top: 0.35, right: 0.6, bottom: 0.55 };

type Rgb = readonly [number, number, number];

function solid(rgb: Rgb, imageWidth = width, imageHeight = height): Buffer {
  const pixels = Buffer.alloc(imageWidth * imageHeight * 3);
  for (let index = 0; index < pixels.length; index += 3) pixels.set(rgb, index);
  return pixels;
}

function rectangle(
  pixels: Buffer,
  imageWidth: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
  color: Rgb,
): void {
  for (let y = top; y < bottom; y += 1)
    for (let x = left; x < right; x += 1)
      pixels.set(color, (y * imageWidth + x) * 3);
}

async function image(pixels: Buffer, imageWidth = width, imageHeight = height) {
  return new Uint8Array(
    await sharp(pixels, {
      raw: { width: imageWidth, height: imageHeight, channels: 3 },
    })
      .png()
      .toBuffer(),
  );
}

async function pixels(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes).removeAlpha().raw().toBuffer();
}

function pixel(
  raw: Uint8Array,
  imageWidth: number,
  x: number,
  y: number,
): number[] {
  const start = (y * imageWidth + x) * 3;
  return Array.from(raw.subarray(start, start + 3));
}

async function setup() {
  const clean = await image(solid([30, 30, 30]));
  const dayRaw = solid([210, 210, 210]);
  const day = await image(dayRaw);
  const prepared = await makeSignRegionInputs({
    sourceWidth: width,
    sourceHeight: height,
    bounds,
    cleanPlate: clean,
    dayScene: day,
  });
  const local = await pixels(prepared.dayScene.bytes);
  rectangle(local, prepared.region.width, 11, 9, 18, 15, [220, 20, 20]);
  return {
    clean,
    day,
    dayRaw,
    prepared,
    localPatch: await image(
      local,
      prepared.region.width,
      prepared.region.height,
    ),
  };
}

describe("local sign region", () => {
  it("prefers an exact 3:2 ROI for a wide, shallow target", async () => {
    const sourceWidth = 1536;
    const sourceHeight = 1024;
    const source = await image(
      solid([45, 45, 45], sourceWidth, sourceHeight),
      sourceWidth,
      sourceHeight,
    );
    const target = { left: 0.3, top: 0.1, right: 0.7, bottom: 0.15 };
    const { region } = await makeSignRegionInputs({
      sourceWidth,
      sourceHeight,
      bounds: target,
      cleanPlate: source,
      dayScene: source,
    });
    expect(region.left).toBeLessThanOrEqual(
      Math.floor(target.left * sourceWidth),
    );
    expect(region.top).toBeLessThanOrEqual(
      Math.floor(target.top * sourceHeight),
    );
    expect(region.left + region.width).toBeGreaterThanOrEqual(
      Math.ceil(target.right * sourceWidth),
    );
    expect(region.top + region.height).toBeGreaterThanOrEqual(
      Math.ceil(target.bottom * sourceHeight),
    );
    expect(region.width * 2).toBe(region.height * 3);
    expect(region.width * region.height).toBeLessThan(
      sourceWidth * sourceHeight,
    );
  });

  it("fits the actual 1536×1024 upper-fascia placement without cropping the 195×41 artwork", async () => {
    const sourceWidth = 1536;
    const sourceHeight = 1024;
    const placementWidth = Math.round(sourceWidth * 0.39157);
    const placementHeight = Math.round((placementWidth * 41) / 195);
    const targetLeft = Math.round(sourceWidth * 0.511466 - placementWidth / 2);
    const targetTop = Math.round(sourceHeight * 0.135621 - placementHeight / 2);
    const target = {
      left: targetLeft / sourceWidth,
      top: targetTop / sourceHeight,
      right: (targetLeft + placementWidth) / sourceWidth,
      bottom: (targetTop + placementHeight) / sourceHeight,
    };
    const source = await image(
      solid([45, 45, 45], sourceWidth, sourceHeight),
      sourceWidth,
      sourceHeight,
    );
    const { region } = await makeSignRegionInputs({
      sourceWidth,
      sourceHeight,
      bounds: target,
      cleanPlate: source,
      dayScene: source,
    });
    expect(region.width * 2).toBe(region.height * 3);
    expect(region.left).toBeGreaterThanOrEqual(0);
    expect(region.top).toBeGreaterThanOrEqual(0);
    expect(region.left + region.width).toBeLessThanOrEqual(sourceWidth);
    expect(region.top + region.height).toBeLessThanOrEqual(sourceHeight);
    expect(region.left).toBeLessThanOrEqual(targetLeft);
    expect(region.top).toBeLessThanOrEqual(targetTop);
    expect(region.left + region.width).toBeGreaterThanOrEqual(
      targetLeft + placementWidth,
    );
    expect(region.top + region.height).toBeGreaterThanOrEqual(
      targetTop + placementHeight,
    );
    expect(region.width * region.height).toBeLessThan(
      sourceWidth * sourceHeight,
    );
  });

  it("uses a supported fallback when a 3:2 crop cannot contain the target", async () => {
    const sourceWidth = 80;
    const sourceHeight = 100;
    const source = await image(
      solid([45, 45, 45], sourceWidth, sourceHeight),
      sourceWidth,
      sourceHeight,
    );
    const target = { left: 0.1, top: 0.1, right: 0.9, bottom: 0.8 };
    const { region } = await makeSignRegionInputs({
      sourceWidth,
      sourceHeight,
      bounds: target,
      cleanPlate: source,
      dayScene: source,
    });
    expect(region.width * 2).not.toBe(region.height * 3);
    expect(
      [1 / 4, 9 / 16, 2 / 3, 3 / 4, 1, 4 / 3, 16 / 9, 21 / 9, 4].some(
        (ratio) => Math.abs(region.width / region.height / ratio - 1) <= 0.001,
      ),
    ).toBe(true);
    expect(region.left).toBeLessThanOrEqual(target.left * sourceWidth);
    expect(region.top).toBeLessThanOrEqual(target.top * sourceHeight);
    expect(region.left + region.width).toBeGreaterThanOrEqual(
      target.right * sourceWidth,
    );
    expect(region.top + region.height).toBeGreaterThanOrEqual(
      target.bottom * sourceHeight,
    );
  });

  it("crops bounded references and keeps every DAY pixel outside the ROI unchanged", async () => {
    const { clean, day, dayRaw, prepared, localPatch } = await setup();
    expect(prepared.region).toEqual({
      left: 32,
      top: 24,
      width: 36,
      height: 24,
    });
    const cleanCrop = await pixels(prepared.cleanPlate.bytes);
    expect(pixel(cleanCrop, prepared.region.width, 0, 0)).toEqual([30, 30, 30]);
    const merged = await mergeSignRegionDayNight({
      sourceWidth: width,
      sourceHeight: height,
      region: prepared.region,
      dayScene: day,
      localDayPatch: localPatch,
      nightBase: clean,
      nightBaseSignFree: true,
    });
    const output = await pixels(merged.day.bytes);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        if (
          x < prepared.region.left ||
          x >= prepared.region.left + prepared.region.width ||
          y < prepared.region.top ||
          y >= prepared.region.top + prepared.region.height
        )
          expect(pixel(output, width, x, y)).toEqual(
            pixel(dayRaw, width, x, y),
          );
    expect(pixel(output, width, 48, 36)).toEqual([220, 20, 20]);
    expect(merged.nightRequiresReview).toBe(false);
    expect(merged.changedPixels).toBe(42);
  });

  it("replaces an uncertain old sign inside the NIGHT ROI and requests review", async () => {
    const { day, prepared, localPatch } = await setup();
    const nightRaw = solid([30, 30, 30]);
    rectangle(nightRaw, width, 44, 34, 57, 43, [5, 5, 220]);
    const nightBase = await image(nightRaw);
    const merged = await mergeSignRegionDayNight({
      sourceWidth: width,
      sourceHeight: height,
      region: prepared.region,
      dayScene: day,
      localDayPatch: localPatch,
      nightBase,
      nightBaseSignFree: false,
    });
    const night = await pixels(merged.night.bytes);
    expect(merged.nightRequiresReview).toBe(true);
    expect(pixel(night, width, 55, 40)).toEqual([30, 30, 30]);
    expect(pixel(night, width, 48, 36)).toEqual([220, 20, 20]);
    expect(pixel(night, width, 10, 10)).toEqual([30, 30, 30]);
  });

  it("rejects a local model image with a materially different aspect ratio", async () => {
    const { clean, day, prepared } = await setup();
    await expect(
      mergeSignRegionDayNight({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: day,
        localDayPatch: await image(solid([220, 20, 20], 28, 28), 28, 28),
        nightBase: clean,
        nightBaseSignFree: true,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_ASPECT_INVALID");
  });

  it("rejects edits touching the ROI edge or changing most of the local scene", async () => {
    const { clean, day, prepared } = await setup();
    const edge = solid(
      [210, 210, 210],
      prepared.region.width,
      prepared.region.height,
    );
    rectangle(edge, prepared.region.width, 0, 8, 4, 13, [220, 20, 20]);
    await expect(
      mergeSignRegionDayNight({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: day,
        localDayPatch: await image(
          edge,
          prepared.region.width,
          prepared.region.height,
        ),
        nightBase: clean,
        nightBaseSignFree: false,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_TOUCHES_REGION_EDGE");

    const spill = solid(
      [220, 20, 20],
      prepared.region.width,
      prepared.region.height,
    );
    for (let y = 0; y < prepared.region.height; y += 1)
      for (let x = 0; x < prepared.region.width; x += 1)
        if (
          x < 3 ||
          y < 3 ||
          x >= prepared.region.width - 3 ||
          y >= prepared.region.height - 3
        )
          spill.set([210, 210, 210], (y * prepared.region.width + x) * 3);
    await expect(
      mergeSignRegionDayNight({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: day,
        localDayPatch: await image(
          spill,
          prepared.region.width,
          prepared.region.height,
        ),
        nightBase: clean,
        nightBaseSignFree: true,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_SPILLOVER");
  });

  it("rejects empty sign edits and mismatched full-frame dimensions", async () => {
    const { clean, day, prepared } = await setup();
    await expect(
      mergeSignRegionDayNight({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: day,
        localDayPatch: prepared.dayScene.bytes,
        nightBase: clean,
        nightBaseSignFree: true,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_EMPTY");
    await expect(
      makeSignRegionInputs({
        sourceWidth: width + 1,
        sourceHeight: height,
        bounds,
        cleanPlate: clean,
        dayScene: day,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_REGION_DIMENSIONS_INVALID");
  });
});
