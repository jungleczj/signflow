import { describe, expect, it } from "vitest";
import { signupTouch, positiveReceipt } from "./signals";

const at = "2026-12-01T10:00:00.000Z";
const first = { path: "/guides/storefront-survey", source: "google", at };
const now = Date.parse("2026-12-03T10:00:00.000Z");
const user = {
  id: "actor",
  created_at: "2026-12-03T09:51:00Z",
  email_confirmed_at: new Date(now).toISOString(),
};
const paths = ["/", first.path];
const parse = (
  raw = JSON.stringify(first),
  consent = "granted",
  account = user,
) => signupTouch({ consent, raw, account, paths, now });

describe("first confirmed registration", () => {
  it("accepts encoded and decoded values for the same public page", () => {
    expect(parse()).toEqual(first);
    expect(parse(encodeURIComponent(JSON.stringify(first)))).toEqual(first);
  });
  it("excludes nonconsenting visitors, returning accounts and declarations made after registration", () => {
    expect(parse(undefined, "denied")).toBeNull();
    expect(parse(undefined, "")).toBeNull();
    expect(
      parse(undefined, undefined, { ...user, email_confirmed_at: "" }),
    ).toBeNull();
    expect(
      parse(undefined, undefined, {
        ...user,
        created_at: "2025-09-01T00:00:00Z",
      }),
    ).toBeNull();
    expect(
      parse(undefined, undefined, {
        ...user,
        email_confirmed_at: "2026-12-03T09:52:00Z",
      }),
    ).toBeNull();
  });
  it("does not retain arbitrary pages, query strings, future/expired or malformed input", () => {
    for (const overrides of [
      { path: "/guides/unlisted" },
      { path: "/projects" },
      { path: "/?id=1" },
      { source: "unknown-host" },
      { at: "2026-11-03T10:00:00.000Z" },
      { at: "2026-12-05T10:00:00.000Z" },
      { at: "not-a-date" },
    ])
      expect(parse(JSON.stringify({ ...first, ...overrides }))).toBeNull();
    for (const raw of ["%ZZ", "null", "[]", "x".repeat(1024)])
      expect(parse(raw)).toBeNull();
    expect(parse(JSON.stringify({ ...first, extra: "discard" }))).toEqual(
      first,
    );
  });
});

const paddle = {
  event_type: "transaction.completed",
  event_id: "evt_one",
  occurred_at: at,
  data: {
    id: "txn_one",
    subscription_id: "sub_shop",
    status: "completed",
    currency_code: "USD",
    payments: [
      { amount: "400", status: "captured" },
      { amount: "9900", status: "error" },
    ],
  },
};
const creem = {
  eventType: "subscription.paid",
  id: "evt_two",
  mode: "prod",
  created_at: Date.parse(at),
  object: {
    id: "sub_shop",
    last_transaction: {
      id: "tran_one",
      status: "paid",
      amount_paid: 500,
      currency: "USD",
      subscription: "sub_shop",
    },
  },
};
describe("receipt extraction from verified live provider payloads", () => {
  it("counts captured funds, including paid subscriptions after a trial", () => {
    expect(positiveReceipt("paddle", paddle)).toMatchObject({
      p_amount_cents: 400,
      p_transaction: "txn_one",
      p_subscription: "sub_shop",
    });
    expect(positiveReceipt("creem", creem)).toMatchObject({
      p_amount_cents: 500,
      p_transaction: "tran_one",
      p_subscription: "sub_shop",
    });
    expect(
      positiveReceipt("creem", {
        ...creem,
        eventType: "checkout.completed",
        object: {
          subscription: { id: "sub_shop" },
          order: {
            status: "paid",
            amount_paid: 500,
            currency: "USD",
            transaction: "tran_one",
          },
        },
      }),
    ).toMatchObject({ p_amount_cents: 500, p_transaction: "tran_one" });
  });
  it("rejects trial, active, conflicting, unpaid, unconfirmed and ambiguous evidence", () => {
    for (const changes of [
      { status: "draft" },
      { payments: [] },
      { payments: [{ status: "captured", amount: "0" }] },
      { payments: [{ status: "authorized", amount: "100" }] },
      { payments: [{ status: "captured", amount: "1.25" }] },
      { currency_code: undefined },
      { payments: [{ status: "captured", amount: "9007199254740993" }] },
    ])
      expect(
        positiveReceipt("paddle", {
          ...paddle,
          data: { ...paddle.data, ...changes },
        }),
      ).toBeNull();
    for (const changes of [
      { status: "pending" },
      { mode: "test" },
      { mode: "sandbox" },
      { amount_paid: 0 },
      { amount_paid: 0.1 },
      { subscription: "sub_other" },
      { currency: "" },
    ])
      expect(
        positiveReceipt("creem", {
          ...creem,
          object: {
            ...creem.object,
            last_transaction: { ...creem.object.last_transaction, ...changes },
          },
        }),
      ).toBeNull();
    expect(
      positiveReceipt("creem", { ...creem, eventType: "subscription.active" }),
    ).toBeNull();
    expect(
      positiveReceipt("creem", {
        ...creem,
        eventType: "subscription.trialing",
      }),
    ).toBeNull();
    expect(positiveReceipt("creem", null)).toBeNull();
    expect(positiveReceipt("paddle", {})).toBeNull();
  });
});
