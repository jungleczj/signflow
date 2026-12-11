"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  buildPlanDisplay,
  planLabel,
  type EntitlementUsageResponse,
  type PlanDisplay,
} from "../../src/lib/billing/entitlement-display";
import {
  ENTITLEMENT_REFRESH_EVENT,
  ENTITLEMENT_REFRESH_PARAM,
  hasEntitlementRefreshMarker,
  shouldRetryEntitlementRead,
} from "../../src/lib/billing/entitlement-refresh";

export type EntitlementsState = Readonly<{
  loading: boolean;
  subscribed: boolean;
  planLabel: string;
  display: PlanDisplay | null;
  /** Raw server payload, used by panels that need a specific quota/usage. */
  raw: EntitlementUsageResponse | null;
  /** Re-fetch entitlements (e.g. after cancelling a subscription). */
  reload: () => Promise<void>;
}>;

const INITIAL_DATA = {
  loading: true,
  subscribed: false,
  planLabel: planLabel(null),
  display: null,
  raw: null,
} as const;

const INITIAL: EntitlementsState = { ...INITIAL_DATA, reload: async () => {} };

const RETRY_DELAY_MS = 1500;

/** Remove the one-shot post-checkout marker without triggering navigation. */
function clearRefreshMarker() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(ENTITLEMENT_REFRESH_PARAM)) return;
  url.searchParams.delete(ENTITLEMENT_REFRESH_PARAM);
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

/**
 * Loads server-authoritative entitlements. On a checkout return the webhook
 * can lag behind the payment event, so a single read may still report false;
 * the bounded retry below keeps polling until the projection commits.
 */
export function useEntitlements(member: boolean): EntitlementsState {
  const [state, setState] = useState<EntitlementsState>(() =>
    member ? INITIAL : { ...INITIAL, loading: false },
  );
  const mounted = useRef(true);

  const load = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch("/api/billing/entitlements", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("ENTITLEMENTS_READ_FAILED");
      const body = (await response.json()) as EntitlementUsageResponse;
      if (!mounted.current) return false;
      const subscribed = body.subscribed === true;
      setState({
        loading: false,
        subscribed,
        planLabel: planLabel(body.plan),
        display: buildPlanDisplay(body),
        raw: body,
        reload: () => load().then(() => undefined),
      });
      return subscribed;
    } catch {
      if (mounted.current)
        setState({
          ...INITIAL_DATA,
          loading: false,
          subscribed: false,
          reload: () => load().then(() => undefined),
        });
      return false;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (member) void load();
    else setState({ ...INITIAL_DATA, loading: false, reload: async () => {} });
    return () => {
      mounted.current = false;
    };
  }, [member, load]);

  // Keep reading server truth until it matches the expected outcome, or until
  // the bounded attempt limit is reached. Cancellation needs a single read;
  // an upgrade may need several while Paddle's webhook catches up.
  const refreshUntil = useCallback(
    async (expectedSubscribed: boolean | undefined, isActive: () => boolean) => {
      let attempts = 0;
      for (;;) {
        if (!isActive() || !mounted.current) return;
        const subscribed = await load();
        if (!isActive() || !mounted.current) return;
        if (expectedSubscribed !== true || subscribed) return;
        attempts += 1;
        if (!shouldRetryEntitlementRead(false, attempts)) return;
        await new Promise<void>((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    },
    [load],
  );

  // Every billing change (checkout completion or cancellation) broadcasts.
  // Each mounted gate re-reads server truth with no-store, so no component
  // keeps a stale entitlement snapshot behind a paid gate.
  useEffect(() => {
    if (!member) return;
    let cancelled = false;
    function onRefresh(event: Event) {
      const expected = (event as CustomEvent<{ expectedSubscribed?: boolean }>)
        .detail?.expectedSubscribed;
      void refreshUntil(expected, () => !cancelled);
    }
    window.addEventListener(ENTITLEMENT_REFRESH_EVENT, onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(ENTITLEMENT_REFRESH_EVENT, onRefresh);
    };
  }, [member, refreshUntil]);

  // After checkout from the landing page the app returns with a one-shot
  // marker. Keep reading until the webhook has projected the payment.
  useEffect(() => {
    if (!member || !hasEntitlementRefreshMarker(window.location.search)) return;

    let cancelled = false;
    void refreshUntil(true, () => !cancelled).then(() => {
      if (!cancelled) clearRefreshMarker();
    });
    return () => {
      cancelled = true;
    };
  }, [member, refreshUntil]);

  return state;
}
