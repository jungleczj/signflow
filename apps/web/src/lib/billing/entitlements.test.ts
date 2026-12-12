import { describe, expect, it, vi } from "vitest";

import {
  loadEntitlementSnapshot,
  subscriptionGrantsAccess,
  type EntitlementDeps,
} from "./entitlements";

function deps(overrides: Partial<EntitlementDeps> = {}): EntitlementDeps {
  return {
    readCompletedPlan: vi.fn(async () => "starter"),
    ...overrides,
  };
}

describe("subscriptionGrantsAccess", () => {
  it("keeps access when no subscription record exists (legacy / no-lockout)", () => {
    expect(subscriptionGrantsAccess(null)).toBe(true);
  });

  it("keeps access for active and trialing subscriptions", () => {
    expect(subscriptionGrantsAccess("active")).toBe(true);
    expect(subscriptionGrantsAccess("trialing")).toBe(true);
  });

  it("revokes access for canceled, past_due and paused", () => {
    expect(subscriptionGrantsAccess("canceled")).toBe(false);
    expect(subscriptionGrantsAccess("past_due")).toBe(false);
    expect(subscriptionGrantsAccess("paused")).toBe(false);
    expect(subscriptionGrantsAccess(" Canceled ")).toBe(false);
  });
});

describe("loadEntitlementSnapshot with subscription status", () => {
  it("grants paid quotas for an active subscription", async () => {
    const snapshot = await loadEntitlementSnapshot(
      deps({ readSubscriptionStatus: vi.fn(async () => "active") }),
      25,
    );
    expect(snapshot.subscribed).toBe(true);
    expect(snapshot.planKey).toBe("starter");
    expect(snapshot.quotas?.seats).toBe(3);
  });

  it("revokes paid quotas after cancellation even though the intent stays COMPLETED", async () => {
    const snapshot = await loadEntitlementSnapshot(
      deps({ readSubscriptionStatus: vi.fn(async () => "canceled") }),
      25,
    );
    expect(snapshot.subscribed).toBe(false);
    expect(snapshot.planKey).toBeNull();
    expect(snapshot.features.size).toBe(0);
  });

  it("keeps the intent-only behaviour when no status reader is supplied", async () => {
    const snapshot = await loadEntitlementSnapshot(deps(), 25);
    expect(snapshot.subscribed).toBe(true);
    expect(snapshot.planKey).toBe("starter");
  });
});
