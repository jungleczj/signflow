/**
 * Server-owned SaaS plan entitlements: "which plan grants which feature/quota".
 *
 * Fact source: commercial pricing spec v1.1 (docs/business/saas-pricing-and-unit-economics.md),
 * with the Product Owner's 2026-12-10 override for shop_locations (1 / 3 / 10).
 * The frozen landing artifact is NOT the authority for quota numbers (PO corrected
 * this on 2026-12-10). These values are granted only from a verified Paddle
 * webhook projection; no browser input can raise them.
 *
 * This module is deliberately free of `server-only` and network imports so it
 * can be unit-tested and imported by both webhook and gate code.
 */

export const PLAN_KEYS = ["starter", "growth", "scale"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export const METRIC_KEYS = [
  "shop_locations",
  "seats",
  "new_projects_per_month",
  "ai_image_credits_per_month",
  "raw_signals_per_month",
  "places_enrichments_per_month",
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];
export type QuotaMap = Readonly<Record<MetricKey, number>>;

/**
 * Sentinel for an unlimited quota (Scale seats, PO override 2026-12-10).
 * Never persisted directly: `paddle_entitlements.quota` is `integer >= 0`, so
 * webhook writes map this to STORED_UNLIMITED. Gate logic treats the sentinel
 * as "no cap" instead of a numeric ceiling.
 */
export const UNLIMITED = -1;
export const STORED_UNLIMITED = 2_147_483_647;

/** Map a planning quota to the integer stored in the entitlement projection. */
export function toStoredQuota(value: number): number {
  return value === UNLIMITED ? STORED_UNLIMITED : value;
}

/** Integer quotas. Unknown plans grant nothing; `UNLIMITED` means no cap. */
export const PLAN_ENTITLEMENTS: Readonly<Record<PlanKey, QuotaMap>> = Object.freeze({
  starter: Object.freeze({
    shop_locations: 1,
    seats: 3,
    new_projects_per_month: 10,
    ai_image_credits_per_month: 50,
    raw_signals_per_month: 2000,
    places_enrichments_per_month: 200,
  }),
  growth: Object.freeze({
    shop_locations: 3,
    seats: 10,
    new_projects_per_month: 50,
    ai_image_credits_per_month: 200,
    raw_signals_per_month: 10000,
    places_enrichments_per_month: 1000,
  }),
  scale: Object.freeze({
    shop_locations: 10,
    seats: UNLIMITED,
    new_projects_per_month: 200,
    ai_image_credits_per_month: 600,
    raw_signals_per_month: 50000,
    places_enrichments_per_month: 3000,
  }),
});

/**
 * Feature switches follow the frozen landing artifact's tier hierarchy:
 * Starter = opportunity review inbox; Growth = + client pages & e-signature;
 * Scale = + priority onboarding. Feature access is derived from the plan, never
 * from a client flag.
 */
export const FEATURE_KEYS = [
  "opportunity_review_inbox",
  "client_pages",
  "e_signature",
  "priority_onboarding",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

export const PLAN_FEATURES: Readonly<Record<PlanKey, ReadonlySet<FeatureKey>>> =
  Object.freeze({
    starter: Object.freeze(
      new Set<FeatureKey>(["opportunity_review_inbox"]),
    ),
    growth: Object.freeze(
      new Set<FeatureKey>([
        "opportunity_review_inbox",
        "client_pages",
        "e_signature",
      ]),
    ),
    scale: Object.freeze(
      new Set<FeatureKey>([
        "opportunity_review_inbox",
        "client_pages",
        "e_signature",
        "priority_onboarding",
      ]),
    ),
  });

export function isPlanKey(value: string): value is PlanKey {
  return (PLAN_KEYS as readonly string[]).includes(value);
}

/** Quotas for a plan key, or null for unknown/unsubscribed plans (fail closed). */
export function quotasForPlan(planKey: string): QuotaMap | null {
  return isPlanKey(planKey) ? PLAN_ENTITLEMENTS[planKey] : null;
}

/** Server-authoritative feature check. Unknown plans grant nothing. */
export function planHasFeature(
  planKey: string,
  feature: FeatureKey,
): boolean {
  return isPlanKey(planKey) && PLAN_FEATURES[planKey].has(feature);
}
