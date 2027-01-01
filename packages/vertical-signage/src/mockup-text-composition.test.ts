import { describe, expect, it } from "vitest";
import { cabinetSpec, DEFAULT_CABINET } from "./mockup-cabinet";
import {
  mockupTextLineSpec,
  validateMockupTextComposition,
  validateMockupTextLineInput,
  type MockupTextComposition,
  type MockupTextLineInput,
} from "./index";

const placement = {
  centerX: 0.5,
  centerY: 0.4,
  widthRatio: 0.4,
  heightRatio: 0.2,
  rotationDegrees: 0,
};

const line: MockupTextLineInput = {
  id: "line-1",
  text: "  Café العربية  ",
  signType: "Channel Letters",
  fontFamily: "Inter",
  fontWeight: 400,
  outline: 1.25,
  spacing: -0.025,
  lighting: "Halo",
  mount: "Flush Mount",
  material: "Acrylic",
  faceColor: "#aabbcc",
  returnColor: "#010203",
  ledColor: "#fefefe",
  placement,
};

function fixture(): MockupTextComposition {
  return {
    version: 1,
    artworkHash: "a".repeat(64),
    widthPixels: 1600,
    heightPixels: 900,
    textLines: [
      {
        ...line,
        fontHash: "b".repeat(64),
        pathHash: "c".repeat(64),
        bounds: { x: 0.1, y: 0.15, width: 0.5, height: 0.2 },
      },
    ],
    artworkElements: [],
  };
}

