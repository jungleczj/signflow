import { NextResponse } from "next/server";

import { createServerSupabaseClient } from "../../../src/lib/supabase/server";

export async function POST(request: Request): Promise<NextResponse> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
