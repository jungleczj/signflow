import { describe, expect, it, vi } from "vitest";

import { PRICING_DEFAULT_VALUES } from "../../../../settings/pricing-settings";
import {
  budgetInputHash,
  loadPersistedBudget,
  savePersistedBudget,
  type PersistedBudgetInput,
} from "./proposal-budget-persistence";

const scope = {
  projectId: "42",
  signId: "sign-6",
  photoId: "photo-3",
  generationId: "job-71",
} as const;

const elements = [
  {
    id: "text:1",
    label: "Line 1",
    letterCount: 4,
    widthInches: 48,
    heightInches: 12,
  },
] as const;

const details: PersistedBudgetInput = {
  ...scope,
  signType: "Channel Letters",
  widthInches: 48,
  elements,
  illumination: "Front-lit LED",
  mounting: "Flush Mount",
  accuracy: "VISUAL_ONLY",
};

const book = () => Response.json({ values: PRICING_DEFAULT_VALUES, version: 2 });

async function resultFor(input: PersistedBudgetInput) {
  const { calculateSavedProposalBudget } = await import("./proposal-price-client");
  return calculateSavedProposalBudget(input, vi.fn(async () => book()) as typeof fetch);
}

describe("proposal budget persistence", () => {
  it("hashes canonical budget inputs deterministically and separates specs", async () => {
    const hash = vi.fn(async (value: string) => `hashed:${value}`);
    const first = await resultFor(details);
    const hashA = await budgetInputHash(first, hash);
    const hashB = await budgetInputHash(await resultFor(details), hash);
    expect(hashA).toBe(hashB);
    const changed = await resultFor({
      ...details,
      elements: [{ ...elements[0], letterCount: 5 }],
    });
    const hashC = await budgetInputHash(changed, hash);
    expect(hashC).not.toBe(hashA);
  });

  it("saves the scoped estimate with the input hash and idempotency key", async () => {
    const result = await resultFor(details);
    const fetcher = vi.fn(async () => Response.json({ ok: true }));
    await savePersistedBudget(details, result, fetcher as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/projects/42/budget-estimate");
    expect(init.method).toBe("PUT");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      signId: "sign-6",
      photoId: "photo-3",
      generationId: "job-71",
      pricingBookVersion: 2,
      estimate: { totalCents: result.estimate.totalCents },
    });
    expect(body.inputHash).toMatch(/^[0-9a-f]{64}$/);
    expect(body.idempotencyKey).toBeTruthy();
  });

  it("reads back a matching saved estimate", async () => {
    const result = await resultFor(details);
    const hash = await budgetInputHash(result);
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/budget-estimate?"))
        return Response.json({
          saved: {
            inputHash: hash,
            pricingBookVersion: 2,
            savedAt: "2026-11-24T00:00:00.000Z",
          },
        });
      return book();
    });
    const loaded = await loadPersistedBudget(details, fetcher as typeof fetch);
    expect(loaded?.result.estimate.totalCents).toBe(result.estimate.totalCents);
    expect(loaded?.savedAt).toBe("2026-11-24T00:00:00.000Z");
  });

  it("invalidates a saved estimate when the specification changed", async () => {
    const original = await resultFor(details);
    const staleHash = await budgetInputHash(original);
    const changed = {
      ...details,
      elements: [{ ...elements[0], letterCount: 5 }],
    };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/budget-estimate?"))
        return Response.json({
          saved: { inputHash: staleHash, pricingBookVersion: 2 },
        });
      return book();
    });
    expect(await loadPersistedBudget(changed, fetcher as typeof fetch)).toBeNull();
  });

  it("invalidates a saved estimate when the price book version changed", async () => {
    const original = await resultFor(details);
    const staleHash = await budgetInputHash(original);
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/budget-estimate?"))
        return Response.json({
          saved: { inputHash: staleHash, pricingBookVersion: 3 },
        });
      return Response.json({ values: PRICING_DEFAULT_VALUES, version: 2 });
    });
    expect(await loadPersistedBudget(details, fetcher as typeof fetch)).toBeNull();
  });

  it("returns null when no saved estimate exists", async () => {
    const fetcher = vi.fn(async () => Response.json({ saved: null }));
    expect(await loadPersistedBudget(details, fetcher as typeof fetch)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
