import assert from "node:assert/strict";
import test from "node:test";

import {
  CREEM_EXTERNAL_IDS,
  creemProductPatch,
  livePricePatch,
  paddlePricePatch,
  providerAmountCents,
  run,
  validateBatch,
} from "./sync-plan-prices.mjs";

const NOW = "2026-12-17T12:00:00.000Z";
const TARGETS = [
  {
    environment: "sandbox",
    provider: "creem",
    plan_key: "starter",
    monthly_cents: 24900,
    annual_cents: 22400,
  },
];
const ROWS = [
  {
    plan_key: "starter",
    creem_monthly_product_id: "prod_month",
    creem_annual_product_id: "prod_year",
    paddle_monthly_price_id: "pri_month",
    paddle_annual_price_id: "pri_year",
  },
];
const PRODUCTS = [
  {
    external_id: CREEM_EXTERNAL_IDS.starter.month,
    id: "prod_month",
    name: "Starter monthly",
    description: "starter",
    currency: "USD",
    billing_period: "every-month",
    price: 24900,
  },
  {
    external_id: CREEM_EXTERNAL_IDS.starter.year,
    id: "prod_year",
    name: "Starter yearly",
    description: "starter",
    currency: "USD",
    billing_period: "every-year",
    price: 268800,
  },
];

function depsWithFetch(fetchImpl) {
  const liveWrites = [];
  return {
    fetchImpl,
    apiKey: "test_key",
    now: () => NOW,
    targets: TARGETS,
    rows: ROWS,
    products: PRODUCTS,
    dbPatchImpl: async (table, query, patch) => {
      liveWrites.push({ table, query, patch });
    },
    liveWrites,
  };
}

test("provider amount converts the monthly-equivalent annual display price to a yearly total", () => {
  assert.equal(providerAmountCents("month", 24900), 24900);
  assert.equal(providerAmountCents("year", 22400), 268800);
  assert.throws(() => providerAmountCents("year", 0), /PRICE_INVALID/);
});

test("live patch rewrites the single price column and clears its pending flag", () => {
  assert.deepEqual(livePricePatch("creem", TARGETS[0], NOW), {
    creem_display_monthly_cents: 24900,
    creem_display_annual_cents: 22400,
    creem_price_sync_pending: false,
    updated_at: NOW,
  });
  assert.deepEqual(livePricePatch("paddle", TARGETS[0], NOW), {
    display_monthly_cents: 24900,
    display_annual_cents: 22400,
    paddle_price_updated_at: NOW,
    paddle_price_sync_pending: false,
    updated_at: NOW,
  });
});

test("creem product patch keeps catalog metadata and sets the provider price", () => {
  const patch = creemProductPatch(
    CREEM_EXTERNAL_IDS.starter.month,
    PRODUCTS[0],
    24900,
  );
  assert.equal(patch.external_id, CREEM_EXTERNAL_IDS.starter.month);
  assert.equal(patch.price, 24900);
  assert.equal(patch.billing_period, "every-month");
  assert.equal(patch.name, "Starter monthly");
});

test("paddle price patch sends the amount as a string in cents", () => {
  assert.deepEqual(paddlePricePatch(268800), {
    unit_price: { amount: "268800", currency_code: "USD" },
  });
});

test("preflight rejects a target whose provider product is missing", () => {
  const empty = new Map();
  assert.throws(
    () => validateBatch(TARGETS, ROWS, empty, "creem"),
    /CREEM_PRODUCT_MISSING_starter/,
  );
});

test("a failed CREEM update publishes no database price at all", async () => {
  const deps = depsWithFetch(async (url, options) => {
    if (options?.method === "POST" && url.includes("/products")) {
      const body = JSON.parse(options.body);
      if (body.billing_period === "every-year")
        return { ok: false, status: 400, json: async () => ({}) };
      return { ok: true, json: async () => ({}) };
    }
    return { ok: true, json: async () => ({}) };
  });
  await assert.rejects(
    run({ provider: "creem", environment: "sandbox" }, deps),
    /CREEM_UPDATE_FAILED_starter_year/,
  );
  assert.equal(deps.liveWrites.length, 0);
});

test("a successful CREEM batch writes live prices only after both products accept", async () => {
  const calls = [];
  const deps = depsWithFetch(async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({}) };
  });
  const result = await run({ provider: "creem", environment: "sandbox" }, deps);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.method, "POST");
  assert.equal(deps.liveWrites.length, 1);
  assert.equal(deps.liveWrites[0].table, "billing_plans");
  assert.deepEqual(deps.liveWrites[0].patch, {
    creem_display_monthly_cents: 24900,
    creem_display_annual_cents: 22400,
    creem_price_sync_pending: false,
    updated_at: NOW,
  });
  assert.deepEqual(result.report, [{ plan: "starter", status: "PUBLISHED" }]);
});

test("a Paddle amount mismatch also blocks the live price write", async () => {
  const deps = depsWithFetch(async (url, options) => {
    if (options?.method === "PATCH") {
      const body = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          data: {
            unit_price: { amount: String(Number(body.unit_price.amount) + 1) },
          },
        }),
      };
    }
    return { ok: true, json: async () => ({}) };
  });
  await assert.rejects(
    run({ provider: "paddle", environment: "sandbox" }, deps),
    /PADDLE_UPDATE_MISMATCH_starter_month/,
  );
  assert.equal(deps.liveWrites.length, 0);
});
