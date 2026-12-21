import { describe, expect, it } from "vitest";

import {
  assessDirectCleanupBlend,
  inferDirectCleanupRegion,
} from "./direct-quality";

function image(width: number, height: number, value = 110): Buffer {
  const rgba = Buffer.alloc(width * height * 4);
  for (let offset = 0; offset < rgba.length; offset += 4) {
    rgba[offset] = value;
    rgba[offset + 1] = value;
    rgba[offset + 2] = value;
    rgba[offset + 3] = 255;
  }
  return rgba;
}

function paintRect(input: {
  rgba: Buffer;
  width: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  value: number;
}) {
  for (let y = input.top; y < input.bottom; y += 1) {
    for (let x = input.left; x < input.right; x += 1) {
      const offset = (y * input.width + x) * 4;
      input.rgba[offset] = input.value;
      input.rgba[offset + 1] = input.value;
      input.rgba[offset + 2] = input.value;
    }
  }
}

function paintRgbRect(input: {
  rgba: Buffer;
  width: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  rgb: readonly [number, number, number];
}) {
  for (let y = input.top; y < input.bottom; y += 1) {
    for (let x = input.left; x < input.right; x += 1) {
      const offset = (y * input.width + x) * 4;
      input.rgba[offset] = input.rgb[0];
      input.rgba[offset + 1] = input.rgb[1];
      input.rgba[offset + 2] = input.rgb[2];
    }
  }
}

function texturedImage(width: number, height: number): Buffer {
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const relief = ((x * 13 + y * 7 + x * y * 3) % 9) - 4;
      rgba[offset] = 112 + relief;
      rgba[offset + 1] = 109 + relief;
      rgba[offset + 2] = 105 + relief;
      rgba[offset + 3] = 255;
    }
  }
  return rgba;
}

function removedSignFixture() {
  const width = 100;
  const height = 100;
  const repaired = texturedImage(width, height);
  const before = Buffer.from(repaired);
  paintRgbRect({
    rgba: before,
    width,
    left: 32,
    top: 28,
    right: 68,
    bottom: 68,
    rgb: [42, 42, 42],
  });
  const region = inferDirectCleanupRegion({
    before,
    after: repaired,
    width,
    height,
  });
  expect(region).not.toBeNull();
  return { before, repaired, width, height, region: region! };
}

describe("direct Cleanup changed-region inference", () => {
  it("finds the localized edit while ignoring small full-frame model noise", () => {
    const width = 160;
    const height = 96;
    const before = image(width, height, 110);
    const after = image(width, height, 112);
    paintRect({
      rgba: after,
      width,
      left: 48,
      top: 24,
      right: 112,
      bottom: 60,
      value: 175,
    });

    const region = inferDirectCleanupRegion({ before, after, width, height });

    expect(region).not.toBeNull();
    expect(region?.changedPixelRatio).toBeGreaterThan(0.1);
    expect(region?.bboxCoverage).toBeLessThan(0.4);
    const [polygon] = region?.polygons ?? [];
    expect(Math.min(...polygon.map((point) => point.x))).toBeLessThanOrEqual(
      48 / width,
    );
    expect(Math.max(...polygon.map((point) => point.x))).toBeGreaterThanOrEqual(
      112 / width,
    );
    expect(Math.min(...polygon.map((point) => point.y))).toBeLessThanOrEqual(
      24 / height,
    );
    expect(Math.max(...polygon.map((point) => point.y))).toBeGreaterThanOrEqual(
      60 / height,
    );
  });

  it("returns the tight changed-pixel boundary instead of tile padding", () => {
    const width = 100;
    const height = 100;
    const before = image(width, height, 100);
    const after = Buffer.from(before);
    paintRect({
      rgba: after,
      width,
      left: 31,
      top: 31,
      right: 69,
      bottom: 69,
      value: 140,
    });

    const region = inferDirectCleanupRegion({ before, after, width, height });

    expect(region?.polygons[0]).toEqual([
      { x: 0.31, y: 0.31 },
      { x: 0.69, y: 0.31 },
      { x: 0.69, y: 0.69 },
      { x: 0.31, y: 0.69 },
    ]);
  });

  it("returns null when there is no meaningful edit", () => {
    const width = 80;
    const height = 60;
    const before = image(width, height, 90);
    const after = Buffer.from(before);

    expect(
      inferDirectCleanupRegion({ before, after, width, height }),
    ).toBeNull();
  });

  it("rejects a global rewrite instead of pretending it is a local repair", () => {
    const width = 96;
    const height = 64;
    const before = image(width, height, 80);
    const after = image(width, height, 150);

    expect(
      inferDirectCleanupRegion({ before, after, width, height }),
    ).toBeNull();
  });

  it("keeps isolated changed pixels from expanding the repair box", () => {
    const width = 128;
    const height = 96;
    const before = image(width, height, 100);
    const after = Buffer.from(before);
    paintRect({
      rgba: after,
      width,
      left: 40,
      top: 32,
      right: 88,
      bottom: 64,
      value: 190,
    });
    for (const [x, y] of [
      [2, 2],
      [120, 4],
      [4, 90],
      [124, 92],
    ] as const) {
      paintRect({
        rgba: after,
        width,
        left: x,
        top: y,
        right: x + 1,
        bottom: y + 1,
        value: 255,
      });
    }

    const region = inferDirectCleanupRegion({ before, after, width, height });

    expect(region).not.toBeNull();
    expect(region?.bboxCoverage).toBeLessThan(0.35);
    const [polygon] = region?.polygons ?? [];
    expect(Math.min(...polygon.map((point) => point.x))).toBeGreaterThan(0.15);
    expect(Math.max(...polygon.map((point) => point.x))).toBeLessThan(0.85);
  });
});

