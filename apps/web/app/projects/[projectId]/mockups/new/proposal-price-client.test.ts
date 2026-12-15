import { describe, expect, it, vi } from "vitest";

import { PRICING_DEFAULT_VALUES } from "../../../../settings/pricing-settings";
import { calculateSavedProposalBudget } from "./proposal-price-client";

const details = {
  signType: "Channel Letters",
  widthInches: 48,
  elements: [
    {
      id: "text:1",
      label: "Line 1",
      letterCount: 4,
      widthInches: 48,
      heightInches: 12,
    },
  ],
  illumination: "Front-lit LED",
  mounting: "Flush Mount",
  accuracy: "VISUAL_ONLY",
} as const;

describe("saved proposal budget", () => {
  it("loads a saved organization book on click and calculates a budget", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ values: PRICING_DEFAULT_VALUES, version: 2 }),
    );
    const result = await calculateSavedProposalBudget(
      details,
      fetcher as typeof fetch,
    );
    expect(result.estimateClass).toBe("BUDGETARY");
    expect(result.trace.pricingBookVersion).toBe(2);
    expect(result.estimate.totalCents).toBeGreaterThan(0);
    expect(fetcher).toHaveBeenCalledWith("/api/pricing-settings", {
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("refuses an unsaved demonstration price book", async () => {
    await expect(
      calculateSavedProposalBudget(
        details,
        vi.fn(async () =>
          Response.json({ values: null, version: 0 }),
        ) as typeof fetch,
      ),
    ).rejects.toThrow("Save an organization price book");
  });

  it("prices mixed artwork and text, counting the artwork as one fabrication unit", async () => {
    const result = await calculateSavedProposalBudget(
      {
        ...details,
        elements: [
          ...details.elements,
          {
            id: "artwork:1",
            label: "Artwork",
            widthInches: 24,
            heightInches: 10,
          },
        ],
      },
      vi.fn(async () =>
        Response.json({ values: PRICING_DEFAULT_VALUES, version: 2 }),
      ) as typeof fetch,
    );
    expect(result.trace.inputs.items).toEqual([
      { letterCount: 4, heightInches: 12, kind: "TEXT" },
      { letterCount: 1, heightInches: 10, kind: "ARTWORK" },
    ]);
    expect(result.trace.assumptions).toContain(
      "Each artwork is priced as one fabrication unit.",
    );
  });

  it("prices one Channel Shape artwork and uses configured width for a raceway", async () => {
    const result = await calculateSavedProposalBudget(
      {
        ...details,
        signType: "Channel Shape (Beta)",
        elements: [
          { id: "artwork:1", label: "Artwork", widthInches: 36, heightInches: 20 },
        ],
        mounting: "Raceway Mount",
      },
      vi.fn(async () =>
        Response.json({ values: PRICING_DEFAULT_VALUES, version: 2 }),
      ) as typeof fetch,
    );
    expect(result.estimate.totalCents).toBeGreaterThan(0);
    expect(result.trace.inputs.racewayLengthInches).toBe(48);
  });

  it("refuses unknown dimensions before loading prices", async () => {
    const fetcher = vi.fn();
    await expect(
      calculateSavedProposalBudget(
        {
          ...details,
          elements: [{ ...details.elements[0], heightInches: null }],
        },
        fetcher as typeof fetch,
      ),
    ).rejects.toThrow("Complete the sign dimensions");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

it.each([
  { signType: "Dimensional Letters" },
  { mounting: "Raceway Mount" },
  { illumination: "Non-illuminated" },
])(
  "does not apply the first card's price rules to a different construction %j",
  async (spec) => {
    const fetcher = vi.fn();
    await expect(
      calculateSavedProposalBudget(
        {
          ...details,
          elements: [
            ...details.elements,
            { ...details.elements[0], id: "text:2", ...spec },
          ],
        },
        fetcher,
      ),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  },
);
