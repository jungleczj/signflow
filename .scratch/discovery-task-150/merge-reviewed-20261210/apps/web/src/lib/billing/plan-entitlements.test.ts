import { describe, expect, it } from "vitest";
import {
  PLAN_ENTITLEMENTS,
  PLAN_FEATURES,
  quotasForPlan,
  planHasFeature,
  isPlanKey,
  UNLIMITED,
  STORED_UNLIMITED,
  toStoredQuota,
  METRIC_KEYS,
  FEATURE_KEYS,
} from "./plan-entitlements";

describe("plan entitlements (commercial spec v1.1 + PO overrides)", () => {
  it("Starter matches PO-confirmed values", () => {
    expect(PLAN_ENTITLEMENTS.starter).toEqual({
      shop_locations: 1,
      seats: 3,
      new_projects_per_month: 10,
      ai_image_credits_per_month: 50,
      raw_signals_per_month: 2000,
      places_enrichments_per_month: 200,
    });
  });

  it("Growth matches PO-confirmed values", () => {
    expect(PLAN_ENTITLEMENTS.growth).toEqual({
      shop_locations: 3,
      seats: 10,
      new_projects_per_month: 50,
      ai_image_credits_per_month: 200,
      raw_signals_per_month: 10000,
      places_enrichments_per_month: 1000,
    });
  });

  it("Scale matches PO-confirmed values with unlimited seats", () => {
    expect(PLAN_ENTITLEMENTS.scale).toEqual({
      shop_locations: 10,
      seats: UNLIMITED,
      new_projects_per_month: 200,
      ai_image_credits_per_month: 600,
      raw_signals_per_month: 50000,
      places_enrichments_per_month: 3000,
    });
  });

  it("every plan defines every metric with non-negative stored quota", () => {
    for (const quotas of Object.values(PLAN_ENTITLEMENTS)) {
      for (const metric of METRIC_KEYS) {
        expect(typeof quotas[metric]).toBe("number");
        expect(toStoredQuota(quotas[metric])).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("UNLIMITED maps to a non-negative int4 value for the projection", () => {
    expect(UNLIMITED).toBe(-1);
    expect(STORED_UNLIMITED).toBe(2_147_483_647);
    expect(toStoredQuota(UNLIMITED)).toBe(STORED_UNLIMITED);
    expect(toStoredQuota(600)).toBe(600);
  });

  it("unknown plans grant no quotas and no features", () => {
    expect(isPlanKey("enterprise")).toBe(false);
    expect(quotasForPlan("enterprise")).toBeNull();
    expect(planHasFeature("enterprise", "client_pages")).toBe(false);
  });

  it("feature hierarchy follows the frozen landing artifact tiers", () => {
    expect([...PLAN_FEATURES.starter]).toEqual(["opportunity_review_inbox"]);
    expect(planHasFeature("starter", "client_pages")).toBe(false);
    expect(planHasFeature("growth", "client_pages")).toBe(true);
    expect(planHasFeature("growth", "e_signature")).toBe(true);
    expect(planHasFeature("growth", "priority_onboarding")).toBe(false);
    expect(planHasFeature("scale", "priority_onboarding")).toBe(true);
    for (const key of FEATURE_KEYS) expect(FEATURE_KEYS).toContain(key);
  });
});
