import { projectDiscoveryArchive } from "../opportunities/discovery-archive-model";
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
  command: Readonly<{ traceId: string }>,
  dependencies: PublicArchiveDependencies,
): Promise<PublicOpportunityBatch> {
  const asOf = (dependencies.now?.() ?? new Date()).toISOString();
  const { data, error } = await dependencies.rpc(
    "read_public_discovery_snapshot",
    {
      p_region_key: PUBLIC_DISCOVERY_REGION_KEY,
      p_days: PUBLIC_DISCOVERY_WINDOW_DAYS,
      p_limit: 200,
    },
  );
  if (error || data == null) throw new Error("PUBLIC_ARCHIVE_UNAVAILABLE");
  const items = projectDiscoveryArchive(data, {
    organizationId: PUBLIC_DISCOVERY_ANONYMOUS_ORGANIZATION,
    regionKey: PUBLIC_DISCOVERY_REGION_KEY,
    asOf,
    windowDays: PUBLIC_DISCOVERY_WINDOW_DAYS,
  });
  const records: readonly OpportunityRecord[] = [...items].sort((left, right) =>
    right.signalDate.localeCompare(left.signalDate),
  );
  return Object.freeze({
    items: Object.freeze(records),
    sourceCount: 1,
    completedSources: 1,
    degradedSources: Object.freeze([]),
    quarantined: 0,
    rawRecords: records.length,
    qualifiedRecords: records.length,
    filteredRecords: 0,
    nextCursor: null,
    traceId: command.traceId,
  });
}
