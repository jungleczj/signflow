// Pure ledger logic — no IO and no `server-only` import, so it is unit-testable.
// The production Supabase-backed deps live in `usage-ledger-server.ts`.
import type { MetricKey } from "./plan-entitlements";
import {
  applyLedgerEvent,
  decideQuotaAccess,
  type GateMode,
  type LedgerEventKind,
  type QuotaDecision,
} from "./quota-gate";

export type { LedgerEventKind } from "./quota-gate";

/** Billing period key derived in UTC — never from client time. */
export function billingPeriod(at: Date = new Date()): string {
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`;
}

export type LedgerBalance = Readonly<{ used: number; reserved: number }>;

/** Read the derived balance for one metric (used + reserved) from the ledger. */
export async function readBalance(
  deps: UsageLedgerDeps,
  input: { organizationId: number; metric: MetricKey; at?: Date },
): Promise<LedgerBalance> {
  const period = billingPeriod(input.at);
  const events = await deps.readEvents(input.organizationId, input.metric, period);
  return deriveBalance(events);
}

export type UsageLedgerDeps = Readonly<{
  /** Read the org's verified entitlement quota for a metric; null if none. */
  readQuota: (organizationId: number, metric: MetricKey) => Promise<number | null>;
  /** Read all ledger event quantities for (org, metric, period). */
  readEvents: (
    organizationId: number,
    metric: MetricKey,
    period: string,
  ) => Promise<readonly Readonly<{ kind: LedgerEventKind; quantity: number }>[]>;
  /** Append one event. Returns false if the idempotency key already existed. */
  appendEvent: (event: {
    organizationId: number;
    metric: MetricKey;
    kind: LedgerEventKind;
    quantity: number;
    idempotencyKey: string;
    sourceObjectId: string | null;
    period: string;
    providerCostCents: number;
  }) => Promise<boolean>;
}>;

/** Fold append-only events into a balance using the pure, tested transition. */
export function deriveBalance(
  events: readonly Readonly<{ kind: LedgerEventKind; quantity: number }>[],
): LedgerBalance {
  let balance: LedgerBalance = { used: 0, reserved: 0 };
  for (const event of events) {
    const next = applyLedgerEvent(balance, event);
    // A stored ledger must be internally consistent. A corrupt/duplicate event
    // is a data-integrity error: fail closed rather than silently under-count.
    if (next === null) throw new Error("BILLING_LEDGER_INCONSISTENT");
    balance = next;
  }
  return balance;
}

/**
 * Check whether one more billable action is permitted. Server-read quota and
 * server-derived balance only; callers pass no client-controlled numbers.
 */
export async function checkQuota(
  deps: UsageLedgerDeps,
  input: {
    organizationId: number;
    metric: MetricKey;
    requested: number;
    mode: GateMode;
    at?: Date;
    /** Optional server-resolved quota override. `undefined` reads the ledger deps. */
    quota?: number | null;
  },
): Promise<QuotaDecision> {
  const period = billingPeriod(input.at);
  const [readQuota, events] = await Promise.all([
    input.quota !== undefined
      ? Promise.resolve(input.quota)
      : deps.readQuota(input.organizationId, input.metric),
    deps.readEvents(input.organizationId, input.metric, period),
  ]);
  const quota = readQuota;
  const balance = deriveBalance(events);
  return decideQuotaAccess({
    metric: input.metric,
    mode: input.mode,
    quota,
    used: balance.used,
    reserved: balance.reserved,
    requested: input.requested,
  });
}

function normalizeIdempotencyKey(key: string): string {
  if (!/^[A-Za-z0-9_.:-]{8,200}$/.test(key))
    throw new Error("BILLING_IDEMPOTENCY_KEY_INVALID");
  return key;
}

/**
 * Append a usage event once. A replay of the same key is a no-op (returns
 * false), so retries/worker restarts cannot double-count.
 */
export async function recordUsage(
  deps: UsageLedgerDeps,
  input: {
    organizationId: number;
    metric: MetricKey;
    kind: LedgerEventKind;
    quantity: number;
    idempotencyKey: string;
    sourceObjectId?: string | null;
    providerCostCents?: number;
    at?: Date;
  },
): Promise<boolean> {
  return deps.appendEvent({
    organizationId: input.organizationId,
    metric: input.metric,
    kind: input.kind,
    quantity: input.quantity,
    idempotencyKey: normalizeIdempotencyKey(input.idempotencyKey),
    sourceObjectId: input.sourceObjectId ?? null,
    period: billingPeriod(input.at),
    providerCostCents: input.providerCostCents ?? 0,
  });
}
