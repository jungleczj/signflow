import { projectDiscoveryArchive } from "../opportunities/discovery-archive-model";
import { readDiscoveryRegions } from "../opportunities/discovery-regions";
import type { OpportunityRecord } from "../opportunities/read-model";

import type { PublicOpportunityBatch } from "./public-opportunity-service";

export const PUBLIC_DISCOVERY_REGION_KEY = "US:TX:CITY:AUSTIN";
export const PUBLIC_DISCOVERY_WINDOW_DAYS = 30;
export const PUBLIC_DISCOVERY_ANONYMOUS_ORGANIZATION = "public";

type RpcLike = (
  name: string,
  args: Readonly<Record<string, unknown>>,
) => Promise<{ data: unknown; error: unknown }>;

export type PublicArchiveDependencies = Readonly<{
  rpc: RpcLike;
  now?: () => Date;
}>;

export async function loadPublicArchiveBatch(
  command: Readonly<{ traceId: string; regionKeys?: readonly string[] }>,
  dependencies: PublicArchiveDependencies,
): Promise<PublicOpportunityBatch> {
  const asOf = (dependencies.now?.() ?? new Date()).toISOString();
  const regionKeys = command.regionKeys ?? [PUBLIC_DISCOVERY_REGION_KEY];
  if (
    !regionKeys.length ||
    regionKeys.length > 102 ||
    new Set(regionKeys).size !== regionKeys.length
  )
    throw new Error("PUBLIC_ARCHIVE_REGION_SCOPE_INVALID");
  const groups = await readDiscoveryRegions(regionKeys, async (regionKey) => {
    const { data, error } = await dependencies.rpc(
      "read_public_discovery_snapshot",
      {
        p_region_key: regionKey,
        p_days: PUBLIC_DISCOVERY_WINDOW_DAYS,
        p_limit: 200,
      },
    );
    if (error || data == null) throw new Error("PUBLIC_ARCHIVE_UNAVAILABLE");
    const items = projectDiscoveryArchive(data, {
      organizationId: PUBLIC_DISCOVERY_ANONYMOUS_ORGANIZATION,
      regionKey,
      asOf,
      windowDays: PUBLIC_DISCOVERY_WINDOW_DAYS,
    });
    return items;
  });
  const items = groups.flat();
  const records: readonly OpportunityRecord[] = [...items].sort((left, right) =>
    right.signalDate.localeCompare(left.signalDate),
  );
  return Object.freeze({
    items: Object.freeze(records),
    sourceCount: regionKeys.length,
    completedSources: regionKeys.length,
    degradedSources: Object.freeze([]),
    quarantined: 0,
    rawRecords: records.length,
    qualifiedRecords: records.length,
    filteredRecords: 0,
    nextCursor: null,
    traceId: command.traceId,
  });
}
