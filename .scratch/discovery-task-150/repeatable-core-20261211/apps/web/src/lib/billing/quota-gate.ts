/**
 * Deterministic quota decision logic for SignFlow plan entitlements.
 *
 * Pure module: no IO, no network, no clock. It answers one question — may an
 * organization perform one more billable action? — from server-owned inputs.
 *
 * Three modes:
 *  - `shadow`: record intended usage but never block.
 *  - `enforce_subscribers` (current): organizations WITH a verified subscription
 *    are blocked when their quota is exceeded; organizations without one (or
 *    with no entitlement for the metric) keep the legacy no-lockout behaviour
 *    and are allowed. This lets paying plans be truly enforced without locking
 *    out existing free/browsing users.
 *  - `enforce`: a missing/insufficient entitlement blocks everyone. Reserved for
 *    full GA after the no-lockout population has been migrated.
 *
 * Balances are derived from the append-only usage ledger, never from a mutable
 * counter. UNLIMITED (Scale seats) is a sentinel meaning "no cap".
 */
import { UNLIMITED, type MetricKey } from "./plan-entitlements";

export type GateMode = "shadow" | "enforce_subscribers" | "enforce";

export type QuotaDecision = Readonly<{
  metric: MetricKey;
  mode: GateMode;
  allowed: boolean;
  /** True when enforce mode would have blocked. Drives shadow-mode telemetry. */
  wouldBlock: boolean;
  quota: number;
  used: number;
  reserved: number;
  requested: number;
  /** UNLIMITED sentinel or a non-negative integer. */
  remaining: number;
  reason:
    | "ALLOWED"
    | "UNLIMITED"
    | "QUOTA_EXCEEDED"
    | "NO_ENTITLEMENT"
    | "INVALID_REQUEST";
}>;

export type QuotaInput = Readonly<{
  metric: MetricKey;
  mode: GateMode;
  /** null = no verified entitlement for this organization. */
  quota: number | null;
  /** Already settled usage in the current billing period. */
  used: number;
  /** Outstanding reservations in the current billing period. */
  reserved: number;
  /** Units this action would consume; must be a positive integer. */
  requested: number;
}>;

function normalizeCount(value: number): number | null {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/**
 * Whether this mode denies an action that would otherwise be blocked.
 * `enforce_subscribers` only denies organizations with a verified entitlement,
 * preserving the no-lockout behaviour for free/browsing users.
 */
function modeBlocks(mode: GateMode, hasEntitlement: boolean): boolean {
  if (mode === "shadow") return false;
  if (mode === "enforce") return true;
  return hasEntitlement; // enforce_subscribers
}

/**
 * Decide a single action. Never mutates inputs; identical inputs → identical
 * output. This function is the trust boundary: callers must pass a server-read
 * quota, never a client value.
 */
export function decideQuotaAccess(input: QuotaInput): QuotaDecision {
  const { metric, mode, quota, used, reserved, requested } = input;
  const base = { metric, mode, used, reserved, requested } as const;

  const cleanUsed = normalizeCount(used);
  const cleanReserved = normalizeCount(reserved);
  if (
    cleanUsed === null ||
    cleanReserved === null ||
    !Number.isSafeInteger(requested) ||
    requested < 1
  ) {
    return {
      ...base,
      allowed: false,
      wouldBlock: true,
      quota: quota ?? UNLIMITED,
      remaining: 0,
      reason: "INVALID_REQUEST",
    };
  }

  // No verified subscription: shadow and enforce_subscribers record and allow;
  // full enforce denies.
  if (quota === null) {
    return {
      ...base,
      allowed: !modeBlocks(mode, false),
      wouldBlock: true,
      quota: UNLIMITED,
      remaining: 0,
      reason: "NO_ENTITLEMENT",
    };
  }

  if (quota === UNLIMITED) {
    return {
      ...base,
      allowed: true,
      wouldBlock: false,
      quota: UNLIMITED,
      remaining: UNLIMITED,
      reason: "UNLIMITED",
    };
  }

  const cleanQuota = normalizeCount(quota);
  if (cleanQuota === null) {
    return {
      ...base,
      allowed: false,
      wouldBlock: true,
      quota: UNLIMITED,
      remaining: 0,
      reason: "INVALID_REQUEST",
    };
  }

  const projected = cleanUsed + cleanReserved + requested;
  const remaining = Math.max(0, cleanQuota - cleanUsed - cleanReserved);
  const exceeded = projected > cleanQuota;
  return {
    ...base,
    allowed: exceeded ? !modeBlocks(mode, true) : true,
    wouldBlock: exceeded,
    quota: cleanQuota,
    remaining,
    reason: exceeded ? "QUOTA_EXCEEDED" : "ALLOWED",
  };
}

export type LedgerEventKind = "RESERVE" | "SETTLE" | "RELEASE";

/**
 * Apply an append-only ledger event to a running balance. RELEASE must not
 * exceed outstanding reservations; SETTLE converts a reservation to usage.
 * Returns null when the transition is invalid (caller rejects, no write).
 */
export function applyLedgerEvent(
  balance: Readonly<{ used: number; reserved: number }>,
  event: Readonly<{ kind: LedgerEventKind; quantity: number }>,
): { used: number; reserved: number } | null {
  const used = normalizeCount(balance.used);
  const reserved = normalizeCount(balance.reserved);
  const quantity = normalizeCount(event.quantity);
  if (used === null || reserved === null || quantity === null || quantity < 1)
    return null;

  if (event.kind === "RESERVE")
    return { used, reserved: reserved + quantity };
  if (event.kind === "RELEASE") {
    if (quantity > reserved) return null;
    return { used, reserved: reserved - quantity };
  }
  // SETTLE: consume a reservation into settled usage.
  if (quantity > reserved) return null;
  return { used: used + quantity, reserved: reserved - quantity };
}
