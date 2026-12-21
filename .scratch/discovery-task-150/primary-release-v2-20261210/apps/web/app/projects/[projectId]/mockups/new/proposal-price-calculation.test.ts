import { describe, expect, it } from "vitest";

import { PRICING_DEFAULT_VALUES } from "../../../../settings/pricing-settings";
import { calculateChannelLetterBudget } from "./proposal-price-calculation";

const input = {
  values: PRICING_DEFAULT_VALUES,
  bookVersion: 3,
  items: [{ letterCount: 2, heightInches: 12 }],
  illumination: "Front-lit LED",
  mounting: "Flush Mount",
  accuracy: "VISUAL_ONLY",
};

describe("channel letter budget calculation", () => {
  it("calculates cents deterministically from a saved book and records the policy trace", () => {
    const result = calculateChannelLetterBudget(input);
    expect(result).toMatchObject({
      estimateClass: "BUDGETARY",
      estimate: {
        materialsCents: 148150,
        laborCents: 6500,
        installationCents: 42750,
        addOnsCents: 50000,
        subtotalCents: 247400,
        totalCents: 247400,
      },
      trace: { pricingBookVersion: 3, minimumAdjustmentCents: 0 },
    });
    expect(result?.trace.exclusions).toContain("Tax");
  });

  it("refuses missing price book, letter count, dimensions, and raceway length", () => {
    expect(
      calculateChannelLetterBudget({ ...input, bookVersion: 0 }),
    ).toBeNull();
    expect(calculateChannelLetterBudget({ ...input, items: [] })).toBeNull();
    expect(
      calculateChannelLetterBudget({
        ...input,
        items: [{ letterCount: 0, heightInches: 12 }],
      }),
    ).toBeNull();
    expect(
      calculateChannelLetterBudget({
        ...input,
        items: [{ letterCount: 2, heightInches: Number.NaN }],
      }),
    ).toBeNull();
    expect(
      calculateChannelLetterBudget({
        ...input,
        items: [{ letterCount: 2, heightInches: 999 }],
      }),
    ).toBeNull();
    expect(
      calculateChannelLetterBudget({ ...input, mounting: "Raceway" }),
    ).toBeNull();
    expect(
      calculateChannelLetterBudget({
        ...input,
        values: { ...input.values, baseRate: "abc" },
      }),
    ).toBeNull();
  });

  it("uses measured raceway length and applies the minimum job charge", () => {
    const result = calculateChannelLetterBudget({
      ...input,
      illumination: null,
      mounting: "Raceway",
      racewayLengthInches: 24,
      values: { ...input.values, minimumCharge: "3000" },
    });
    expect(result?.estimate.addOnsCents).toBe(12000);
    expect(result?.estimate.totalCents).toBe(300000);
    expect(result?.trace.minimumAdjustmentCents).toBe(
      300000 - result!.estimate.subtotalCents,
    );
  });
});
