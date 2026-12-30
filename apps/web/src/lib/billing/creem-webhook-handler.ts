/**
 * Verified CREEM webhook -> shared billing projection.
 *
 * The signature is checked before this handler runs. All writes use the same
 * service-role views and idempotency contract as the Paddle webhook; only the
 * provider discriminator and CREEM's field names differ (ADR-0016).
 */

import { createHash } from "node:crypto";

import { recordVerifiedReceipt } from "../attribution/server";
import { createAppAdminSupabaseClient } from "../supabase/app-admin";
import { readCreemRuntimeConfig } from "./creem-runtime";
import {
  verifyCreemWebhookSignature,
  CreemWebhookSignatureError,
} from "./creem-signature";
import { normalizeCreemEvent, CREEM_HANDLED_EVENTS } from "./creem-webhook";
import {
  decideProjection,
  mergeCurrentPeriodEnd,
  type PurchaseIntent,
} from "./paddle-projection";

type Admin = ReturnType<typeof createAppAdminSupabaseClient>;

function toIntent(row: Record<string, unknown> | null): PurchaseIntent | null {
  if (!row) return null;
  return {
    checkoutRef: String(row.checkout_ref),
    organizationId: String(row.organization_id),
    priceId: String(row.price_id),
    planKey: String(row.plan_key),
    status: row.status as "PENDING" | "COMPLETED" | "EXPIRED",
    providerTransactionId: row.provider_transaction_id
      ? String(row.provider_transaction_id)
      : null,
  };
}

async function resolveIntent(
  admin: Admin,
  column:
    | "checkout_ref"
    | "provider_transaction_id"
    | "provider_subscription_id",
  value: string,
  environment: string,
): Promise<PurchaseIntent | null> {
  const { data, error } = await admin
    .from("bill_purchase_intents")
    .select(
      "checkout_ref, organization_id, price_id, plan_key, status, provider_transaction_id",
    )
    .eq("environment", environment)
    .eq("provider", "creem")
    .eq(column, value)
    .maybeSingle();
  if (error) throw new Error("CREEM_INTENT_LOOKUP_FAILED");
  return toIntent(data as Record<string, unknown> | null);
}

