import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  SurveyPhotoEditor,
  comparisonPositionFromKey,
  comparisonPositionFromPointer,
  cropFromDrag,
  fitImageRect,
  nudgeCrop,
  nudgeCropCorner,
  pointInImage,
  resizeCropFromCorner,
  projectSquareUpPreviewPoint,
  squareUpPreviewGeometry,
  squareUpTransformForPreview,
} from "./survey-photo-editor";

describe("survey photo image coordinates", () => {
  it("centers a wide image inside a tall editor without mapping the letterbox", () => {
    expect(fitImageRect(400, 600, 1200, 600)).toEqual({
      x: 0,
      y: 200,
      width: 400,
      height: 200,
    });
    const bounds = { left: 10, top: 210, width: 400, height: 200 } as DOMRect;
    expect(pointInImage(210, 310, bounds)).toEqual({ x: 0.5, y: 0.5 });
    expect(pointInImage(210, 100, bounds)).toEqual({ x: 0.5, y: 0 });
    expect(pointInImage(210, 700, bounds)).toEqual({ x: 0.5, y: 1 });
  });

  it("centers a tall image inside a wide editor", () => {
    expect(fitImageRect(600, 400, 600, 1200)).toEqual({
      x: 200,
      y: 0,
      width: 200,
      height: 400,
    });
  });
});

describe("survey photo crop selection", () => {
  it("shows a visible parent-return arrow without changing the photo-details target", () => {
    const html = renderToStaticMarkup(
      createElement(SurveyPhotoEditor, {
        titleId: "title",
        descriptionId: "description",
        photo: {
          id: "photo-1",
          hash: "h",
          contentType: "image/jpeg",
          widthPixels: 1200,
          heightPixels: 800,
          createdAt: "2026-10-05T00:00:00Z",
          assetUrl: "/photo.jpg",
        },
        originalAssetUrl: "/photo.jpg",
        mode: "square",
        measurements: [],
        busy: false,
        error: null,
        onBack: () => {},
        onProcess: () => {},
        onSaveMeasurement: () => {},
        onRemoveMeasurement: () => {},
      }),
    );

    expect(html).toContain('aria-label="Back to photo details"');
    expect(html).toContain(">← Back</button>");
  });

  it("normalizes a drag in either direction and preserves a minimum rectangle", () => {
    expect(cropFromDrag({ x: 0.8, y: 0.7 }, { x: 0.2, y: 0.1 })).toEqual({
      left: 0.2,
      top: 0.1,
      right: 0.8,
      bottom: 0.7,
    });
    expect(cropFromDrag({ x: 0.98, y: 0.99 }, { x: 0.98, y: 0.99 })).toEqual({
      left: 0.9,
      top: 0.9,
      right: 1,
      bottom: 1,
    });
  });

  it("moves the rectangle with arrow keys and resizes without crossing the minimum", () => {
    const crop = { left: 0.25, top: 0.2, right: 0.65, bottom: 0.6 };
    expect(nudgeCrop(crop, "ArrowRight", false)).toEqual({
      left: 0.26,
      top: 0.2,
      right: 0.66,
      bottom: 0.6,
    });
    expect(nudgeCrop(crop, "ArrowDown", false)).toEqual({
      left: 0.25,
      top: 0.21,
      right: 0.65,
      bottom: 0.61,
    });
    expect(nudgeCrop(crop, "ArrowLeft", true)).toEqual({
      left: 0.25,
      top: 0.2,
      right: 0.64,
      bottom: 0.6,
    });
    expect(
      nudgeCrop(
        { left: 0.8, top: 0.8, right: 0.9, bottom: 0.9 },
        "ArrowUp",
        true,
      ).bottom,
    ).toBeCloseTo(0.9);
  });

  it("resizes only the dragged corner while keeping the opposite corner fixed", () => {
    const crop = { left: 0.2, top: 0.25, right: 0.8, bottom: 0.85 };

    expect(resizeCropFromCorner(crop, "nw", { x: 0.1, y: 0.15 })).toEqual({
      left: 0.1,
      top: 0.15,
      right: 0.8,
      bottom: 0.85,
    });
    expect(resizeCropFromCorner(crop, "se", { x: 0.95, y: 0.9 })).toEqual({
      left: 0.2,
      top: 0.25,
      right: 0.95,
      bottom: 0.9,
    });
    expect(resizeCropFromCorner(crop, "ne", { x: 0.1, y: 0.99 })).toEqual({
      left: 0.2,
      top: 0.75,
      right: 0.3,
      bottom: 0.85,
    });
    expect(nudgeCropCorner(crop, "nw", "ArrowLeft")).toEqual({
      left: 0.19,
      top: 0.25,
      right: 0.8,
      bottom: 0.85,
    });
  });
});

