import { expect, it } from "vitest";

import {
  emptyFabricationDraft,
  readFabricationDraft,
  saveFabricationDraft,
  validateFabricationDraft,
} from "./proposal-fabrication-draft";

it("accepts optional blank fabrication fields and only positive finite depth / bounded material", () => {
  expect(validateFabricationDraft(emptyFabricationDraft)).toEqual({});
  expect(
    validateFabricationDraft({
      depthInches: "5.25",
      returnMaterial: "Aluminum",
    }),
  ).toEqual({});
  for (const depthInches of ["0", "-5", "Infinity", "NaN", "abc"]) {
    expect(
      validateFabricationDraft({ depthInches, returnMaterial: "" }).depthInches,
    ).toBeTruthy();
  }
  expect(
    validateFabricationDraft({
      depthInches: "",
      returnMaterial: "x".repeat(81),
    }).returnMaterial,
  ).toBeTruthy();
});

it("keeps local fabrication drafts separate across organization/sign/photo/generation keys", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const a = "signflow:proposal-fabrication:7:42:8:72:88",
    b = "signflow:proposal-fabrication:7:42:9:74:90",
    other = "signflow:proposal-fabrication:8:42:8:72:88";
  expect(
    saveFabricationDraft(storage, a, {
      depthInches: "5",
      returnMaterial: "Aluminum",
    }),
  ).toBe(true);
  expect(readFabricationDraft(storage, a)).toMatchObject({
    draft: { depthInches: "5", returnMaterial: "Aluminum" },
    saved: true,
  });
  expect(readFabricationDraft(storage, b)).toMatchObject({
    draft: emptyFabricationDraft,
    saved: false,
  });
  expect(readFabricationDraft(storage, other)).toMatchObject({
    draft: emptyFabricationDraft,
    saved: false,
  });
});

it("does not claim storage success for blocked storage, malformed records or invalid drafts", () => {
  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  expect(readFabricationDraft(blocked, "signflow:draft").available).toBe(false);
  expect(
    saveFabricationDraft(blocked, "signflow:draft", {
      depthInches: "5",
      returnMaterial: "Aluminum",
    }),
  ).toBe(false);
  expect(
    readFabricationDraft(
      { getItem: () => "not json", setItem: () => {} },
      "signflow:draft",
    ).saved,
  ).toBe(false);
  expect(
    readFabricationDraft(
      {
        getItem: () => '{"depthInches":"-1","returnMaterial":"Aluminum"}',
        setItem: () => {},
      },
      "signflow:draft",
    ).saved,
  ).toBe(false);
  expect(
    saveFabricationDraft(blocked, "auth-token", emptyFabricationDraft),
  ).toBe(false);
});
