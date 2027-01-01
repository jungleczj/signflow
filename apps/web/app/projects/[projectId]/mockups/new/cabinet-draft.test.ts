import { describe, expect, it } from "vitest";

import {
  cabinetError,
  cabinetQuantities,
  DEFAULT_CABINET,
  type CabinetDraft,
} from "./cabinet-draft";

describe("standard cabinet preview", () => {
  it("separates the full panel from the visible opening under four trim edges", () => {
    expect(cabinetError(DEFAULT_CABINET)).toBeNull();
    expect(cabinetQuantities(DEFAULT_CABINET)).toEqual({
      openingWidth: 70,
      openingHeight: 22,
      faceSqFt: 12,
      openingSqFt: (70 * 22) / 144,
      railFt: 0,
      boardSqFt: 0,
      projection: 6,
    });
    expect(cabinetQuantities({ ...DEFAULT_CABINET, trim: 0 })).toMatchObject({
      openingSqFt: 12,
      faceSqFt: 12,
    });
  });

  it("allows the full artwork adjustment range without resizing the cabinet", () => {
    for (const art of [
      { artScale: 10, artX: -50, artY: 50 },
      { artScale: 200, artX: 50, artY: -50 },
    ]) {
      expect(
        cabinetQuantities({
          ...DEFAULT_CABINET,
          ...art,
          light: "off",
          material: "Polycarbonate",
        }),
      ).toEqual(cabinetQuantities(DEFAULT_CABINET));
    }
  });

  it("uses the selected support dimensions only, including its own depth", () => {
    const draft: CabinetDraft = {
      ...DEFAULT_CABINET,
      mount: "raceway",
      railWidth: 60,
      railDepth: 3.25,
      boardWidth: 0,
    };
    expect(cabinetQuantities(draft)).toMatchObject({
      railFt: 5,
      boardSqFt: 0,
      projection: 9.25,
    });
    expect(
      cabinetQuantities({
        ...draft,
        mount: "backer",
        boardWidth: 84,
        boardHeight: 36,
        boardDepth: 0.5,
        railHeight: Number.NaN,
      }),
    ).toMatchObject({ railFt: 0, boardSqFt: 21, projection: 6.5 });
    expect(
      cabinetQuantities({ ...draft, mount: "flush", railDepth: -1 }),
    ).toEqual(cabinetQuantities(DEFAULT_CABINET));
  });

  it.each([
    { width: 0 },
    { height: -1 },
    { width: Number.MAX_VALUE },
    { depth: Number.NaN },
    { trim: -1 },
    { trim: 12 },
    { width: 1.5, trim: 0.75 },
    { artScale: 9 },
    { artScale: 201 },
    { artX: -51 },
    { artY: 51 },
    { artX: Number.POSITIVE_INFINITY },
    { bodyColor: "#fff" },
    { trimColor: "#zz1234" },
    { mount: "backer", mountColor: "none" },
    { mount: "backer", boardWidth: 0 },
    { mount: "backer", boardHeight: -1 },
    { mount: "backer", boardDepth: Number.NaN },
    { mount: "backer", mountX: 78 },
    { mount: "raceway", mountY: -15 },
    { mount: "raceway", mountX: Number.NaN },
    { mount: "raceway", railWidth: 0 },
    { mount: "raceway", railHeight: Number.NaN },
    { mount: "raceway", railDepth: -1 },
    { light: "Halo" },
    { material: "Other" },
    { mount: "missing" },
  ])("rejects invalid active fields %o before calculating", (change) => {
    const draft = { ...DEFAULT_CABINET, ...change } as CabinetDraft;
    expect(cabinetError(draft)).toBeTruthy();
    expect(() => cabinetQuantities(draft)).toThrow();
  });
});
