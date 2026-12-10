import { describe, expect, it } from "vitest";
import { billingPeriod, deriveBalance, checkQuota, recordUsage, type UsageLedgerDeps } from "./usage-ledger";
import { applyLedgerEvent } from "./quota-gate";

describe("billingPeriod", () => {
  it("uses UTC year-month, zero padded", () => {
    expect(billingPeriod(new Date("2026-01-02T23:59:00Z"))).toBe("2026-01");
    expect(billingPeriod(new Date("2026-12-31T00:00:01Z"))).toBe("2026-12");
  });
});

describe("deriveBalance", () => {
  it("folds reserve/settle/release events", () => {
    expect(deriveBalance([
      { kind: "RESERVE", quantity: 2 },
      { kind: "SETTLE", quantity: 2 },
      { kind: "RESERVE", quantity: 1 },
      { kind: "RELEASE", quantity: 1 },
    ])).toEqual({ used: 2, reserved: 0 });
  });

  it("fails closed on an inconsistent stored ledger", () => {
    expect(() => deriveBalance([{ kind: "RELEASE", quantity: 1 }])).toThrow(
      "BILLING_LEDGER_INCONSISTENT",
    );
  });
});

function fakeDeps(overrides: Partial<UsageLedgerDeps> = {}): UsageLedgerDeps {
  return {
    readQuota: async () => 50,
    readEvents: async () => [],
    appendEvent: async () => true,
    ...overrides,
  };
}

describe("checkQuota", () => {
  it("combines server quota and derived balance into an enforcement decision", async () => {
    const d = await checkQuota(
      fakeDeps({
        readQuota: async () => 50,
        readEvents: async () => [
          { kind: "RESERVE", quantity: 49 },
          { kind: "SETTLE", quantity: 1 },
        ],
      }),
      { organizationId: 7, metric: "ai_image_credits_per_month", requested: 2, mode: "enforce" },
    );
    // SETTLE converts one reservation to usage: used=1, reserved=48;
    // requested 2 -> projected 1+48+2 = 51 > 50
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("QUOTA_EXCEEDED");
    expect(d.used).toBe(1);
    expect(d.reserved).toBe(48);
  });

  it("allows when a slot is free", async () => {
    const d = await checkQuota(
      fakeDeps(),
      { organizationId: 7, metric: "ai_image_credits_per_month", requested: 1, mode: "enforce" },
    );
    expect(d.allowed).toBe(true);
  });
});

describe("recordUsage", () => {
  it("passes normalized fields through to appendEvent", async () => {
    let seen: Record<string, unknown> | null = null;
    const deps = fakeDeps({
      appendEvent: async (event) => {
        seen = { ...event };
        return true;
      },
    });
    const ok = await recordUsage(deps, {
      organizationId: 7,
      metric: "ai_image_credits_per_month",
      kind: "RESERVE",
      quantity: 1,
      idempotencyKey: "mockup:job:42:reserve",
      sourceObjectId: "42",
      at: new Date("2026-11-05T10:00:00Z"),
    });
    expect(ok).toBe(true);
    expect(seen).toMatchObject({
      organizationId: 7,
      kind: "RESERVE",
      period: "2026-11",
      sourceObjectId: "42",
    });
  });

  it("rejects malformed idempotency keys", async () => {
    await expect(
      recordUsage(fakeDeps(), {
        organizationId: 7,
        metric: "seats",
        kind: "RESERVE",
        quantity: 1,
        idempotencyKey: "bad key!",
      }),
    ).rejects.toThrow("BILLING_IDEMPOTENCY_KEY_INVALID");
  });
});

describe("applyLedgerEvent re-export sanity", () => {
  it("settle converts a reservation to settled usage", () => {
    expect(applyLedgerEvent({ used: 0, reserved: 3 }, { kind: "SETTLE", quantity: 3 })).toEqual({ used: 3, reserved: 0 });
  });
});
