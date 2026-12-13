import { describe, expect, it } from "vitest";

import {
  decideProjection,
  mergeCurrentPeriodEnd,
  PLAN_QUOTAS,
  type PurchaseIntent,
  type WebhookEvent,
} from "./paddle-projection";

const PRICE = "pri_starter";
const REF = "pci_" + "a".repeat(32);
const intent: PurchaseIntent = {
  checkoutRef: REF,
  organizationId: "24",
  priceId: PRICE,
  planKey: "starter",
  status: "PENDING",
  providerTransactionId: null,
};

function event(patch: Partial<WebhookEvent> = {}): WebhookEvent {
  return {
    eventId: "evt_1",
    eventType: "transaction.completed",
    occurredAt: "2026-12-05T12:00:00Z",
    data: {
      id: "txn_1",
      customData: { checkoutRef: REF },
      items: [{ priceId: PRICE, quantity: 1 }],
    },
    ...patch,
  };
}

function deps(
  overrides: {
    intent?: PurchaseIntent | null;
    committed?: boolean;
  } = {},
) {
  return {
    resolveIntent: async () =>
      "intent" in overrides ? overrides.intent! : intent,
    resolveIntentByTransaction: async (txnId: string) =>
      txnId === "txn_1"
        ? "intent" in overrides
          ? overrides.intent!
          : intent
        : null,
    alreadyCommitted: async () => overrides.committed ?? false,
  };
}

