// Composed server-side access control: resolve the org's plan, derive the
// current ledger balance, and decide one action — all from server-owned data.
// Pure composition over tested modules; IO deps injected.
import {
  loadEntitlementSnapshot,
  snapshotHasFeature,
  snapshotQuota,
  type EntitlementDeps,
} from "./entitlements";
import { checkQuota, recordUsage, type UsageLedgerDeps } from "./usage-ledger";
import type { FeatureKey, MetricKey } from "./plan-entitlements";
import type { GateMode, QuotaDecision } from "./quota-gate";

export type AccessControlDeps = Readonly<{
  entitlement: EntitlementDeps;
  ledger: UsageLedgerDeps;
  mode: GateMode;
}>;

export type AccessContext = Readonly<{
  organizationId: number;
  at?: Date;
}>;

/**
 * Check one billable action. `feature` (when provided) is a hard server gate:
 * a plan that lacks it is denied in enforce mode and flagged in shadow mode.
 */
export async function checkAccess(
  deps: AccessControlDeps,
  context: AccessContext,
  action: {
    metric: MetricKey;
    requested: number;
    feature?: FeatureKey;
  },
): Promise<QuotaDecision & { featureAllowed: boolean }> {
  const snapshot = await loadEntitlementSnapshot(
    deps.entitlement,
    context.organizationId,
  );
  const featureAllowed =
    action.feature === undefined ||
    snapshotHasFeature(snapshot, action.feature);

  const quota = snapshot.subscribed
    ? snapshotQuota(snapshot, action.metric)
    : null; // no verified subscription => null, gate decides shadow/enforce

  const decision = await checkQuota(deps.ledger, {
    organizationId: context.organizationId,
    metric: action.metric,
    requested: action.requested,
    mode: deps.mode,
    at: context.at,
    // Pass the plan-resolved quota explicitly. The snapshot is the single
    // authority; the ledger deps' readQuota is only a fallback for direct use.
    quota,
  });

  // Feature denial is folded into the decision: in shadow mode we still allow
  // but flag; in enforce mode the action is blocked.
  const featureBlocks = !featureAllowed;
  return {
    ...decision,
    featureAllowed,
    allowed: decision.allowed && (featureBlocks ? deps.mode === "shadow" : true),
    wouldBlock: decision.wouldBlock || featureBlocks,
    reason: featureBlocks && deps.mode === "enforce"
      ? "NO_ENTITLEMENT"
      : decision.reason,
  };
}

/** Record a single successful billable action (one-shot SETTLE with a reserve). */
export async function recordActionUsage(
  deps: AccessControlDeps,
  context: AccessContext,
  action: {
    metric: MetricKey;
    quantity: number;
    idempotencyKey: string;
    sourceObjectId?: string | null;
    providerCostCents?: number;
  },
): Promise<boolean> {
  // RESERVE + SETTLE with paired keys: SETTLE consumes the reservation so the
  // balance ends in `used`, and replays are idempotent.
  const reserved = await recordUsage(deps.ledger, {
    organizationId: context.organizationId,
    metric: action.metric,
    kind: "RESERVE",
    quantity: action.quantity,
    idempotencyKey: `reserve:${action.idempotencyKey}`,
    sourceObjectId: action.sourceObjectId,
    at: context.at,
  });
  if (!reserved) return false; // replay
  return recordUsage(deps.ledger, {
    organizationId: context.organizationId,
    metric: action.metric,
    kind: "SETTLE",
    quantity: action.quantity,
    idempotencyKey: `settle:${action.idempotencyKey}`,
    sourceObjectId: action.sourceObjectId,
    providerCostCents: action.providerCostCents,
    at: context.at,
  });
}
