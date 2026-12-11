import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { resolveWorkspaceAccess } from "../../src/lib/auth/workspace-access";

export const dynamic = "force-dynamic";

/**
 * Landing-page Free trial entry. A signed-in visitor goes straight to Home;
 * everyone else is asked to sign in and returns to Home afterwards.
 */
export async function GET(request: NextRequest) {
  const cookieStore = await cookies();
  const access = await resolveWorkspaceAccess({
    async hasSessionCredential() {
      return cookieStore
        .getAll()
        .some(
          ({ name, value }) =>
            /^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(name) &&
            value.length > 0,
        );
    },
  });
  const destination =
    access === "PUBLIC" ? "/login?next=%2Fdashboard" : "/dashboard";
  return NextResponse.redirect(new URL(destination, request.url));
}
