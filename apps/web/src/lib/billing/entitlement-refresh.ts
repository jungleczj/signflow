/**
 * Pure helpers for refreshing entitlements after a Paddle checkout returns.
 *
 * Webhook projection is asynchronous: a page load that happens immediately
 * after payment can still observe subscribed=false even though the payment
 * succeeded. The landing page tags the return URL so the app can retry a
 * bounded number of times instead of freezing on a stale "unsubscribed" state.
 */

export const ENTITLEMENT_REFRESH_PARAM = "billing_refresh";
export const ENTITLEMENT_REFRESH_MAX_ATTEMPTS = 8;

/** True when the search string carries the explicit post-checkout marker. */
export function hasEntitlementRefreshMarker(search: string): boolean {
  try {
    return new URLSearchParams(search).get(ENTITLEMENT_REFRESH_PARAM) === "1";
  } catch {
    return false;
  }
}

/** True while another read can still catch a lagging webhook. */
export function shouldRetryEntitlementRead(
  subscribed: boolean,
  attempts: number,
  maxAttempts: number = ENTITLEMENT_REFRESH_MAX_ATTEMPTS,
): boolean {
  return !subscribed && attempts < maxAttempts;
}
