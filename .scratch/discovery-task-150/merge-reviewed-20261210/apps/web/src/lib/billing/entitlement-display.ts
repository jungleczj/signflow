/**
 * Front-end display model for the Account tab's plan & usage card.
 * Pure and server-agnostic: it only shapes the server-authoritative payload
 * from /api/billing/entitlements. The browser never computes quotas or plans.
 */

export type EntitlementUsageResponse = Readonly<{
  plan: string | null;
  subscribed: boolean;
  quotas: Readonly<Record<string, number>> | null;
  features: readonly string[];
  balances: Readonly<Record<string, Readonly<{ used: number; reserved: number }>>>;
  usage: Readonly<{ seats: number; shop_locations: number }>;
}>;

export const DISPLAY_METRICS = ["shop_locations", "seats", "new_projects_per_month", "ai_image_credits_per_month"] as const;
export type DisplayMetric = (typeof DISPLAY_METRICS)[number];

export const METRIC_LABELS: Readonly<Record<DisplayMetric, string>> = {
  shop_locations: "Shop locations",
  seats: "Team seats",
  new_projects_per_month: "New projects this month",
  ai_image_credits_per_month: "AI image credits",
};

export const UNLIMITED_SENTINEL = 2_147_483_647;

export type UsageRow = Readonly<{
  metric: DisplayMetric;
  label: string;
  used: number;
  limit: number;
  unlimited: boolean;
  /** 0..1, clamped, for a progress bar. */
  ratio: number;
}>;

export type PlanDisplay = Readonly<{
  planLabel: string;
  rows: readonly UsageRow[];
  features: ReadonlySet<string>;
}>;

const PLAN_LABELS: Readonly<Record<string, string>> = {
  starter: "Starter",
  growth: "Growth",
  scale: "Scale",
};

export function planLabel(plan: string | null): string {
  return plan ? (PLAN_LABELS[plan] ?? plan) : "No active plan";
}

/** Balance "used" includes reserved units so the number never under-counts. */
export function usedFromBalance(
  balance: Readonly<{ used: number; reserved: number }> | undefined,
): number {
  return balance ? balance.used + balance.reserved : 0;
}

/**
 * Build the four rows shown on the Account tab. Ledger-backed metrics use the
 * balance; seats and locations use the real usage counts from the API.
 * Signal and Places metrics are intentionally omitted (no live consumption yet).
 */
export function buildPlanDisplay(
  data: EntitlementUsageResponse | null,
): PlanDisplay | null {
  if (!data || !data.subscribed || !data.quotas) return null;
  const { quotas, balances, usage } = data;
  const usedFor = (metric: DisplayMetric): number => {
    if (metric === "seats") return usage.seats;
    if (metric === "shop_locations") return usage.shop_locations;
    return usedFromBalance(balances[metric]);
  };
  const rows: UsageRow[] = DISPLAY_METRICS.map((metric) => {
    const rawLimit = quotas[metric] ?? 0;
    const unlimited = rawLimit === UNLIMITED_SENTINEL;
    const used = usedFor(metric);
    const ratio = unlimited
      ? 0
      : rawLimit > 0
        ? Math.max(0, Math.min(1, used / rawLimit))
        : 0;
    return {
      metric,
      label: METRIC_LABELS[metric],
      used,
      limit: rawLimit,
      unlimited,
      ratio,
    };
  });
  return {
    planLabel: planLabel(data.plan),
    rows,
    features: new Set(data.features),
  };
}
