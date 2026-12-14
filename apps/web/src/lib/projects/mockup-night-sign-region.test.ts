import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  buildMockupPrompt,
  type MockupPromptPlacement,
  type MockupPromptSpec,
  type MockupTextComposition,
} from "@signflow/vertical-signage";

vi.mock("server-only", () => ({}));

import {
  mergeGeneratedDaySignRegion,
  mergeGeneratedNightSignRegion,
  placementInSignRegion,
  prepareNightOnlySignRegion,
  prepareNightSourceSignRegion,
  promptForDayFromNightSignRegion,
  promptForIndependentNightSignRegion,
  promptForLocalComposition,
  promptForLocalSignRegion,
} from "./mockup-night-sign-region";

const width = 100;
const height = 80;
const bounds = { left: 0.4, top: 0.35, right: 0.6, bottom: 0.55 };
const placement: MockupPromptPlacement = {
  centerX: 0.5,
  centerY: 0.45,
  widthRatio: 0.2,
  heightRatio: 0.2,
  rotationDegrees: 7,
};
const spec: MockupPromptSpec = {
  signType: "Channel Letters",
  fabrication: "Channel letters",
  material: "Acrylic",
  mounting: "Flush Mount",
  lighting: "Combination",
  face: { enabled: true, color: { source: "CUSTOM", srgb: "#12AB34" } },
  return: { enabled: true, color: { source: "CUSTOM", srgb: "#FF8800" } },
  led: { enabled: true, color: { source: "CUSTOM", srgb: "#00CCFF" } },
  backer: { enabled: false },
};

async function image(
  color: readonly [number, number, number],
): Promise<Uint8Array> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let index = 0; index < pixels.length; index += 3)
    pixels.set(color, index);
  return new Uint8Array(
    await sharp(pixels, { raw: { width, height, channels: 3 } })
      .png()
      .toBuffer(),
  );
}

async function rawImage(
  pixels: Uint8Array,
  imageWidth: number,
  imageHeight: number,
): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp(pixels, {
      raw: { width: imageWidth, height: imageHeight, channels: 3 },
    })
      .png()
      .toBuffer(),
  );
}

function pixel(
  pixels: Uint8Array,
  imageWidth: number,
  x: number,
  y: number,
): number[] {
  return Array.from(
    pixels.subarray((y * imageWidth + x) * 3, (y * imageWidth + x + 1) * 3),
  );
}

const editBounds = { left: 0.4, top: 0.35, right: 0.6, bottom: 0.55 };

function localPatch(
  region: { width: number; height: number; left: number; top: number },
  includeSign: boolean,
): Uint8Array {
  const pixels = Buffer.alloc(region.width * region.height * 3, 20);
  for (let y = 0; y < region.height; y += 1) {
    for (let x = 0; x < region.width; x += 1) {
      const fullX = region.left + x;
      const fullY = region.top + y;
      if (
        includeSign &&
        fullX >= 40 &&
        fullX < 60 &&
        fullY >= 28 &&
        fullY < 44
      ) {
        pixels.fill(
          180,
          (y * region.width + x) * 3,
          (y * region.width + x + 1) * 3,
        );
      } else if (
        x === 0 ||
        y === 0 ||
        x === region.width - 1 ||
        y === region.height - 1
      ) {
        pixels.fill(
          90,
          (y * region.width + x) * 3,
          (y * region.width + x + 1) * 3,
        );
      }
    }
  }
  return pixels;
}

