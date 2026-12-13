import "server-only";

import { createAppAdminSupabaseClient } from "../supabase/app-admin";
import { getPaddleEnvironment } from "./paddle-runtime";
import type { MetricKey } from "./plan-entitlements";
import type { LedgerEventKind, UsageLedgerDeps } from "./usage-ledger";

type LedgerRow = Readonly<{
  metric_key: string;
  event_kind: string;
  quantity: number;
}>;

function isMetricKey(value: string): value is MetricKey {
  return [
    "shop_locations", "seats", "new_projects_per_month",
    "ai_image_credits_per_month", "raw_signals_per_month",
    "places_enrichments_per_month",
  ].includes(value);
}
function isLedgerKind(value: string): value is LedgerEventKind {
  return value === "RESERVE" || value === "SETTLE" || value === "RELEASE";
}

/**
 * Production deps using the service-role `api` view (never client-side).
 * Quotas come only from verified webhook projections; ledger events are
 * append-only with a unique (organization_id, idempotency_key) gate.
 */
export function createUsageLedgerDeps(): UsageLedgerDeps {
  const admin = createAppAdminSupabaseClient();
  return {
    async readQuota(organizationId, metric) {
      const { data, error } = await admin
        .from("paddle_entitlements")
        .select("metric_key, quota")
        .eq("organization_id", organizationId)
        .eq("environment", await getPaddleEnvironment())
        .eq("metric_key", metric)
        .limit(1);
      if (error) throw new Error("BILLING_ENTITLEMENT_READ_FAILED");
      const row = (data ?? [])[0];
      return row && Number.isInteger(row.quota) ? (row.quota as number) : null;
    },
    async readEvents(organizationId, metric, period) {
      const { data, error } = await admin
        .from("billing_usage_events")
        .select("metric_key, event_kind, quantity")
        .eq("organization_id", organizationId)
        .eq("metric_key", metric)
        .eq("billing_period", period);
      if (error) throw new Error("BILLING_LEDGER_READ_FAILED");
      const result: { kind: LedgerEventKind; quantity: number }[] = [];
      for (const raw of (data ?? []) as LedgerRow[]) {
        if (!isMetricKey(raw.metric_key) || !isLedgerKind(raw.event_kind))
          throw new Error("BILLING_LEDGER_INVALID");
        if (!Number.isSafeInteger(raw.quantity) || raw.quantity < 1)
          throw new Error("BILLING_LEDGER_INVALID");
        result.push({ kind: raw.event_kind, quantity: raw.quantity });
      }
      return result;
    },
    async appendEvent(event) {
      const { error } = await admin.from("billing_usage_events").insert({
        organization_id: event.organizationId,
        metric_key: event.metric,
        event_kind: event.kind,
        quantity: event.quantity,
        idempotency_key: event.idempotencyKey,
        source_object_id: event.sourceObjectId,
        billing_period: event.period,
        provider_cost_cents: event.providerCostCents,
      });
      if (!error) return true;
      // 23505 = unique violation on (organization_id, idempotency_key).
      if ((error as { code?: string }).code === "23505") return false;
      throw new Error("BILLING_LEDGER_WRITE_FAILED");
    },
  };
}
