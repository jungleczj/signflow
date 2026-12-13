/**
 * Paddle catalog price webhook -> local billing_plans projection.
 *
 * Paddle remains the fact source for charged amounts. This pure decoder only
 * extracts a verified price.* event into the columns we mirror locally; all IO
 * and idempotency stay in the webhook route. A plan/interval is accepted only
 * when the Paddle price carries it in custom_data, so a stray price cannot
 * silently overwrite a plan card.
 */

export const PRICE_PLAN_KEYS = ["starter", "growth", "scale"] as const;
export type PricePlanKey = (typeof PRICE_PLAN_KEYS)[number];

export type PriceInterval = "month" | "year";

export type PriceProjectionAction = Readonly<{
  planKey: PricePlanKey;
  interval: PriceInterval;
  priceId: string;
  /** Raw Paddle amount in the minor currency unit (year = full year charge). */
  amountCents: number;
  /** Monthly-equivalent cents rendered on the frozen plan card. */
  displayCents: number;
  currencyCode: string;
  status: "active" | "archived";
  providerUpdatedAt: string | null;
}>;

const PRICE_EVENT_TYPES = new Set([
  "price.created",
  "price.imported",
  "price.updated",
]);

function isPlanKey(value: unknown): value is PricePlanKey {
  return (
    typeof value === "string" &&
    (PRICE_PLAN_KEYS as readonly string[]).includes(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseAmount(value: unknown): number | null {
  const text =
    typeof value === "number" || typeof value === "string"
      ? String(value)
      : "";
  if (!/^\d+$/.test(text)) return null;
  const amount = Number(text);
  // Paddle sends the minor currency unit; our display columns are integer
  // cents. Reject non-positive and unsafe values rather than truncating.
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function readInterval(
  customData: Record<string, unknown> | undefined,
  billingCycle: Record<string, unknown> | undefined,
): PriceInterval | null {
  const declared = customData?.billing_interval;
  if (declared === "month" || declared === "year") return declared;
  const cadence = billingCycle?.interval;
  if (cadence === "month") return "month";
  if (cadence === "year") return "year";
  return null;
}

/**
 * Decode a verified Paddle price webhook payload. Returns null when the event
 * is not a catalog price change we can safely map to a plan card.
 */
export function decidePriceProjection(payload: unknown): PriceProjectionAction | null {
  if (!isRecord(payload)) return null;
  if (typeof payload.event_type !== "string") return null;
  if (!PRICE_EVENT_TYPES.has(payload.event_type)) return null;

  const data = isRecord(payload.data) ? payload.data : null;
  if (!data) return null;

  const priceId = data.id;
  if (typeof priceId !== "string" || !priceId.startsWith("pri_")) return null;

  const customData = isRecord(data.custom_data) ? data.custom_data : undefined;
  const billingCycle = isRecord(data.billing_cycle)
    ? data.billing_cycle
    : undefined;
  const unitPrice = isRecord(data.unit_price) ? data.unit_price : null;
  if (!unitPrice) return null;

  const planKey = customData?.plan_key;
  const interval = readInterval(customData, billingCycle);
  const amountCents = parseAmount(unitPrice.amount);
  const currencyCode = unitPrice.currency_code;
  const status = data.status === "archived" ? "archived" : data.status === "active" ? "active" : null;

  if (
    !isPlanKey(planKey) ||
    !interval ||
    amountCents === null ||
    typeof currencyCode !== "string" ||
    currencyCode.trim() === "" ||
    !status
  )
    return null;

  // Annual Paddle prices charge the full year; the frozen card shows a
  // monthly-equivalent figure. Reject prices that cannot be split evenly
  // instead of silently rounding the customer-facing number.
  const displayCents =
    interval === "year"
      ? amountCents % 12 === 0
        ? amountCents / 12
        : null
      : amountCents;
  if (displayCents === null || displayCents <= 0) return null;

  return {
    planKey,
    interval,
    priceId,
    amountCents,
    displayCents,
    currencyCode: currencyCode.trim().toUpperCase(),
    status,
    providerUpdatedAt:
      typeof data.updated_at === "string" ? data.updated_at : null,
  };
}
