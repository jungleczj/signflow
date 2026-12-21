import { handleOrganizationBootstrap } from "../../../src/lib/onboarding/onboarding-http";
import { createSupabaseOrganizationBootstrapPort } from "../../../src/lib/onboarding/supabase-onboarding-port";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  return handleOrganizationBootstrap(request, {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    bootstrap: createSupabaseOrganizationBootstrapPort(supabase),
  });
}