describe("night-source sign region stages", () => {
  it("crops a repeated DAY scene and guide once each without sharing mutable bytes", async () => {
    const source = await image([20, 30, 40]);
    const guide = await image([100, 110, 120]);
    const input = {
      sourceWidth: width,
      sourceHeight: height,
      bounds,
      nightBase: source,
      dayScene: source,
      nightPlacementReference: guide,
      dayPlacementReference: guide,
    };
    const independent = await prepareNightSourceSignRegion({
      ...input,
      dayScene: source.slice(),
      dayPlacementReference: guide.slice(),
    });
    const buffers = vi.spyOn(sharp.prototype as sharp.Sharp, "toBuffer");
    try {
      const actual = await prepareNightSourceSignRegion(input);
      // One RGB decode, one PNG encode and one placement guide crop.
      expect(buffers).toHaveBeenCalledTimes(3);
      expect(actual).toEqual(independent);
      actual.dayScene.bytes.fill(0);
      actual.dayPlacementReference.bytes.fill(0);
      expect(actual.nightBase).toEqual(independent.nightBase);
      expect(actual.nightPlacementReference).toEqual(
        independent.nightPlacementReference,
      );
    } finally {
      buffers.mockRestore();
    }
  });

  it("accepts a large bounded sign while preserving every pixel outside its edit area", async () => {
    const base = await image([20, 20, 20]);
    const region = { left: 0, top: 0, width, height };
    const patch = await rawImage(
      new Uint8Array(width * height * 3).fill(180),
      width,
      height,
    );
    const result = await mergeGeneratedDaySignRegion({
      sourceWidth: width,
      sourceHeight: height,
      region,
      dayScene: base,
      localDayPatch: patch,
      editBounds: { left: 0.05, top: 0.075, right: 0.95, bottom: 0.925 },
    });
    const actual = await sharp(result.day.bytes).removeAlpha().raw().toBuffer();
    expect(pixel(actual, width, 50, 40)).toEqual([180, 180, 180]);
    expect(pixel(actual, width, 0, 0)).toEqual([20, 20, 20]);
    expect(pixel(actual, width, 99, 79)).toEqual([20, 20, 20]);
  });

  it("still rejects an unbounded patch that changes most of its crop", async () => {
    const size = 200;
    const base = await rawImage(
      new Uint8Array(size * size * 3).fill(20),
      size,
      size,
    );
    const pixels = new Uint8Array(size * size * 3).fill(20);
    for (let y = 12; y < size - 12; y += 1)
      for (let x = 12; x < size - 12; x += 1)
        pixels.fill(180, (y * size + x) * 3, (y * size + x + 1) * 3);
    await expect(
      mergeGeneratedDaySignRegion({
        sourceWidth: size,
        sourceHeight: size,
        region: { left: 0, top: 0, width: size, height: size },
        dayScene: base,
        localDayPatch: await rawImage(pixels, size, size),
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_SPILLOVER");
  });

  it.each(["DAY", "NIGHT"] as const)(
    "preserves the window between separate cards while composing both %s signs",
    async (mode) => {
      const w = 600;
      const h = 600;
      const region = { left: 60, top: 40, width: 480, height: 520 };
      const base = await sharp({
        create: { width: w, height: h, channels: 3, background: "#202020" },
      })
        .composite([
          {
            input: Buffer.from(
              '<svg width="600" height="600"><rect x="240" y="240" width="120" height="120" fill="#879aaa" stroke="#ececec" stroke-width="8"/><path d="M300 244V356M244 300H356" stroke="#ececec" stroke-width="6"/></svg>',
            ),
          },
        ])
        .png()
        .toBuffer();
      const patch = await sharp({
        create: {
          width: region.width,
          height: region.height,
          channels: 3,
          background: "#a04060",
        },
      })
        .png()
        .toBuffer();
      const editBounds = [
        { left: 0.3, top: 0.2, right: 0.7, bottom: 0.3 },
        { left: 0.3, top: 0.7, right: 0.7, bottom: 0.8 },
      ] as const;
      const output =
        mode === "DAY"
          ? (
              await mergeGeneratedDaySignRegion({
                sourceWidth: w,
                sourceHeight: h,
                region,
                dayScene: base,
                localDayPatch: patch,
                editBounds,
              })
            ).day
          : (
              await mergeGeneratedNightSignRegion({
                sourceWidth: w,
                sourceHeight: h,
                region,
                nightBase: base,
                localNightPatch: patch,
                nightBaseSignFree: true,
                editBounds,
                preserveHaloWallLight: true,
              })
            ).night;
      const actual = await sharp(output.bytes).removeAlpha().raw().toBuffer();
      const original = await sharp(base).removeAlpha().raw().toBuffer();

      expect(pixel(actual, w, 300, 150)).toEqual([160, 64, 96]);
      expect(pixel(actual, w, 300, 450)).toEqual([160, 64, 96]);
      expect(pixel(actual, w, 300, 117)).toEqual([160, 64, 96]);
      expect(pixel(actual, w, 300, 417)).toEqual([160, 64, 96]);
      for (let y = 220; y < 380; y += 1) {
        expect(actual.subarray((y * w + 220) * 3, (y * w + 380) * 3)).toEqual(
          original.subarray((y * w + 220) * 3, (y * w + 380) * 3),
        );
      }
      expect(pixel(actual, w, 60, 40)).toEqual(pixel(original, w, 60, 40));
    },
  );

  it.each(["DAY", "NIGHT"] as const)(
    "keeps scalar and overlapping bounds identical for a single %s card",
    async (mode) => {
      const base = await image([20, 20, 20]);
      const prepared = await prepareNightOnlySignRegion({
        sourceWidth: width,
        sourceHeight: height,
        bounds,
        nightBase: base,
        nightPlacementReference: base,
      });
      const patch = await rawImage(
        localPatch(prepared.region, true),
        prepared.region.width,
        prepared.region.height,
      );
      const results = [];
      for (const target of [
        editBounds,
        [editBounds],
        [editBounds, editBounds],
      ] as const) {
        const result =
          mode === "DAY"
            ? (
                await mergeGeneratedDaySignRegion({
                  sourceWidth: width,
                  sourceHeight: height,
                  region: prepared.region,
                  dayScene: base,
                  localDayPatch: patch,
                  editBounds: target,
                })
              ).day
            : (
                await mergeGeneratedNightSignRegion({
                  sourceWidth: width,
                  sourceHeight: height,
                  region: prepared.region,
                  nightBase: base,
                  localNightPatch: patch,
                  nightBaseSignFree: true,
                  editBounds: target,
                  preserveHaloWallLight: true,
                })
              ).night;
        results.push(await sharp(result.bytes).removeAlpha().raw().toBuffer());
      }
      expect(results[1]).toEqual(results[0]);
      expect(results[2]).toEqual(results[0]);
    },
  );

  it("preserves the same model contact pixels in DAY and Halo NIGHT without widening DAY edits", async () => {
    const w = 600,
      h = 400;
    const region = { left: 120, top: 60, width: 360, height: 280 };
    const base = await sharp({
      create: { width: w, height: h, channels: 3, background: "#202020" },
    })
      .png()
      .toBuffer();
    const pixels = Buffer.alloc(region.width * region.height * 3, 32);
    const setPixel = (x: number, y: number, color: number[]) =>
      pixels.set(
        color,
        ((y - region.top) * region.width + x - region.left) * 3,
      );
    const face = [70, 120, 40];
    const contact = [14, 17, 12];
    const sidewall = [105, 100, 40];
    setPixel(300, 180, face);
    setPixel(236, 180, sidewall); // 4px outside the front-face bound
    setPixel(300, 136, contact); // the same narrow mounting/contact band
    setPixel(233, 180, [90, 80, 60]); // existing DAY feather band
    setPixel(228, 180, [200, 200, 200]); // beyond existing DAY edit support
    setPixel(263, 70, [220, 220, 220]); // unrelated architecture in the ROI
    const patch = await rawImage(pixels, region.width, region.height);
    const editBounds = { left: 0.4, top: 0.35, right: 0.6, bottom: 0.55 };
    const [day, night] = await Promise.all([
      mergeGeneratedDaySignRegion({
        sourceWidth: w,
        sourceHeight: h,
        region,
        dayScene: base,
        localDayPatch: patch,
        editBounds,
      }),
      mergeGeneratedNightSignRegion({
        sourceWidth: w,
        sourceHeight: h,
        region,
        nightBase: base,
        localNightPatch: patch,
        nightBaseSignFree: true,
        editBounds,
        preserveHaloWallLight: true,
      }),
    ]);
    for (const image of [day.day, night.night]) {
      const output = await sharp(image.bytes).removeAlpha().raw().toBuffer();
      expect(pixel(output, w, 300, 180)).toEqual(face);
      expect(pixel(output, w, 236, 180)).toEqual(sidewall);
      expect(pixel(output, w, 300, 136)).toEqual(contact);
      expect(pixel(output, w, 263, 70)).toEqual([32, 32, 32]);
      expect(pixel(output, w, 119, 180)).toEqual([32, 32, 32]);
    }
    const dayOutput = await sharp(day.day.bytes).removeAlpha().raw().toBuffer();
    expect(pixel(dayOutput, w, 233, 180)[0]).toBeGreaterThan(32);
    expect(pixel(dayOutput, w, 233, 180)[0]).toBeLessThan(90);
    expect(pixel(dayOutput, w, 228, 180)).toEqual([32, 32, 32]);
  });

  it("retains model-rendered Halo wall light beyond the return while keeping the far scene exact", async () => {
    const w = 600,
      h = 400;
    const region = { left: 120, top: 60, width: 360, height: 280 };
    const base = await sharp({
      create: { width: w, height: h, channels: 3, background: "#202020" },
    })
      .png()
      .toBuffer();
    const pixels = Buffer.alloc(region.width * region.height * 3, 32);
    const setPixel = (x: number, y: number, color: number[]) =>
      pixels.set(
        color,
        ((y - region.top) * region.width + x - region.left) * 3,
      );
    setPixel(300, 180, [70, 120, 40]); // target face
    setPixel(263, 128, [105, 40, 40]); // contact and wall reflection: 12px from face
    setPixel(263, 116, [85, 36, 36]); // softer reflected light: 24px
    setPixel(263, 70, [200, 200, 200]); // unrelated model change, must be discarded
    const result = await mergeGeneratedNightSignRegion({
      sourceWidth: w,
      sourceHeight: h,
      region,
      nightBase: base,
      localNightPatch: await rawImage(pixels, region.width, region.height),
      editBounds: { left: 0.4, top: 0.35, right: 0.6, bottom: 0.55 },
      nightBaseSignFree: true,
      preserveHaloWallLight: true,
    });
    const output = await sharp(result.night.bytes)
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(pixel(output, w, 263, 128)).toEqual([105, 40, 40]);
    expect(pixel(output, w, 263, 116)[0]).toBeGreaterThan(32);
    expect(pixel(output, w, 263, 116)[0]).toBeLessThan(85);
    expect(pixel(output, w, 263, 70)).toEqual([32, 32, 32]);
    expect(pixel(output, w, 119, 180)).toEqual([32, 32, 32]);
  });

  it("composes target sign while discarding model edits at the ROI edge", async () => {
    const base = await image([20, 20, 20]);
    const prepared = await prepareNightOnlySignRegion({
      sourceWidth: width,
      sourceHeight: height,
      bounds,
      nightBase: base,
      nightPlacementReference: base,
    });
    const patchPixels = localPatch(prepared.region, true);
    for (const fullX of [35, 39]) {
      const offset =
        ((35 - prepared.region.top) * prepared.region.width +
          fullX -
          prepared.region.left) *
        3;
      patchPixels.fill(180, offset, offset + 3);
    }
    const patch = await rawImage(
      patchPixels,
      prepared.region.width,
      prepared.region.height,
    );
    const [day, night] = await Promise.all([
      mergeGeneratedDaySignRegion({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: base,
        localDayPatch: patch,
        editBounds,
      }),
      mergeGeneratedNightSignRegion({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        nightBase: base,
        localNightPatch: patch,
        nightBaseSignFree: false,
        editBounds,
      }),
    ]);
    expect(day.changedPixels).toBeGreaterThan(0);
    expect(night.nightRequiresReview).toBe(true);
    for (const output of [day.day, night.night]) {
      const raw = await sharp(output.bytes).raw().toBuffer();
      expect(pixel(raw, width, 40, 28)).toEqual([180, 180, 180]);
      expect(pixel(raw, width, 59, 43)).toEqual([180, 180, 180]);
      expect(pixel(raw, width, 32, 24)).toEqual([20, 20, 20]);
      expect(pixel(raw, width, 67, 47)).toEqual([20, 20, 20]);
      expect(pixel(raw, width, 10, 10)).toEqual([20, 20, 20]);
      expect(pixel(raw, width, 35, 35)).toEqual([20, 20, 20]);
      if (output === day.day) {
        expect(pixel(raw, width, 39, 35)).toEqual([180, 180, 180]);
      } else {
        expect(pixel(raw, width, 39, 35)[0]).toBeGreaterThan(20);
        expect(pixel(raw, width, 39, 35)[0]).toBeLessThan(180);
      }
    }
  });

  it("rejects edge-only edits and invalid nested target bounds", async () => {
    const base = await image([20, 20, 20]);
    const prepared = await prepareNightOnlySignRegion({
      sourceWidth: width,
      sourceHeight: height,
      bounds,
      nightBase: base,
      nightPlacementReference: base,
    });
    const edgeOnly = await rawImage(
      localPatch(prepared.region, false),
      prepared.region.width,
      prepared.region.height,
    );
    await expect(
      mergeGeneratedNightSignRegion({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        nightBase: base,
        localNightPatch: edgeOnly,
        nightBaseSignFree: true,
        editBounds,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_EMPTY");
    await expect(
      mergeGeneratedDaySignRegion({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: base,
        localDayPatch: edgeOnly,
        editBounds: [],
      }),
    ).rejects.toThrow("MOCKUP_SIGN_EDIT_BOUNDS_INVALID");
    await expect(
      mergeGeneratedDaySignRegion({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: base,
        localDayPatch: edgeOnly,
      }),
    ).rejects.toThrow("MOCKUP_SIGN_PATCH_TOUCHES_REGION_EDGE");
    await expect(
      mergeGeneratedDaySignRegion({
        sourceWidth: width,
        sourceHeight: height,
        region: prepared.region,
        dayScene: base,
        localDayPatch: edgeOnly,
        editBounds: { left: 0.32, top: 0.3, right: 0.6, bottom: 0.55 },
      }),
    ).rejects.toThrow("MOCKUP_SIGN_EDIT_BOUNDS_INVALID");
  });
  it("prepares only aligned NIGHT inputs without a DAY image", async () => {
    const base = await image([20, 30, 40]);
    const placementReference = await image([50, 60, 70]);
    const prepared = await prepareNightOnlySignRegion({
      sourceWidth: width,
      sourceHeight: height,
      bounds,
      nightBase: base,
      nightPlacementReference: placementReference,
    });
    expect(prepared.region).toEqual({
      left: 32,
      top: 24,
      width: 36,
      height: 24,
    });
    expect(Object.keys(prepared).sort()).toEqual(
      ["region", "nightBase", "nightPlacementReference"].sort(),
    );
    const baseSize = await sharp(prepared.nightBase.bytes).metadata();
    const referenceSize = await sharp(
      prepared.nightPlacementReference.bytes,
    ).metadata();
    expect([baseSize.width, baseSize.height]).toEqual([36, 24]);
    expect([referenceSize.width, referenceSize.height]).toEqual([36, 24]);
    const basePixel = await sharp(prepared.nightBase.bytes).raw().toBuffer();
    const referencePixel = await sharp(prepared.nightPlacementReference.bytes)
      .raw()
      .toBuffer();
    expect(Array.from(basePixel.subarray(0, 3))).toEqual([20, 30, 40]);
    expect(Array.from(referencePixel.subarray(0, 3))).toEqual([50, 60, 70]);
  });

  it("maps placement to the cropped local coordinate system", () => {
    const region = { left: 34, top: 24, width: 32, height: 24 };
    const local = placementInSignRegion(placement, width, height, region);
    expect(local.centerX).toBe(0.5);
    expect(local.centerY).toBe(0.5);
    expect(local.widthRatio).toBeCloseTo(0.625);
    expect(local.heightRatio).toBeCloseTo(2 / 3);
    expect(local.rotationDegrees).toBe(7);
  });

  it("builds independent NIGHT prompt without an accepted DAY dependency", () => {
    const region = { left: 34, top: 24, width: 32, height: 24 };
    const prompt = promptForIndependentNightSignRegion(
      buildMockupPrompt(spec, placement, "NIGHT").text,
      placement,
      width,
      height,
      region,
    );
    expect(prompt).toContain("CURRENT_RENDER IS NOT SUPPLIED");
    expect(prompt).toContain("No paired render is available");
    expect(prompt).not.toContain("NIGHT PAIRED INPUT");
    expect(prompt).not.toContain("accepted DAY output");
    expect(prompt).not.toContain("NIGHT must preserve the DAY sign");
    expect(prompt).toContain("Replace the old sign");
    expect(prompt).toContain("#12AB34");
    expect(prompt).toContain("#FF8800");
    expect(prompt).toContain("#00CCFF");
    expect(prompt).toContain("fade smoothly through near and middle zones");
    expect(prompt).toContain("including all bottom small text");
    expect(prompt).toContain("no black wall patch behind no-backer letters");
    expect(prompt).toContain("Placement center: (0.5, 0.5) normalized");
    expect(prompt).toContain(
      "For Flush Mount, seat the rear mounting interface",
    );
  });

  it("instructs paired NIGHT to light small text and leave no black backer", () => {
    const prompt = promptForLocalSignRegion(
      buildMockupPrompt(spec, placement, "NIGHT").text,
      placement,
      width,
      height,
      { left: 34, top: 24, width: 32, height: 24 },
      "NIGHT",
    );
    expect(prompt).toContain("including the bottom small text");
    expect(prompt).toContain("no rectangular black patch");
    expect(prompt).toContain("Read the CLEAN_PLATE facade lines");
    expect(prompt).toContain("local wall plane");
    expect(prompt).toContain("vanishing directions");
    expect(prompt).toContain("MANDATORY VISUAL REVIEW GATE");
    expect(prompt).toContain(
      "flat 2D guide for location and confirmed occupied area",
    );
    expect(prompt).toContain(
      "Do not copy its unprojected pixel silhouette onto an oblique wall",
    );
    expect(prompt).toContain(
      "Follow PLACEMENT_REFERENCE for location and confirmed front-face footprint",
    );
    expect(prompt).not.toContain(
      "Match its exact front-face artwork silhouette",
    );
  });

  it.each(["DAY", "NIGHT", "INDEPENDENT_NIGHT", "DAY_FROM_NIGHT"] as const)(
    "keeps the confirmed front-face shape and size lock after local %s prompt rewriting",
    (stage) => {
      const region = { left: 34, top: 24, width: 32, height: 24 };
      const full = buildMockupPrompt(
        spec,
        placement,
        stage === "DAY" || stage === "DAY_FROM_NIGHT" ? "DAY" : "NIGHT",
      ).text;
      const prompt =
        stage === "INDEPENDENT_NIGHT"
          ? promptForIndependentNightSignRegion(
              full,
              placement,
              width,
              height,
              region,
            )
          : stage === "DAY_FROM_NIGHT"
            ? promptForDayFromNightSignRegion(
                full,
                placement,
                width,
                height,
                region,
              )
            : promptForLocalSignRegion(
                full,
                placement,
                width,
                height,
                region,
                stage,
              );
      expect(prompt).not.toMatch(
        /approximate (?:size|footprint|occupied area|height)/,
      );
      expect(prompt).toContain("ORIGINAL 2D FRONT-FACE SHAPE LOCK");
      expect(prompt).toContain("same corner radius");
      expect(prompt).toContain("never scale the sign up or down");
      expect(prompt).toContain("confirmed front-face footprint");
    },
  );

  it.each([
    "DAY",
    "DAY_FROM_NIGHT",
    "INDEPENDENT_NIGHT",
    "CONTROLLED_NIGHT",
    "PAIRED_NIGHT",
  ] as const)(
    "preserves confirmed element contours and footprint in the compound %s request",
    (stage) => {
      const compoundPlacement = { ...placement, rotationDegrees: 0 };
      const composition: MockupTextComposition = {
        version: 1,
        artworkHash: "a".repeat(64),
        widthPixels: 100,
        heightPixels: 80,
        textLines: [],
        artworkElements: [
          {
            artworkVersionId: "43",
            sourceHash: "b".repeat(64),
            placement: compoundPlacement,
            bounds: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
            spec,
          },
        ],
      };
      const full = buildMockupPrompt(
        { ...spec, composition },
        compoundPlacement,
        stage === "DAY" || stage === "DAY_FROM_NIGHT" ? "DAY" : "NIGHT",
      ).text;
      const prompt = promptForLocalComposition(
        full,
        composition,
        width,
        height,
        { left: 34, top: 24, width: 32, height: 24 },
        stage,
      );
      expect(prompt).not.toMatch(
        /approximate (?:size|footprint|occupied area|height)/,
      );
      expect(prompt).toContain(
        "confirmed front-face width, height, location and proportions",
      );
      expect(prompt).toContain("exact original outline, corner radii");
      expect(prompt).toContain(
        "Never enlarge, shrink or redraw the confirmed face",
      );
      expect(prompt).toContain(
        "only original alpha-transparent areas are cutouts",
      );
    },
  );

  it("supports a flat sign without a wall-installation paragraph", () => {
    const flatSpec: MockupPromptSpec = {
      ...spec,
      signType: "Vinyl (Beta)",
      lighting: "Non-illuminated",
      return: { enabled: false, color: { source: "ARTWORK" } },
      led: { enabled: false, color: { source: "ARTWORK" } },
    };
    const prompt = promptForIndependentNightSignRegion(
      buildMockupPrompt(flatSpec, placement, "NIGHT").text,
      placement,
      width,
      height,
      { left: 34, top: 24, width: 32, height: 24 },
    );
    expect(prompt).toContain("Otherwise keep the sign unlit");
    expect(prompt).not.toContain("NIGHT WALL INSTALLATION:");
  });

  it("uses this job's NIGHT sign only for DAY geometry and color", () => {
    const region = { left: 34, top: 24, width: 32, height: 24 };
    const prompt = promptForDayFromNightSignRegion(
      buildMockupPrompt(spec, placement, "DAY").text,
      placement,
      width,
      height,
      region,
    );
    expect(prompt).toContain(
      "CURRENT_RENDER is the NIGHT sign crop generated earlier in this same job",
    );
    expect(prompt).toContain("Never copy its night sky, exposure, lit windows");
    expect(prompt).toContain("LED system must be OFF");
    expect(prompt).not.toContain("If CLEAN_PLATE is nighttime");
    expect(prompt).toContain("#12AB34");
    expect(prompt).toContain("#FF8800");
    expect(prompt).toContain("#00CCFF");
    expect(prompt).toContain("Placement center: (0.5, 0.5) normalized");
    expect(prompt).toContain("already wall-projected front-face silhouette");
    expect(prompt).toContain(
      "do not flatten the sign to its unprojected 2D guide",
    );
  });
});

describe("shared local prompts across sources and settings", () => {
  it.each([
    {
      w: 1600,
      h: 900,
      x: 0.35,
      y: 0.3,
      face: "#154A9C",
      side: "#CE77A3",
      led: "#F1B522",
      lighting: "Halo" as const,
    },
    {
      w: 900,
      h: 1600,
      x: 0.72,
      y: 0.62,
      face: "#CC3472",
      side: "#23BB9C",
      led: "#285DDE",
      lighting: "Front-lit" as const,
    },
    {
      w: 1200,
      h: 1200,
      x: 0.5,
      y: 0.45,
      face: "#B8B83E",
      side: "#526DD1",
      led: "#ED5AA4",
      lighting: "Combination" as const,
    },
  ])(
    "keeps arbitrary $w × $h geometry and selected palette in both stage prompts",
    ({ w, h, x, y, face, side, led, lighting }) => {
      const currentSpec = {
        ...spec,
        lighting,
        face: {
          enabled: true,
          color: { source: "CUSTOM" as const, srgb: face },
        },
        return: {
          enabled: true,
          color: { source: "CUSTOM" as const, srgb: side },
        },
        led: { enabled: true, color: { source: "CUSTOM" as const, srgb: led } },
      };
      const currentPlacement = {
        centerX: x,
        centerY: y,
        widthRatio: 0.19,
        rotationDegrees: -8,
      };
      const region = {
        left: w * 0.1,
        top: h * 0.1,
        width: w * 0.8,
        height: h * 0.7,
      };
      const night = promptForIndependentNightSignRegion(
        buildMockupPrompt(currentSpec, currentPlacement, "NIGHT").text,
        currentPlacement,
        w,
        h,
        region,
      );
      const day = promptForDayFromNightSignRegion(
        buildMockupPrompt(currentSpec, currentPlacement, "DAY").text,
        currentPlacement,
        w,
        h,
        region,
      );
      for (const prompt of [night, day]) {
        for (const color of [face, side, led]) expect(prompt).toContain(color);
        expect(prompt).toContain(
          `Placement center: (${(x * w - region.left) / region.width}, ${(y * h - region.top) / region.height}) normalized`,
        );
        expect(prompt).toContain("Rotation: -8 degrees");
        expect(prompt).not.toMatch(
          /TestMuAI|#52D72D|#BCB138|#C13E3E|photoVersionId|signId/i,
        );
      }
      expect(night).toContain(lighting);
      expect(night).toContain("or add one when absent");
      expect(night).toContain(
        "concentric brightness steps or abrupt halo cutoff",
      );
      expect(night).toContain(
        "never as a replacement for the selected Face or Return",
      );
      expect(day).toContain(
        "Keep every background lighting detail exactly as supplied",
      );
      expect(day).toContain("LED system must be OFF");
      expect(day).not.toContain("every existing electric light switched off");
    },
  );
});
