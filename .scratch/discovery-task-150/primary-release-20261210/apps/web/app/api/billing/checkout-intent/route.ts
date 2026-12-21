import { randomBytes } from "node:crypto";

import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { createAppAdminSupabaseClient } from "../../../../src/lib/supabase/app-admin";
import { resolvePlanPriceId, type PlanKey } from "../../../../src/lib/billing/plan-catalog";
import { readPaddleSandboxConfig } from "../../../../src/lib/billing/paddle-config";
import { PADDLE_ENVIRONMENT } from "../../../../src/lib/billing/paddle-projection";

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

  const { data: membership, error: membershipError } = await supabase
    .from("active_memberships")
    .select("organization_id, status")
    .eq("user_id", actorUserId)
    .eq("status", "active")
    .order("organization_id")
    .limit(1)
    .maybeSingle();
  if (membershipError || !membership)
    return Response.json({ code: "NO_ACTIVE_WORKSPACE" }, { status: 403 });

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
      organization_id: Number(membership.organization_id),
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