export async function handleCreemWebhook(
  raw: Uint8Array,
  headers: Headers,
): Promise<Response> {
  let config;
  try {
    config = await readCreemRuntimeConfig();
  } catch {
    return Response.json({ code: "CREEM_NOT_CONFIGURED" }, { status: 503 });
  }

  try {
    verifyCreemWebhookSignature(
      raw,
      headers.get("creem-signature"),
      config.webhookSecret,
    );
  } catch (error) {
    const code =
      error instanceof CreemWebhookSignatureError
        ? error.code
        : "CREEM_SIGNATURE_INVALID";
    return Response.json({ code }, { status: 400 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw).toString("utf8"));
  } catch {
    return Response.json({ code: "CREEM_PAYLOAD_INVALID" }, { status: 400 });
  }
  const event = normalizeCreemEvent(parsed);
  if (!event)
    return Response.json({ code: "CREEM_EVENT_INVALID" }, { status: 400 });

  const environment = config.environment;
  const admin = createAppAdminSupabaseClient();
  const payloadHash = `sha256:${createHash("sha256").update(raw).digest("hex")}`;

  try {
    const action = await decideProjection(event, {
      alreadyCommitted: async (eventId) => {
        const { data, error } = await admin
          .from("bill_provider_events")
          .select("provider_event_id")
          .eq("environment", environment)
          .eq("provider", "creem")
          .eq("provider_event_id", eventId)
          .maybeSingle();
        if (error) throw new Error("CREEM_EVENT_LOOKUP_FAILED");
        return data !== null;
      },
      resolveIntent: (checkoutRef) =>
        resolveIntent(admin, "checkout_ref", checkoutRef, environment),
      resolveIntentByTransaction: (transactionId) =>
        resolveIntent(
          admin,
          "provider_transaction_id",
          transactionId,
          environment,
        ),
      resolveIntentBySubscription: (subscriptionId) =>
        resolveIntent(
          admin,
          "provider_subscription_id",
          subscriptionId,
          environment,
        ),
    });

    if (action.kind === "IGNORE") {
      // A first paid renewal after a trial can reuse a completed intent.
      await recordVerifiedReceipt("creem", environment, parsed, admin);
      return Response.json({ status: "ignored", reason: action.reason });
    }

    if (action.kind === "COMPLETE_TRANSACTION") {
      const { error: intentError } = await admin
        .from("bill_purchase_intents")
        .update({
          status: "COMPLETED",
          provider_transaction_id: action.providerTransactionId,
          provider_subscription_id:
            action.subscription?.providerSubscriptionId ?? null,
          completed_at: new Date().toISOString(),
        })
        .eq("checkout_ref", action.checkoutRef)
        .eq("provider", "creem")
        .eq("status", "PENDING");
      if (intentError) throw new Error("CREEM_INTENT_UPDATE_FAILED");

      const entitlementRows = Object.entries(action.quotaByMetric).map(
        ([metricKey, quota]) => ({
          organization_id: Number(action.organizationId),
          environment,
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
      if (entError) throw new Error("CREEM_ENTITLEMENT_WRITE_FAILED");

      if (action.subscription) {
        const { data: existingSub, error: subLookupError } = await admin
          .from("bill_subscriptions")
          .select("current_period_end")
          .eq("environment", environment)
          .eq("provider", "creem")
          .eq(
            "provider_subscription_id",
            action.subscription.providerSubscriptionId,
          )
          .maybeSingle();
        if (subLookupError) throw new Error("CREEM_SUBSCRIPTION_LOOKUP_FAILED");

        const { error: subError } = await admin
          .from("bill_subscriptions")
          .upsert(
            {
              organization_id: Number(action.organizationId),
              environment,
              provider: "creem",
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
              management_urls: action.subscription.managementUrls ?? null,
            },
            { onConflict: "environment,provider_subscription_id" },
          );
        if (subError) throw new Error("CREEM_SUBSCRIPTION_WRITE_FAILED");
      }
    }

    if (action.kind === "SYNC_SUBSCRIPTION") {
      const { data: existingSub, error: subLookupError } = await admin
        .from("bill_subscriptions")
        .select("current_period_end")
        .eq("environment", environment)
        .eq("provider", "creem")
        .eq("provider_subscription_id", action.providerSubscriptionId)
        .maybeSingle();
      if (subLookupError) throw new Error("CREEM_SUBSCRIPTION_LOOKUP_FAILED");

      const { error: subError } = await admin.from("bill_subscriptions").upsert(
        {
          organization_id: Number(action.organizationId),
          environment,
          provider: "creem",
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
          management_urls: action.managementUrls ?? null,
        },
        { onConflict: "environment,provider_subscription_id" },
      );
      if (subError) throw new Error("CREEM_SUBSCRIPTION_WRITE_FAILED");
    }

    const { error: eventError } = await admin
      .from("bill_provider_events")
      .upsert(
        {
          environment,
          provider: "creem",
          provider_event_id: event.eventId,
          event_type: event.eventType,
          payload_hash: payloadHash,
          occurred_at: event.occurredAt,
        },
        { onConflict: "environment,provider_event_id", ignoreDuplicates: true },
      );
    if (eventError) throw new Error("CREEM_EVENT_COMMIT_FAILED");
    await recordVerifiedReceipt("creem", environment, parsed, admin);

    return Response.json({
      status: "processed",
      action: action.kind,
      handled: CREEM_HANDLED_EVENTS.has(event.eventType),
    });
  } catch (error) {
    const code =
      error instanceof Error && /^(CREEM|PADDLE)_/.test(error.message)
        ? error.message
        : "CREEM_PROJECTION_FAILED";
    // Non-2xx makes CREEM retry; the event commit marker prevents duplicates.
    return Response.json({ code }, { status: 500 });
  }
}
