/**
 * Idempotent CREEM test/live commerce setup (ADR-0016).
 *
 * Reads the API key from process.env or apps/web/.env.local; never hardcodes or
 * prints it. Creates/updates six subscription products and one webhook, stores
 * the returned webhook secret in .env.local, and optionally mirrors product IDs
 * into api.billing_plans when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set.
 *
 * Usage:
 *   CREEM_ENV=sandbox node scripts/billing/configure-creem.mjs
 *   CREEM_ENV=live node scripts/billing/configure-creem.mjs
 */

import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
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
function env(name) {
  return process.env[name] ?? localEnv[name] ?? "";
}

const WEBHOOK_EVENTS = [
  "checkout.completed",
  "subscription.active",
  "subscription.trialing",
  "subscription.paid",
  "subscription.canceled",
  "subscription.scheduled_cancel",
  "subscription.past_due",
  "subscription.unpaid",
  "subscription.expired",
  "subscription.update",
  "subscription.paused",
  "refund.created",
  "dispute.created",
];

const PLANS = [
  { plan: "starter", monthly: 24900, annual: 268800, trialDays: 3, trialPrice: 600 },
  { plan: "growth", monthly: 64900, annual: 700800, trialDays: 3, trialPrice: 600 },
  { plan: "scale", monthly: 149900, annual: 1618800, trialDays: 1, trialPrice: 600 },
];

function selectedEnvironment(apiKey) {
  const requested = (env("CREEM_ENV") || "").trim().toLowerCase();
  if (requested === "sandbox" || requested === "live") return requested;
  return apiKey.startsWith("creem_test_") ? "sandbox" : "live";
}

async function creemFetch(apiBase, apiKey, path, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(options.headers ?? {}),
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
        const code = body?.error?.code ?? body?.error ?? `HTTP_${response.status}`;
        throw new Error(`CREEM_API_${code}`);
      }
      return body;
    } catch (error) {
      // Retry only transport-level failures; business errors (4xx) are final.
      const message = error instanceof Error ? error.message : String(error);
      if (message.startsWith("CREEM_API_")) throw error;
      lastError = error;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw lastError ?? new Error("CREEM_TRANSPORT_FAILED");
}

function productSpec(plan, interval) {
  const annual = interval === "year";
  const spec = {
    name: `SignFlow ${plan.plan[0].toUpperCase()}${plan.plan.slice(1)} ${annual ? "Annual" : "Monthly"}`,
    description: `SignFlow ${plan.plan} plan, billed ${annual ? "yearly" : "monthly"}.`,
    price: annual ? plan.annual : plan.monthly,
    currency: "USD",
    billing_type: "recurring",
    billing_period: annual ? "every-year" : "every-month",
    // Creem products are active on creation; `status` is not a writable field.
    tax_mode: "inclusive",
    tax_category: "saas",
    external_id: `signflow-${plan.plan}-${annual ? "yearly" : "monthly"}`,
    metadata: { plan_key: plan.plan, billing_interval: interval },
    default_success_url: "https://signflow.cn/billing?billing_refresh=1",
  };
  // Paddle monthly prices carry a paid trial; annual prices do not.
  if (!annual) {
    spec.trial_period_days = plan.trialDays;
    spec.trial_price = plan.trialPrice;
  }
  return spec;
}

async function upsertProducts(apiBase, apiKey) {
  const ids = {};
  for (const plan of PLANS) {
    for (const interval of ["month", "year"]) {
      const product = await creemFetch(apiBase, apiKey, "/products", {
        method: "POST",
        body: JSON.stringify(productSpec(plan, interval)),
      });
      if (typeof product?.id !== "string" || !product.id.startsWith("prod_"))
        throw new Error("CREEM_PRODUCT_ID_MISSING");
      ids[plan.plan] ??= {};
      ids[plan.plan][interval] = product.id;
    }
  }
  return ids;
}

