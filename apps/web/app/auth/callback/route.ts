import { type NextRequest, NextResponse } from "next/server";

import { attachSignup } from "../../../src/lib/attribution/server";
import { resolvePostAuthDestination } from "../../../src/lib/auth/post-auth-destination";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import { authRequestOrigin } from "../../../src/lib/auth/request-origin";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return authError(request, "google-no-code");

  const supabase = await createServerSupabaseClient();
  const exchange = await supabase.auth.exchangeCodeForSession(code);
  if (exchange.error) {
    console.warn("[auth/google] Code exchange failed", {
      code: exchange.error.code ?? "unknown",
    });
    return authError(request, "google-exchange");
  }

  const response = NextResponse.redirect(
    new URL(
      resolvePostAuthDestination({
        requestedPath: request.nextUrl.searchParams.get("next"),
      }),
      authRequestOrigin(request),
    ),
  );
  await attachSignup(request, response, exchange.data?.user);
  return response;
}

function authError(request: NextRequest, reason: string): NextResponse {
  const destination = new URL("/login", authRequestOrigin(request));
  destination.searchParams.set("authError", reason);
  return NextResponse.redirect(destination);
}
