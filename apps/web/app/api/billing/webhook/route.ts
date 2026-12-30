import { createHash } from "node:crypto";

import { NextRequest } from "next/server";

import { readPaddleRuntimeConfig } from "../../../../src/lib/billing/paddle-runtime";
import { handleCreemWebhook } from "../../../../src/lib/billing/creem-webhook-handler";
import { decidePriceProjection } from "../../../../src/lib/billing/paddle-price-projection";
import {
  decideProjection,
  mergeCurrentPeriodEnd,
  type WebhookEvent,
} from "../../../../src/lib/billing/paddle-projection";
import {
  verifyPaddleWebhookSignature,
  WebhookSignatureError,
} from "../../../../src/lib/billing/paddle-signature";
import { recordVerifiedReceipt } from "../../../../src/lib/attribution/server";
import { createAppAdminSupabaseClient } from "../../../../src/lib/supabase/app-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Paddle sandbox webhook. Order is critical (ADR-0003 gate 3):
 *   1. read the raw bytes unchanged
 *   2. verify Paddle-Signature before parsing or any write
 *   3. only then parse JSON and run the idempotent projection
 * Invalid signatures produce zero writes and a non-success response.
 */
/**
 * Both MoRs post to this URL. Dispatch on the signature header (never on the
 * current database switch) so an in-flight event from the previous provider
 * stays verifiable after a switch. Raw bytes are read exactly once.
 */
export async function POST(request: NextRequest) {
  const raw = new Uint8Array(await request.arrayBuffer());
  const creemSignature = request.headers.get("creem-signature");
  const paddleSignature = request.headers.get("paddle-signature");
  if (creemSignature && paddleSignature)
    return Response.json(
      { code: "AMBIGUOUS_WEBHOOK_SIGNATURE" },
      { status: 400 },
    );
  if (creemSignature) return handleCreemWebhook(raw, request.headers);
  return handlePaddleWebhook(raw, request.headers);
}