async function ensureWebhook(apiBase, apiKey) {
  const targetUrl =
    env("CREEM_WEBHOOK_URL") || "https://signflow.cn/api/billing/webhook";
  const list = await creemFetch(
    apiBase,
    apiKey,
    "/webhooks?page_number=1&page_size=100",
  );
  const existing = (list?.items ?? []).find(
    (item) => item?.url === targetUrl && item?.status === "enabled",
  );
  const webhook =
    existing ??
    (await creemFetch(apiBase, apiKey, "/webhooks", {
      method: "POST",
      body: JSON.stringify({
        url: targetUrl,
        delivery_mode: "http",
        name: "SignFlow SaaS billing events",
        events: WEBHOOK_EVENTS,
      }),
    }));
  if (typeof webhook?.id !== "string") throw new Error("CREEM_WEBHOOK_ID_MISSING");
  const secret =
    typeof webhook.secret === "string"
      ? webhook.secret
      : (
          await creemFetch(apiBase, apiKey, `/webhooks/${webhook.id}`)
        )?.secret;
  if (typeof secret !== "string" || !secret.trim())
    throw new Error("CREEM_WEBHOOK_SECRET_MISSING");
  return { id: webhook.id, url: webhook.url, secret };
}

function storeWebhookSecret(environment, secret) {
  const key =
    environment === "live"
      ? "CREEM_LIVE_WEBHOOK_SECRET"
      : "CREEM_SANDBOX_WEBHOOK_SECRET";
  const lines = existsSync(ENV_PATH)
    ? readFileSync(ENV_PATH, "utf8").split("\n")
    : [];
  let written = false;
  const updated = lines.map((line) => {
    if (new RegExp(`^\\s*${key}\\s*=`).test(line)) {
      written = true;
      return `${key}=${secret}`;
    }
    return line;
  });
  if (!written) {
    if (updated.length > 0 && updated.at(-1) !== "") updated.push("");
    updated.push(`${key}=${secret}`);
  }
  writeFileSync(ENV_PATH, `${updated.join("\n").trimEnd()}\n`, { mode: 0o600 });
  chmodSync(ENV_PATH, 0o600);
}

async function syncCatalog(environment, ids) {
  const url = env("SUPABASE_URL") || env("NEXT_PUBLIC_SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return { synced: false, reason: "SUPABASE_SERVICE_ROLE_KEY_MISSING" };
  const errors = [];
  for (const [plan, intervals] of Object.entries(ids)) {
    for (const [interval, productId] of Object.entries(intervals)) {
      const column =
        interval === "year" ? "creem_annual_product_id" : "creem_monthly_product_id";
      const response = await fetch(
        `${url}/rest/v1/billing_plans?environment=eq.${environment}&plan_key=eq.${plan}`,
        {
          method: "PATCH",
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({ [column]: productId }),
          cache: "no-store",
        },
      );
      if (!response.ok) errors.push(`${plan}.${interval}:HTTP_${response.status}`);
    }
  }
  return errors.length === 0
    ? { synced: true }
    : { synced: false, reason: errors.join(",") };
}

async function main() {
  const apiKey = env("CREEM_LIVE_API_KEY") || env("CREEM_SANDBOX_API_KEY");
  if (!apiKey) throw new Error("CREEM_API_KEY_MISSING");
  const environment = selectedEnvironment(apiKey);
  const apiBase =
    environment === "live"
      ? "https://api.creem.io/v1"
      : "https://test-api.creem.io/v1";

  const ids = await upsertProducts(apiBase, apiKey);
  const webhook = await ensureWebhook(apiBase, apiKey);
  storeWebhookSecret(environment, webhook.secret);
  const catalog = await syncCatalog(environment, ids);

  // Never print the API key or webhook secret; only non-secret identifiers.
  console.log(
    JSON.stringify(
      {
        environment,
        webhook: { id: webhook.id, url: webhook.url },
        products: ids,
        catalog,
        webhookSecretStoredInEnv: true,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "CREEM_SETUP_FAILED");
  process.exitCode = 1;
});
