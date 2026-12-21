import { createEntitlementDeps } from "./entitlements-server";
import { createUsageLedgerDeps } from "./usage-ledger-server";
import type { AccessControlDeps } from "./access-control";

/**
 * Shadow mode by default (commercial spec §6): record intended usage, never
 * block. Set BILLING_GATE_MODE=enforce only after Product Owner GA sign-off and
 * real subscriptions exist — otherwise existing users would be locked out.
 */
function gateMode(): "shadow" | "enforce" {
  return process.env.BILLING_GATE_MODE === "enforce" ? "enforce" : "shadow";
}

export function createAccessControlDeps(): AccessControlDeps {
  return {
    entitlement: createEntitlementDeps(),
    ledger: createUsageLedgerDeps(),
    mode: gateMode(),
  };
}
