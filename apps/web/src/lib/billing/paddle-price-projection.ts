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
  /** Raw Paddle unit price in the minor currency unit. */
  amountCents: number;
  /** Monthly-equivalent cents rendered on the frozen plan card. */
  displayCents: number;
  /** Quantity charged per billing cycle (annual prices bill 12 units). */
  quantity: number;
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

  // Annual plans are modeled as a monthly unit price with quantity locked at
  // 12, so Paddle checkout shows the same $/mo figure as the frozen card while
  // billing one year at a time. The webhook amount is therefore already the
  // monthly-equivalent display value — never divide it again. Fail closed if
  // the quantity is not exactly 12, which would mean a different total is
  // being charged than the card advertises.
  const quantityRaw = data.quantity;
  const quantity =
    isRecord(quantityRaw) &&
    quantityRaw.minimum === 12 &&
    quantityRaw.maximum === 12
      ? 12
      : interval === "year"
        ? null
        : 1;
  if (quantity === null) return null;

  const displayCents = amountCents;
  if (displayCents <= 0) return null;

  return {
    planKey,
    interval,
    priceId,
    amountCents,
    displayCents,
    quantity,
    currencyCode: currencyCode.trim().toUpperCase(),
    status,
    providerUpdatedAt:
      typeof data.updated_at === "string" ? data.updated_at : null,
  };
}
