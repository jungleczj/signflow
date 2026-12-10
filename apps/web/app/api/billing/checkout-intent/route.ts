import { randomBytes } from "node:crypto";

import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { createAppAdminSupabaseClient } from "../../../../src/lib/supabase/app-admin";
import { resolvePlanPriceId, type PlanKey } from "../../../../src/lib/billing/plan-catalog";
import { readPaddleSandboxConfig } from "../../../../src/lib/billing/paddle-config";
import { PADDLE_ENVIRONMENT } from "../../../../src/lib/billing/paddle-projection";
import { resolveCheckoutOrganization } from "../../../../src/lib/billing/checkout-organization";
import { createSupabaseOrganizationBootstrapPort } from "../../../../src/lib/onboarding/supabase-onboarding-port";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PLANS = ["starter", "growth", "scale"] as const;
type Plan = (typeof PLANS)[number];

/**
 * Create a server-side purchase intent before opening Paddle checkout.
 * The organization is resolved from the verified session's active membership,
 * never from the request body. The returned checkoutRef is the only value the
 * browser passes to Paddle; the webhook resolves it back to this intent.
 */
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();
  if (claimsError || typeof claimsData?.claims?.sub !== "string")
    return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  const actorUserId = claimsData.claims.sub as string;

  // A logged-in user without a workspace is bootstrapped into a minimal
  // default workspace server-side. The RPC verifies auth.uid(), is idempotent
  // per user, and makes the caller an active owner; we then re-read membership
  // so the subscription is attributed to a verified active organization.
  const organization = await resolveCheckoutOrganization(actorUserId, {
    async findActiveOrganizationId(userId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      const id = data ? Number(data.organization_id) : Number.NaN;
      return error || !Number.isFinite(id) ? null : id;
    },
    bootstrapOrganization: createSupabaseOrganizationBootstrapPort(supabase),
  });
  if (!organization.ok)
    return Response.json(
      { code: organization.code },
      { status: organization.code === "NO_ACTIVE_WORKSPACE" ? 403 : 502 },
    );

  let plan: Plan;
  try {
    const body = (await request.json()) as { plan?: unknown };
    if (typeof body.plan !== "string" || !PLANS.includes(body.plan as Plan))
      return Response.json({ code: "INVALID_PLAN" }, { status: 400 });
    plan = body.plan as Plan;
  } catch {
    return Response.json({ code: "INVALID_REQUEST" }, { status: 400 });
  }

  let config;
  try {
    config = readPaddleSandboxConfig();
  } catch {
    return Response.json({ code: "PADDLE_NOT_CONFIGURED" }, { status: 503 });
  }

  // The price ID is resolved from the server-side plan catalog by plan key.
  // The browser sends only a plan (allow-listed above); it never supplies a
  // price or price ID. A missing catalog row fails closed instead of silently
  // charging a shared/fallback price.
  const serverPriceId = await resolvePlanPriceId(plan as PlanKey);
  if (!serverPriceId)
    return Response.json({ code: "PLAN_PRICE_UNAVAILABLE" }, { status: 503 });

  const checkoutRef = `pci_${randomBytes(16).toString("hex")}`;
  const admin = createAppAdminSupabaseClient();
  const { error: insertError } = await admin
    .from("paddle_purchase_intents")
    .insert({
      organization_id: organization.organizationId,
      environment: PADDLE_ENVIRONMENT,
      checkout_ref: checkoutRef,
      price_id: serverPriceId,
      plan_key: plan,
      status: "PENDING",
      created_by: actorUserId,
    });
  if (insertError)
    return Response.json(
      { code: "PADDLE_INTENT_CREATE_FAILED" },
      { status: 500 },
    );

  // Only public, non-secret values go to the browser. The webhook secret and
  // any API key never leave the server.
  return Response.json({
    clientToken: config.clientToken,
    priceId: serverPriceId,
    checkoutRef,
    environment: PADDLE_ENVIRONMENT,
    plan,
  });
}
