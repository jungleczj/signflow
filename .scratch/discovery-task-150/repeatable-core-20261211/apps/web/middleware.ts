import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { guardSessionBoundary } from "./src/lib/auth/session-boundary";
import { readSupabasePublicConfig } from "./src/lib/supabase/config";

export async function middleware(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = readSupabasePublicConfig();
  const supabase = createServerClient(url, publishableKey, {
    db: { schema: "api" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });

  const decision = await guardSessionBoundary(
    {
      pathname: request.nextUrl.pathname,
      search: request.nextUrl.search,
    },
    {
      async getVerifiedUserId() {
        const { data, error } = await supabase.auth.getClaims();
        if (error) return null;
        return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
      },
    },
  );
  if (decision.kind === "next") {
    return response;
  }

  const redirectResponse = NextResponse.redirect(
    new URL(decision.location, request.url),
  );
  response.cookies
    .getAll()
    .forEach((cookie) => redirectResponse.cookies.set(cookie));
  for (const name of ["cache-control", "expires", "pragma"]) {
    const value = response.headers.get(name);
    if (value) redirectResponse.headers.set(name, value);
  }
  return redirectResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|landing/assets/|brand/|icon.svg).*)",
  ],
};
