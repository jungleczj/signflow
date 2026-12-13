/**
 * Paddle webhook -> local projection decisions (ADR-0003).
 *
 * Pure logic: given a verified event and the current local state, decide the
 * idempotent outcome. No IO, no network, no card data. The organization and
 * entitlement quantities are NEVER read from client-controlled custom_data:
 * the opaque checkoutRef resolves a server-created purchase intent, and the
 * paid quantity comes from the provider-billed items matched against the
 * server-configured price ID.
 */

// Deployment default. Environment-aware callers use getPaddleEnvironment()
// from paddle-runtime so a DB switch can override this without a redeploy.
export const PADDLE_ENVIRONMENT = "sandbox" as const;

export type WebhookEvent = Readonly<{
  eventId: string;
  eventType: string;
  occurredAt: string;
  data: Readonly<{
    id?: string;
    customData?: Readonly<Record<string, unknown>>;
    items?: readonly Readonly<{ priceId?: string; quantity?: number }>[];
    status?: string;
    customerId?: string;
    currentPeriodEnd?: string;
    /** Paddle subscription.created carries the causing transaction's id. */
    transactionId?: string;
    /** transaction.completed echoes the subscription it created (recurring plans). */
    subscriptionId?: string;
    /** Paddle subscription management links (cancel / update / view). */
    managementUrls?: Readonly<Record<string, string>>;
  }>;
}>;

export type PurchaseIntent = Readonly<{
  checkoutRef: string;
  organizationId: string;
  priceId: string;
  planKey: string;
  status: "PENDING" | "COMPLETED" | "EXPIRED";
  providerTransactionId: string | null;
  /** Server-chosen period; null on legacy intents that predate the column. */
  billingInterval?: "month" | "year" | null;
}>;

/** Paddle checkout bills one unit for a month plan and twelve for a year plan. */
export const EXPECTED_BILLED_QUANTITY: Readonly<Record<"month" | "year", number>> =
  Object.freeze({ month: 1, year: 12 });

export type ProjectionAction =
  | Readonly<{ kind: "IGNORE"; reason: string }>
  | Readonly<{
      kind: "COMPLETE_TRANSACTION";
      organizationId: string;
      checkoutRef: string;
      providerTransactionId: string;
      providerEventId: string;
      planKey: string;
      priceId: string;
      quotaByMetric: Readonly<Record<string, number>>;
      /** Present when Paddle created a subscription for a recurring plan. */
      subscription: Readonly<{
        providerSubscriptionId: string;
        providerCustomerId: string;
        status: string;
        currentPeriodEnd: string | null;
        managementUrls: Readonly<Record<string, string>> | null;
      }> | null;
    }>
  | Readonly<{
      kind: "SYNC_SUBSCRIPTION";
      organizationId: string;
      providerSubscriptionId: string;
      providerCustomerId: string;
      priceId: string;
      /** Server-owned plan key, mirrored onto the subscription row. */
      planKey: string;
      status: string;
      currentPeriodEnd: string | null;
      providerEventId: string;
      managementUrls: Readonly<Record<string, string>> | null;
    }>;

export class ProjectionError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "ProjectionError";
  }
}

/**
 * A transaction entity carries no billing period; only subscription.* events
 * do. When mirroring a subscription from a completed transaction, keep the
 * period already stored by a preceding subscription.created/updated event
 * instead of overwriting it with null.
 */
export function mergeCurrentPeriodEnd(
  incoming: string | null | undefined,
  existing: string | null | undefined,
): string | null {
  return incoming ?? existing ?? null;
}

/**
 * Entitlement quotas are server-owned, keyed by the plan, never by the client.
 * Re-exported from the single fact source (`plan-entitlements`) so the webhook
 * projection and the consumption gate cannot drift. `UNLIMITED` is mapped to a
 * non-negative integer here because `paddle_entitlements.quota` is `integer >= 0`.
 */
import {
  PLAN_ENTITLEMENTS,
  toStoredQuota,
  type MetricKey,
} from "./plan-entitlements";

export const PLAN_QUOTAS: Readonly<
  Record<string, Readonly<Record<string, number>>>
> = Object.freeze(
  Object.fromEntries(
    Object.entries(PLAN_ENTITLEMENTS).map(([plan, quotas]) => [
      plan,
      Object.freeze(
        Object.fromEntries(
          (Object.keys(quotas) as MetricKey[]).map((key) => [
            key,
            toStoredQuota(quotas[key]),
          ]),
        ),
      ),
    ]),
  ),
);

function checkoutRefOf(event: WebhookEvent): string | null {
  const ref = event.data.customData?.checkoutRef;
  return typeof ref === "string" && /^pci_[0-9a-f]{32}$/.test(ref) ? ref : null;
}

function onlyItemForPrice(
  event: WebhookEvent,
  priceId: string,
  expectedQuantity: number,
): number {
  const matches = (event.data.items ?? []).filter(
    (item) => item.priceId === priceId,
  );
  if (matches.length !== 1)
    throw new ProjectionError("PADDLE_BILLED_ITEM_MISMATCH");
  const quantity = matches[0].quantity;
  // The billed quantity must match the period recorded on the server intent.
  // Monthly plans bill one unit; annual plans bill twelve monthly-equivalent
  // units. The annual Paddle price itself fixes quantity at 12, so a smaller
  // billed quantity cannot be produced by a legitimate checkout.
  if (quantity !== expectedQuantity)
    throw new ProjectionError("PADDLE_BILLED_QUANTITY_INVALID");
  return quantity;
}

/**
 * Decide the projection for a verified event. `alreadyCommitted` models the
 * unique (environment, provider_event_id) gate: a replay resolves to IGNORE
 * with no new business effect.
 */
