import { type NextRequest, NextResponse } from "next/server";

import { resolvePostAuthDestination } from "../../../src/lib/auth/post-auth-destination";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return authError(request, "google");

  const supabase = await createServerSupabaseClient();
  const exchange = await supabase.auth.exchangeCodeForSession(code);
  if (exchange.error) return authError(request, "google");

  return NextResponse.redirect(
    new URL(
      resolvePostAuthDestination({
        requestedPath: request.nextUrl.searchParams.get("next"),
      }),
      request.nextUrl.origin,
    ),
  );
}

function authError(request: NextRequest, reason: string): NextResponse {
  const destination = new URL("/login", request.nextUrl.origin);
  destination.searchParams.set("authError", reason);
  return NextResponse.redirect(destination);
}
