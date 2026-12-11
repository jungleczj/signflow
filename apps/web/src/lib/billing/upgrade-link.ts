/**
 * Shared upgrade-link construction and safe return-after-payment handling.
 *
 * Every "upgrade / view plans" CTA points to the canonical pricing anchor. A
 * `next` query param carries the page the user came from so that, after Paddle
 * reports checkout.completed, the landing script returns them to that page.
 * Only same-origin, app-internal paths are accepted as return targets; an
 * absolute URL or protocol-relative URL is rejected to prevent open redirect.
 */

export const PRICING_URL = "https://signflow.cn/#pricing";

/**
 * Build the pricing URL with a safe same-origin return target.
 * `returnTo` must be an internal absolute path (starting with "/", never "//").
 */
export function pricingUrl(returnTo?: string | null): string {
  const safe = safeReturnPath(returnTo);
  if (!safe) return PRICING_URL;
  // Hash must be last: query params live before the #pricing fragment.
  return `https://signflow.cn/?next=${encodeURIComponent(safe)}#pricing`;
}

/** Validate a return target: internal absolute path only. Null when unsafe. */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  // Reject control characters and backslashes (browser URL normalization
  // can turn them into a different host).
  if (/[\x00-\x1f\\]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed, "https://signflow.cn");
    if (parsed.origin !== "https://signflow.cn") return null;
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return null;
  }
}
