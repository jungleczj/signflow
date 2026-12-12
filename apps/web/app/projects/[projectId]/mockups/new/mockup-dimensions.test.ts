import { describe, expect, it } from "vitest";

import {
  formatMockupDimensionLabel,
  formatDimensionInputs,
  keepArtworkAspectRatio,
  parseDimensionInputs,
  preserveUnchangedDimensionAxes,
  estimateArtworkBounds,
  estimatePhysicalArtworkDimensions,
} from "./mockup-dimensions";

describe("mockup dimension readout", () => {
  it("uses both Survey scales and round-trips the original pixel dimensions", () => {
    const size = estimatePhysicalArtworkDimensions(
      { widthPixels: 300, heightPixels: 100 },
      { pixelsPerInch: 5, heightPixelsPerInch: 10 },
    );
    expect(size).toEqual({
      widthInches: 60,
      heightInches: 10,
      areaSquareInches: 600,
    });
    expect(formatMockupDimensionLabel(size, "PX", 5, 10)).toMatchObject({
      dimensions: "300px × 100px",
      area: "30000 sq px",
    });
    const input = formatDimensionInputs(size!, "PX", 5, 10);
    expect(
      parseDimensionInputs(input.width, input.height, "PX", 5, 10),
    ).toEqual(size);
  });
  it("derives the on-photo artwork bounds and physical size from this photo's Core scale", () => {
    const pixels = estimateArtworkBounds({
      photoWidthPixels: 4000,
      placementWidthRatio: 0.3,
      artworkWidthPixels: 1200,
      artworkHeightPixels: 400,
    });

    expect(pixels).toEqual({ widthPixels: 1200, heightPixels: 400 });
    expect(
      estimatePhysicalArtworkDimensions(pixels, { pixelsPerInch: 8 }),
    ).toEqual({ widthInches: 150, heightInches: 50, areaSquareInches: 7500 });
  });

  it("formats IN, FT, CM, M, and PX from the same canonical inch dimensions", () => {
    const dimensions = {
      widthInches: 151.7,
      heightInches: 54.5,
      areaSquareInches: 151.7 * 54.5,
    };

    expect(formatMockupDimensionLabel(dimensions, "IN", 8)).toEqual({
      dimensions: "151.7in × 54.5in",
      area: "8267.65 sq in",
      overall: "Overall: 151.7in × 54.5in",
    });
    expect(formatMockupDimensionLabel(dimensions, "FT", 8)?.dimensions).toBe(
      "12.64ft × 4.54ft",
    );
    expect(formatMockupDimensionLabel(dimensions, "FT", 8)?.area).toBe(
      "57.41 sq ft",
    );
    expect(formatMockupDimensionLabel(dimensions, "FT", 8)?.overall).toBe(
      "Overall: 12.64ft × 4.54ft",
    );
    expect(formatMockupDimensionLabel(dimensions, "CM", 8)?.dimensions).toBe(
      "385.3cm × 138.4cm",
    );
    expect(formatMockupDimensionLabel(dimensions, "CM", 8)?.area).toBe(
      "53339.6 sq cm",
    );
    expect(formatMockupDimensionLabel(dimensions, "CM", 8)?.overall).toBe(
      "Overall: 385.3cm × 138.4cm",
    );
    expect(formatMockupDimensionLabel(dimensions, "M", 8)?.dimensions).toBe(
      "3.85m × 1.38m",
    );
    expect(formatMockupDimensionLabel(dimensions, "M", 8)?.area).toBe(
      "5.33 sq m",
    );
    expect(formatMockupDimensionLabel(dimensions, "M", 8)?.overall).toBe(
      "Overall: 3.85m × 1.38m",
    );
    expect(formatMockupDimensionLabel(dimensions, "PX", 8)).toEqual({
      dimensions: "1214px × 436px",
      area: "529130 sq px",
      overall: "Overall: 1214px × 436px",
    });
  });

  it("keeps no-change blur dimensions exactly and only uses the edited axis", () => {
    const original = {
      widthInches: 185.3853702,
      heightInches: 37.07707404,
      areaSquareInches: 6873.212,
    };
    const rounded = {
      widthInches: 185.4,
      heightInches: 37.1,
      areaSquareInches: 6878.34,
    };
    expect(
      keepArtworkAspectRatio(
        rounded,
        original,
        { width: false, height: false },
        0.2,
      ),
    ).toBe(original);
    expect(
      keepArtworkAspectRatio(
        { ...rounded, heightInches: 40 },
        original,
        { width: false, height: true },
        0.2,
      ).widthInches,
    ).toBe(200);
  });

  it("keeps IN dimensions in inches when rounded values exceed one foot", () => {
    expect(
      formatMockupDimensionLabel(
        {
          widthInches: 11.96,
          heightInches: 11.96,
          areaSquareInches: 11.96 ** 2,
        },
        "IN",
        8,
      )?.dimensions,
    ).toBe("12.0in × 12.0in");
  });

  it("round-trips edited values through the selected unit without accumulating conversion drift", () => {
    const inches = { widthInches: 151.7, heightInches: 54.5 };
    for (const unit of ["IN", "FT", "CM", "M", "PX"] as const) {
      const input = formatDimensionInputs(inches, unit, 8);
      const parsed = parseDimensionInputs(input.width, input.height, unit, 8);
      expect(parsed?.widthInches).toBeCloseTo(inches.widthInches, 0);
      expect(parsed?.heightInches).toBeCloseTo(inches.heightInches, 0);
    }
  });

  it("rejects invalid edited values and does not allow pixel edits without photo calibration", () => {
    expect(parseDimensionInputs("0", "20", "IN", 8)).toBeNull();
    expect(parseDimensionInputs("NaN", "20", "IN", 8)).toBeNull();
    expect(parseDimensionInputs("40", "30", "PX", null)).toBeNull();
  });

  it("preserves an unchanged axis when the other edited dimension is rounded for display", () => {
    const original = {
      widthInches: 151.73456,
      heightInches: 54.54321,
      areaSquareInches: 151.73456 * 54.54321,
    };
    const parsed = parseDimensionInputs("12.64", "4.54", "FT", 8);
    expect(parsed).not.toBeNull();
    expect(
      preserveUnchangedDimensionAxes(parsed!, original, {
        width: false,
        height: true,
      }),
    ).toEqual({
      widthInches: 151.68,
      heightInches: original.heightInches,
      areaSquareInches: 151.68 * original.heightInches,
    });
  });

  it("keeps the artwork geometry proportional when editing either physical axis", () => {
    const original = {
      widthInches: 40,
      heightInches: 16,
      areaSquareInches: 640,
    };

    expect(
      keepArtworkAspectRatio(
        {
          widthInches: 50,
          heightInches: 16,
          areaSquareInches: 800,
        },
        original,
        { width: true, height: false },
        0.4,
      ),
    ).toEqual({ widthInches: 50, heightInches: 20, areaSquareInches: 1000 });

    expect(
      keepArtworkAspectRatio(
        {
          widthInches: 40,
          heightInches: 24,
          areaSquareInches: 960,
        },
        original,
        { width: false, height: true },
        0.4,
      ),
    ).toEqual({ widthInches: 60, heightInches: 24, areaSquareInches: 1440 });
  });

  it("rejects incomplete, stale, zero, and non-finite geometry inputs", () => {
    expect(
      estimateArtworkBounds({
        photoWidthPixels: 0,
        placementWidthRatio: 0.4,
        artworkWidthPixels: 1000,
        artworkHeightPixels: 500,
      }),
    ).toBeNull();
    expect(
      estimatePhysicalArtworkDimensions(
        { widthPixels: 600, heightPixels: 300 },
        { pixelsPerInch: 0 },
      ),
    ).toBeNull();
    expect(
      formatMockupDimensionLabel(
        { widthInches: 20, heightInches: 0, areaSquareInches: 0 },
        "IN",
        8,
      ),
    ).toBeNull();
  });
});
