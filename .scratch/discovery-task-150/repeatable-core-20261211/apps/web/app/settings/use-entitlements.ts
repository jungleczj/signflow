"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  buildPlanDisplay,
  planLabel,
  type EntitlementUsageResponse,
  type PlanDisplay,
} from "../../src/lib/billing/entitlement-display";

export type EntitlementsState = Readonly<{
  loading: boolean;
  subscribed: boolean;
  planLabel: string;
  display: PlanDisplay | null;
  /** Raw server payload, used by panels that need a specific quota/usage. */
  raw: EntitlementUsageResponse | null;
}>;

const INITIAL: EntitlementsState = {
  loading: true,
  subscribed: false,
  planLabel: planLabel(null),
  display: null,
  raw: null,
};

/** Loads server-authoritative entitlements for the Account tab, once per mount. */
export function useEntitlements(member: boolean): EntitlementsState {
  const [state, setState] = useState<EntitlementsState>(() =>
    member ? INITIAL : { ...INITIAL, loading: false },
  );
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/billing/entitlements", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("ENTITLEMENTS_READ_FAILED");
      const body = (await response.json()) as EntitlementUsageResponse;
      if (!mounted.current) return;
      setState({
        loading: false,
        subscribed: body.subscribed === true,
        planLabel: planLabel(body.plan),
        display: buildPlanDisplay(body),
        raw: body,
      });
    } catch {
      if (mounted.current)
        setState({ ...INITIAL, loading: false, subscribed: false });
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (member) void load();
    else setState({ ...INITIAL, loading: false });
    return () => {
      mounted.current = false;
    };
  }, [member, load]);

  return state;
}
