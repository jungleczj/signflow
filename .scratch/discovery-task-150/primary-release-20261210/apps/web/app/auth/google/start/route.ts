import { type NextRequest, NextResponse } from "next/server";

import {
  buildOAuthCallbackUrl,
  readSafeLoginDestination,
  startGoogleSignIn,
} from "../../../../src/lib/auth/passwordless-login";
import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { authRequestOrigin } from "../../../../src/lib/auth/request-origin";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const origin = authRequestOrigin(request);
  const next = readSafeLoginDestination(
    request.nextUrl.searchParams.get("next"),
  );
  const supabase = await createServerSupabaseClient();
  const result = await startGoogleSignIn(
    { redirectTo: buildOAuthCallbackUrl(origin, next) },
    {
      signInWithOAuth: (credentials) =>
        supabase.auth.signInWithOAuth(credentials),
    },
  );
  if (result.ok) return NextResponse.redirect(result.url);

  const login = new URL("/login", origin);
  login.searchParams.set("next", next);
  login.searchParams.set("authError", "google");
  return NextResponse.redirect(login);
}