export interface ProjectionDependencies {
  resolveIntent: (checkoutRef: string) => Promise<PurchaseIntent | null>;
  /** Resolve an intent by the provider transaction id a subscription was created from. */
  resolveIntentByTransaction?: (
    transactionId: string,
  ) => Promise<PurchaseIntent | null>;
  alreadyCommitted: (eventId: string) => Promise<boolean>;
}

export function decideProjection(
  event: WebhookEvent,
  dependencies: ProjectionDependencies,
): Promise<ProjectionAction> {
  const { resolveIntent, resolveIntentByTransaction, alreadyCommitted } =
    dependencies;
  return (async () => {
    if (!event.eventId || !/^evt_/.test(event.eventId))
      throw new ProjectionError("PADDLE_EVENT_ID_INVALID");
    if (await alreadyCommitted(event.eventId))
      return { kind: "IGNORE", reason: "EVENT_ALREADY_COMMITTED" };

    const isSubscriptionEvent =
      event.eventType === "subscription.created" ||
      event.eventType === "subscription.updated" ||
      event.eventType === "subscription.canceled";

    const ref = checkoutRefOf(event);
    let intent: PurchaseIntent | null = null;
    if (ref) {
      intent = await resolveIntent(ref);
    } else if (isSubscriptionEvent && resolveIntentByTransaction) {
      // Paddle subscription events carry the causing transaction id instead of
      // the checkout custom_data. Match it back to the intent recorded when the
      // transaction completed. Unknown references are retried by Paddle.
      const txnId = event.data.transactionId;
      if (txnId && /^txn_/.test(txnId))
        intent = await resolveIntentByTransaction(txnId);
    }
    if (!ref && !intent)
      return { kind: "IGNORE", reason: "NO_CHECKOUT_REFERENCE" };
    if (!intent)
      return { kind: "IGNORE", reason: "UNKNOWN_CHECKOUT_REFERENCE" };
    if (intent.status === "EXPIRED")
      return { kind: "IGNORE", reason: "INTENT_EXPIRED" };
    // Subscription entities don't always echo the billed items. Only enforce
    // the price match when items are actually present on the event.
    const billedItems = event.data.items;
    if (billedItems && billedItems.length > 0) {
      if (intent.priceId !== billedItems[0]?.priceId)
        throw new ProjectionError("PADDLE_PRICE_MISMATCH");
    }

    if (event.eventType === "transaction.completed") {
      if (intent.status === "COMPLETED")
        return { kind: "IGNORE", reason: "INTENT_ALREADY_COMPLETED" };
      // Quantity is authoritative from the provider-billed line item and must
      // match the server-chosen period. Legacy intents without an interval
      // default to the month shape (one unit).
      const expectedQuantity =
        EXPECTED_BILLED_QUANTITY[intent.billingInterval ?? "month"];
      onlyItemForPrice(event, intent.priceId, expectedQuantity);
      const quotas = PLAN_QUOTAS[intent.planKey];
      if (!quotas) throw new ProjectionError("PADDLE_PLAN_QUOTAS_MISSING");
      const providerTransactionId = event.data.id;
      if (!providerTransactionId || !/^txn_/.test(providerTransactionId))
        throw new ProjectionError("PADDLE_TRANSACTION_ID_INVALID");
      // Recurring checkouts make Paddle create a subscription alongside the
      // completed transaction, and the transaction entity echoes its id and
      // customer id. Persist it here so the subscription row exists even when
      // a separate subscription.* event is never delivered/retried. One-time
      // transactions have no subscription id and are intentionally skipped.
      const txnSubscriptionId = event.data.subscriptionId;
      const txnCustomerId = event.data.customerId;
      const subscription =
        txnSubscriptionId &&
        /^sub_/.test(txnSubscriptionId) &&
        txnCustomerId &&
        /^ctm_/.test(txnCustomerId)
          ? {
              providerSubscriptionId: txnSubscriptionId,
              providerCustomerId: txnCustomerId,
              status: "active",
              currentPeriodEnd: event.data.currentPeriodEnd ?? null,
              managementUrls: event.data.managementUrls ?? null,
            }
          : null;
      return {
        kind: "COMPLETE_TRANSACTION",
        organizationId: intent.organizationId,
        checkoutRef: intent.checkoutRef,
        providerTransactionId,
        providerEventId: event.eventId,
        planKey: intent.planKey,
        priceId: intent.priceId,
        quotaByMetric: quotas,
        subscription,
      };
    }

    if (
      event.eventType === "subscription.created" ||
      event.eventType === "subscription.updated" ||
      event.eventType === "subscription.canceled"
    ) {
      const providerSubscriptionId = event.data.id;
      if (!providerSubscriptionId || !/^sub_/.test(providerSubscriptionId))
        throw new ProjectionError("PADDLE_SUBSCRIPTION_ID_INVALID");
      const providerCustomerId = event.data.customerId;
      if (!providerCustomerId || !/^ctm_/.test(providerCustomerId))
        throw new ProjectionError("PADDLE_CUSTOMER_ID_INVALID");
      return {
        kind: "SYNC_SUBSCRIPTION",
        organizationId: intent.organizationId,
        providerSubscriptionId,
        providerCustomerId,
        priceId: intent.priceId,
        planKey: intent.planKey,
        status: event.data.status ?? "UNKNOWN",
        currentPeriodEnd: event.data.currentPeriodEnd ?? null,
        providerEventId: event.eventId,
        managementUrls: event.data.managementUrls ?? null,
      };
    }

    return { kind: "IGNORE", reason: "UNHANDLED_EVENT_TYPE" };
  })();
}
