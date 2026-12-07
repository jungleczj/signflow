import { describe, expect, it } from "vitest";
import snapshot from "./discovery-region-snapshot.json";
import {
  readRegionDirectory,
  regionSearch,
  discoveryRegionScope,
  discoveryReadRegionKeys,
  readDiscoveryRegions,
  loadDiscoveryRegionDirectory,
} from "./discovery-regions";
describe("complete registered region directory", () => {
  const directory = readRegionDirectory(snapshot, "SNAPSHOT");
  it("reads every selected region with bounded concurrency and preserves failures", async () => {
    const keys = directory.regions.slice(0, 20).map((region) => region.key);
    let active = 0;
    let maximum = 0;
    const result = await readDiscoveryRegions(keys, async (key) => {
      active++;
      maximum = Math.max(maximum, active);
      await Promise.resolve();
      active--;
      return key;
    });
    expect(result).toEqual(keys);
    expect(maximum).toBe(8);
    await expect(
      readDiscoveryRegions(keys, async () => {
        throw new Error("SOURCE_UNAVAILABLE");
      }),
    ).rejects.toThrow("SOURCE_UNAVAILABLE");
  });
  it("reads a newly populated city even when the directory snapshot still reports zero leads", () => {
    const city = directory.regions.find(
      (region) => region.key === "US:NY:CITY:NEW_YORK_CITY",
    )!;
    expect(city.archivedLeadCount).toBe(0);
    expect(discoveryReadRegionKeys(directory, "US")).toContain(city.key);
    expect(discoveryReadRegionKeys(directory, "US:NY")).toEqual([
      "US:NY",
      city.key,
    ]);
    expect(discoveryReadRegionKeys(directory, "US:TN")).not.toContain(city.key);
  });
  it("contains every database-registered state and representative locality, not three demo choices", () => {
    expect(directory.regions.filter((r) => r.type === "STATE")).toHaveLength(
      51,
    );
    expect(
      directory.regions.filter((r) => r.type === "CITY" || r.type === "COUNTY"),
    ).toHaveLength(50);
    expect(regionSearch(directory, "texas").map((r) => r.key)).toContain(
      "US:TX:CITY:AUSTIN",
    );
    expect(regionSearch(directory, "TX").some((r) => r.key === "US:TX")).toBe(
      true,
    );
    expect(regionSearch(directory, "Nashville")).toHaveLength(1);
  });
  it("includes descendants when choosing a state and refuses unregistered cities", () => {
    expect(discoveryRegionScope(directory, "US:TX")).toContain(
      "US:TX:CITY:AUSTIN",
    );
    expect(discoveryRegionScope(directory, "US:TN")).not.toContain(
      "US:TX:CITY:AUSTIN",
    );
    expect(() =>
      discoveryRegionScope(directory, "US:TX:CITY:UNREGISTERED"),
    ).toThrow("DISCOVERY_REGION_NOT_REGISTERED");
  });
  it("uses an explicitly identified database snapshot only for a missing new RPC, not for transport or permission failure", async () => {
    expect(
      (
        await loadDiscoveryRegionDirectory(async () => ({
          data: null,
          error: { code: "PGRST202" },
        }))
      ).mode,
    ).toBe("SNAPSHOT");
    await expect(
      loadDiscoveryRegionDirectory(async () => ({
        data: null,
        error: { code: "42501" },
      })),
    ).rejects.toThrow("DISCOVERY_REGION_DIRECTORY_UNAVAILABLE");
  });
});
