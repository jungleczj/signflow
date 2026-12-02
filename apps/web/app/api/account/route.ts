import { createServerSupabaseClient } from "../../../src/lib/supabase/server";

export const dynamic = "force-dynamic";

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

/** Update the signed-in user's display name (profile + auth metadata). */
export async function PATCH(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsError ? null : (claimsData?.claims?.sub as string | undefined);
  if (!userId) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);

  let body: unknown;
  try { body = await request.json(); } catch { return json({ code: "ACCOUNT_REQUEST_INVALID" }, 400); }
  const displayName =
    typeof (body as Record<string, unknown>)?.displayName === "string"
      ? (body as { displayName: string }).displayName.trim()
      : "";
  if (!displayName || displayName.length > 120) {
    return json({ code: "PROFILE_NAME_INVALID" }, 400);
  }

  const { error: profileError } = await supabase.rpc("update_workspace_profile", {
    p_display_name: displayName,
  });
  if (profileError) return json({ code: "PROFILE_UPDATE_FAILED" }, 503);
  await supabase.auth.updateUser({ data: { full_name: displayName } });
  return json({ displayName }, 200);
}

/** Add or change the account email (Supabase sends a verification email). */
export async function POST(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData?.claims?.sub) {
    return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  }
  let body: unknown;
  try { body = await request.json(); } catch { return json({ code: "ACCOUNT_REQUEST_INVALID" }, 400); }
  const email =
    typeof (body as Record<string, unknown>)?.email === "string"
      ? (body as { email: string }).email.trim().toLowerCase()
      : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return json({ code: "EMAIL_INVALID" }, 400);
  }
  const { error } = await supabase.auth.updateUser({ email });
  if (error) return json({ code: "EMAIL_UPDATE_FAILED" }, 400);
  return json({ email, pendingVerification: true }, 200);
}
