import { describe, expect, it } from "vitest";

import { decidePriceProjection } from "./paddle-price-projection";

function priceEvent(overrides: Record<string, unknown> = {}) {
  return {
    event_id: "evt_price_1",
    event_type: "price.updated",
    occurred_at: "2026-12-13T02:00:00.000Z",
    data: {
      id: "pri_monthly_growth",
      product_id: "pro_growth",
      status: "active",
      unit_price: { amount: "64900", currency_code: "USD" },
      billing_cycle: { interval: "month", frequency: 1 },
      custom_data: { plan_key: "growth", billing_interval: "month" },
      updated_at: "2026-12-13T01:59:59.000Z",
      ...overrides,
    },
  };
}

describe("decidePriceProjection", () => {
  it("decodes a monthly catalog price change", () => {
    expect(decidePriceProjection(priceEvent())).toEqual({
      planKey: "growth",
      interval: "month",
      priceId: "pri_monthly_growth",
      amountCents: 64900,
      currencyCode: "USD",
      displayCents: 64900,
      quantity: 1,
      status: "active",
      providerUpdatedAt: "2026-12-13T01:59:59.000Z",
    });
  });

  it("decodes an annual monthly-equivalent price locked at quantity 12", () => {
    const action = decidePriceProjection(
      priceEvent({
        id: "pri_annual_growth",
        unit_price: { amount: "58400", currency_code: "USD" },
        billing_cycle: { interval: "year", frequency: 1 },
        quantity: { minimum: 12, maximum: 12 },
        custom_data: { plan_key: "growth", billing_interval: "year" },
      }),
    );
    expect(action?.interval).toBe("year");
    expect(action?.amountCents).toBe(58400);
    expect(action?.displayCents).toBe(58400);
    expect(action?.quantity).toBe(12);
  });

  it("rejects an annual price whose quantity is not locked at 12", () => {
    expect(
      decidePriceProjection(
        priceEvent({
          unit_price: { amount: "700800", currency_code: "USD" },
          billing_cycle: { interval: "year", frequency: 1 },
          quantity: { minimum: 1, maximum: 100 },
          custom_data: { plan_key: "growth", billing_interval: "year" },
        }),
      ),
    ).toBeNull();
  });

  it("decodes an archived price so checkout can fail closed", () => {
    const action = decidePriceProjection(priceEvent({ status: "archived" }));
    expect(action?.status).toBe("archived");
  });

  it("ignores unrelated events and unsafe mappings", () => {
    expect(
      decidePriceProjection({ ...priceEvent(), event_type: "transaction.completed" }),
    ).toBeNull();
    expect(
      decidePriceProjection(priceEvent({ custom_data: { plan_key: "enterprise" } })),
    ).toBeNull();
    expect(
      decidePriceProjection(priceEvent({ unit_price: { amount: "0" } })),
    ).toBeNull();
    expect(decidePriceProjection(priceEvent({ id: "txn_1" }))).toBeNull();
  });
});