async function handlePaddleWebhook(
  raw: Uint8Array,
  headers: Headers,
): Promise<Response> {
  let config;
  try {
    config = await readPaddleRuntimeConfig();
  } catch {
    return Response.json({ code: "PADDLE_NOT_CONFIGURED" }, { status: 503 });
  }
  const environment = config.environment;

  try {
    verifyPaddleWebhookSignature(
      raw,
      headers.get("paddle-signature"),
      config.webhookSecret,
    );
  } catch (error) {
    const code =
      error instanceof WebhookSignatureError
        ? error.code
        : "PADDLE_SIGNATURE_INVALID";
    return Response.json({ code }, { status: 400 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw).toString("utf8"));
  } catch {
    return Response.json({ code: "PADDLE_PAYLOAD_INVALID" }, { status: 400 });
  }

  const event = normalizeEvent(parsed);
  if (!event)
    return Response.json({ code: "PADDLE_EVENT_INVALID" }, { status: 400 });

  const admin = createAppAdminSupabaseClient();
  const payloadHash = `sha256:${createHash("sha256").update(raw).digest("hex")}`;

  // Catalog price changes are a separate projection: they update the plan
  // cards and price IDs, never entitlements or subscriptions. Handle them
  // before the transaction/subscription decision tree so an unrelated price
  // event cannot be misread as a billed item.
  if (event.eventType.startsWith("price.")) {
    const priceAction = decidePriceProjection(parsed);
    if (!priceAction)
      return Response.json({
        status: "ignored",
        reason: "PRICE_EVENT_UNMAPPED",
      });
    try {
      const skip = await projectPlanPrice(
        admin,
        priceAction,
        event,
        environment,
      );
      if (skip) return Response.json({ status: "ignored", reason: skip });
      const { error: eventError } = await admin
        .from("bill_provider_events")
        .upsert(
          {
            environment: environment,
            provider_event_id: event.eventId,
            event_type: event.eventType,
            payload_hash: payloadHash,
            occurred_at: event.occurredAt,
          },
          {
            onConflict: "environment,provider_event_id",
            ignoreDuplicates: true,
          },
        );
      if (eventError) throw new Error("PADDLE_EVENT_COMMIT_FAILED");
      return Response.json({ status: "processed", action: "SYNC_PLAN_PRICE" });
    } catch (error) {
      const code =
        error instanceof Error && error.message.startsWith("PADDLE_")
          ? error.message
          : "PADDLE_PROJECTION_FAILED";
      return Response.json({ code }, { status: 500 });
    }
  }

  try {
    const action = await decideProjection(event, {
      alreadyCommitted: async (eventId) => {
        const { data, error } = await admin
          .from("bill_provider_events")
          .select("provider_event_id")
          .eq("environment", environment)
          .eq("provider_event_id", eventId)
          .maybeSingle();
        if (error) throw new Error("PADDLE_EVENT_LOOKUP_FAILED");
        return data !== null;
      },
      resolveIntent: async (checkoutRef) => {
        const { data, error } = await admin
          .from("bill_purchase_intents")
          .select(
            "checkout_ref, organization_id, price_id, plan_key, status, provider_transaction_id",
          )
          .eq("checkout_ref", checkoutRef)
          .maybeSingle();
        if (error) throw new Error("PADDLE_INTENT_LOOKUP_FAILED");
        if (!data) return null;
        return {
          checkoutRef: String(data.checkout_ref),
          organizationId: String(data.organization_id),
          priceId: String(data.price_id),
          planKey: String(data.plan_key),
          status: data.status as "PENDING" | "COMPLETED" | "EXPIRED",
          providerTransactionId: data.provider_transaction_id
            ? String(data.provider_transaction_id)
            : null,
        };
      },
      resolveIntentByTransaction: async (transactionId) => {
        const { data, error } = await admin
          .from("bill_purchase_intents")
          .select(
            "checkout_ref, organization_id, price_id, plan_key, status, provider_transaction_id",
          )
          .eq("provider_transaction_id", transactionId)
          .maybeSingle();
        if (error) throw new Error("PADDLE_INTENT_LOOKUP_FAILED");
        if (!data) return null;
        return {
          checkoutRef: String(data.checkout_ref),
          organizationId: String(data.organization_id),
          priceId: String(data.price_id),
          planKey: String(data.plan_key),
          status: data.status as "PENDING" | "COMPLETED" | "EXPIRED",
          providerTransactionId: data.provider_transaction_id
            ? String(data.provider_transaction_id)
            : null,
        };
      },
    });

    if (action.kind === "IGNORE") {
      // A first paid renewal after a trial can reuse a completed intent.
      await recordVerifiedReceipt("paddle", environment, parsed, admin);
      return Response.json({ status: "ignored", reason: action.reason });
    }

    if (action.kind === "COMPLETE_TRANSACTION") {
      // Action writes are individually idempotent (conditional update + unique
      // upserts). The provider event is the commit marker written last.
      const { error: intentError } = await admin
        .from("bill_purchase_intents")
        .update({
          status: "COMPLETED",
          provider_transaction_id: action.providerTransactionId,
          completed_at: new Date().toISOString(),
        })
        .eq("checkout_ref", action.checkoutRef)
        .eq("status", "PENDING");
      if (intentError) throw new Error("PADDLE_INTENT_UPDATE_FAILED");

      const entitlementRows = Object.entries(action.quotaByMetric).map(
        ([metricKey, quota]) => ({
          organization_id: Number(action.organizationId),
          environment: environment,
          metric_key: metricKey,
          quota,
          provider_subscription_id: action.providerTransactionId,
          provider_event_id: action.providerEventId,
        }),
      );
      const { error: entError } = await admin
        .from("bill_entitlements")
        .upsert(entitlementRows, {
          onConflict: "environment,organization_id,metric_key",
        });
      if (entError) throw new Error("PADDLE_ENTITLEMENT_WRITE_FAILED");

      // A recurring checkout creates the subscription together with the
      // completed transaction. Mirror it now, keyed by the provider
      // subscription id, so subscriptions is populated even if the
      // separate subscription.* event is never delivered successfully.
      if (action.subscription) {
        // subscription.created may have been delivered first and already
        // stored the authoritative billing period. A transaction entity has no
        // current_billing_period, so preserve that stored value instead of
        // overwriting it with null.
        const { data: existingSub, error: subLookupError } = await admin
          .from("bill_subscriptions")
          .select("current_period_end, management_urls")
          .eq("environment", environment)
          .eq(
            "provider_subscription_id",
            action.subscription.providerSubscriptionId,
          )
          .maybeSingle();
        if (subLookupError)
          throw new Error("PADDLE_SUBSCRIPTION_LOOKUP_FAILED");

        const { error: subError } = await admin
          .from("bill_subscriptions")
          .upsert(
            {
              organization_id: Number(action.organizationId),
              environment: environment,
              provider_subscription_id:
                action.subscription.providerSubscriptionId,
              provider_customer_id: action.subscription.providerCustomerId,
              price_id: action.priceId,
              plan_key: action.planKey,
              status: action.subscription.status,
              current_period_end: mergeCurrentPeriodEnd(
                action.subscription.currentPeriodEnd,
                existingSub?.current_period_end
                  ? String(existingSub.current_period_end)
                  : null,
              ),
              provider_event_id: action.providerEventId,
              // transaction.completed has no management_urls; keep any already
              // stored by a subscription.* event instead of nulling it.
              management_urls:
                action.subscription.managementUrls ??
                existingSub?.management_urls ??
                null,
            },
            { onConflict: "environment,provider_subscription_id" },
          );
        if (subError) throw new Error("PADDLE_SUBSCRIPTION_WRITE_FAILED");
      }
    }

    if (action.kind === "SYNC_SUBSCRIPTION") {
      const { data: existingSub, error: subLookupError } = await admin
        .from("bill_subscriptions")
        .select("management_urls, current_period_end")
        .eq("environment", environment)
        .eq("provider_subscription_id", action.providerSubscriptionId)
        .maybeSingle();
      if (subLookupError) throw new Error("PADDLE_SUBSCRIPTION_LOOKUP_FAILED");

      const { error: subError } = await admin.from("bill_subscriptions").upsert(
        {
          organization_id: Number(action.organizationId),
          environment: environment,
          provider_subscription_id: action.providerSubscriptionId,
          provider_customer_id: action.providerCustomerId,
          price_id: action.priceId,
          plan_key: action.planKey,
          status: action.status,
          current_period_end: mergeCurrentPeriodEnd(
            action.currentPeriodEnd,
            existingSub?.current_period_end
              ? String(existingSub.current_period_end)
              : null,
          ),
          provider_event_id: action.providerEventId,
          // Some events omit management_urls; never clear a stored link.
          management_urls:
            action.managementUrls ?? existingSub?.management_urls ?? null,
        },
        { onConflict: "environment,provider_subscription_id" },
      );
      if (subError) throw new Error("PADDLE_SUBSCRIPTION_WRITE_FAILED");
    }

    const { error: eventError } = await admin
      .from("bill_provider_events")
      .upsert(
        {
          environment: environment,
          provider_event_id: event.eventId,
          event_type: event.eventType,
          payload_hash: payloadHash,
          occurred_at: event.occurredAt,
        },
        { onConflict: "environment,provider_event_id", ignoreDuplicates: true },
      );
    if (eventError) throw new Error("PADDLE_EVENT_COMMIT_FAILED");
    await recordVerifiedReceipt("paddle", environment, parsed, admin);

    return Response.json({ status: "processed", action: action.kind });
  } catch (error) {
    const code =
      error instanceof Error && error.message.startsWith("PADDLE_")
        ? error.message
        : "PADDLE_PROJECTION_FAILED";
    // Non-2xx makes Paddle retry; idempotency keys prevent duplicate effects.
    return Response.json({ code }, { status: 500 });
  }
}

