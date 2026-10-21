import { createServerSupabaseClient } from "../supabase/server";
import { createGooglePlacesAddressProvider } from "./google-places-address";
import type { ProjectAddressHttpDependencies } from "./project-address-http";

export async function createProjectAddressServerDependencies(): Promise<ProjectAddressHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const apiKey = (
    process.env.GOOGLE_PLACES_API_KEY ??
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  )?.trim();
  const provider = apiKey
    ? createGooglePlacesAddressProvider({ apiKey })
    : null;
  return {
    autocomplete: provider?.autocomplete ?? null,
    resolve: provider?.resolve ?? null,
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership(actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
        role: String(data.role),
      };
    },
  };
}
