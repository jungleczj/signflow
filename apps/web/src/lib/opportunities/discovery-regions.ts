import snapshot from "./discovery-region-snapshot.json";

export type DiscoveryRegion = Readonly<{
  key: string;
  parentKey: string | null;
  name: string;
  stateCode: string | null;
  type: "COUNTRY" | "STATE" | "CITY" | "COUNTY";
  coverage: string;
  checkedAt: string | null;
  sourceCount: number;
  archivedLeadCount: number;
}>;
export type DiscoveryRegionDirectory = Readonly<{
  regions: readonly DiscoveryRegion[];
  capturedAt: string;
  mode: "LIVE" | "SNAPSHOT";
}>;
export function discoveryRegionKey(value: string): string {
  const aliases: Record<string, string> = {
    austin: "US:TX:CITY:AUSTIN",
    seattle: "US:WA:CITY:SEATTLE",
    sf: "US:CA:CITY:SAN_FRANCISCO",
    miami: "US:FL:CITY:MIAMI",
  };
  const key = aliases[value] ?? value;
  if (
    !/^(?:US|US:[A-Z]{2}(?::(?:CITY|COUNTY):[A-Z0-9_-]+)?)$/.test(key) ||
    key.length > 120
  )
    throw new Error("DISCOVERY_REGION_INVALID");
  return key;
}
export function readRegionDirectory(
  value: unknown,
  mode: DiscoveryRegionDirectory["mode"],
): DiscoveryRegionDirectory {
  if (!value || typeof value !== "object")
    throw new Error("DISCOVERY_REGION_DIRECTORY_INVALID");
  const input = value as { regions?: unknown; capturedAt?: unknown };
  if (
    !Array.isArray(input.regions) ||
    typeof input.capturedAt !== "string" ||
    !Number.isFinite(Date.parse(input.capturedAt)) ||
    input.regions.length > 5000
  )
    throw new Error("DISCOVERY_REGION_DIRECTORY_INVALID");
  const keys = new Set<string>();
  for (const row of input.regions) {
    if (
      !row ||
      typeof row !== "object" ||
      typeof row.key !== "string" ||
      discoveryRegionKey(row.key) !== row.key ||
      keys.has(row.key) ||
      typeof row.name !== "string" ||
      !row.name.trim() ||
      !["COUNTRY", "STATE", "CITY", "COUNTY"].includes(row.type) ||
      !(row.parentKey === null || typeof row.parentKey === "string") ||
      !(
        row.stateCode === null ||
        (typeof row.stateCode === "string" && /^[A-Z]{2}$/.test(row.stateCode))
      ) ||
      !Number.isSafeInteger(row.sourceCount) ||
      row.sourceCount < 0 ||
      !Number.isSafeInteger(row.archivedLeadCount) ||
      row.archivedLeadCount < 0
    )
      throw new Error("DISCOVERY_REGION_DIRECTORY_INVALID");
    keys.add(row.key);
  }
  if (
    input.regions.some(
      (row) => row.parentKey !== null && !keys.has(row.parentKey),
    )
  )
    throw new Error("DISCOVERY_REGION_DIRECTORY_PARENT_MISSING");
  return { regions: input.regions, capturedAt: input.capturedAt, mode };
}
export async function loadDiscoveryRegionDirectory(
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { code?: string } | null }>,
): Promise<DiscoveryRegionDirectory> {
  const { data, error } = await rpc("read_discovery_regions", {});
  if (error?.code === "PGRST202" || error?.code === "42883")
    return readRegionDirectory(snapshot, "SNAPSHOT");
  if (error) throw new Error("DISCOVERY_REGION_DIRECTORY_UNAVAILABLE");
  return readRegionDirectory(data, "LIVE");
}
export function discoveryRegionScope(
  directory: DiscoveryRegionDirectory,
  selection: string,
): readonly string[] {
  const key = discoveryRegionKey(selection);
  if (!directory.regions.some((row) => row.key === key))
    throw new Error("DISCOVERY_REGION_NOT_REGISTERED");
  const included = new Set([key]);
  for (let depth = 0; depth < 5; depth++)
    for (const row of directory.regions)
      if (row.parentKey && included.has(row.parentKey)) included.add(row.key);
  return [...included];
}
export function discoveryReadRegionKeys(
  directory: DiscoveryRegionDirectory,
  selection: string,
): readonly string[] {
  // Directory counts are a snapshot, not a read-eligibility gate. A city can
  // acquire its first lead after capture and must still be queried from US/state.
  return discoveryRegionScope(directory, selection);
}
export async function readDiscoveryRegions<T>(
  keys: readonly string[],
  load: (key: string) => Promise<T>,
): Promise<T[]> {
  const groups: T[] = [];
  // The current directory has 102 entries. Avoid firing the whole directory at
  // PostgREST at once; preserve each region's own permission/scope checks.
  for (let offset = 0; offset < keys.length; offset += 8)
    groups.push(
      ...(await Promise.all(keys.slice(offset, offset + 8).map(load))),
    );
  return groups;
}
export function regionSearch(
  directory: DiscoveryRegionDirectory,
  query: string,
): readonly DiscoveryRegion[] {
  const q = query.trim().toLowerCase();
  const byKey = new Map(directory.regions.map((row) => [row.key, row]));
  return directory.regions
    .filter(
      (row) =>
        !q ||
        [
          row.name,
          row.stateCode,
          row.key,
          byKey.get(`US:${row.stateCode}`)?.name,
        ].some((value) => value?.toLowerCase().includes(q)),
    )
    .sort(
      (a, b) =>
        (a.stateCode ?? "").localeCompare(b.stateCode ?? "") ||
        a.type.localeCompare(b.type) ||
        a.name.localeCompare(b.name),
    );
}
export function regionLabel(region: DiscoveryRegion): string {
  return region.type === "COUNTRY"
    ? "All registered regions"
    : region.type === "STATE"
      ? `${region.name} (${region.stateCode})`
      : `${region.name}, ${region.stateCode}`;
}
