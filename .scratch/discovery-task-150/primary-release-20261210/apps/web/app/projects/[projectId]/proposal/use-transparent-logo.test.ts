import { describe, expect, it } from "vitest";

import { colorizeLogo, hexToRgb } from "./use-transparent-logo";

describe("hexToRgb", () => {
  it("parses a six-digit hex face colour", () => {
    expect(hexToRgb("#E63946")).toEqual([230, 57, 70]);
  });

  it("rejects non-hex values such as ARTWORK or a named colour", () => {
    expect(hexToRgb("ARTWORK")).toBeNull();
    expect(hexToRgb("red")).toBeNull();
    expect(hexToRgb("#FFF")).toBeNull();
  });
});

describe("colorizeLogo", () => {
  it("recolors visible pixels to the face colour and preserves transparency", () => {
    // RGBA: opaque white, opaque white, fully transparent, semi-transparent.
    const data = new Uint8ClampedArray([
      255, 255, 255, 255,
      240, 240, 240, 200,
      255, 255, 255, 0,
      200, 200, 200, 64,
    ]);
    colorizeLogo(data, [230, 57, 70]);

    expect(Array.from(data)).toEqual([
      230, 57, 70, 255,
      230, 57, 70, 200,
      255, 255, 255, 0,
      230, 57, 70, 64,
    ]);
  });
});
