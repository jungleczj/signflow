import type { OpportunityCommandDependencies } from "./command-http";
import {
  createSupabaseOpportunityCommandPort,
  type SupabaseCommandClientLike,
} from "./supabase-command-port";
import { createServerSupabaseClient } from "../supabase/server";

export async function createOpportunityCommandDependencies(): Promise<OpportunityCommandDependencies> {
  const supabase = await createServerSupabaseClient();
  const port = createSupabaseOpportunityCommandPort(
    supabase as unknown as SupabaseCommandClientLike,
  );
  return {
    ...port,
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
  };
}
