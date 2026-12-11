import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { loadEntitlementSnapshot } from "../../../../src/lib/billing/entitlements";
import { createEntitlementDeps } from "../../../../src/lib/billing/entitlements-server";
import { parseWorkspaceUsage } from "../../../../src/lib/billing/workspace-usage";
import { readBalance } from "../../../../src/lib/billing/usage-ledger";
import { createUsageLedgerDeps } from "../../../../src/lib/billing/usage-ledger-server";
import {
  METRIC_KEYS,
  toStoredQuota,
} from "../../../../src/lib/billing/plan-entitlements";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-authoritative entitlement view for the signed-in organization.
 * Reports the verified plan, quotas, feature switches and derived ledger
 * balances. No client input can change any value here. Used for display and
 * for UI feature gating; writes/enforcement happen server-side only.
 */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || typeof claims?.claims?.sub !== "string")
    return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 });

  const { data: membership, error: memberError } = await supabase
    .from("active_memberships")
    .select("organization_id, status")
    .eq("user_id", claims.claims.sub as string)
    .eq("status", "active")
    .order("organization_id")
    .limit(1)
    .maybeSingle();
  if (memberError || !membership)
    return Response.json({ code: "NO_ACTIVE_WORKSPACE" }, { status: 403 });

  const organizationId = Number(membership.organization_id);
  if (!Number.isSafeInteger(organizationId) || organizationId < 1)
    return Response.json({ code: "INVALID_WORKSPACE" }, { status: 403 });

  const snapshot = await loadEntitlementSnapshot(
    createEntitlementDeps(),
    organizationId,
  );
  const ledger = createUsageLedgerDeps();
  const balances: Record<string, { used: number; reserved: number }> = {};
  for (const metric of METRIC_KEYS) {
    balances[metric] = await readBalance(ledger, { organizationId, metric });
  }

  // Real usage counts (active seats, shop locations) exposed by a read-only
  // RPC scoped to the session's active organization via auth.uid().
  const { data: usageData, error: usageError } = await supabase.rpc(
    "workspace_usage",
  );
  // workspace_usage() returns a single jsonb OBJECT, not an array. The old
  // array-only parse reported seats=0 everywhere, so the UI never saw a full
  // plan and the Account usage card always showed zero seats/locations.
  const usage = !usageError
    ? parseWorkspaceUsage(usageData)
    : { seats: 0, shop_locations: 0 };

  // Normalize the internal UNLIMITED sentinel (-1) to the stored/display
  // sentinel (2147483647) so every consumer sees one representation. Scale's
  // unlimited seats previously shipped as -1 while the UI compared against
  // 2147483647, which wrongly disabled Invite on unlimited plans.
  const publicQuotas = snapshot.quotas
    ? Object.fromEntries(
        Object.entries(snapshot.quotas).map(([key, value]) => [
          key,
          toStoredQuota(value),
        ]),
      )
    : null;

  return Response.json(
    {
      plan: snapshot.planKey,
      subscribed: snapshot.subscribed,
      quotas: publicQuotas,
      features: [...snapshot.features],
      balances,
      usage,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
