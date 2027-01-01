import { describe, it, expect } from "vitest";
import {
  cabinetQuantities,
  cabinetSpec,
  validCabinet,
  DEFAULT_CABINET,
} from "./mockup-cabinet";

describe("Cabinet generation", () => {
  it("only freezes the replacement face even after switching from a mounted cabinet", () => {
    const panel = {
      ...DEFAULT_CABINET,
      mode: "face-replacement" as const,
      faceColor: "#F2C234",
    };
    const changed = {
      ...panel,
      mount: "backer" as const,
      mountX: 3,
      boardDepth: 3,
      trim: 2,
      depth: 18,
      bodyColor: "#abcdef",
      trimColor: "#ff1234",
    };
    expect(validCabinet(panel)).toBe(true);
    expect(cabinetQuantities(changed)).toEqual({
      openingWidth: 72,
      openingHeight: 24,
      faceSqFt: 12,
      openingSqFt: 12,
      projection: 0,
      boardSqFt: 0,
      railFt: 0,
    });
    const spec = cabinetSpec(changed);
    expect(spec).toEqual(cabinetSpec(panel));
    expect(spec).toMatchObject({
      cabinet: {
        mode: "face-replacement",
        faceColor: panel.faceColor,
        trim: 0,
        mount: "flush",
      },
      signType: "Cabinet/Lightbox Sign",
      lighting: "Front-lit",
      led: { enabled: true },
      face: { enabled: true, color: { source: "ARTWORK" } },
      return: { enabled: false },
      trim: { enabled: false },
      backer: { enabled: false },
    });
    expect(cabinetSpec({ ...panel, light: "off" }).lighting).toBe(
      "Non-illuminated",
    );
  });
  it("accepts optional diffuser color without widening the frozen field contract", () => {
    expect(validCabinet({ ...DEFAULT_CABINET, faceColor: "#abcdef" })).toBe(
      true,
    );
    for (const patch of [
      { mode: "invalid" },
      { mode: null },
      { faceColor: null },
      { faceColor: "#fff" },
    ]) {
      expect(validCabinet({ ...DEFAULT_CABINET, ...patch })).toBe(false);
    }
  });
  it("freezes body and retainer independently, without stale channel-letter settings", () => {
    const spec = cabinetSpec({ ...DEFAULT_CABINET, mount: "backer" });
    expect(spec).toMatchObject({
      signType: "Cabinet/Lightbox Sign",
      lighting: "Front-lit",
      material: "Acrylic",
      mounting: "Backer Mount",
      backer: { enabled: true, color: { srgb: DEFAULT_CABINET.mountColor } },
      led: { enabled: true },
      return: { color: { srgb: DEFAULT_CABINET.bodyColor } },
      trim: { color: { srgb: DEFAULT_CABINET.trimColor } },
    });
    expect(
      cabinetSpec({ ...DEFAULT_CABINET, light: "off", trim: 0 }),
    ).toMatchObject({
      lighting: "Non-illuminated",
      led: { enabled: false },
      trim: { enabled: false },
    });
  });
  it("rejects malformed or hidden generation fields and preserves the selected mount only", () => {
    expect(validCabinet({ ...DEFAULT_CABINET, instructions: "invalid" })).toBe(
      false,
    );
    expect(validCabinet({ ...DEFAULT_CABINET, railWidth: null })).toBe(false);
    expect(validCabinet({ ...DEFAULT_CABINET, artX: 51 })).toBe(false);
    expect(
      cabinetSpec({ ...DEFAULT_CABINET, railWidth: 22, boardHeight: 32 }),
    ).toEqual(cabinetSpec(DEFAULT_CABINET));
    expect(
      cabinetSpec({ ...DEFAULT_CABINET, mount: "raceway", railWidth: 60 })
        .cabinet?.railWidth,
    ).toBe(60);
  });
});
