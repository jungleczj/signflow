import { describe, expect, it } from "vitest";

import { normalizeCreemEvent } from "./creem-webhook";
import { decideProjection, PLAN_QUOTAS, type PurchaseIntent } from "./paddle-projection";

const CHECKOUT_REF = `pci_${"a".repeat(32)}`;
const PRODUCT = "prod_signflow_starter_monthly";

const intent: PurchaseIntent = {
  checkoutRef: CHECKOUT_REF,
  organizationId: "24",
  priceId: PRODUCT,
  planKey: "starter",
  status: "PENDING",
  providerTransactionId: null,
};

function checkoutCompleted() {
  return {
    id: "evt_checkout_1",
    eventType: "checkout.completed",
    created_at: 1765977600000,
    object: {
      id: "ch_test_1",
      object: "checkout",
      status: "completed",
      request_id: CHECKOUT_REF,
      product: { id: PRODUCT },
      units: 1,
      customer: { id: "cust_test_1", email: "buyer@example.com" },
      subscription: {
        id: "sub_test_1",
        status: "active",
        current_period_end_date: "2027-01-17T00:00:00.000Z",
      },
      order: { transaction: "tran_test_1" },
      metadata: { checkoutRef: CHECKOUT_REF },
    },
  };
}

function deps(overrides: { committed?: boolean; bySubscription?: PurchaseIntent | null } = {}) {
  return {
    alreadyCommitted: async () => overrides.committed ?? false,
    resolveIntent: async (ref: string) => (ref === CHECKOUT_REF ? intent : null),
    resolveIntentByTransaction: async (id: string) =>
      id === "tran_test_1" ? intent : null,
    resolveIntentBySubscription: async () => overrides.bySubscription ?? null,
  };
}

describe("CREEM webhook normalization and projection", () => {
  it("normalizes checkout.completed into the shared completed-transaction action", async () => {
    const event = normalizeCreemEvent(checkoutCompleted());
    expect(event).not.toBeNull();
    expect(event?.provider).toBe("creem");
    const action = await decideProjection(event!, deps());
    expect(action.kind).toBe("COMPLETE_TRANSACTION");
    if (action.kind !== "COMPLETE_TRANSACTION") return;
    expect(action.providerTransactionId).toBe("tran_test_1");
    expect(action.quotaByMetric).toEqual(PLAN_QUOTAS.starter);
    expect(action.subscription).toMatchObject({
      providerSubscriptionId: "sub_test_1",
      providerCustomerId: "cust_test_1",
      status: "active",
      currentPeriodEnd: "2027-01-17T00:00:00.000Z",
    });
  });

  it("maps scheduled cancellation to active until the period ends", async () => {
    const payload = {
      id: "evt_schedule_1",
      eventType: "subscription.scheduled_cancel",
      created_at: 1765977600,
      object: {
        id: "sub_test_1",
        object: "subscription",
        status: "scheduled_cancel",
        customer: "cust_test_1",
        last_transaction_id: "tran_test_1",
        metadata: { checkoutRef: CHECKOUT_REF },
      },
    };
    const event = normalizeCreemEvent(payload);
    expect(event?.data.status).toBe("active");
    const action = await decideProjection(event!, deps());
    expect(action).toMatchObject({
      kind: "SYNC_SUBSCRIPTION",
      status: "active",
      providerCustomerId: "cust_test_1",
    });
  });

  it("resolves a subscription event by subscription id when metadata is absent", async () => {
    const payload = {
      id: "evt_paid_2",
      eventType: "subscription.paid",
      created_at: 1765977600000,
      object: {
        id: "sub_test_2",
        object: "subscription",
        status: "active",
        customer: { id: "cust_test_2" },
        current_period_end_date: "2027-02-17T00:00:00Z",
      },
    };
    const event = normalizeCreemEvent(payload);
    const action = await decideProjection(
      event!,
      deps({ bySubscription: { ...intent, status: "COMPLETED" } }),
    );
    expect(action).toMatchObject({
      kind: "SYNC_SUBSCRIPTION",
      providerSubscriptionId: "sub_test_2",
      providerCustomerId: "cust_test_2",
    });
  });

  it("honours the event commit marker on replay", async () => {
    const event = normalizeCreemEvent(checkoutCompleted());
    const action = await decideProjection(event!, deps({ committed: true }));
    expect(action).toMatchObject({
      kind: "IGNORE",
      reason: "EVENT_ALREADY_COMMITTED",
    });
  });

  it("rejects malformed envelopes", () => {
    expect(normalizeCreemEvent({ id: "evt_1" })).toBeNull();
    expect(
      normalizeCreemEvent({ id: "evt_1", eventType: "checkout.completed" }),
    ).toBeNull();
  });
});
