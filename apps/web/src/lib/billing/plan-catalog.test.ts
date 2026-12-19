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

const providerState = vi.hoisted(() => ({ value: "paddle" as string }));

vi.mock("./paddle-runtime", () => ({
  getPaddleEnvironment: async () => "sandbox",
}));

vi.mock("./billing-provider", () => ({
  getPaymentProvider: async () => providerState.value,
}));

import {
  resolvePlanPriceId,
  resolvePlanProductId,
  loadPlanPrices,
} from "./plan-catalog";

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

    expect(await resolvePlanPriceId("scale", "month")).toBe(
      "pri_monthly_legacy",
    );
    expect(await resolvePlanPriceId("scale", "year")).toBe("pri_annual");
  });

  it("resolves CREEM product ids without an annual-to-monthly fallback", async () => {
    rows.value = [
      {
        plan_key: "growth",
        display_monthly_cents: 64900,
        display_annual_cents: 58400,
        paddle_price_id: "pri_monthly",
        paddle_monthly_price_id: "pri_monthly",
        paddle_annual_price_id: "pri_annual",
        creem_monthly_product_id: "prod_growth_monthly",
        creem_annual_product_id: null,
      },
    ];
    expect(await resolvePlanProductId("growth", "month")).toBe(
      "prod_growth_monthly",
    );
    expect(await resolvePlanProductId("growth", "year")).toBeNull();
  });
});

describe("loadPlanPrices provider-scoped display amounts", () => {
  const baseRow = {
    plan_key: "starter",
    display_monthly_cents: 24900,
    display_annual_cents: 22400,
    paddle_price_id: "pri_paddle",
    paddle_monthly_price_id: "pri_paddle",
    paddle_annual_price_id: "pri_paddle_annual",
    creem_monthly_product_id: "prod_starter_monthly",
    creem_annual_product_id: "prod_starter_yearly",
    creem_display_monthly_cents: 24900,
    creem_display_annual_cents: 22400,
  };

  it("shows the Paddle display columns when Paddle is active", async () => {
    providerState.value = "paddle";
    rows.value = [
      {
        ...baseRow,
        display_monthly_cents: 70,
        creem_display_monthly_cents: 24900,
      },
    ];
    const prices = await loadPlanPrices();
    expect(prices.starter.displayMonthlyCents).toBe(70);
  });

  it("shows the Creem display columns when Creem is active", async () => {
    providerState.value = "creem";
    rows.value = [
      {
        ...baseRow,
        display_monthly_cents: 70,
        creem_display_monthly_cents: 24900,
      },
    ];
    const prices = await loadPlanPrices();
    expect(prices.starter.displayMonthlyCents).toBe(24900);
  });

  it("falls back to the Paddle amount when the Creem column is empty", async () => {
    providerState.value = "creem";
    rows.value = [
      {
        ...baseRow,
        creem_display_monthly_cents: null,
        creem_display_annual_cents: null,
      },
    ];
    const prices = await loadPlanPrices();
    expect(prices.starter.displayMonthlyCents).toBe(24900);
    expect(prices.starter.displayAnnualCents).toBe(22400);
  });
});
