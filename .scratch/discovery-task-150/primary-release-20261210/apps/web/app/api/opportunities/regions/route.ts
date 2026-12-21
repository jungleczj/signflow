import { createPublicArchiveClient } from "../../../../src/lib/supabase/public-archive";
import { loadDiscoveryRegionDirectory } from "../../../../src/lib/opportunities/discovery-regions";
export const dynamic = "force-dynamic";
export async function GET() {
  const traceId = crypto.randomUUID();
  try {
    const client = createPublicArchiveClient();
    const directory = await loadDiscoveryRegionDirectory((name, args) =>
      client.rpc(name, args),
    );
    return Response.json(
      { ...directory, traceId },
      {
        headers: {
          "cache-control": "public, s-maxage=60, stale-while-revalidate=300",
          "x-trace-id": traceId,
        },
      },
    );
  } catch {
    return Response.json(
      { code: "DISCOVERY_REGION_DIRECTORY_UNAVAILABLE", traceId },
      {
        status: 503,
        headers: { "cache-control": "no-store", "x-trace-id": traceId },
      },
    );
  }
}