describe("validateMockupTextComposition", () => {
  it("preserves exact text, color casing, typography and placement without defaults", () => {
    expect(validateMockupTextComposition(fixture())).toEqual(fixture());
  });

  it("accepts artwork-only composition and preserves each element's own specification", () => {
    const value = {
      ...fixture(),
      textLines: [],
      artworkElements: [
        {
          artworkVersionId: "artwork-3",
          sourceHash: "D".repeat(64),
          placement,
          bounds: { x: 0, y: 0.5, width: 1, height: 0.5 },
          spec: mockupTextLineSpec({ ...line, mount: "Backer Mount" }),
        },
      ],
    };
    expect(validateMockupTextComposition(value)).toEqual(value);
  });

  it("accepts twenty unique text lines and twenty unique artwork elements", () => {
    const value = fixture();
    expect(
      validateMockupTextComposition({
        ...value,
        textLines: Array.from({ length: 20 }, (_, index) => ({
          ...value.textLines[0]!,
          id: `line-${index}`,
        })),
        artworkElements: Array.from({ length: 20 }, (_, index) => ({
          artworkVersionId: `artwork-${index}`,
          sourceHash: "d".repeat(64),
          placement,
          bounds: { x: 0, y: 0, width: 1, height: 1 },
          spec: mockupTextLineSpec(line),
        })),
      }),
    ).toMatchObject({ version: 1 });
  });

  it.each([
    ["null", null],
    ["array", []],
    ["version", { ...fixture(), version: 2 }],
    ["invalid compound hash", { ...fixture(), artworkHash: "g".repeat(64) }],
    ["missing compound hash", { ...fixture(), artworkHash: undefined }],
    ["zero width", { ...fixture(), widthPixels: 0 }],
    ["fractional width", { ...fixture(), widthPixels: 1.5 }],
    ["infinite height", { ...fixture(), heightPixels: Infinity }],
    [
      "unsafe height",
      { ...fixture(), heightPixels: Number.MAX_SAFE_INTEGER + 1 },
    ],
    ["missing text array", { ...fixture(), textLines: undefined }],
    ["missing artwork array", { ...fixture(), artworkElements: null }],
    ["empty composition", { ...fixture(), textLines: [], artworkElements: [] }],
    ["unknown root field", { ...fixture(), unsupported: "discard me" }],
    [
      "too many lines",
      { ...fixture(), textLines: Array(21).fill(fixture().textLines[0]!) },
    ],
    [
      "duplicate line IDs",
      { ...fixture(), textLines: Array(2).fill(fixture().textLines[0]!) },
    ],
  ])("rejects %s with the stable composition error", (_name, value) => {
    expect(() => validateMockupTextComposition(value)).toThrow(
      "MOCKUP_TEXT_COMPOSITION_INVALID",
    );
  });

  it.each([
    ["empty id", { id: "" }],
    ["long id", { id: "a".repeat(81) }],
    ["control character id", { id: "line\n1" }],
    ["empty text", { text: "   " }],
    ["long text", { text: "a".repeat(201) }],
    ["control character text", { text: "foo\u0000bar" }],
    ["unselected sign type", { signType: null }],
    ["unsupported sign type", { signType: "Box" }],
    ["unsupported family", { fontFamily: "Remote Font" }],
    ["unsupported weight", { fontWeight: 450 }],
    ["negative outline", { outline: -0.1 }],
    ["large outline", { outline: 10.01 }],
    ["nonfinite outline", { outline: NaN }],
    ["small spacing", { spacing: -0.051 }],
    ["large spacing", { spacing: 0.151 }],
    ["unsupported lighting", { lighting: "Neon" }],
    ["unsupported mounting", { mount: "Floating" }],
    ["unsupported material", { material: "Steel" }],
    ["invalid face", { faceColor: "red" }],
    ["missing return", { returnColor: undefined }],
    ["alpha LED", { ledColor: "#11223344" }],
    ["invalid font hash", { fontHash: "b".repeat(63) }],
    ["invalid path hash", { pathHash: "z".repeat(64) }],
    ["missing placement", { placement: undefined }],
    ["out of range placement", { placement: { ...placement, centerX: 1.01 } }],
    ["zero placement width", { placement: { ...placement, widthRatio: 0 } }],
    [
      "invalid placement height",
      { placement: { ...placement, heightRatio: -1 } },
    ],
    ["invalid rotation", { placement: { ...placement, rotationDegrees: 181 } }],
    ["nonfinite placement", { placement: { ...placement, centerY: Infinity } }],
    ["unknown placement", { placement: { ...placement, skew: 1 } }],
    ["negative bounds", { bounds: { x: -0.1, y: 0, width: 0.5, height: 0.2 } }],
    [
      "out of compound bounds",
      { bounds: { x: 0.6, y: 0, width: 0.5, height: 0.2 } },
    ],
    [
      "out of compound vertical bounds",
      { bounds: { x: 0, y: 0.9, width: 0.5, height: 0.2 } },
    ],
    ["zero bounds", { bounds: { x: 0, y: 0, width: 0, height: 0.2 } }],
    ["unknown field", { style: "discard me" }],
  ])(
    "rejects a line with %s rather than dropping the selected value",
    (_name, change) => {
      const value = fixture();
      expect(() =>
        validateMockupTextComposition({
          ...value,
          textLines: [{ ...value.textLines[0]!, ...change }],
        }),
      ).toThrow("MOCKUP_TEXT_COMPOSITION_INVALID");
    },
  );

  it.each([
    ["unsupported material", { material: "Steel" }],
    [
      "invalid color",
      { face: { enabled: true, color: { source: "CUSTOM", srgb: "red" } } },
    ],
    ["missing face", { face: undefined }],
    [
      "missing backer for mount",
      { mounting: "Backer Mount", backer: { enabled: false } },
    ],
    ["recursive composition", { composition: fixture() }],
    ["flat dimensional return", { signType: "Vinyl (Beta)" }],
    [
      "unknown part field",
      { face: { enabled: true, color: { source: "ARTWORK" }, other: true } },
    ],
  ])("rejects an artwork element with %s", (_name, change) => {
    expect(() =>
      validateMockupTextComposition({
        ...fixture(),
        artworkElements: [
          {
            artworkVersionId: "artwork-1",
            sourceHash: "e".repeat(64),
            placement,
            bounds: { x: 0, y: 0, width: 1, height: 1 },
            spec: { ...mockupTextLineSpec(line), ...change },
          },
        ],
      }),
    ).toThrow("MOCKUP_TEXT_COMPOSITION_INVALID");
  });

  it("rejects oversized or duplicate artwork arrays and malformed artwork IDs/hashes", () => {
    const artwork = {
      artworkVersionId: "artwork-1",
      sourceHash: "e".repeat(64),
      placement,
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      spec: mockupTextLineSpec(line),
    };
    for (const artworkElements of [
      Array(21).fill(artwork),
      [artwork, artwork],
      [{ ...artwork, artworkVersionId: "" }],
      [{ ...artwork, sourceHash: "bad" }],
    ]) {
      expect(() =>
        validateMockupTextComposition({ ...fixture(), artworkElements }),
      ).toThrow("MOCKUP_TEXT_COMPOSITION_INVALID");
    }
  });
});

