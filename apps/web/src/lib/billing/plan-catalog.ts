import "server-only";

import { getPaddleEnvironment } from "./paddle-runtime";
import { getPaymentProvider, type PaymentProvider } from "./billing-provider";
import { createAppAdminSupabaseClient } from "../supabase/app-admin";

/**
 * Server-side SaaS plan catalog (ADR-0003). Display prices and the Paddle
 * price ID used for checkout are read from `app.billing_plans`, never from the
 * browser. A client sends only a plan key from the fixed allow-list; any price
 * it renders or posts is ignored. The webhook further binds the intent's price
 * ID to the provider-billed item, so tampering cannot grant entitlements.
 */
export const PLAN_KEYS = ["starter", "growth", "scale"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export type PlanPrice = Readonly<{
  planKey: PlanKey;
  displayMonthlyCents: number;
  displayAnnualCents: number;
  // null when this plan has no active catalog row; callers then fall back.
  priceId: string | null;
}>;

/**
 * Display-price fallback mirrors the frozen landing artifact byte-for-byte.
 * It is used only when the catalog is unavailable (so the public page still
 * renders the accepted composition). It never affects checkout: an absent
 * catalog price ID makes checkout fail closed with 503.
 */
const DISPLAY_FALLBACK: Readonly<
  Record<PlanKey, Readonly<{ monthly: number; annual: number }>>
> = {
  starter: { monthly: 24900, annual: 22400 },
  growth: { monthly: 64900, annual: 58400 },
  scale: { monthly: 149900, annual: 134900 },
};

function isPlanKey(value: string): value is PlanKey {
  return (PLAN_KEYS as readonly string[]).includes(value);
}

type CatalogRow = Readonly<{
  plan_key: string;
  display_monthly_cents: number;
  display_annual_cents: number;
  paddle_price_id: string;
  paddle_monthly_price_id: string | null;
  paddle_annual_price_id: string | null;
  creem_monthly_product_id: string | null;
  creem_annual_product_id: string | null;
  creem_display_monthly_cents: number | null;
  creem_display_annual_cents: number | null;
}>;

export type BillingInterval = "month" | "year";

async function loadActiveRows(): Promise<CatalogRow[] | null> {
  try {
    const admin = createAppAdminSupabaseClient();
    const { data, error } = await admin
      .from("billing_plans")
      .select(
        "plan_key, display_monthly_cents, display_annual_cents, paddle_price_id, paddle_monthly_price_id, paddle_annual_price_id, creem_monthly_product_id, creem_annual_product_id, creem_display_monthly_cents, creem_display_annual_cents",
      )
      .eq("environment", await getPaddleEnvironment())
      .eq("active", true);
    if (error || !Array.isArray(data)) return null;
    return data as CatalogRow[];
  } catch {
    return null;
  }
}

/**
 * Choose the display amounts for the active provider. Each merchant of record
 * owns its own display columns; a missing/invalid Creem amount falls back to
 * the Paddle column so an unconfigured provider never shows an empty price.
 * These columns are written only after the provider accepted a price (via the
 * sync script), so a provider failure never repaints the public page.
 */
function displayAmounts(
  row: CatalogRow,
  provider: PaymentProvider,
): { monthly: number; annual: number } {
  if (provider === "creem") {
    const monthly =
      Number.isInteger(row.creem_display_monthly_cents) &&
      (row.creem_display_monthly_cents as number) >= 0
        ? (row.creem_display_monthly_cents as number)
        : row.display_monthly_cents;
    const annual =
      Number.isInteger(row.creem_display_annual_cents) &&
      (row.creem_display_annual_cents as number) >= 0
        ? (row.creem_display_annual_cents as number)
        : row.display_annual_cents;
    return { monthly, annual };
  }
  return {
    monthly: row.display_monthly_cents,
    annual: row.display_annual_cents,
  };
}

/** Load all three plans for display. Values are server-owned. */
export async function loadPlanPrices(): Promise<
  Readonly<Record<PlanKey, PlanPrice>>
> {
  const [rows, provider] = await Promise.all([
    loadActiveRows(),
    getPaymentProvider(),
  ]);
  const byKey = new Map<string, CatalogRow>();
  for (const row of rows ?? [])
    if (isPlanKey(row.plan_key)) byKey.set(row.plan_key, row);

  const result = {} as Record<PlanKey, PlanPrice>;
  for (const planKey of PLAN_KEYS) {
    const row = byKey.get(planKey);
    const amounts = row
      ? displayAmounts(row, provider)
      : {
          monthly: DISPLAY_FALLBACK[planKey].monthly,
          annual: DISPLAY_FALLBACK[planKey].annual,
        };
    result[planKey] = {
      planKey,
      displayMonthlyCents:
        row && Number.isInteger(amounts.monthly)
          ? amounts.monthly
          : DISPLAY_FALLBACK[planKey].monthly,
      displayAnnualCents:
        row && Number.isInteger(amounts.annual)
          ? amounts.annual
          : DISPLAY_FALLBACK[planKey].annual,
      priceId: row?.paddle_price_id?.startsWith("pri_")
        ? row.paddle_price_id
        : null,
    };
  }
  return result;
}

/**
 * Resolve the server price ID for one plan and billing interval. The browser
 * sends only a plan key plus month/year; the actual price ID always comes from
 * the verified catalog. Returns null when the requested interval has no active
 * price, so checkout fails closed instead of silently charging a different
 * period. Defaults to month for callers that predate interval support.
 */
export async function resolvePlanPriceId(
  planKey: PlanKey,
  interval: BillingInterval = "month",
): Promise<string | null> {
  const rows = await loadActiveRows();
  const row = rows?.find((candidate) => candidate.plan_key === planKey);
  if (!row) return null;
  // The legacy paddle_price_id column always points at the monthly price, so
  // it is a safe fallback for month but must never satisfy an annual request.
  const priceId =
    interval === "year"
      ? row.paddle_annual_price_id
      : (row.paddle_monthly_price_id ?? row.paddle_price_id);
  return priceId?.startsWith("pri_") ? priceId : null;
}

/**
 * Resolve the CREEM product ID for a plan and interval. CREEM checkout takes a
 * product (not a price) ID, so the annual product must be a distinct catalog
 * row; an annual request never falls back to the monthly product.
 */
export async function resolvePlanProductId(
  planKey: PlanKey,
  interval: BillingInterval = "month",
): Promise<string | null> {
  const rows = await loadActiveRows();
  const row = rows?.find((candidate) => candidate.plan_key === planKey);
  if (!row) return null;
  const productId =
    interval === "year"
      ? row.creem_annual_product_id
      : row.creem_monthly_product_id;
  return productId?.startsWith("prod_") ? productId : null;
}

/** Provider-aware checkout item resolver; the UI never supplies item IDs. */
export async function resolveCheckoutItem(
  planKey: PlanKey,
  interval: BillingInterval,
  provider: PaymentProvider,
): Promise<string | null> {
  return provider === "creem"
    ? resolvePlanProductId(planKey, interval)
    : resolvePlanPriceId(planKey, interval);
}

/** Format integer cents as the frozen artifact does: "$249", "$1,499". */
export function formatDisplayPrice(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US")}`;
}
