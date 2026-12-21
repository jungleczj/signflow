import { describe, expect, it, vi } from "vitest";

import {
  getBudgetEstimate,
  parseSavedEstimate,
  putBudgetEstimate,
  validAmounts,
  validProjectId,
  validScope,
  type BudgetEstimateDependencies,
} from "./proposal-budget-estimate-http";

const amounts = {
  totalCents: 100000,
  materialsCents: 40000,
  laborCents: 20000,
  installationCents: 15000,
  addOnsCents: 5000,
  subtotalCents: 80000,
};

const deps = (overrides: Partial<BudgetEstimateDependencies> = {}): BudgetEstimateDependencies => ({
  verifiedActorUserId: vi.fn(async () => "actor-1"),
  readEstimate: vi.fn(async () => null),
  saveEstimate: vi.fn(async () => ({ saved: true })),
  ...overrides,
});

describe("budget estimate http validation", () => {
  it("accepts only positive integer project ids", () => {
    expect(validProjectId("42")).toBe(42);
    expect(validProjectId("0")).toBeNull();
    expect(validProjectId("abc")).toBeNull();
  });

  it("requires all three scope segments", () => {
    expect(validScope({ signId: "s", photoId: "p", generationId: "g" })).toEqual({
      signId: "s",
      photoId: "p",
      generationId: "g",
    });
    expect(validScope({ signId: "s", photoId: "p", generationId: "" })).toBeNull();
  });

  it("rejects inconsistent or oversized cents", () => {
    expect(validAmounts(amounts)).toBe(true);
    expect(validAmounts({ ...amounts, subtotalCents: 79999 })).toBe(false);
    expect(validAmounts({ ...amounts, totalCents: -1 })).toBe(false);
    expect(validAmounts({ ...amounts, totalCents: "100000.5" })).toBe(false);
  });

  it("parses a saved record and rejects a malformed hash", () => {
    const saved = {
      inputHash: "a".repeat(64),
      pricingBookVersion: 2,
      estimate: amounts,
      savedAt: "2026-11-24T00:00:00.000Z",
    };
    expect(parseSavedEstimate(saved)).toMatchObject({
      inputHash: "a".repeat(64),
      pricingBookVersion: 2,
    });
    expect(parseSavedEstimate({ ...saved, inputHash: "xyz" })).toBeNull();
  });
});

describe("budget estimate routes", () => {
  const url =
    "http://localhost/api/projects/42/budget-estimate?signId=s&photoId=p&generationId=g";

  it("returns saved:null when nothing is stored", async () => {
    const response = await getBudgetEstimate(new Request(url), 42, deps());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ saved: null });
  });

  it.each([
    ["AUTHENTICATION_REQUIRED", 401],
    ["ACTIVE_MEMBERSHIP_REQUIRED", 403],
    ["PROPOSAL_ESTIMATE_ACCESS_DENIED", 403],
  ] as const)("reports %s without a retryable response", async (message, status) => {
    const response = await getBudgetEstimate(new Request(url), 42, deps({
      readEstimate: vi.fn().mockRejectedValue({ code: "42501", message }),
    }));
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ code: "BUDGET_ESTIMATE_ACCESS_DENIED" });
  });

  it("does not present a malformed saved row as an unpriced design", async () => {
    const response = await getBudgetEstimate(new Request(url), 42, deps({
      readEstimate: vi.fn(async () => ({ estimate: amounts })),
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "BUDGET_ESTIMATE_UNAVAILABLE" });
  });

  it("rejects a malformed scope before touching dependencies", async () => {
    const dependency = deps();
    const response = await getBudgetEstimate(
      new Request("http://localhost/api/projects/42/budget-estimate?signId=s"),
      42,
      dependency,
    );
    expect(response.status).toBe(400);
    expect(dependency.readEstimate).not.toHaveBeenCalled();
  });

  it("requires authentication on save", async () => {
    const response = await putBudgetEstimate(
      new Request(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          signId: "s",
          photoId: "p",
          generationId: "g",
          pricingBookVersion: 2,
          inputHash: "a".repeat(64),
          estimate: amounts,
          idempotencyKey: "key-1",
        }),
      }),
      42,
      deps({ verifiedActorUserId: vi.fn(async () => null) }),
    );
    expect(response.status).toBe(401);
  });

  it("saves a valid estimate with the verified actor, not a client actor", async () => {
    const dependency = deps();
    const response = await putBudgetEstimate(
      new Request(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          signId: "s",
          photoId: "p",
          generationId: "g",
          pricingBookVersion: 2,
          inputHash: "a".repeat(64),
          estimate: amounts,
          idempotencyKey: "key-1",
          actorUserId: "spoofed",
        }),
      }),
      42,
      dependency,
    );
    expect(response.status).toBe(200);
    expect(dependency.saveEstimate).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 42,
        actorUserId: "actor-1",
        pricingBookVersion: 2,
        inputHash: "a".repeat(64),
      }),
    );
  });
});
