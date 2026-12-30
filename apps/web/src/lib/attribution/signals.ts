/** Acquisition hints never grant access, set a price, or determine a tenant. */
export const windowMs = 30 * 24 * 60 * 60 * 1000;
const sources = new Set([
  "google",
  "bing",
  "duckduckgo",
  "yahoo",
  "linkedin",
  "youtube",
  "facebook",
  "instagram",
  "g2",
  "capterra",
  "producthunt",
  "saashub",
  "softwareadvice",
  "cubbie",
  "liststartup",
  "leapdradar",
  "portfolio",
  "industry",
  "other",
  "direct",
  "unknown",
]);

function fields(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

export type Account = {
  id: string;
  created_at: string;
  email_confirmed_at?: string;
};

export function signupTouch({
  consent,
  raw,
  account,
  paths,
  now,
}: {
  consent?: string;
  raw?: string;
  account: Account;
  paths: readonly string[];
  now: number;
}) {
  if (consent !== "granted" || !raw || raw.length > 768) return null;
  const created = Date.parse(account.created_at);
  const confirmed = Date.parse(account.email_confirmed_at ?? "");
  // Old sign-ins and activities before consent are not new registrations.
  if (
    !(
      created <= confirmed &&
      confirmed <= now &&
      now - confirmed <= 5 * 60 * 1000
    )
  )
    return null;
  try {
    const { source, path, at } = fields(
      JSON.parse(raw.startsWith("{") ? raw : decodeURIComponent(raw)),
    );
    if (
      typeof path !== "string" ||
      !paths.includes(path) ||
      typeof source !== "string" ||
      !sources.has(source) ||
      typeof at !== "string" ||
      !at.endsWith("Z")
    )
      return null;
    const first = Date.parse(at);
    if (!(first <= created && first > now - windowMs)) return null;
    return { source, path, at: new Date(first).toISOString() };
  } catch {
    return null;
  }
}

function cents(value: unknown) {
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : 0;
}

/**
 * Called only after the MoR's verification step. Measure gross positive captures.
 * A plan price, active subscription or completed checkout alone proves nothing.
 */
export function positiveReceipt(
  provider: "paddle" | "creem",
  payload: unknown,
) {
  const envelope = fields(payload);
  const paddle = provider === "paddle";
  const data = fields(paddle ? envelope.data : envelope.object);
  const event = paddle ? envelope.event_id : envelope.id;
  const timestamp = paddle ? envelope.occurred_at : envelope.created_at;
  const time = paddle ? Date.parse(String(timestamp)) : Number(timestamp);
  if (
    typeof event !== "string" ||
    !/^evt_[a-z0-9]+$/i.test(event) ||
    !Number.isFinite(time) ||
    time < 1e12 ||
    time > 8640000000000000
  )
    return null;
  let amount = 0;
  let transaction, subscription, currency;
  if (paddle) {
    if (
      envelope.event_type !== "transaction.completed" ||
      data.status !== "completed" ||
      !Array.isArray(data.payments)
    )
      return null;
    transaction = data.id;
    subscription = data.subscription_id;
    currency = data.currency_code;
    for (const attempt of data.payments) {
      const payment = fields(attempt);
      if (payment.status !== "captured") continue;
      const value = cents(payment.amount);
      if (!value) return null;
      amount += value;
    }
  } else {
    const recurring = envelope.eventType === "subscription.paid";
    if (!recurring && envelope.eventType !== "checkout.completed") return null;
    const paid = fields(recurring ? data.last_transaction : data.order);
    // CREEM names the production mode "prod". Reject nested test records too.
    if (
      [
        envelope.mode,
        data.mode,
        paid.mode,
        fields(data.subscription).mode,
      ].some((mode) => mode !== undefined && mode !== "prod" && mode !== "live")
    )
      return null;
    if (paid.status !== "paid") return null;
    transaction = recurring ? paid.id : paid.transaction;
    subscription = recurring
      ? data.id
      : (fields(data.subscription).id ?? data.subscription);
    if (
      recurring &&
      ((paid.subscription && paid.subscription !== subscription) ||
        (data.last_transaction_id && data.last_transaction_id !== transaction))
    )
      return null;
    currency = paid.currency;
    amount = cents(paid.amount_paid);
  }
  if (
    !cents(amount) ||
    typeof currency !== "string" ||
    !/^[A-Z]{3}$/.test(currency) ||
    typeof transaction !== "string" ||
    !(paddle ? /^txn_[a-z0-9]+$/i : /^tran_[a-z0-9]+$/i).test(transaction) ||
    typeof subscription !== "string" ||
    !/^sub_[a-z0-9]+$/i.test(subscription)
  )
    return null;
  return {
    p_provider: provider,
    p_event: event,
    p_transaction: transaction,
    p_subscription: subscription,
    p_amount_cents: amount,
    p_currency: currency,
    p_occurred_at: new Date(time).toISOString(),
  };
}
