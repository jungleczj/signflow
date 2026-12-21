import { handleDiscoveryList } from "../../../../src/lib/opportunities/discovery-http";
import {
  createSupabaseOpportunityQueryPort,
  type SupabaseQueryBuilderLike,
} from "../../../../src/lib/opportunities/supabase-port";
import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { projectDiscoveryArchive } from "../../../../src/lib/opportunities/discovery-archive-model";
import { createPublicArchiveClient } from "../../../../src/lib/supabase/public-archive";
import {
  discoveryRegionKey,
  discoveryReadRegionKeys,
  readDiscoveryRegions,
  loadDiscoveryRegionDirectory,
} from "../../../../src/lib/opportunities/discovery-regions";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export async function GET(request: Request) {
  let selectedRegion: string;
  try {
    selectedRegion = discoveryRegionKey(
      new URL(request.url).searchParams.get("region") ?? "US",
    );
  } catch {
    return Response.json({ code: "DISCOVERY_REGION_INVALID" }, { status: 400 });
  }
  const supabase = await createServerSupabaseClient();
  const queryPort = createSupabaseOpportunityQueryPort(
    {
      from: (table) =>
        supabase.from(table) as unknown as SupabaseQueryBuilderLike,
      rpc: (name, args) => supabase.rpc(name, args),
    },
    { cacheTtlMs: 0 },
  );
  return handleDiscoveryList({
    queryPort,
    archiveOnly: true,
    readArchive: async (organizationId, asOf) => {
      const directoryClient = createPublicArchiveClient();
      const directory = await loadDiscoveryRegionDirectory((name, args) =>
        directoryClient.rpc(name, args),
      );
      const groups = await readDiscoveryRegions(
        discoveryReadRegionKeys(directory, selectedRegion),
        async (regionKey) => {
          const { data, error } = await supabase.rpc("read_discovery_archive", {
            p_organization_id: organizationId,
            p_region_key: regionKey,
            p_days: 30,
          });
          if (error) throw new Error("DISCOVERY_ARCHIVE_QUERY_UNAVAILABLE");
          return projectDiscoveryArchive(data, {
            organizationId,
            regionKey,
            asOf,
          });
        },
      );
      return {
        items: groups.flat(),
        state: "ARCHIVED" as const,
      };
    },
    verifiedActorUserId: async () => {
      const { data, error } = await supabase.auth.getClaims();
      return !error && typeof data?.claims?.sub === "string"
        ? data.claims.sub
        : null;
    },
  });
}
