/**
 * Keep CREEM product prices and the local display catalog in sync (ADR-0016).
 *
 * The DATABASE is the source of truth for display prices. CREEM has no
 * product/price-change webhook, so a price edited in the CREEM dashboard can
 * never be pushed to us. Instead:
 *
 *   --pull  read the live price of each CREEM product and WRITE it into
 *           app.billing_plans.creem_display_*_cents (one-time seed, or after
 *           someone edits prices in the CREEM dashboard).
 *   --push  DELEGATES to sync-plan-prices.mjs. It reads edited CREEM display
 *           prices on app.billing_plans, upserts each CREEM product's
 *           price via POST /v1/products (external_id is idempotent), and only
 *           after every provider call succeeds writes the live display
 *           columns, which is what triggers the realtime repaint.
 *
 * Annual CREEM products are priced as a whole-year amount, while the display
 * column stores a per-month annual-equivalent (matching the Paddle columns).
 * pull divides annual by 12; push multiplies it back by 12.
 *
 * Credentials are read from process.env or apps/web/.env.local and never
 * printed. Only non-secret product ids/prices are logged.
 *
 * Usage:
 *   node scripts/billing/sync-creem-prices.mjs --pull
 *   node scripts/billing/sync-creem-prices.mjs --push
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ENV_PATH = join(ROOT, "apps/web/.env.local");

function readEnvFile() {
  if (!existsSync(ENV_PATH)) return {};
  const result = {};
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) result[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return result;
}

const localEnv = readEnvFile();
const env = (name) => process.env[name] ?? localEnv[name] ?? "";

const CREEM_ENV = (env("CREEM_ENV") || "sandbox").toLowerCase();
const IS_LIVE = CREEM_ENV === "live";
const API_BASE = IS_LIVE
  ? "https://api.creem.io/v1"
  : "https://test-api.creem.io/v1";
const API_KEY = IS_LIVE
  ? env("CREEM_LIVE_API_KEY") || env("CREEM_SANDBOX_API_KEY")
  : env("CREEM_SANDBOX_API_KEY");
const SUPABASE_URL = env("SUPABASE_URL") || env("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");

const PLAN_KEYS = ["starter", "growth", "scale"];
const EXTERNAL_IDS = {
  starter: {
    month: "signflow-starter-monthly",
    year: "signflow-starter-yearly",
  },
  growth: {
    month: "signflow-growth-monthly",
    year: "signflow-growth-yearly",
  },
  scale: {
    month: "signflow-scale-monthly",
    year: "signflow-scale-yearly",
  },
};

async function creemFetch(path, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
          "x-api-key": API_KEY,
          Accept: "application/json",
          ...(options.body ? { "Content-Type": "application/json" } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      const text = await response.text();
      let body = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = null;
      }
      if (!response.ok) {
        throw new Error(
          `CREEM_API_${body?.error?.code ?? body?.error ?? "HTTP_" + response.status}`,
        );
      }
      return body;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith("CREEM_API_")) throw error;
      lastError = error;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastError ?? new Error("CREEM_TRANSPORT_FAILED");
}

async function listCreemProducts() {
  const all = [];
  let page = 1;
  for (;;) {
    const body = await creemFetch(
      `/products/search?page_number=${page}&page_size=100`,
    );
    const items = body?.items ?? [];
    all.push(...items);
    if (items.length < 100) break;
    page += 1;
    if (page > 20) break;
  }
  return all;
}

function productByExternalId(products) {
  const map = new Map();
  for (const product of products) {
    if (product?.external_id) map.set(product.external_id, product);
  }
  return map;
}

async function writeDbPrices(plan, monthlyCents, annualCents) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/billing_plans?environment=eq.${IS_LIVE ? "live" : "sandbox"}&plan_key=eq.${plan}`,
    {
      method: "PATCH",
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        creem_display_monthly_cents: monthlyCents,
        creem_display_annual_cents: annualCents,
        creem_price_sync_pending: false,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok) {
    throw new Error(`DB_WRITE_${plan}_HTTP_${response.status}`);
  }
}

async function pull() {
  const products = productByExternalId(await listCreemProducts());
  const report = [];
  for (const plan of PLAN_KEYS) {
    const monthly = products.get(EXTERNAL_IDS[plan].month);
    const annual = products.get(EXTERNAL_IDS[plan].year);
    if (!monthly || !annual) {
      report.push({ plan, status: "PRODUCT_MISSING" });
      continue;
    }
    const monthlyCents = Number(monthly.price);
    const annualCents = Math.round(Number(annual.price) / 12);
    if (!Number.isInteger(monthlyCents) || !Number.isInteger(annualCents)) {
      report.push({ plan, status: "PRICE_INVALID" });
      continue;
    }
    await writeDbPrices(plan, monthlyCents, annualCents);
    report.push({ plan, status: "OK", monthlyCents, annualCents });
  }
  return report;
}

async function main() {
  const mode = process.argv.includes("--push") ? "push" : "pull";
  if (mode === "push") {
    const { run } = await import("./sync-plan-prices.mjs");
    const result = await run({
      provider: "creem",
      environment: IS_LIVE ? "live" : "sandbox",
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  if (!API_KEY) throw new Error("CREEM_API_KEY_MISSING");
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error("SUPABASE_CONFIG_MISSING");
  const report = await pull();
  console.log(
    JSON.stringify(
      { mode, environment: IS_LIVE ? "live" : "sandbox", report },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "SYNC_FAILED");
  process.exitCode = 1;
});
