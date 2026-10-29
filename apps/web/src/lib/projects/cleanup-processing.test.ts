import sharp from "sharp";
import { describe, expect, it } from "vitest";

import {
  compositeCleanupResult,
  rasterizeCleanupMask,
  validateCleanupMask,
  type CleanupPolygon,
} from "./cleanup-processing";

const leftHalf: CleanupPolygon = [
  { x: 0, y: 0 },
  { x: 0.5, y: 0 },
  { x: 0.5, y: 1 },
  { x: 0, y: 1 },
];
const fullCanvas: CleanupPolygon = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

async function png(
  pixels: readonly number[],
  width = 2,
  height = 2,
): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp(Buffer.from(pixels), { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer(),
  );
}

async function rgba(bytes: Uint8Array): Promise<number[]> {
  return Array.from(await sharp(bytes).ensureAlpha().raw().toBuffer());
}

async function maskPng(values: readonly number[]): Promise<Uint8Array> {
  return png(values.flatMap((value) => [value, value, value, 255]));
}

async function grayscale(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes).greyscale().raw().toBuffer();
}

describe("Cleanup polygon validation", () => {
  it("accepts both polygon windings and returns an independent normalized mask", () => {
    const input = { remove: [leftHalf], keep: [[...leftHalf].reverse()] };
    const result = validateCleanupMask(input);
    expect(result).toEqual(input);
    expect(result.remove).not.toBe(input.remove);
    expect(result.remove[0][0]).not.toBe(input.remove[0][0]);
  });

  it("accepts the bounded 32-polygon and 256-point limits", () => {
    const polygon = Array.from({ length: 256 }, (_, index) => {
      const angle = (index * Math.PI) / 128;
      return {
        x: 0.5 + 0.25 * Math.cos(angle),
        y: 0.5 + 0.25 * Math.sin(angle),
      };
    });
    expect(
      validateCleanupMask({
        remove: Array.from({ length: 32 }, () => polygon),
        keep: [],
      }).remove,
    ).toHaveLength(32);
  });

  it("expands only the removal region by the requested margin and keeps keep-mask priority", async () => {
    const centerPixel: CleanupPolygon = [
      { x: 4 / 9, y: 4 / 9 },
      { x: 5 / 9, y: 4 / 9 },
      { x: 5 / 9, y: 5 / 9 },
      { x: 4 / 9, y: 5 / 9 },
    ];
    const protectedPixel: CleanupPolygon = [
      { x: 3 / 9, y: 4 / 9 },
      { x: 4 / 9, y: 4 / 9 },
      { x: 4 / 9, y: 5 / 9 },
      { x: 3 / 9, y: 5 / 9 },
    ];
    const bytes = await rasterizeCleanupMask({
      width: 9,
      height: 9,
      mask: { remove: [centerPixel], keep: [protectedPixel] },
      marginPx: 1,
    });
    const mask = await grayscale(bytes);
    expect(mask[4 * 9 + 5]).toBe(255);
    expect(mask[3 * 9 + 3]).toBe(255);
    expect(mask[4 * 9 + 3]).toBe(0);
    expect(mask[4 * 9 + 2]).toBe(0);
  });

  it("rejects cleanup margins above the bounded pixel limit", async () => {
    await expect(
      rasterizeCleanupMask({
        width: 9,
        height: 9,
        mask: { remove: [leftHalf], keep: [] },
        marginPx: 33,
      }),
    ).rejects.toThrow("CLEANUP_MASK_INVALID");
  });

  it.each([
    null,
    { remove: [], keep: "invalid" },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: 0.5, y: 0.5 },
          { x: 1, y: 1 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: -0.1, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: 0, y: NaN },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: Infinity, y: 0 },
          { x: 0, y: 1 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: "0", y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
          { x: 1, y: 0 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
          { x: 1, y: 0 },
        ],
      ],
      keep: [],
    },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0.5, y: 0 },
          { x: 0, y: 1 },
        ],
      ],
      keep: [],
    },
    { remove: Array.from({ length: 33 }, () => leftHalf), keep: [] },
    {
      remove: Array.from({ length: 16 }, () => leftHalf),
      keep: Array.from({ length: 17 }, () => leftHalf),
    },
    {
      remove: [
        Array.from({ length: 257 }, (_, index) => ({ x: index / 257, y: 0 })),
      ],
      keep: [],
    },
  ])("rejects invalid, unbounded or self-intersecting geometry %#", (input) => {
    expect(() => validateCleanupMask(input)).toThrow("CLEANUP_MASK_INVALID");
  });
});

