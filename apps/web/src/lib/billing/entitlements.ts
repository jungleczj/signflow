// Pure entitlement snapshot logic: resolve an organization's active plan and
// the features/quotas it grants. No IO; Supabase-backed deps live in the
// `*-server` module. Plan comes only from a COMPLETED purchase intent projected
// by the verified webhook — never from client input.
import {
  PLAN_ENTITLEMENTS,
  PLAN_FEATURES,
  isPlanKey,
  UNLIMITED,
  type FeatureKey,
  type MetricKey,
  type PlanKey,
} from "./plan-entitlements";

export type EntitlementSnapshot = Readonly<{
  planKey: PlanKey | null;
  /** Quotas granted by the plan. null plan => all zero (display only). */
  quotas: Readonly<Record<MetricKey, number>> | null;
  features: ReadonlySet<FeatureKey>;
  /** True when a verified COMPLETED intent exists for this org. */
  subscribed: boolean;
}>;

export type EntitlementDeps = Readonly<{
  /** Latest COMPLETED intent plan_key in the sandbox environment, or null. */
  readCompletedPlan: (organizationId: number) => Promise<string | null>;
  /**
   * Latest subscription status for the org, or null when no subscription has
   * ever been recorded. Optional so legacy/one-time callers keep the original
   * intent-only behaviour (no lockout). A canceled / past_due subscription
   * revokes the paid snapshot; a missing record stays subscribed.
   */
  readSubscriptionStatus?: (
    organizationId: number,
  ) => Promise<string | null>;
}>;

const REVOKED_SUBSCRIPTION_STATUSES = new Set(["canceled", "past_due", "paused"]);

export function subscriptionGrantsAccess(status: string | null): boolean {
  if (status === null) return true; // no subscription record => no-lockout
  return !REVOKED_SUBSCRIPTION_STATUSES.has(status.trim().toLowerCase());
}

const NO_QUOTAS = Object.freeze(
  Object.fromEntries(
    Object.keys(PLAN_ENTITLEMENTS.starter).map((key) => [key, 0]),
  ),
) as Readonly<Record<MetricKey, number>>;

export async function loadEntitlementSnapshot(
  deps: EntitlementDeps,
  organizationId: number,
): Promise<EntitlementSnapshot> {
  const rawPlan = await deps.readCompletedPlan(organizationId);
  const requestedPlan = rawPlan && isPlanKey(rawPlan) ? rawPlan : null;
  const status = deps.readSubscriptionStatus
    ? await deps.readSubscriptionStatus(organizationId)
    : null;
  // A canceled subscription must not keep granting paid quotas even while the
  // COMPLETED intent row remains as the purchase audit trail.
  const active = requestedPlan !== null && subscriptionGrantsAccess(status);
  const planKey = active ? requestedPlan : null;
  return {
    planKey,
    quotas: planKey ? PLAN_ENTITLEMENTS[planKey] : NO_QUOTAS,
    features: planKey ? PLAN_FEATURES[planKey] : new Set<FeatureKey>(),
    subscribed: planKey !== null,
  };
}

/** Server-authoritative feature gate for a resolved snapshot. */
export function snapshotHasFeature(
  snapshot: EntitlementSnapshot,
  feature: FeatureKey,
): boolean {
  return snapshot.features.has(feature);
}

/** Quota for a metric from a snapshot; UNLIMITED preserved for cap logic. */
export function snapshotQuota(
  snapshot: EntitlementSnapshot,
  metric: MetricKey,
): number {
  return snapshot.quotas?.[metric] ?? 0;
}

export { UNLIMITED };
