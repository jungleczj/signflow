import { type NextRequest, NextResponse } from "next/server";

import { attachSignup } from "../../../src/lib/attribution/server";
import { resolvePostAuthDestination } from "../../../src/lib/auth/post-auth-destination";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import { authRequestOrigin } from "../../../src/lib/auth/request-origin";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (!tokenHash || type !== "email") return authError(request, "magic-link");

  const supabase = await createServerSupabaseClient();
  const verification = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "email",
  });
  if (verification.error) return authError(request, "magic-link");

  const response = NextResponse.redirect(
    new URL(
      resolvePostAuthDestination({
        requestedPath: request.nextUrl.searchParams.get("next"),
      }),
      authRequestOrigin(request),
    ),
  );
  await attachSignup(request, response, verification.data?.user);
  return response;
}

function authError(request: NextRequest, reason: string): NextResponse {
  const destination = new URL("/login", authRequestOrigin(request));
  destination.searchParams.set("authError", reason);
  return NextResponse.redirect(destination);
}