describe("Square Up preview geometry", () => {
  it("maps the same perspective-and-crop source quadrilateral to the displayed rectangle", () => {
    const geometry = squareUpPreviewGeometry(
      {
        straightenDegrees: 7,
        vertical: 0.6,
        horizontal: -0.35,
        crop: { left: 0.15, top: 0.2, right: 0.85, bottom: 0.9 },
      },
      1200,
      800,
    );

    const projected = geometry.sourceClipPolygon.map((point) =>
      projectSquareUpPreviewPoint(geometry, point),
    );

    expect(projected[0].x).toBeCloseTo(0, 5);
    expect(projected[0].y).toBeCloseTo(0, 5);
    expect(projected[1].x).toBeCloseTo(1, 5);
    expect(projected[1].y).toBeCloseTo(0, 5);
    expect(projected[2].x).toBeCloseTo(1, 5);
    expect(projected[2].y).toBeCloseTo(1, 5);
    expect(projected[3].x).toBeCloseTo(0, 5);
    expect(projected[3].y).toBeCloseTo(1, 5);
    expect(geometry.cssTransform).toContain("matrix3d(");
    expect(geometry.cssTransform).not.toContain("skew");
  });

  it("keeps the compact tool dock free of the redundant uppercase tool row", () => {
    const html = renderToStaticMarkup(
      createElement(SurveyPhotoEditor, {
        titleId: "title",
        descriptionId: "description",
        photo: {
          id: "photo-1",
          hash: "h",
          contentType: "image/jpeg",
          widthPixels: 1200,
          heightPixels: 800,
          createdAt: "2026-10-05T00:00:00Z",
          assetUrl: "/photo.jpg",
        },
        originalAssetUrl: "/photo.jpg",
        mode: "square",
        measurements: [],
        busy: false,
        error: null,
        onBack: () => {},
        onProcess: () => {},
        onSaveMeasurement: () => {},
        onRemoveMeasurement: () => {},
      }),
    );

    expect(html).not.toContain(">STRAIGHTEN<");
    expect(html).toContain('aria-label="Straighten adjustment"');
    expect(html).toContain("0.0°");
  });

  it("keeps the image fixed while the crop rectangle changes", () => {
    const transform = {
      straightenDegrees: 4,
      vertical: 0.2,
      horizontal: -0.3,
      crop: { left: 0.2, top: 0.25, right: 0.8, bottom: 0.9 },
    };

    expect(squareUpTransformForPreview(transform, "crop")).toEqual({
      ...transform,
      crop: { left: 0, top: 0, right: 1, bottom: 1 },
    });
    expect(squareUpTransformForPreview(transform, "straighten")).toBe(
      transform,
    );
  });
});

describe("survey photo comparison", () => {
  it("clamps the comparison divider to the actual contained image", () => {
    const bounds = { left: 100, top: 40, width: 400, height: 200 } as DOMRect;
    expect(comparisonPositionFromPointer(200, bounds)).toBe(25);
    expect(comparisonPositionFromPointer(40, bounds)).toBe(0);
    expect(comparisonPositionFromPointer(650, bounds)).toBe(100);
  });

  it("supports arrow, Home, and End key adjustment", () => {
    expect(comparisonPositionFromKey(50, "ArrowRight", false)).toBe(51);
    expect(comparisonPositionFromKey(50, "ArrowLeft", true)).toBe(40);
    expect(comparisonPositionFromKey(50, "Home", false)).toBe(0);
    expect(comparisonPositionFromKey(50, "End", false)).toBe(100);
    expect(comparisonPositionFromKey(50, "Enter", false)).toBe(50);
  });

  it("renders persisted before and after image URLs, a movable divider, and bottom actions", () => {
    const html = renderToStaticMarkup(
      createElement(SurveyPhotoEditor, {
        titleId: "title",
        descriptionId: "description",
        photo: {
          id: "photo-2",
          hash: "h",
          contentType: "image/jpeg",
          widthPixels: 1200,
          heightPixels: 800,
          createdAt: "2026-10-05T00:00:00Z",
          assetUrl: "/after.jpg",
        },
        originalAssetUrl: "/original.jpg",
        mode: "enhance",
        measurements: [],
        busy: false,
        error: null,
        enhancementComparison: {
          beforeAssetUrl: "/before.jpg",
          afterAssetUrl: "/after.jpg",
        },
        onBack: () => {},
        onProcess: () => {},
        onSaveMeasurement: () => {},
        onRemoveMeasurement: () => {},
        onRestore: () => {},
      }),
    );
    expect(html).toContain("/before.jpg");
    expect(html).toContain("/after.jpg");
    expect(html).toContain('role="slider"');
    expect(html).toContain("Restore");
    expect(html).toContain("Enhance Photo");
    expect(html).not.toContain("Result preview");
    expect(html).not.toContain("contrast(1.055)");
  });
});
