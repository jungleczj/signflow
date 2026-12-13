import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const rows = vi.hoisted(() => ({ value: [] as Record<string, unknown>[] }));

vi.mock("../supabase/app-admin", () => ({
  createAppAdminSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: async () => ({ data: rows.value, error: null }),
        }),
      }),
    }),
  }),
}));

vi.mock("./paddle-runtime", () => ({
  getPaddleEnvironment: async () => "sandbox",
}));

import { resolvePlanPriceId } from "./plan-catalog";

describe("resolvePlanPriceId billing interval", () => {
  it("uses the dedicated annual price id and never the legacy monthly column", async () => {
    rows.value = [
      {
        plan_key: "growth",
        display_monthly_cents: 64900,
        display_annual_cents: 58400,
        paddle_price_id: "pri_monthly_legacy",
        paddle_monthly_price_id: "pri_monthly",
        paddle_annual_price_id: "pri_annual",
      },
    ];

    expect(await resolvePlanPriceId("growth", "month")).toBe("pri_monthly");
    expect(await resolvePlanPriceId("growth", "year")).toBe("pri_annual");
  });

  it("fails closed for annual when no annual price id exists rather than charging monthly", async () => {
    rows.value = [
      {
        plan_key: "starter",
        display_monthly_cents: 24900,
        display_annual_cents: 22400,
        paddle_price_id: "pri_monthly_legacy",
        paddle_monthly_price_id: "pri_monthly",
        paddle_annual_price_id: null,
      },
    ];

    expect(await resolvePlanPriceId("starter", "year")).toBeNull();
    expect(await resolvePlanPriceId("starter", "month")).toBe("pri_monthly");
  });

  it("keeps the legacy monthly column as a month-only fallback", async () => {
    rows.value = [
      {
        plan_key: "scale",
        display_monthly_cents: 149900,
        display_annual_cents: 134900,
        paddle_price_id: "pri_monthly_legacy",
        paddle_monthly_price_id: null,
        paddle_annual_price_id: "pri_annual",
      },
    ];

    expect(await resolvePlanPriceId("scale", "month")).toBe("pri_monthly_legacy");
    expect(await resolvePlanPriceId("scale", "year")).toBe("pri_annual");
  });
});
