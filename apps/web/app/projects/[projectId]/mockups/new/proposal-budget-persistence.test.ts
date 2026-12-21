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
            estimate: result.estimate,
            savedAt: "2026-11-24T00:00:00.000Z",
          },
        });
      return book();
    });
    const loaded = await loadPersistedBudget(details, fetcher as typeof fetch);
    expect(loaded?.result.estimate.totalCents).toBe(result.estimate.totalCents);
    expect(loaded?.savedAt).toBe("2026-11-24T00:00:00.000Z");
    // A visual-only budget can be restored, never promoted to measured pricing.
    expect(await loadPersistedBudget(details, fetcher as typeof fetch, "PREVIEW"))
      .toMatchObject({ persisted: true, result: { trace: { inputs: { accuracy: "VISUAL_ONLY" } } } });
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

it("refuses an unconfirmed save even when HTTP returned 200", async () => {
  const result = await resultFor(details);
  await expect(
    savePersistedBudget(details, result, async () =>
      Response.json({ ok: false }),
    ),
  ).rejects.toThrow(/could not be saved/);
});

it("can preview an unpriced refined version without writing or using another job's budget", async () => {
  const fetcher = vi.fn(async (url: RequestInfo | URL) =>
    String(url).includes("budget-estimate")
      ? Response.json({ saved: null })
      : book(),
  );
  const preview = await loadPersistedBudget(
    { ...details, accuracy: "FIELD_CALIBRATED" },
    fetcher,
    "PREVIEW",
  );
  expect(preview?.result.estimate.totalCents).toBeGreaterThan(0);
  expect(preview?.persisted).toBe(false);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    "/api/projects/42/budget-estimate?signId=sign-6&photoId=photo-3&generationId=job-71",
    "/api/pricing-settings",
  ]);
});

it("does not look up a price book on a denied project or price an unmeasured card", async () => {
  const denied = vi.fn(async () => Response.json({}, { status: 403 }));
  expect(
    await loadPersistedBudget(
      { ...details, accuracy: "FIELD_CALIBRATED" },
      denied,
      "PREVIEW",
    ),
  ).toBeNull();
  expect(denied).toHaveBeenCalledTimes(1);
  const fetcher = vi.fn(async () => Response.json({ saved: null }));
  expect(await loadPersistedBudget(details, fetcher, "PREVIEW")).toBeNull();
  expect(fetcher.mock.calls.length).toBeLessThanOrEqual(1);
});

it("keeps only the exact saved breakdown eligible for publishing", async () => {
  const card = { ...details, accuracy: "FIELD_CALIBRATED" };
  const result = await resultFor(card);
  const saved = {
    inputHash: await budgetInputHash(result),
    pricingBookVersion: 2,
    estimate: result.estimate,
    savedAt: "2026-12-14T00:00:00Z",
  };
  const preview = (row: typeof saved) =>
    loadPersistedBudget(
      card,
      async (url) =>
        String(url).includes("budget-estimate")
          ? Response.json({ saved: row })
          : book(),
      "PREVIEW",
    );
  expect(await preview(saved)).toMatchObject({
    persisted: true,
    savedAt: saved.savedAt,
  });
  for (const stale of [
    { ...saved, pricingBookVersion: 1 },
    { ...saved, inputHash: "f".repeat(64) },
    {
      ...saved,
      estimate: {
        ...saved.estimate,
        totalCents: saved.estimate.totalCents + 100,
      },
    },
  ]) {
    const loaded = await preview(stale);
    expect(loaded).toMatchObject({ persisted: false, savedAt: null });
    expect(loaded?.result.estimate.totalCents).toBe(result.estimate.totalCents);
  }
});
