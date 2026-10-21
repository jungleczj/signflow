import { handleOpportunityList } from "../../../src/lib/opportunities/http";
import {
  createSupabaseOpportunityQueryPort,
  type SupabaseQueryBuilderLike,
} from "../../../src/lib/opportunities/supabase-port";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const supabase = await createServerSupabaseClient();
  const revision = new URL(request.url).searchParams.get("revision") ?? "0";
  const queryPort = createSupabaseOpportunityQueryPort(
    {
      from(table) {
        return supabase.from(table) as unknown as SupabaseQueryBuilderLike;
      },
      rpc(functionName, arguments_) {
        return supabase.rpc(functionName, arguments_);
      },
    },
    { cacheNamespace: `opportunity-workspace:${revision}` },
  );

  return handleOpportunityList(request, {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) throw error;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    queryPort,
  });
}
