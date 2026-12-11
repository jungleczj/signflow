import { describe, expect, it } from "vitest";

import {
  ENTITLEMENT_REFRESH_EVENT,
  ENTITLEMENT_REFRESH_MAX_ATTEMPTS,
  broadcastEntitlementsRefresh,
  hasEntitlementRefreshMarker,
  shouldRetryEntitlementRead,
  withEntitlementRefreshMarker,
} from "./entitlement-refresh";

describe("hasEntitlementRefreshMarker", () => {
  it("detects the one-shot checkout return marker", () => {
    expect(hasEntitlementRefreshMarker("?billing_refresh=1")).toBe(true);
    expect(hasEntitlementRefreshMarker("?next=%2Fdashboard&billing_refresh=1")).toBe(true);
  });

  it("ignores other or absent markers", () => {
    expect(hasEntitlementRefreshMarker("")).toBe(false);
    expect(hasEntitlementRefreshMarker("?billing_refresh=0")).toBe(false);
    expect(hasEntitlementRefreshMarker("?next=%2Fdashboard")).toBe(false);
  });
});

describe("shouldRetryEntitlementRead", () => {
  it("stops as soon as the entitlement is active", () => {
    expect(shouldRetryEntitlementRead(true, 0)).toBe(false);
    expect(shouldRetryEntitlementRead(true, 3)).toBe(false);
  });

  it("retries a lagging webhook up to the bounded limit", () => {
    expect(shouldRetryEntitlementRead(false, 0)).toBe(true);
    expect(shouldRetryEntitlementRead(false, ENTITLEMENT_REFRESH_MAX_ATTEMPTS - 1)).toBe(true);
    expect(shouldRetryEntitlementRead(false, ENTITLEMENT_REFRESH_MAX_ATTEMPTS)).toBe(false);
  });
});

describe("broadcastEntitlementsRefresh", () => {
  it("dispatches the refresh event with the expected subscription outcome", () => {
    const original = globalThis.window;
    const dispatched: CustomEvent[] = [];
    // Minimal window stub: the helper only needs dispatchEvent + location.
    (globalThis as { window: unknown }).window = {
      dispatchEvent: (event: Event) => {
        dispatched.push(event as CustomEvent);
        return true;
      },
      location: { origin: "https://signflow.cn" },
    };

    try {
      broadcastEntitlementsRefresh(true);
      broadcastEntitlementsRefresh();
      expect(dispatched).toHaveLength(2);
      expect(dispatched[0]!.type).toBe(ENTITLEMENT_REFRESH_EVENT);
      expect(dispatched[0]!.detail.expectedSubscribed).toBe(true);
      expect(dispatched[1]!.detail.expectedSubscribed).toBeUndefined();
    } finally {
      (globalThis as { window: unknown }).window = original;
    }
  });
});

describe("withEntitlementRefreshMarker", () => {
  it("appends the marker while preserving path, query and hash", () => {
    const original = globalThis.window;
    (globalThis as { window: unknown }).window = {
      location: { origin: "https://signflow.cn" },
    };
    try {
      expect(withEntitlementRefreshMarker("/dashboard?tab=main#top")).toBe(
        "/dashboard?tab=main&billing_refresh=1#top",
      );
    } finally {
      (globalThis as { window: unknown }).window = original;
    }
  });
});