describe("mockupTextLineSpec", () => {
  it("round trips the ink and replacement panel colors independently without hardware", () => {
    const spec = cabinetSpec({
      ...DEFAULT_CABINET,
      mode: "face-replacement",
      faceColor: "#304173",
      mount: "raceway",
    });
    const frozen = {
      ...fixture().textLines[0]!,
      signType: spec.signType,
      lighting: spec.lighting,
      mount: spec.mounting,
      material: spec.material,
      returnColor: spec.cabinet!.bodyColor,
      ledColor: "#FFFFFF",
      faceColor: "#F3C872",
      cabinet: spec.cabinet!,
    };
    const saved = JSON.stringify({ ...fixture(), textLines: [frozen] });
    const restored = validateMockupTextComposition(JSON.parse(saved))
      .textLines[0]!;
    expect(restored.faceColor).toBe("#F3C872");
    expect(restored.cabinet?.faceColor).toBe("#304173");
    expect(mockupTextLineSpec(restored)).toEqual(spec);
    expect(() =>
      validateMockupTextComposition({
        ...fixture(),
        textLines: [{ ...frozen, cabinet: { ...frozen.cabinet, depth: 150 } }],
      }),
    ).toThrow("MOCKUP_TEXT_COMPOSITION_INVALID");
  });
  it("keeps cabinet artwork ink separate from a backer's color when freezing text", () => {
    const cabinet = { ...DEFAULT_CABINET, mount: "backer" as const };
    const spec = cabinetSpec(cabinet);
    const input = {
      ...line,
      cabinet,
      signType: spec.signType,
      lighting: spec.lighting,
      mount: spec.mounting,
      material: spec.material,
      returnColor: cabinet.bodyColor,
      ledColor: "#FFFFFF",
    };
    expect(validateMockupTextLineInput(input)).toEqual(input);
    expect(mockupTextLineSpec(input)).toEqual(spec);
    const frozen = { ...fixture().textLines[0]!, ...input };
    expect(
      validateMockupTextComposition({ ...fixture(), textLines: [frozen] })
        .textLines[0],
    ).toEqual(frozen);
    for (const patch of [
      { signType: "Channel Letters" },
      { mount: "Flush Mount" },
      { lighting: "Halo" },
      { material: "Aluminum" },
      { returnColor: line.faceColor },
      { ledColor: "#990000" },
      { cabinet: { ...cabinet, artScale: NaN } },
    ]) {
      expect(() => validateMockupTextLineInput({ ...input, ...patch })).toThrow(
        "MOCKUP_TEXT_COMPOSITION_INVALID",
      );
    }
  });
  it("requires the user to turn off lighting for flat media before publishing", () => {
    expect(() =>
      mockupTextLineSpec({ ...line, signType: "Vinyl (Beta)" }),
    ).toThrow("UNSUPPORTED_FLAT_SIGN_LIGHTING");
    expect(() =>
      validateMockupTextComposition({
        ...fixture(),
        textLines: [{ ...fixture().textLines[0]!, signType: "Vinyl (Beta)" }],
      }),
    ).toThrow("UNSUPPORTED_FLAT_SIGN_LIGHTING");
  });

  it("keeps flat media flat while retaining its original color choices in the frozen input", () => {
    const flatLine = {
      ...fixture().textLines[0]!,
      signType: "Vinyl (Beta)" as const,
      lighting: "Non-illuminated" as const,
    };
    expect(mockupTextLineSpec(flatLine)).toMatchObject({
      return: { enabled: false, color: { source: "CUSTOM", srgb: "#010203" } },
      led: { enabled: false, color: { source: "CUSTOM", srgb: "#fefefe" } },
    });
    expect(
      validateMockupTextComposition({ ...fixture(), textLines: [flatLine] })
        .textLines[0],
    ).toEqual(flatLine);
  });

  it("carries each selected construction and component color into the shared prompt specification", () => {
    expect(mockupTextLineSpec({ ...line, mount: "Backer Mount" })).toEqual({
      signType: "Channel Letters",
      fabrication: "individual text line construction",
      material: "Acrylic",
      mounting: "Backer Mount",
      lighting: "Halo",
      face: { enabled: true, color: { source: "CUSTOM", srgb: "#aabbcc" } },
      return: { enabled: true, color: { source: "CUSTOM", srgb: "#010203" } },
      led: { enabled: true, color: { source: "CUSTOM", srgb: "#fefefe" } },
      backer: {
        enabled: true,
        material: "Acrylic",
        color: { source: "CUSTOM", srgb: "#aabbcc" },
      },
    });
  });

  it("disables only the explicitly unselected lighting and backer", () => {
    expect(
      mockupTextLineSpec({ ...line, lighting: "Non-illuminated" }),
    ).toMatchObject({
      lighting: "Non-illuminated",
      led: { enabled: false, color: { source: "CUSTOM", srgb: "#fefefe" } },
      backer: { enabled: false },
    });
  });

  it("rejects an incomplete line before deriving a specification", () => {
    expect(() =>
      mockupTextLineSpec({
        ...line,
        signType: null,
      } as unknown as MockupTextLineInput),
    ).toThrow("MOCKUP_TEXT_COMPOSITION_INVALID");
  });
});

