import { describe, expect, it } from "vitest";

import {
  calculateArtworkFrame,
  cleanupMaskPixelRectangle,
  placementAnchorFromPointer,
  renderKindsForAccuracy,
} from "./mockup-renderer";

describe("cleanupMaskPixelRectangle", () => {
  it("converts the editable normalized selection to exact source pixels", () => {
    expect(
      cleanupMaskPixelRectangle(1000, 500, {
        x: 0.2,
        y: 0.1,
        width: 0.35,
        height: 0.2,
      }),
    ).toEqual({ x: 200, y: 50, width: 350, height: 100 });
  });
});

describe("calculateArtworkFrame", () => {
  it("anchors the unchanged artwork aspect ratio in photo coordinates", () => {
    expect(
      calculateArtworkFrame({
        canvasWidth: 1200,
        canvasHeight: 800,
        artworkWidth: 400,
        artworkHeight: 100,
        anchorX: 0.5,
        anchorY: 0.4,
        widthRatio: 0.5,
      }),
    ).toEqual({ x: 300, y: 245, width: 600, height: 150 });
  });

  it("rejects invalid geometry", () => {
    expect(() =>
      calculateArtworkFrame({
        canvasWidth: 0,
        canvasHeight: 800,
        artworkWidth: 400,
        artworkHeight: 100,
        anchorX: 0.5,
        anchorY: 0.4,
        widthRatio: 0.5,
      }),
    ).toThrow("RENDER_GEOMETRY_INVALID");
  });
});

describe("renderKindsForAccuracy", () => {
  it("never creates a dimensions artifact for an uncalibrated concept", () => {
    expect(renderKindsForAccuracy("VISUAL_ONLY")).toEqual(["DAY", "NIGHT"]);
    expect(renderKindsForAccuracy("CALIBRATION_BLOCKED")).toEqual([
      "DAY",
      "NIGHT",
    ]);
  });

  it("requires all three review artifacts for a field-calibrated concept", () => {
    expect(renderKindsForAccuracy("FIELD_CALIBRATED")).toEqual([
      "DAY",
      "NIGHT",
      "DIMENSIONS",
    ]);
  });
});

describe("placementAnchorFromPointer", () => {
  it("converts a pointer position into clamped normalized placement coordinates", () => {
    expect(
      placementAnchorFromPointer({
        clientX: 450,
        clientY: 260,
        left: 50,
        top: 60,
        width: 800,
        height: 400,
      }),
    ).toEqual({ x: 0.5, y: 0.5 });

    expect(
      placementAnchorFromPointer({
        clientX: -20,
        clientY: 900,
        left: 50,
        top: 60,
        width: 800,
        height: 400,
      }),
    ).toEqual({ x: 0, y: 1 });
  });

  it("rejects a placement surface without usable dimensions", () => {
    expect(() =>
      placementAnchorFromPointer({
        clientX: 10,
        clientY: 10,
        left: 0,
        top: 0,
        width: 0,
        height: 400,
      }),
    ).toThrow("PLACEMENT_SURFACE_INVALID");
  });
});