describe("decideProjection", () => {
  it("completes a paid transaction with server-owned quotas", async () => {
    const action = await decideProjection(event(), deps());
    expect(action.kind).toBe("COMPLETE_TRANSACTION");
    if (action.kind !== "COMPLETE_TRANSACTION") return;
    expect(action.organizationId).toBe("24");
    expect(action.providerTransactionId).toBe("txn_1");
    expect(action.planKey).toBe("starter");
    expect(action.quotaByMetric).toEqual(PLAN_QUOTAS.starter);
    expect(action.subscription).toBeNull();
  });

  it("mirrors the subscription echoed by a recurring transaction.completed", async () => {
    const e = event({
      data: {
        ...event().data,
        subscriptionId: "sub_1",
        customerId: "ctm_" + "d".repeat(26),
        currentPeriodEnd: "2027-01-10T08:00:00Z",
      },
    });
    const action = await decideProjection(e, deps());
    expect(action.kind).toBe("COMPLETE_TRANSACTION");
    if (action.kind !== "COMPLETE_TRANSACTION") return;
    expect(action.subscription).toEqual({
      providerSubscriptionId: "sub_1",
      providerCustomerId: "ctm_" + "d".repeat(26),
      status: "active",
      currentPeriodEnd: "2027-01-10T08:00:00Z",
      managementUrls: null,
    });
  });

  it("ignores a replayed event idempotently", async () => {
    const action = await decideProjection(event(), deps({ committed: true }));
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "EVENT_ALREADY_COMMITTED",
    });
  });

  it("ignores an already completed intent", async () => {
    const action = await decideProjection(
      event(),
      deps({ intent: { ...intent, status: "COMPLETED" } }),
    );
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "INTENT_ALREADY_COMPLETED",
    });
  });

  it("rejects a forged organization id in client custom_data", async () => {
    // Even if the client injects organizationId, it is never read. The org
    // comes only from the server-created intent.
    const e = event({
      data: {
        ...event().data,
        customData: { checkoutRef: REF, organizationId: "999" },
      },
    });
    const action = await decideProjection(e, deps());
    if (action.kind !== "COMPLETE_TRANSACTION") throw new Error("wrong kind");
    expect(action.organizationId).toBe("24");
  });

  it("ignores event with no checkout reference", async () => {
    const e = event({ data: { ...event().data, customData: {} } });
    const action = await decideProjection(e, deps());
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "NO_CHECKOUT_REFERENCE",
    });
  });

  it("ignores unknown checkout reference", async () => {
    const action = await decideProjection(event(), deps({ intent: null }));
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "UNKNOWN_CHECKOUT_REFERENCE",
    });
  });

  it("rejects a price that does not match the intent", async () => {
    const e = event({
      data: { ...event().data, items: [{ priceId: "pri_other", quantity: 1 }] },
    });
    await expect(decideProjection(e, deps())).rejects.toThrowError(
      expect.objectContaining({
        code: "PADDLE_PRICE_MISMATCH",
      }),
    );
  });

  it("rejects billed quantity that is not exactly one plan unit", async () => {
    const e = event({
      data: { ...event().data, items: [{ priceId: PRICE, quantity: 500 }] },
    });
    await expect(decideProjection(e, deps())).rejects.toThrowError(
      expect.objectContaining({ code: "PADDLE_BILLED_QUANTITY_INVALID" }),
    );
  });

  it("requires the provider to bill exactly 12 units for an annual intent", async () => {
    const annualIntent: PurchaseIntent = { ...intent, billingInterval: "year" };
    const good = event({
      data: { ...event().data, items: [{ priceId: PRICE, quantity: 12 }] },
    });
    const action = await decideProjection(good, deps({ intent: annualIntent }));
    expect(action.kind).toBe("COMPLETE_TRANSACTION");

    const short = event({
      data: { ...event().data, items: [{ priceId: PRICE, quantity: 1 }] },
    });
    await expect(
      decideProjection(short, deps({ intent: annualIntent })),
    ).rejects.toThrowError(
      expect.objectContaining({ code: "PADDLE_BILLED_QUANTITY_INVALID" }),
    );
  });

  it("derives entitlement from billed items not custom_data seats", async () => {
    const e = event({
      data: {
        ...event().data,
        customData: { checkoutRef: REF, seats: 500 },
        items: [{ priceId: PRICE, quantity: 1 }],
      },
    });
    const action = await decideProjection(e, deps());
    if (action.kind !== "COMPLETE_TRANSACTION") throw new Error("wrong kind");
    expect(action.quotaByMetric.seats).toBe(3);
  });

  it.each([
    ["subscription.created", "active", "PENDING"],
    ["subscription.updated", "active", "COMPLETED"],
    ["subscription.canceled", "canceled", "COMPLETED"],
  ] as const)(
    "syncs %s with a Paddle ctm_ customer id",
    async (eventType, status, intentStatus) => {
      const e = event({
        eventType,
        data: {
          id: "sub_1",
          customerId: "ctm_" + "a".repeat(26),
          status,
          customData: { checkoutRef: REF },
          items: [{ priceId: PRICE, quantity: 1 }],
        },
      });
      const action = await decideProjection(
        e,
        deps({ intent: { ...intent, status: intentStatus } }),
      );
      expect(action).toMatchObject({
        kind: "SYNC_SUBSCRIPTION",
        providerSubscriptionId: "sub_1",
        providerCustomerId: "ctm_" + "a".repeat(26),
        organizationId: "24",
        status,
      });
    },
  );

  it.each(["ct_1", "txn_1", "", undefined])(
    "rejects invalid subscription customer id %s",
    async (customerId) => {
      await expect(
        decideProjection(
          event({
            eventType: "subscription.created",
            data: {
              id: "sub_1",
              customerId,
              status: "active",
              customData: { checkoutRef: REF },
              items: [{ priceId: PRICE, quantity: 1 }],
            },
          }),
          deps(),
        ),
      ).rejects.toThrowError(
        expect.objectContaining({ code: "PADDLE_CUSTOMER_ID_INVALID" }),
      );
    },
  );

  it("carries management_urls from a subscription event into the projection", async () => {
    const urls = {
      cancel:
        "https://sandbox-customer-portal.paddle.com/cpl_x?action=cancel_subscription&subscription_id=sub_1",
      view_subscription:
        "https://sandbox-customer-portal.paddle.com/cpl_x?action=view_subscription&subscription_id=sub_1",
    };
    const e = event({
      eventType: "subscription.created",
      data: {
        id: "sub_1",
        customerId: "ctm_" + "a".repeat(26),
        status: "active",
        customData: { checkoutRef: REF },
        items: [{ priceId: PRICE, quantity: 1 }],
        managementUrls: urls,
      },
    });
    const action = await decideProjection(e, deps());
    expect(action).toMatchObject({
      kind: "SYNC_SUBSCRIPTION",
      planKey: "starter",
      managementUrls: urls,
    });
  });

  it("syncs a subscription via transaction_id when custom_data is absent", async () => {
    const e = event({
      eventType: "subscription.created",
      data: {
        id: "sub_2",
        customerId: "ctm_" + "b".repeat(26),
        status: "active",
        transactionId: "txn_1",
        currentPeriodEnd: "2027-01-10T08:00:00Z",
      },
    });
    const action = await decideProjection(e, deps());
    expect(action).toMatchObject({
      kind: "SYNC_SUBSCRIPTION",
      providerSubscriptionId: "sub_2",
      providerCustomerId: "ctm_" + "b".repeat(26),
      status: "active",
      currentPeriodEnd: "2027-01-10T08:00:00Z",
    });
  });

  it("ignores a subscription with no checkout reference and no known transaction", async () => {
    const e = event({
      eventType: "subscription.updated",
      data: {
        id: "sub_3",
        customerId: "ctm_" + "c".repeat(26),
        status: "active",
        transactionId: "txn_unknown",
      },
    });
    const action = await decideProjection(e, deps());
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "NO_CHECKOUT_REFERENCE",
    });
  });

  it("rejects invalid event id", async () => {
    const e = event({ eventId: "bad" });
    await expect(decideProjection(e, deps())).rejects.toThrowError(
      expect.objectContaining({ code: "PADDLE_EVENT_ID_INVALID" }),
    );
  });

  it("ignores unhandled event types", async () => {
    const e = event({ eventType: "transaction.paid" });
    const action = await decideProjection(e, deps());
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "UNHANDLED_EVENT_TYPE",
    });
  });
});

describe("mergeCurrentPeriodEnd", () => {
  const period = "2027-01-10T11:04:53Z";

  it("uses the incoming period when present", () => {
    expect(mergeCurrentPeriodEnd(period, "2026-12-10T00:00:00Z")).toBe(period);
  });

  it("keeps the stored period when a transaction has none", () => {
    expect(mergeCurrentPeriodEnd(null, period)).toBe(period);
    expect(mergeCurrentPeriodEnd(undefined, period)).toBe(period);
  });

  it("is null when neither source has a period", () => {
    expect(mergeCurrentPeriodEnd(null, null)).toBeNull();
    expect(mergeCurrentPeriodEnd(undefined, undefined)).toBeNull();
  });
});