describe("validateMockupTextLineInput", () => {
  it("validates the prepare input before font/path hashes exist and preserves every selected value", () => {
    expect(validateMockupTextLineInput(line)).toEqual(line);
  });

  it("rejects incomplete or oversized placements before preparation can upload an artifact", () => {
    for (const change of [
      { placement: { ...placement, widthRatio: 0.91 } },
      { placement: { ...placement, widthRatio: 0.009 } },
      { placement: { ...placement, heightRatio: 0.91 } },
      { faceColor: undefined },
      { unsupported: "value" },
    ]) {
      expect(() => validateMockupTextLineInput({ ...line, ...change })).toThrow(
        "MOCKUP_TEXT_COMPOSITION_INVALID",
      );
    }
  });

  it("rejects unsupported text rotation explicitly before preparation", () => {
    expect(() =>
      validateMockupTextLineInput({
        ...line,
        placement: { ...placement, rotationDegrees: 1 },
      }),
    ).toThrow("MOCKUP_TEXT_COMPOSITION_ROTATION_UNSUPPORTED");
  });
});

it.each(["Anton", "Bebas Neue", "Lobster", "Pacifico", "Alfa Slab One"])(
  "accepts bundled display font %s in the public text contract",
  (fontFamily) => {
    expect(
      validateMockupTextLineInput({ ...line, fontFamily, fontWeight: 400 })
        .fontFamily,
    ).toBe(fontFamily);
  },
);

it("accepts vertical lettering only with finite, bounded line spacing", () => {
  const input = { ...line, text: "MUSE", stackSpacing: 1.2 };
  expect(validateMockupTextLineInput(input)).toEqual(input);
  for (const stackSpacing of [-1, 0.79, 2.51, Infinity, "1.2", null])
    expect(() =>
      validateMockupTextLineInput({ ...input, stackSpacing }),
    ).toThrow("MOCKUP_TEXT_COMPOSITION_INVALID");
});
