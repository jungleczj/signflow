/**
 * Normalize a verified CREEM webhook into the shared projection shape.
 * Pure function: no IO, no signature checks and no business decisions here.
 */

import type { WebhookEvent } from "./paddle-projection";

export const CREEM_HANDLED_EVENTS = new Set([
  "checkout.completed",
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
  "refund.created",
  "dispute.created",
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function idOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  const record = asRecord(value);
  return typeof record?.id === "string" ? record.id : null;
}

function isoTime(value: unknown): string | null {
  let milliseconds: number;
  if (typeof value === "number") milliseconds = value;
  else if (typeof value === "string" && value.trim() !== "")
    milliseconds = Number(value);
  else return null;
  if (!Number.isFinite(milliseconds)) return null;
  // CREEM documents created_at as Unix milliseconds; accept seconds too.
  if (milliseconds < 1e12) milliseconds *= 1000;
  const date = new Date(milliseconds);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizedStatus(eventType: string, object: Record<string, unknown>): string {
  if (eventType === "subscription.scheduled_cancel") return "active";
  if (typeof object.status === "string") return object.status;
  if (eventType === "subscription.paid" || eventType === "subscription.active")
    return "active";
  if (eventType === "subscription.canceled" || eventType === "subscription.expired")
    return "canceled";
  if (eventType === "subscription.trialing") return "trialing";
  return "UNKNOWN";
}

/** Return null only for malformed envelopes; unmapped types are reported by eventType. */
export function normalizeCreemEvent(payload: unknown): WebhookEvent | null {
  const envelope = asRecord(payload);
  const object = asRecord(envelope?.object);
  if (!envelope || !object) return null;
  const eventId = envelope.id;
  const eventType = envelope.eventType;
  const occurredAt = isoTime(envelope.created_at);
  if (
    typeof eventId !== "string" ||
    !eventId.startsWith("evt_") ||
    typeof eventType !== "string" ||
    !occurredAt
  )
    return null;

  const metadata = asRecord(object.metadata) ?? {};
  const customData: Record<string, unknown> = { ...metadata };
  // request_id is always server-generated in createCreemCheckout. It is the
  // fallback correlation key when a lifecycle event omits metadata.
  if (
    typeof customData.checkoutRef !== "string" &&
    typeof envelope.request_id === "string"
  )
    customData.checkoutRef = envelope.request_id;
  if (
    typeof customData.checkoutRef !== "string" &&
    typeof object.request_id === "string"
  )
    customData.checkoutRef = object.request_id;

  const isSubscriptionEvent = eventType.startsWith("subscription.");
  const subscriptionId = isSubscriptionEvent
    ? idOf(object.id)
    : idOf(object.subscription);
  const lastTransaction = asRecord(object.last_transaction);
  const order = asRecord(object.order);
  const transactionId =
    (isSubscriptionEvent
      ? idOf(object.last_transaction_id) ?? idOf(lastTransaction?.id)
      : idOf(order?.transaction) ??
        idOf(object.last_transaction_id) ??
        idOf(lastTransaction?.id)) ?? idOf(object.id);
  const productId = idOf(object.product);
  const units = typeof object.units === "number" ? object.units : 1;
  const period = asRecord(object.current_period) ?? object;
  const subscription = asRecord(object.subscription);
  const periodEndCandidate =
    object.current_period_end_date ??
    period.current_period_end_date ??
    subscription?.current_period_end_date;
  const currentPeriodEnd =
    typeof periodEndCandidate === "string" ? periodEndCandidate : undefined;
  const customerId = idOf(object.customer);

  return {
    eventId,
    eventType,
    occurredAt,
    provider: "creem",
    data: {
      id: isSubscriptionEvent ? subscriptionId ?? undefined : transactionId ?? undefined,
      customData,
      items: productId
        ? [{ priceId: productId, quantity: units }]
        : undefined,
      status: isSubscriptionEvent ? normalizedStatus(eventType, object) : undefined,
      customerId: customerId ?? undefined,
      currentPeriodEnd,
      transactionId: transactionId ?? undefined,
      subscriptionId: subscriptionId ?? undefined,
    },
  };
}