describe("direct Cleanup blend quality", () => {
  it("marks a smooth wall as inconclusive when its reference has no texture energy", () => {
    const width = 100;
    const height = 100;
    const before = image(width, height, 110);
    paintRect({
      rgba: before,
      width,
      left: 30,
      top: 30,
      right: 70,
      bottom: 70,
      value: 80,
    });
    const after = image(width, height, 110);
    const region = inferDirectCleanupRegion({ before, after, width, height });
    expect(region).not.toBeNull();

    const quality = assessDirectCleanupBlend({
      before,
      after,
      width,
      height,
      region: region!,
    });

    expect(quality.textureEnergyRatio).toBeNull();
    expect(quality.textureAssessment).toBe("INCONCLUSIVE");
    expect(quality.textureAssessmentReason).toBe(
      "REFERENCE_ENERGY_BELOW_FLOOR",
    );
    expect(quality.innerTextureSampleCount).toBeGreaterThan(0);
    expect(quality.outerTextureSampleCount).toBeGreaterThan(0);
    expect(quality.innerTextureEnergy).toBe(0);
    expect(quality.outerTextureEnergy).toBe(0);
  });

  it("rejects an obvious luminance rectangle", () => {
    const width = 100;
    const height = 100;
    const before = image(width, height, 100);
    const after = Buffer.from(before);
    paintRect({
      rgba: after,
      width,
      left: 31,
      top: 31,
      right: 69,
      bottom: 69,
      value: 140,
    });
    const region = inferDirectCleanupRegion({ before, after, width, height });
    expect(region).not.toBeNull();

    const quality = assessDirectCleanupBlend({
      before,
      after,
      width,
      height,
      region: region!,
    });

    expect(quality.accepted).toBe(false);
    expect(quality.issues).toContain("LUMINANCE_SEAM");
    expect(quality.luminanceSeamP95).toBeGreaterThan(30);
  });

  it("rejects an isoluminant but visibly different colour rectangle", () => {
    const width = 100;
    const height = 100;
    const before = image(width, height, 100);
    const after = Buffer.from(before);
    paintRgbRect({
      rgba: after,
      width,
      left: 32,
      top: 32,
      right: 68,
      bottom: 68,
      rgb: [200, 70, 113],
    });
    const region = inferDirectCleanupRegion({ before, after, width, height });
    expect(region).not.toBeNull();

    const quality = assessDirectCleanupBlend({
      before,
      after,
      width,
      height,
      region: region!,
    });

    expect(quality.accepted).toBe(false);
    expect(quality.issues).toContain("CHROMA_SEAM");
    expect(quality.chromaSeamP95).toBeGreaterThan(20);
  });

  it("rejects a short local seam that a perimeter average would dilute", () => {
    const fixture = removedSignFixture();
    const after = Buffer.from(fixture.repaired);
    paintRgbRect({
      rgba: after,
      width: fixture.width,
      left: 44,
      top: 28,
      right: 52,
      bottom: 32,
      rgb: [210, 210, 210],
    });

    const quality = assessDirectCleanupBlend({
      ...fixture,
      after,
    });

    expect(quality.accepted).toBe(false);
    expect(quality.issues).toContain("LOCAL_SEAM");
    expect(quality.localSeamMax).toBeGreaterThan(50);
  });

  it("rejects a second changed cluster outside the dominant repair", () => {
    const fixture = removedSignFixture();
    const after = Buffer.from(fixture.repaired);
    paintRgbRect({
      rgba: after,
      width: fixture.width,
      left: 76,
      top: 74,
      right: 88,
      bottom: 86,
      rgb: [210, 40, 40],
    });

    const quality = assessDirectCleanupBlend({
      ...fixture,
      after,
    });

    expect(quality.accepted).toBe(false);
    expect(quality.issues).toContain("OUTSIDE_CHANGES");
    expect(quality.outsideChangedPixelRatio).toBeGreaterThan(0.01);
  });

  it.each([
    ["flat", "TEXTURE_TOO_FLAT"],
    ["noisy", "TEXTURE_TOO_NOISY"],
  ] as const)("rejects a %s reconstructed texture", (kind, issue) => {
    const fixture = removedSignFixture();
    const after = Buffer.from(fixture.repaired);
    for (let y = 32; y < 64; y += 1) {
      for (let x = 36; x < 64; x += 1) {
        const offset = (y * fixture.width + x) * 4;
        const relief = kind === "flat" ? 0 : (x + y) % 2 === 0 ? 42 : -42;
        after[offset] = 112 + relief;
        after[offset + 1] = 109 + relief;
        after[offset + 2] = 105 + relief;
      }
    }

    const quality = assessDirectCleanupBlend({
      ...fixture,
      after,
    });

    expect(quality.accepted).toBe(false);
    expect(quality.issues).toContain(issue);
  });

  it("accepts a reconstruction whose colour and texture continue naturally", () => {
    const fixture = removedSignFixture();

    const quality = assessDirectCleanupBlend({
      ...fixture,
      after: fixture.repaired,
    });

    expect(quality).toMatchObject({ accepted: true, issues: [] });
    expect(quality.rgbSeamP95).toBeLessThan(10);
    expect(quality.meanAbsoluteToneStep).toBeLessThan(5);
    expect(quality.textureEnergyRatio).toBeGreaterThan(0.7);
    expect(quality.textureEnergyRatio).toBeLessThan(1.4);
  });
});