/**
 * Project one verified catalog price change onto the plan row. `event_id`
 * dedupe is handled by the caller's commit marker; `paddle_price_updated_at`
 * additionally prevents an out-of-order delivery from overwriting a newer
 * Paddle price with an older one.
 */
async function projectPlanPrice(
  admin: ReturnType<typeof createAppAdminSupabaseClient>,
  action: NonNullable<ReturnType<typeof decidePriceProjection>>,
  event: WebhookEvent,
  environment: string,
): Promise<string | null> {
  const { data: existing, error: lookupError } = await admin
    .from("billing_plans")
    .select("environment, plan_key, active, paddle_price_updated_at")
    .eq("environment", environment)
    .eq("plan_key", action.planKey)
    .maybeSingle();
  if (lookupError) throw new Error("PADDLE_PLAN_LOOKUP_FAILED");
  if (!existing) return "PLAN_NOT_CONFIGURED";

  const incoming = action.providerUpdatedAt
    ? Date.parse(action.providerUpdatedAt)
    : Date.parse(event.occurredAt);
  const stored = existing.paddle_price_updated_at
    ? Date.parse(String(existing.paddle_price_updated_at))
    : null;
  if (
    Number.isFinite(incoming) &&
    stored !== null &&
    Number.isFinite(stored) &&
    incoming <= stored
  )
    return "STALE_PRICE_EVENT";

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    // The provider already accepted this price; publishing is safe now. The
    // plan-row trigger would otherwise mark this as pending and suppress the
    // realtime broadcast until a manual sync.
    paddle_price_sync_pending: false,
  };
  if (action.providerUpdatedAt)
    patch.paddle_price_updated_at = action.providerUpdatedAt;
  if (action.interval === "month") {
    patch.display_monthly_cents = action.displayCents;
    patch.paddle_monthly_price_id = action.priceId;
    // The checkout column keeps pointing at the projected active month price.
    patch.paddle_price_id = action.priceId;
    patch.active = action.status === "active";
  } else {
    patch.display_annual_cents = action.displayCents;
    patch.paddle_annual_price_id = action.priceId;
  }

  const { error: updateError } = await admin
    .from("billing_plans")
    .update(patch)
    .eq("environment", environment)
    .eq("plan_key", action.planKey);
  if (updateError) throw new Error("PADDLE_PLAN_UPDATE_FAILED");
  return null;
}

