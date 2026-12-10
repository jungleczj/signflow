import { createEntitlementDeps } from "./entitlements-server";
import { createUsageLedgerDeps } from "./usage-ledger-server";
import type { AccessControlDeps } from "./access-control";

/**
 * Default `enforce_subscribers`: organizations WITH a verified subscription are
 * blocked when their plan quota is exhausted; users without a subscription keep
 * the legacy no-lockout behaviour (usage is still recorded). Full `enforce`
 * (which also blocks unsubscribed users) requires BILLING_GATE_MODE=enforce and
 * Product Owner GA sign-off. `shadow` disables all blocking.
 */
function gateMode(): "shadow" | "enforce_subscribers" | "enforce" {
  const configured = process.env.BILLING_GATE_MODE;
  if (configured === "enforce" || configured === "shadow") return configured;
  return "enforce_subscribers";
}

export function createAccessControlDeps(): AccessControlDeps {
  return {
    entitlement: createEntitlementDeps(),
    ledger: createUsageLedgerDeps(),
    mode: gateMode(),
  };
}
