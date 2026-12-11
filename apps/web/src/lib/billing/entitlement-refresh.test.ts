import { describe, expect, it } from "vitest";

import {
  ENTITLEMENT_REFRESH_MAX_ATTEMPTS,
  hasEntitlementRefreshMarker,
  shouldRetryEntitlementRead,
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
