import { createHash, randomBytes } from "node:crypto";
import { type NextRequest, type NextResponse } from "next/server";
import type { createAppAdminSupabaseClient } from "../supabase/app-admin";
import {
  positiveReceipt,
  signupTouch,
  windowMs,
  type Account,
} from "./signals";

const revokeHash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

async function attributionClient() {
  const { createAppAdminSupabaseClient } = await import(
    "../supabase/app-admin"
  );
  return createAppAdminSupabaseClient();
}

/** Only called on successful Supabase code exchange or email confirmation. */
export async function attachSignup(
  request: NextRequest,
  response: NextResponse,
  account?: Account | null,
) {
  if (process.env.SEO_ATTRIBUTION_ENABLED !== "true" || !account) return;
  try {
    const consent = request.cookies.get("sf_analytics_consent")?.value;
    const raw = request.cookies.get("sf_seo_first_touch")?.value;
    if (consent !== "granted" || !raw || request.cookies.has("sf_seo_linked"))
      return;
    const { publicPaths } = await import("../../../app/(marketing)/catalog");
    const touch = signupTouch({
      consent,
      raw,
      account,
      paths: publicPaths,
      now: Date.now(),
    });
    if (!touch) return;
    const token = randomBytes(32).toString("hex");
    const admin = await attributionClient();
    const { data, error } = await admin
      .rpc("record_seo_signup", {
        p_actor: account.id,
        p_path: touch.path,
        p_source: touch.source,
        p_touched_at: touch.at,
        p_revoke_hash: revokeHash(token),
      })
      .abortSignal(AbortSignal.timeout(1500));
    if (error) throw new Error();
    if (data !== true) return;
    const options = {
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax" as const,
      path: "/",
      expires: new Date(Date.parse(touch.at) + windowMs),
    };
    response.cookies.set("sf_seo_revoke", token, {
      ...options,
      httpOnly: true,
    });
    response.cookies.set("sf_seo_linked", "1", options);
  } catch {
    // Do not log Supabase responses, user identifiers, paths or cookie values.
    console.warn("[seo] Signup attribution unavailable");
  }
}

/** The browser can only revoke its own link, including after logout or disabling capture. */
export async function withdrawSignup(token: string) {
  try {
    const admin = await attributionClient();
    const { error } = await admin
      .rpc("withdraw_seo_signup", {
        p_revoke_hash: revokeHash(token),
      })
      .abortSignal(AbortSignal.timeout(1500));
    return !error;
  } catch {
    return false;
  }
}

/** Entry point is downstream of verification. Never change webhook delivery semantics. */
export async function recordVerifiedReceipt(
  provider: "paddle" | "creem",
  environment: "sandbox" | "live",
  parsed: unknown,
  admin: ReturnType<typeof createAppAdminSupabaseClient>,
) {
  if (environment !== "live" || process.env.SEO_ATTRIBUTION_ENABLED !== "true")
    return;
  try {
    const receipt = positiveReceipt(provider, parsed);
    if (!receipt) return;
    const { error } = await admin
      .rpc("record_seo_receipt", receipt)
      .abortSignal(AbortSignal.timeout(1500));
    if (error) throw new Error();
  } catch {
    console.warn("[seo] Receipt attribution unavailable");
  }
}
