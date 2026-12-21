import { describe, expect, it } from "vitest";

import {
  loadPublicArchiveBatch,
  PUBLIC_DISCOVERY_ANONYMOUS_ORGANIZATION,
  PUBLIC_DISCOVERY_REGION_KEY,
  PUBLIC_DISCOVERY_WINDOW_DAYS,
} from "./public-archive-loader";

const NOW = "2026-12-05T12:00:00.000Z";

function archiveItem(
  id: number,
  businessName: string | null,
  appliedOn: string,
) {
  return {
    id: String(id),
    leadKey: `US:TX:AUSTIN:PR:${id}`,
    organizationId: PUBLIC_DISCOVERY_ANONYMOUS_ORGANIZATION,
    regionKey: PUBLIC_DISCOVERY_REGION_KEY,
    businessName,
    address: `${id} E TEST ST`,
    unit: null,
    plannedUse: "Office converted to restaurant",
    appliedOn,
    signCheckStatus: "NO_MATCH_IN_SCOPE",
    signCheckedAt: "2026-12-05T07:00:00.000Z",
    signCheckEvidence: { status: "NO_MATCH_IN_SCOPE" },
    supplierSelection: "UNKNOWN",
    identityStatus: "UNKNOWN",
    qualificationVersion: "phase1-v2",
    renovationEvidence: {
      sourceKey: "TX-AUSTIN-PLAN-REVIEW",
      recordId: String(id),
      url: `https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=${id}`,
      observedAt: "2026-12-05T07:00:00.000Z",
      rawHash: `sha256:${"a".repeat(64)}`,
      permissionStatus: "PUBLIC_READ",
      permissionUrl: `https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=${id}`,
    },
    contacts: [],
  };
}

const archive = {
  regionKey: PUBLIC_DISCOVERY_REGION_KEY,
  coverageStatus: "PARTIAL",
  checkedAt: "2026-12-05T07:00:00.000Z",
  matchingLeadCount: 2,
  itemsTruncated: false,
  items: [
    archiveItem(1, null, "2026-12-02"),
    archiveItem(2, "Muse Coffee", "2026-11-10"),
  ],
  sourceStatus: [{ readStatus: "PUBLIC_RESEARCH_SNAPSHOT" }],
};

describe("loadPublicArchiveBatch", () => {
  it("projects anonymous public archive rows into opportunity records", async () => {
    const recorded: { name: string; args: Record<string, unknown> }[] = [];
    const batch = await loadPublicArchiveBatch(
      { traceId: "trace-1" },
      {
        now: () => new Date(NOW),
        rpc: async (name, args) => {
          recorded.push({ name, args: args as Record<string, unknown> });
          return { data: archive, error: null };
        },
      },
    );
    expect(recorded[0]?.name).toBe("read_public_discovery_snapshot");
    expect(recorded[0]?.args).toMatchObject({
      p_region_key: PUBLIC_DISCOVERY_REGION_KEY,
      p_days: PUBLIC_DISCOVERY_WINDOW_DAYS,
    });
    expect(batch.items).toHaveLength(2);
    expect(batch.items.map((item) => item.id)).toEqual([
      "discovery:1",
      "discovery:2",
    ]);
    expect(batch.nextCursor).toBeNull();
    expect(batch.traceId).toBe("trace-1");
    // Anonymous surface never publishes contacts.
    expect(
      batch.items.every((item) => (item.contacts ?? []).length === 0),
    ).toBe(true);
    expect(batch.items.every((item) => item.organizationId === "public")).toBe(
      true,
    );
  });

  it("fails closed when the archive RPC is unavailable", async () => {
    await expect(
      loadPublicArchiveBatch(
        { traceId: "trace-2" },
        {
          now: () => new Date(NOW),
          rpc: async () => ({ data: null, error: new Error("down") }),
        },
      ),
    ).rejects.toThrow("PUBLIC_ARCHIVE_UNAVAILABLE");
  });
});