describe("Cleanup mask rasterization", () => {
  it("uses binary pixel-center coverage and gives keep polygons priority", async () => {
    const bytes = await rasterizeCleanupMask({
      width: 2,
      height: 2,
      mask: {
        remove: [fullCanvas],
        keep: [
          [
            { x: 0.5, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0.5, y: 1 },
          ],
        ],
      },
    });
    expect(await rgba(bytes)).toEqual([
      255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255,
    ]);
  });

  it("fills a concave polygon without allowing its notch", async () => {
    const bytes = await rasterizeCleanupMask({
      width: 4,
      height: 4,
      mask: {
        remove: [
          [
            { x: 0, y: 0 },
            { x: 0.75, y: 0 },
            { x: 0.75, y: 0.25 },
            { x: 0.25, y: 0.25 },
            { x: 0.25, y: 0.75 },
            { x: 0, y: 0.75 },
          ],
        ],
        keep: [],
      },
    });
    const pixels = await rgba(bytes);
    expect(pixels.filter((_, index) => index % 4 === 0)).toEqual([
      255, 255, 255, 0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0,
    ]);
  });

  it("keeps tall-canvas pixel coordinates when scanning the shorter axis", async () => {
    const bytes = await rasterizeCleanupMask({
      width: 2,
      height: 4,
      mask: { remove: [leftHalf], keep: [] },
    });
    expect((await rgba(bytes)).filter((_, index) => index % 4 === 0)).toEqual([
      255, 0, 255, 0, 255, 0, 255, 0,
    ]);
  });

  it.each([
    { remove: [], keep: [] },
    { remove: [fullCanvas], keep: [] },
    { remove: [leftHalf], keep: [leftHalf] },
    {
      remove: [
        [
          { x: 0, y: 0 },
          { x: 0.01, y: 0 },
          { x: 0, y: 0.01 },
        ],
      ],
      keep: [],
    },
  ])("rejects empty or whole-canvas authorization %#", async (mask) => {
    await expect(
      rasterizeCleanupMask({ width: 2, height: 2, mask }),
    ).rejects.toThrow("CLEANUP_MASK_INVALID");
  });

  it.each([
    { width: 0, height: 2 },
    { width: -1, height: 2 },
    { width: 1.5, height: 2 },
    { width: NaN, height: 2 },
    { width: Number.MAX_SAFE_INTEGER, height: 2 },
    { width: 40_000_001, height: 1 },
  ])("rejects unsafe dimensions before allocating %#", async (dimensions) => {
    await expect(
      rasterizeCleanupMask({
        ...dimensions,
        mask: { remove: [leftHalf], keep: [] },
      }),
    ).rejects.toThrow("CLEANUP_IMAGE_DIMENSIONS_INVALID");
  });
});

describe("Cleanup deterministic compositing", () => {
  it("takes candidate RGBA only in white pixels and preserves source bytes elsewhere", async () => {
    const source = await png([
      10, 20, 30, 255, 40, 50, 60, 170, 70, 80, 90, 0, 100, 110, 120, 255,
    ]);
    const output = await png([
      200, 201, 202, 83, 203, 204, 205, 255, 206, 207, 208, 255, 209, 210, 211,
      255,
    ]);
    const result = await compositeCleanupResult({
      sourceBytes: source,
      outputBytes: output,
      maskBytes: await maskPng([255, 0, 0, 0]),
    });
    expect(await rgba(result)).toEqual([
      200, 201, 202, 83, 40, 50, 60, 170, 70, 80, 90, 0, 100, 110, 120, 255,
    ]);
  });

  it.each(
    [
      [0, 0, 0, 0],
      [255, 255, 255, 255],
      [255, 128, 0, 0],
      [255, 254, 0, 0],
    ].map((values) => ({ values })),
  )("rejects empty, full and gray masks %#", async ({ values }) => {
    const source = await png(Array(16).fill(255));
    await expect(
      compositeCleanupResult({
        sourceBytes: source,
        outputBytes: source,
        maskBytes: await maskPng(values),
      }),
    ).rejects.toThrow("CLEANUP_MASK_INVALID");
  });

  it("rejects colored and transparent mask authorization", async () => {
    const source = await png(Array(16).fill(255));
    for (const pixel of [
      [255, 0, 0, 255],
      [255, 255, 255, 0],
    ]) {
      const mask = await png([
        ...pixel,
        0,
        0,
        0,
        255,
        0,
        0,
        0,
        255,
        0,
        0,
        0,
        255,
      ]);
      await expect(
        compositeCleanupResult({
          sourceBytes: source,
          outputBytes: source,
          maskBytes: mask,
        }),
      ).rejects.toThrow("CLEANUP_MASK_INVALID");
    }
  });

  it("rejects resized candidates and masks instead of scaling them", async () => {
    const source = await png(Array(16).fill(255));
    const differentSize = await png([255, 255, 255, 255], 1, 1);
    await expect(
      compositeCleanupResult({
        sourceBytes: source,
        outputBytes: differentSize,
        maskBytes: await maskPng([255, 0, 0, 0]),
      }),
    ).rejects.toThrow("CLEANUP_IMAGE_DIMENSIONS_INVALID");
    await expect(
      compositeCleanupResult({
        sourceBytes: source,
        outputBytes: source,
        maskBytes: differentSize,
      }),
    ).rejects.toThrow();
  });

  it("rejects corrupt images without returning a candidate", async () => {
    const source = await png(Array(16).fill(255));
    await expect(
      compositeCleanupResult({
        sourceBytes: source,
        outputBytes: new Uint8Array([1, 2, 3]),
        maskBytes: await maskPng([255, 0, 0, 0]),
      }),
    ).rejects.toThrow();
  });
});
