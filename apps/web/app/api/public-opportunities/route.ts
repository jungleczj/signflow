import { handlePublicOpportunityList } from "../../../src/lib/sources/public-opportunity-http";
import { loadPublicArchiveBatch } from "../../../src/lib/sources/public-archive-loader";
import { createPublicArchiveClient } from "../../../src/lib/supabase/public-archive";
import {
  discoveryRegionKey,
  discoveryReadRegionKeys,
  loadDiscoveryRegionDirectory,
} from "../../../src/lib/opportunities/discovery-regions";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// OUR DESIGN: the no-login opportunities preview reads the shared public
// research archive snapshot from the database, not a live source scrape. The
// RPC is an explicit anonymous read surface returning display fields only;
// no tenant data, contact values, raw payloads or write capabilities cross
// this boundary. Response shape is unchanged so the workspace needs no edit.
export async function GET(request: Request): Promise<Response> {
  let regionKey: string;
  try {
    regionKey = discoveryRegionKey(
      new URL(request.url).searchParams.get("region") ?? "US",
    );
  } catch {
    return Response.json({ code: "DISCOVERY_REGION_INVALID" }, { status: 400 });
  }
  return handlePublicOpportunityList(request, {
    load: async ({ traceId }) => {
      const client = createPublicArchiveClient();
      const directory = await loadDiscoveryRegionDirectory((name, args) =>
        client.rpc(name, args),
      );
      return loadPublicArchiveBatch(
        { traceId, regionKeys: discoveryReadRegionKeys(directory, regionKey) },
        { rpc: (name, args) => client.rpc(name, args) as never },
      );
    },
  });
}
