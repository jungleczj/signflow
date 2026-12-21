import { expect, it } from "vitest";
import { localSignCodeTypeForMockup } from "./local-sign-codes-sign-type";

it("uses the saved composition type when the current preview has not succeeded", () => {
  expect(
    localSignCodeTypeForMockup(
      { spec: { signType: "Channel Letters" } } as Parameters<
        typeof localSignCodeTypeForMockup
      >[0],
      null,
    ),
  ).toBe("Channel Letters");
});

it("uses the user's current photo-scoped sign type over an older saved composition", () => {
  expect(
    localSignCodeTypeForMockup(
      { spec: { signType: "Channel Letters" } } as Parameters<
        typeof localSignCodeTypeForMockup
      >[0],
      null,
      "Monument Sign (Beta)",
    ),
  ).toBe("Monument Sign (Beta)");
});

it("uses a consistent element type and refuses conflicting or unknown types", () => {
  const details = (types: (string | undefined)[]) =>
    ({
      signName: "Sign 3",
      signType: "Sign type not specified",
      widthInches: null,
      heightInches: null,
      accuracy: "VISUAL_ONLY",
      elements: types.map((signType, index) => ({
        id: String(index),
        label: `Element ${index}`,
        widthInches: null,
        heightInches: null,
        signType,
      })),
    }) satisfies NonNullable<Parameters<typeof localSignCodeTypeForMockup>[1]>;
  expect(localSignCodeTypeForMockup(null, details(["Channel Letters"]))).toBe(
    "Channel Letters",
  );
  expect(
    localSignCodeTypeForMockup(
      null,
      details(["Channel Letters", "Channel Letters"]),
    ),
  ).toBe("Channel Letters");
  expect(
    localSignCodeTypeForMockup(null, details(["Channel Letters", "Pylon"])),
  ).toBeNull();
  expect(localSignCodeTypeForMockup(null, details([undefined]))).toBeNull();
});
