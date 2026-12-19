/**
 * Push operator-owned target prices to the active provider, then publish them.
 *
 * The database is the maintenance surface: edit the display-price columns on
 * app.billing_plans directly, then run this script. It never
 * writes a public price before the provider has accepted every change in the
 * batch, so a failed CREEM/Paddle call cannot repaint the plan cards.
 *
 * Usage:
 *   node scripts/billing/sync-plan-prices.mjs --provider creem  --environment sandbox
 *   node scripts/billing/sync-plan-prices.mjs --provider paddle --environment sandbox
 *
 * Credentials are read from process.env or apps/web/.env.local and never
 * logged. Only non-secret plan keys, prices and provider ids are printed.
 */

import { existsSync, readFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ENV_PATH = join(ROOT, "apps/web/.env.local");

export const PLAN_KEYS = ["starter", "growth", "scale"];

export const CREEM_EXTERNAL_IDS = {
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

export function parseArgs(argv = process.argv.slice(2)) {
  const read = (name, fallback) => {
    const equals = argv.find((arg) => arg.startsWith(`--${name}=`));
    if (equals) return equals.slice(name.length + 3);
    const index = argv.indexOf(`--${name}`);
    return index >= 0 ? argv[index + 1] : fallback;
  };
  const provider = read("provider", "creem").toLowerCase();
  const environment = read(
    "environment",
    env("CREEM_ENV") || "sandbox",
  ).toLowerCase();
  if (provider !== "creem" && provider !== "paddle")
    throw new Error("PROVIDER_INVALID");
  if (environment !== "sandbox" && environment !== "live")
    throw new Error("ENVIRONMENT_INVALID");
  return { provider, environment };
}

/** Provider products store yearly totals; target rows store monthly averages. */
export function providerAmountCents(interval, displayCents) {
  if (!Number.isInteger(displayCents) || displayCents <= 0)
    throw new Error("PRICE_INVALID");
  return interval === "year" ? displayCents * 12 : displayCents;
}

/**
 * Single price column per provider. The operator already edited the display
 * amount (which set pending=true and suppressed realtime). After the provider
 * accepts the whole batch this patch rewrites the SAME value and clears
 * pending; clearing pending is the only event that broadcasts a new price.
 */
export function livePricePatch(provider, target, now) {
  if (provider === "creem") {
    return {
      creem_display_monthly_cents: target.monthly_cents,
      creem_display_annual_cents: target.annual_cents,
      creem_price_sync_pending: false,
      updated_at: now,
    };
  }
  return {
    display_monthly_cents: target.monthly_cents,
    display_annual_cents: target.annual_cents,
    paddle_price_updated_at: now,
    paddle_price_sync_pending: false,
    updated_at: now,
  };
}

export function creemProductPatch(externalId, product, priceCents) {
  return {
    external_id: externalId,
    name: product.name,
    description: product.description,
    price: priceCents,
    currency: product.currency ?? "USD",
    billing_type: "recurring",
    billing_period: product.billing_period,
    tax_mode: product.tax_mode ?? "inclusive",
    tax_category: product.tax_category ?? "saas",
    metadata: product.metadata ?? {},
    default_success_url:
      product.default_success_url ??
      "https://signflow.cn/billing?billing_refresh=1",
  };
}

/** `cents` is the provider amount (yearly products carry the full-year total). */
export function paddlePricePatch(cents, currencyCode = "USD") {
  if (!Number.isInteger(cents) || cents <= 0) throw new Error("PRICE_INVALID");
  return {
    unit_price: {
      amount: String(cents),
      currency_code: currencyCode,
    },
  };
}

/**
 * Some Node runtimes fail CREEM TLS with undici `fetch` (ECONNRESET) while the
 * native https client succeeds. Retry `fetch`, then fall back to node:https for
 * the default fetch only — injected test fetches must not be silently swapped.
 * All CREEM calls here are idempotent, so retries are safe.
 */
function requestViaHttps(url, options) {
  return new Promise((resolve, reject) => {
    const body = options.body ?? null;
    const headers = { ...(options.headers ?? {}) };
    if (body !== null)
      headers["Content-Length"] = String(Buffer.byteLength(body));
    const request = httpsRequest(
      url,
      {
        method: options.method ?? "GET",
        headers,
        timeout: 30_000,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () =>
          resolve(
            new Response(Buffer.concat(chunks).toString("utf8"), {
              status: response.statusCode ?? 502,
              headers: { "content-type": "application/json" },
            }),
          ),
        );
      },
    );
    request.on("timeout", () => request.destroy(new Error("TIMEOUT")));
    request.on("error", reject);
    if (body !== null) request.write(body);
    request.end();
  });
}

async function fetchWithFallback(fetchImpl, url, options) {
  const requestOptions = {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  };
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await fetchImpl(url, requestOptions);
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  if (fetchImpl !== fetch)
    throw lastError ?? new Error("PROVIDER_TRANSPORT_FAILED");
  try {
    return await requestViaHttps(url, options);
  } catch (error) {
    throw error ?? lastError ?? new Error("PROVIDER_TRANSPORT_FAILED");
  }
}

/** Provider calls are idempotent here, so transport retries are safe. */
async function providerCall(fetchImpl, url, options) {
  return fetchWithFallback(fetchImpl, url, options);
}

async function requestJson(url, options, label) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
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
        const code =
          body?.error?.code ?? body?.error ?? `HTTP_${response.status}`;
        throw new Error(
          `${label}_${typeof code === "string" ? code : "FAILED"}`,
        );
      }
      return body;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith(label)) throw error;
      lastError = error;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastError ?? new Error(`${label}_TRANSPORT_FAILED`);
}

