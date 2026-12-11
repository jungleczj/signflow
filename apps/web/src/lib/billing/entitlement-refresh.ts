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

/** Window event broadcast when billing changes so every gate re-reads state. */
export const ENTITLEMENT_REFRESH_EVENT = "signflow:entitlements-refresh";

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

/**
 * Ask every mounted entitlements consumer to re-read server state. Both
 * checkout completion and cancellation call this so no component keeps a
 * stale snapshot behind a paid gate. `expectedSubscribed` lets consumers keep
 * retrying an upgrade while the webhook catches up; cancellation is applied
 * synchronously server-side and needs only a single read.
 */
export function broadcastEntitlementsRefresh(expectedSubscribed?: boolean): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(ENTITLEMENT_REFRESH_EVENT, {
      detail: { expectedSubscribed },
    }),
  );
}

/** Append the one-shot refresh marker to an in-app return path. */
export function withEntitlementRefreshMarker(path: string): string {
  const target = new URL(path, window.location.origin);
  target.searchParams.set(ENTITLEMENT_REFRESH_PARAM, "1");
  return target.pathname + target.search + target.hash;
}
