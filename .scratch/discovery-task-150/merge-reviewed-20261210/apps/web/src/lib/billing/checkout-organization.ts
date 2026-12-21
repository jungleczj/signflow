import { randomUUID } from "node:crypto";

import {
  buildOrganizationBootstrapCommand,
  type OrganizationBootstrapCommand,
} from "../onboarding/onboarding-http";

/**
 * A brand-new logged-in user can subscribe without creating a workspace first.
 * We bootstrap a minimal default workspace through the existing idempotent RPC
 * (which verifies auth.uid() and makes the caller an active owner), then re-read
 * active membership so the subscription is attributed to an authorization-verified
 * organization rather than to the RPC return value alone.
 */
const DEFAULT_WORKSPACE_NAME = "My Sign Shop";
const DEFAULT_WORKSPACE_TIMEZONE = "UTC";

export type CheckoutOrganizationDependencies = Readonly<{
  findActiveOrganizationId: (actorUserId: string) => Promise<number | null>;
  bootstrapOrganization: (
    command: OrganizationBootstrapCommand,
  ) => Promise<unknown>;
  traceId?: () => string;
}>;

export type CheckoutOrganizationResult =
  | Readonly<{ ok: true; organizationId: number; created: boolean }>
  | Readonly<{
      ok: false;
      code: "NO_ACTIVE_WORKSPACE" | "WORKSPACE_BOOTSTRAP_FAILED";
    }>;

export async function resolveCheckoutOrganization(
  actorUserId: string,
  dependencies: CheckoutOrganizationDependencies,
): Promise<CheckoutOrganizationResult> {
  const existing = await dependencies.findActiveOrganizationId(actorUserId);
  if (existing !== null)
    return { ok: true, organizationId: existing, created: false };

  const command = buildOrganizationBootstrapCommand(
    {
      name: DEFAULT_WORKSPACE_NAME,
      timezone: DEFAULT_WORKSPACE_TIMEZONE,
    },
    actorUserId,
    (dependencies.traceId ?? randomUUID)(),
  );

  try {
    await dependencies.bootstrapOrganization(command);
  } catch {
    return { ok: false, code: "WORKSPACE_BOOTSTRAP_FAILED" };
  }

  const bootstrapped = await dependencies.findActiveOrganizationId(actorUserId);
  if (bootstrapped === null)
    return { ok: false, code: "WORKSPACE_BOOTSTRAP_FAILED" };
  return { ok: true, organizationId: bootstrapped, created: true };
}