function credentials(provider, environment) {
  const prefix = environment === "live" ? "LIVE" : "SANDBOX";
  const key = env(
    `${provider === "creem" ? "CREEM" : "PADDLE"}_${prefix}_API_KEY`,
  );
  if (!key) throw new Error(`${provider}_API_KEY_MISSING`);
  return key;
}

function dbHeaders() {
  const url = env("SUPABASE_URL") || env("NEXT_PUBLIC_SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("SUPABASE_CONFIG_MISSING");
  return {
    url,
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  };
}

async function dbSelect(path) {
  const { url, headers } = dbHeaders();
  return requestJson(`${url}/rest/v1/${path}`, { headers }, "DB_READ");
}

async function dbPatch(table, query, patch) {
  const { url, headers } = dbHeaders();
  await requestJson(
    `${url}/rest/v1/${table}?${query}`,
    {
      method: "PATCH",
      headers: {
        ...headers,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(patch),
    },
    "DB_WRITE",
  );
}

/** Preflight: every target needs a live row and an existing provider product. */
export function validateBatch(targets, rows, productsByExternalId, provider) {
  if (targets.length === 0) throw new Error("NO_TARGETS");
  const rowByPlan = new Map(rows.map((row) => [row.plan_key, row]));
  for (const target of targets) {
    if (!PLAN_KEYS.includes(target.plan_key)) throw new Error("PLAN_INVALID");
    const row = rowByPlan.get(target.plan_key);
    if (!row) throw new Error(`LIVE_ROW_MISSING_${target.plan_key}`);
    if (provider === "creem") {
      const ids = CREEM_EXTERNAL_IDS[target.plan_key];
      const month = productsByExternalId?.get(ids.month);
      const year = productsByExternalId?.get(ids.year);
      if (!month || !year)
        throw new Error(`CREEM_PRODUCT_MISSING_${target.plan_key}`);
      if (
        row.creem_monthly_product_id &&
        row.creem_monthly_product_id !== month.id
      )
        throw new Error(`CREEM_MONTH_ID_MISMATCH_${target.plan_key}`);
      if (
        row.creem_annual_product_id &&
        row.creem_annual_product_id !== year.id
      )
        throw new Error(`CREEM_YEAR_ID_MISMATCH_${target.plan_key}`);
    } else if (!row.paddle_monthly_price_id || !row.paddle_annual_price_id) {
      throw new Error(`PADDLE_PRICE_ID_MISSING_${target.plan_key}`);
    }
  }
}

/** All provider calls must succeed before any public price is written. */
export async function run(options = parseArgs(), deps = {}) {
  const { provider, environment } = options;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const patchDb = deps.dbPatchImpl ?? dbPatch;
  const key = deps.apiKey ?? credentials(provider, environment);
  const now = deps.now?.() ?? new Date().toISOString();
  const encodedEnv = encodeURIComponent(environment);
  const pendingFlag =
    provider === "creem"
      ? "creem_price_sync_pending"
      : "paddle_price_sync_pending";
  // app.billing_plans is the single source of truth. A direct edit to either
  // display-price pair marks the matching pending flag, so only edited rows
  // are published here.
  const rows =
    deps.rows ??
    (await dbSelect(
      `billing_plans?environment=eq.${encodedEnv}&${pendingFlag}=eq.true&select=plan_key,paddle_monthly_price_id,paddle_annual_price_id,creem_monthly_product_id,creem_annual_product_id,display_monthly_cents,display_annual_cents,creem_display_monthly_cents,creem_display_annual_cents,${pendingFlag}`,
    ));
  const targets =
    deps.targets ??
    rows.map((row) =>
      provider === "creem"
        ? {
            plan_key: row.plan_key,
            monthly_cents: row.creem_display_monthly_cents,
            annual_cents: row.creem_display_annual_cents,
          }
        : {
            plan_key: row.plan_key,
            monthly_cents: row.display_monthly_cents,
            annual_cents: row.display_annual_cents,
          },
    );

  let products = deps.products ?? null;
  let productsByExternalId = null;
  if (provider === "creem") {
    products =
      products ?? (await listCreemProductsWith(fetchImpl, key, environment));
    productsByExternalId = new Map(
      products.filter((p) => p?.external_id).map((p) => [p.external_id, p]),
    );
  }
  validateBatch(targets, rows, productsByExternalId, provider);

  const rowByPlan = new Map(rows.map((row) => [row.plan_key, row]));
  const report = [];
  for (const target of targets) {
    const row = rowByPlan.get(target.plan_key);
    if (provider === "creem") {
      const ids = CREEM_EXTERNAL_IDS[target.plan_key];
      const base =
        environment === "live"
          ? "https://api.creem.io/v1"
          : "https://test-api.creem.io/v1";
      for (const [interval, externalId] of [
        ["month", ids.month],
        ["year", ids.year],
      ]) {
        const product = productsByExternalId.get(externalId);
        const cents = providerAmountCents(
          interval,
          interval === "month" ? target.monthly_cents : target.annual_cents,
        );
        const created = await providerCall(fetchImpl, `${base}/products`, {
          method: "POST",
          headers: {
            "x-api-key": key,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(creemProductPatch(externalId, product, cents)),
        });
        if (!created.ok)
          throw new Error(`CREEM_UPDATE_FAILED_${target.plan_key}_${interval}`);
      }
    } else {
      const base =
        environment === "live"
          ? "https://api.paddle.com"
          : "https://sandbox-api.paddle.com";
      for (const [interval, priceId] of [
        ["month", row.paddle_monthly_price_id],
        ["year", row.paddle_annual_price_id],
      ]) {
        const displayCents =
          interval === "month" ? target.monthly_cents : target.annual_cents;
        const patched = await providerCall(
          fetchImpl,
          `${base}/prices/${priceId}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${key}`,
              "Paddle-Version": "1",
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify(
              paddlePricePatch(providerAmountCents(interval, displayCents)),
            ),
          },
        );
        if (!patched.ok)
          throw new Error(
            `PADDLE_UPDATE_FAILED_${target.plan_key}_${interval}`,
          );
        const body = await patched.json();
        const expected = String(providerAmountCents(interval, displayCents));
        if (body?.data?.unit_price?.amount !== expected)
          throw new Error(
            `PADDLE_UPDATE_MISMATCH_${target.plan_key}_${interval}`,
          );
      }
    }
    report.push({ plan: target.plan_key, status: "PROVIDER_OK" });
  }

  // The editable target columns already hold these amounts; publishing writes
  // the *_published_* columns and clears pending. That row update is the only
  // commit marker that fires a realtime broadcast, and it happens strictly
  // after every provider call returned success.
  for (const target of targets) {
    await patchDb(
      "billing_plans",
      `environment=eq.${encodedEnv}&plan_key=eq.${encodeURIComponent(target.plan_key)}`,
      livePricePatch(provider, target, now),
    );
  }
  return {
    provider,
    environment,
    report: report.map((item) => ({ ...item, status: "PUBLISHED" })),
  };
}

async function listCreemProductsWith(fetchImpl, key, environment) {
  const base =
    environment === "live"
      ? "https://api.creem.io/v1"
      : "https://test-api.creem.io/v1";
  const all = [];
  for (let page = 1; page <= 20; page += 1) {
    const response = await fetchWithFallback(
      fetchImpl,
      `${base}/products/search?page_number=${page}&page_size=100`,
      { headers: { "x-api-key": key, Accept: "application/json" } },
    );
    if (!response.ok) throw new Error(`CREEM_READ_FAILED_${response.status}`);
    const body = await response.json();
    const items = body?.items ?? [];
    all.push(...items);
    if (items.length < 100) break;
  }
  return all;
}

function isMain() {
  return (
    Boolean(process.argv[1]) &&
    import.meta.url === new URL(`file://${process.argv[1]}`).href
  );
}

if (isMain()) {
  run()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => {
      console.error(error instanceof Error ? error.message : "SYNC_FAILED");
      process.exitCode = 1;
    });
}
