import { describe, expect, it } from "vitest";

import {
  buildPlanDisplay,
  planLabel,
  usedFromBalance,
  type EntitlementUsageResponse,
} from "./entitlement-display";

function payload(overrides: Partial<EntitlementUsageResponse> = {}): EntitlementUsageResponse {
  return {
    plan: "growth",
    subscribed: true,
    quotas: {
      shop_locations: 3,
      seats: 10,
      new_projects_per_month: 50,
      ai_image_credits_per_month: 200,
      raw_signals_per_month: 10000,
      places_enrichments_per_month: 1000,
    },
    features: ["opportunity_review_inbox", "client_pages", "e_signature"],
    balances: {
      new_projects_per_month: { used: 7, reserved: 0 },
      ai_image_credits_per_month: { used: 40, reserved: 3 },
    },
    usage: { seats: 4, shop_locations: 2 },
    ...overrides,
  };
}

describe("planLabel", () => {
  it("maps known plans and handles no plan", () => {
    expect(planLabel("starter")).toBe("Starter");
    expect(planLabel("growth")).toBe("Growth");
    expect(planLabel("scale")).toBe("Scale");
    expect(planLabel(null)).toBe("No active plan");
  });
});

describe("usedFromBalance", () => {
  it("adds reserved to used and tolerates missing balance", () => {
    expect(usedFromBalance({ used: 40, reserved: 3 })).toBe(43);
    expect(usedFromBalance(undefined)).toBe(0);
  });
});

describe("buildPlanDisplay", () => {
  it("returns null for unsubscribed or missing data", () => {
    expect(buildPlanDisplay(null)).toBeNull();
    expect(buildPlanDisplay(payload({ subscribed: false }))).toBeNull();
    expect(buildPlanDisplay(payload({ quotas: null }))).toBeNull();
  });

  it("builds four rows with real usage and clamped ratios", () => {
    const result = buildPlanDisplay(payload());
    expect(result).not.toBeNull();
    expect(result!.planLabel).toBe("Growth");
    expect(result!.rows).toHaveLength(4);
    const byMetric = Object.fromEntries(result!.rows.map((r) => [r.metric, r]));
    expect(byMetric.shop_locations).toMatchObject({ used: 2, limit: 3 });
    expect(byMetric.seats).toMatchObject({ used: 4, limit: 10 });
    expect(byMetric.new_projects_per_month).toMatchObject({ used: 7, limit: 50 });
    expect(byMetric.ai_image_credits_per_month).toMatchObject({ used: 43, limit: 200 });
    expect(byMetric.ai_image_credits_per_month.ratio).toBeCloseTo(43 / 200);
  });

  it("marks Scale seats as unlimited", () => {
    const result = buildPlanDisplay(
      payload({
        plan: "scale",
        quotas: {
          ...payload().quotas!,
          seats: 2_147_483_647,
        },
      }),
    );
    const seats = result!.rows.find((r) => r.metric === "seats")!;
    expect(seats.unlimited).toBe(true);
    expect(seats.ratio).toBe(0);
  });

  it("exposes the server-provided feature set", () => {
    const result = buildPlanDisplay(payload())!;
    expect(result.features.has("client_pages")).toBe(true);
    expect(result.features.has("priority_onboarding")).toBe(false);
  });
});
