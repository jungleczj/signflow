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
  /** Defaults to paddle; Creem events are normalized into this same shape. */
  provider?: "paddle" | "creem";
  data: Readonly<{
    id?: string;
    customData?: Readonly<Record<string, unknown>>;
    items?: readonly Readonly<{ priceId?: string; quantity?: number }>[];
    status?: string;
    customerId?: string;
    currentPeriodEnd?: string;
    /** Subscription lifecycle events can echo the causing transaction's id. */
    transactionId?: string;
    /** A completed checkout echoes the subscription it created (recurring plans). */
    subscriptionId?: string;
    /** Provider management links (Paddle supplies these on subscription events). */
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
}>;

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

function onlyItemForPrice(event: WebhookEvent, priceId: string): number {
  const matches = (event.data.items ?? []).filter(
    (item) => item.priceId === priceId,
  );
  if (matches.length !== 1)
    throw new ProjectionError("PADDLE_BILLED_ITEM_MISMATCH");
  const quantity = matches[0].quantity;
  // A plan checkout is exactly one subscription unit. A larger billed
  // quantity is a different product shape and must not grant plan quotas.
  if (quantity !== 1)
    throw new ProjectionError("PADDLE_BILLED_QUANTITY_INVALID");
  return quantity;
}

const CREEM_SUBSCRIPTION_EVENTS = new Set([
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
]);

function providerOf(event: WebhookEvent): "paddle" | "creem" {
  return event.provider ?? "paddle";
}

/** Map a CREEM checkout completion onto the shared transaction decision. */
function canonicalEventType(event: WebhookEvent): string {
  return providerOf(event) === "creem" && event.eventType === "checkout.completed"
    ? "transaction.completed"
    : event.eventType;
}

function isSubscriptionEvent(event: WebhookEvent): boolean {
  const type = canonicalEventType(event);
  return providerOf(event) === "creem"
    ? CREEM_SUBSCRIPTION_EVENTS.has(type)
    : type === "subscription.created" ||
        type === "subscription.updated" ||
        type === "subscription.canceled";
}

function validTransactionId(
  provider: "paddle" | "creem",
  id?: string,
): id is string {
  if (!id) return false;
  return provider === "creem"
    ? /^(tran_|txn_|tx_|ch_)[A-Za-z0-9_-]+$/.test(id)
    : /^txn_/.test(id);
}

function validCustomerId(
  provider: "paddle" | "creem",
  id?: string,
): id is string {
  if (!id) return false;
  return provider === "creem"
    ? /^(cust_|ctm_)[A-Za-z0-9_-]+$/.test(id)
    : /^ctm_/.test(id);
}

function projectionError(
  provider: "paddle" | "creem",
  paddleCode: string,
  creemCode: string,
): ProjectionError {
  return new ProjectionError(provider === "creem" ? creemCode : paddleCode);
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
  /** Fallback for CREEM events without checkout metadata but with a known subscription id. */
  resolveIntentBySubscription?: (
    subscriptionId: string,
  ) => Promise<PurchaseIntent | null>;
  alreadyCommitted: (eventId: string) => Promise<boolean>;
}

export function decideProjection(
  event: WebhookEvent,
  dependencies: ProjectionDependencies,
): Promise<ProjectionAction> {
  const {
    resolveIntent,
    resolveIntentByTransaction,
    resolveIntentBySubscription,
    alreadyCommitted,
  } = dependencies;
  return (async () => {
    const provider = providerOf(event);
    const eventType = canonicalEventType(event);
    if (!event.eventId || !/^evt_/.test(event.eventId))
      throw new ProjectionError("PADDLE_EVENT_ID_INVALID");
    if (await alreadyCommitted(event.eventId))
      return { kind: "IGNORE", reason: "EVENT_ALREADY_COMMITTED" };

    const subscriptionLike = isSubscriptionEvent(event);
    const ref = checkoutRefOf(event);
    let intent: PurchaseIntent | null = null;
    if (ref) {
      intent = await resolveIntent(ref);
    } else if (subscriptionLike) {
      // Subscription events carry the causing transaction id or the provider
      // subscription id instead of checkout metadata. Both are recorded by the
      // completed checkout, so an unknown reference can be retried safely.
      const txnId = event.data.transactionId;
      if (
        txnId &&
        validTransactionId(provider, txnId) &&
        resolveIntentByTransaction
      )
        intent = await resolveIntentByTransaction(txnId);
      if (
        !intent &&
        event.data.id &&
        /^sub_/.test(event.data.id) &&
        resolveIntentBySubscription
      )
        intent = await resolveIntentBySubscription(event.data.id);
    }
    if (!ref && !intent)
      return { kind: "IGNORE", reason: "NO_CHECKOUT_REFERENCE" };
    if (!intent)
      return { kind: "IGNORE", reason: "UNKNOWN_CHECKOUT_REFERENCE" };
    if (intent.status === "EXPIRED")
      return { kind: "IGNORE", reason: "INTENT_EXPIRED" };
    // Subscription entities don't always echo the billed items. Only enforce
    // the price/product match when items are actually present on the event.
    const billedItems = event.data.items;
    if (billedItems && billedItems.length > 0) {
      if (intent.priceId !== billedItems[0]?.priceId)
        throw projectionError(
          provider,
          "PADDLE_PRICE_MISMATCH",
          "CREEM_PRODUCT_MISMATCH",
        );
    }

    if (eventType === "transaction.completed") {
      if (intent.status === "COMPLETED")
        return { kind: "IGNORE", reason: "INTENT_ALREADY_COMPLETED" };
      // Quantity is authoritative from the provider-billed line item, and must
      // be exactly one subscription unit for a plan checkout.
      onlyItemForPrice(event, intent.priceId);
      const quotas = PLAN_QUOTAS[intent.planKey];
      if (!quotas) throw new ProjectionError("PADDLE_PLAN_QUOTAS_MISSING");
      const providerTransactionId = event.data.id;
      if (!validTransactionId(provider, providerTransactionId))
        throw projectionError(
          provider,
          "PADDLE_TRANSACTION_ID_INVALID",
          "CREEM_TRANSACTION_ID_INVALID",
        );
      // A recurring checkout creates a subscription with the completed
      // transaction and echoes its id and customer. Persist it here so the
      // subscription row exists even if a separate lifecycle event is missed.
      const txnSubscriptionId = event.data.subscriptionId;
      const txnCustomerId = event.data.customerId;
      const subscription =
        txnSubscriptionId &&
        /^sub_/.test(txnSubscriptionId) &&
        validCustomerId(provider, txnCustomerId)
          ? {
              providerSubscriptionId: txnSubscriptionId,
              providerCustomerId: txnCustomerId!,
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

    if (subscriptionLike) {
      const providerSubscriptionId = event.data.id;
      if (!providerSubscriptionId || !/^sub_/.test(providerSubscriptionId))
        throw projectionError(
          provider,
          "PADDLE_SUBSCRIPTION_ID_INVALID",
          "CREEM_SUBSCRIPTION_ID_INVALID",
        );
      const providerCustomerId = event.data.customerId;
      if (!validCustomerId(provider, providerCustomerId))
        throw projectionError(
          provider,
          "PADDLE_CUSTOMER_ID_INVALID",
          "CREEM_CUSTOMER_ID_INVALID",
        );
      return {
        kind: "SYNC_SUBSCRIPTION",
        organizationId: intent.organizationId,
        providerSubscriptionId,
        providerCustomerId: providerCustomerId!,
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
