import { describe, expect, it } from "vitest";
import { decideQuotaAccess, applyLedgerEvent } from "./quota-gate";
import { UNLIMITED } from "./plan-entitlements";

const metric = "ai_image_credits_per_month";

describe("decideQuotaAccess", () => {
  it("shadow mode records wouldBlock but never blocks — no subscription", () => {
    const d = decideQuotaAccess({
      metric, mode: "shadow", quota: null, used: 0, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(true);
    expect(d.wouldBlock).toBe(true);
    expect(d.reason).toBe("NO_ENTITLEMENT");
  });

  it("enforce mode denies action with no verified entitlement", () => {
    const d = decideQuotaAccess({
      metric, mode: "enforce", quota: null, used: 0, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("NO_ENTITLEMENT");
  });

  it("enforce_subscribers allows users without a subscription (no lockout)", () => {
    const d = decideQuotaAccess({
      metric, mode: "enforce_subscribers", quota: null, used: 0, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(true);
    expect(d.wouldBlock).toBe(true);
    expect(d.reason).toBe("NO_ENTITLEMENT");
  });

  it("enforce_subscribers blocks subscribers who exceed quota", () => {
    const d = decideQuotaAccess({
      metric, mode: "enforce_subscribers", quota: 50, used: 50, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(false);
    expect(d.wouldBlock).toBe(true);
    expect(d.reason).toBe("QUOTA_EXCEEDED");
  });

  it("enforce_subscribers allows subscribers within quota", () => {
    const d = decideQuotaAccess({
      metric, mode: "enforce_subscribers", quota: 50, used: 10, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(true);
    expect(d.reason).toBe("ALLOWED");
  });

  it("quota exactly exhausted is allowed; one more is blocked in enforce", () => {
    const ok = decideQuotaAccess({
      metric, mode: "enforce", quota: 50, used: 49, reserved: 0, requested: 1,
    });
    expect(ok.allowed).toBe(true);
    expect(ok.reason).toBe("ALLOWED");
    expect(ok.remaining).toBe(1);

    const over = decideQuotaAccess({
      metric, mode: "enforce", quota: 50, used: 50, reserved: 0, requested: 1,
    });
    expect(over.allowed).toBe(false);
    expect(over.wouldBlock).toBe(true);
    expect(over.reason).toBe("QUOTA_EXCEEDED");
    expect(over.remaining).toBe(0);
  });

  it("reservations count against quota", () => {
    const d = decideQuotaAccess({
      metric, mode: "enforce", quota: 50, used: 45, reserved: 4, requested: 2,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("QUOTA_EXCEEDED");
  });

  it("shadow mode allows over-quota but flags it for telemetry", () => {
    const d = decideQuotaAccess({
      metric, mode: "shadow", quota: 50, used: 60, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(true);
    expect(d.wouldBlock).toBe(true);
    expect(d.reason).toBe("QUOTA_EXCEEDED");
  });

  it("UNLIMITED sentinel never blocks in any mode", () => {
    const d = decideQuotaAccess({
      metric: "seats", mode: "enforce", quota: UNLIMITED, used: 9999, reserved: 0, requested: 1,
    });
    expect(d.allowed).toBe(true);
    expect(d.wouldBlock).toBe(false);
    expect(d.reason).toBe("UNLIMITED");
    expect(d.remaining).toBe(UNLIMITED);
  });

  it("invalid requests fail closed", () => {
    for (const requested of [0, -1, 1.5, Number.NaN]) {
      const d = decideQuotaAccess({
        metric, mode: "shadow", quota: 50, used: 0, reserved: 0, requested,
      });
      expect(d.allowed).toBe(false);
      expect(d.reason).toBe("INVALID_REQUEST");
    }
    expect(
      decideQuotaAccess({
        metric, mode: "shadow", quota: 50, used: -1, reserved: 0, requested: 1,
      }).reason,
    ).toBe("INVALID_REQUEST");
  });
});

describe("applyLedgerEvent", () => {
  it("reserve, settle, release transitions", () => {
    expect(applyLedgerEvent({ used: 0, reserved: 0 }, { kind: "RESERVE", quantity: 2 })).toEqual({ used: 0, reserved: 2 });
    expect(applyLedgerEvent({ used: 0, reserved: 2 }, { kind: "SETTLE", quantity: 2 })).toEqual({ used: 2, reserved: 0 });
    expect(applyLedgerEvent({ used: 2, reserved: 0 }, { kind: "RESERVE", quantity: 1 })).toEqual({ used: 2, reserved: 1 });
    expect(applyLedgerEvent({ used: 2, reserved: 1 }, { kind: "RELEASE", quantity: 1 })).toEqual({ used: 2, reserved: 0 });
  });

  it("rejects releasing/settling more than reserved and non-positive quantity", () => {
    expect(applyLedgerEvent({ used: 0, reserved: 1 }, { kind: "RELEASE", quantity: 2 })).toBeNull();
    expect(applyLedgerEvent({ used: 0, reserved: 1 }, { kind: "SETTLE", quantity: 3 })).toBeNull();
    expect(applyLedgerEvent({ used: 0, reserved: 0 }, { kind: "RESERVE", quantity: 0 })).toBeNull();
  });

  it("is pure (inputs unchanged)", () => {
    const balance = { used: 3, reserved: 2 };
    applyLedgerEvent(balance, { kind: "RESERVE", quantity: 1 });
    expect(balance).toEqual({ used: 3, reserved: 2 });
  });
});