/** Normalize a Paddle webhook payload into the projection's neutral shape. */
function normalizeEvent(payload: unknown): WebhookEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const raw = payload as Record<string, unknown>;
  const eventId = raw.event_id;
  const eventType = raw.event_type;
  const occurredAt = raw.occurred_at;
  const data = raw.data;
  if (
    typeof eventId !== "string" ||
    typeof eventType !== "string" ||
    typeof occurredAt !== "string" ||
    !data ||
    typeof data !== "object"
  )
    return null;
  const d = data as Record<string, unknown>;
  const customData =
    d.custom_data && typeof d.custom_data === "object"
      ? (d.custom_data as Record<string, unknown>)
      : undefined;
  const items = Array.isArray(d.items)
    ? d.items.map((item) => {
        const i = item as Record<string, unknown>;
        const price =
          i.price && typeof i.price === "object"
            ? (i.price as Record<string, unknown>)
            : undefined;
        const priceId =
          (typeof price?.id === "string" ? price.id : null) ??
          (typeof i.price_id === "string" ? i.price_id : undefined);
        return { priceId, quantity: i.quantity as number | undefined };
      })
    : undefined;
  const period =
    d.current_billing_period && typeof d.current_billing_period === "object"
      ? (d.current_billing_period as Record<string, unknown>)
      : undefined;
  const managementUrls =
    d.management_urls && typeof d.management_urls === "object"
      ? Object.fromEntries(
          Object.entries(d.management_urls as Record<string, unknown>).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === "string" && entry[1].startsWith("https://"),
          ),
        )
      : undefined;
  return {
    eventId,
    eventType,
    occurredAt,
    data: {
      id: typeof d.id === "string" ? d.id : undefined,
      customData,
      items,
      status: typeof d.status === "string" ? d.status : undefined,
      customerId: typeof d.customer_id === "string" ? d.customer_id : undefined,
      currentPeriodEnd:
        typeof period?.ends_at === "string" ? period.ends_at : undefined,
      transactionId:
        typeof d.transaction_id === "string" ? d.transaction_id : undefined,
      subscriptionId:
        typeof d.subscription_id === "string" ? d.subscription_id : undefined,
      managementUrls,
    },
  };
}
