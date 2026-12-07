import { describe, expect, it, vi } from "vitest";

import { handlePublicOpportunityList } from "./public-opportunity-http";
import type { OpportunityRecord } from "../opportunities/read-model";
import type { PublicOpportunityBatch } from "./public-opportunity-service";

function opportunity(
  id: string,
  overrides: Partial<OpportunityRecord> = {},
): OpportunityRecord {
  return {
    id,
    organizationId: "public",
    businessName: "Example storefront",
    address: "100 Example Street, Austin, TX",
    signal: "Sign permit",
    signalDate: "2026-12-01T00:00:00.000Z",
    distance: null,
    score: 80,
    bucket: "HOT",
    scorePolicyVersion: null,
    scoreBreakdown: null,
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "NEW",
    version: 1,
    latitude: null,
    longitude: null,
    evidence: [],
    ...overrides,
  };
}

function batch(
  items: readonly OpportunityRecord[],
  nextCursor: string | null = null,
): PublicOpportunityBatch {
  return {
    items,
    sourceCount: 4,
    completedSources: 4,
    degradedSources: [],
    quarantined: 0,
    rawRecords: items.length,
    qualifiedRecords: items.length,
    filteredRecords: 0,
    nextCursor,
    traceId: "trace-test",
  };
}

describe("handlePublicOpportunityList", () => {
  it("returns a complete bounded discovery catalog once for map/list/export without page truncation", async () => {
    const items = Array.from({ length: 121 }, (_, i) => opportunity(String(i)));
    const load = vi.fn(async () => batch(items));
    const response = await handlePublicOpportunityList(
      new Request(
        "https://signflow.test/api/public-opportunities?scope=catalog",
      ),
      { load, now: () => new Date("2026-12-03T00:00:00Z") },
    );
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.scope).toBe("catalog");
    expect(result.items).toHaveLength(121);
    expect(result.totalCount).toBe(121);
    expect(result.nextCursor).toBeNull();
    expect(load).toHaveBeenCalledOnce();
  });
  it("rejects a catalog beyond the explicit maximum instead of silently truncating", async () => {
    const response = await handlePublicOpportunityList(
      new Request(
        "https://signflow.test/api/public-opportunities?scope=catalog",
      ),
      {
        load: async () =>
          batch(Array.from({ length: 1001 }, (_, i) => opportunity(String(i)))),
      },
    );
    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe(
      "DISCOVERY_CATALOG_LIMIT_EXCEEDED",
    );
  });
  it("exhausts raw source cursors before paginating qualified results", async () => {
    const firstItems = Array.from({ length: 15 }, (_, index) => ({
      id: `qualified-${index + 1}`,
      score: 100 - index,
      signalDate: "2026-09-20T00:00:00.000Z",
    }));
    const secondItems = Array.from({ length: 15 }, (_, index) => ({
      id: `qualified-${index + 16}`,
      score: 85 - index,
      signalDate: "2026-09-20T00:00:00.000Z",
    }));
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        items: firstItems,
        sourceCount: 4,
        completedSources: 3,
        degradedSources: [],
        quarantined: 0,
        rawRecords: 500,
        qualifiedRecords: 15,
        filteredRecords: 485,
        nextCursor: "raw-page-2",
        traceId: "trace-1",
      })
      .mockResolvedValueOnce({
        items: secondItems,
        sourceCount: 4,
        completedSources: 4,
        degradedSources: [],
        quarantined: 0,
        rawRecords: 300,
        qualifiedRecords: 15,
        filteredRecords: 285,
        nextCursor: null,
        traceId: "trace-2",
      });

    const response = await handlePublicOpportunityList(
      new Request("https://signflow.test/api/public-opportunities?limit=20"),
      {
        load,
        now: () => new Date("2026-09-20T00:00:00.000Z"),
        traceId: () => "trace-public",
      },
    );
    const body = await response.json();

    expect(body.items).toHaveLength(20);
    expect(body.totalCount).toBe(30);
    expect(body.rawRecords).toBe(800);
    expect(body.filteredRecords).toBe(770);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls.map(([command]) => command.cursor)).toEqual([
      null,
      "raw-page-2",
    ]);
  });

  it("paginates the final qualified catalog instead of each raw source batch", async () => {
    const items = Array.from({ length: 45 }, (_, index) => ({
      id: `qualified-${index + 1}`,
      score: 100 - index,
      signalDate: "2026-09-20T00:00:00.000Z",
    }));
    const load = vi.fn().mockResolvedValue({
      items,
      sourceCount: 4,
      completedSources: 4,
      degradedSources: [],
      quarantined: 0,
      rawRecords: 500,
      qualifiedRecords: 45,
      filteredRecords: 455,
      nextCursor: null,
      traceId: "trace-public",
    });
    const firstResponse = await handlePublicOpportunityList(
      new Request("https://signflow.test/api/public-opportunities?limit=20"),
      {
        load,
        now: () => new Date("2026-09-20T00:00:00.000Z"),
        traceId: () => "trace-public",
      },
    );
    const first = await firstResponse.json();

    expect(firstResponse.status).toBe(200);
    expect(firstResponse.headers.get("x-trace-id")).toBe("trace-public");
    expect(firstResponse.headers.get("cache-control")).toContain("s-maxage=60");
    expect(first.items).toHaveLength(20);
    expect(first.items[0].id).toBe("qualified-1");
    expect(first.totalCount).toBe(45);
    expect(first.nextCursor).toEqual(expect.any(String));

    const secondResponse = await handlePublicOpportunityList(
      new Request(
        `https://signflow.test/api/public-opportunities?limit=20&cursor=${encodeURIComponent(first.nextCursor)}`,
      ),
      {
        load,
        now: () => new Date("2026-09-21T00:00:00.000Z"),
        traceId: () => "trace-public-2",
      },
    );
    const second = await secondResponse.json();

    expect(second.items).toHaveLength(20);
    expect(second.items[0].id).toBe("qualified-21");
    expect(second.totalCount).toBe(45);
    expect(load).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 500,
        cursor: null,
        snapshotAt: "2026-09-20T00:00:00.000Z",
      }),
    );
  });

  it("rejects invalid cursors and hides unexpected upstream details", async () => {
    const invalid = await handlePublicOpportunityList(
      new Request("https://signflow.test/api/public-opportunities?cursor=bad"),
      {
        load: async () => {
          throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
        },
        traceId: () => "trace-invalid",
      },
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({
      code: "PUBLIC_OPPORTUNITY_CURSOR_INVALID",
      traceId: "trace-invalid",
    });

    const failed = await handlePublicOpportunityList(
      new Request("https://signflow.test/api/public-opportunities"),
      {
        load: async () => {
          throw new Error("private upstream payload");
        },
        traceId: () => "trace-failed",
      },
    );
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({
      code: "PUBLIC_OPPORTUNITY_QUERY_FAILED",
      traceId: "trace-failed",
    });
  });

  it("filters and sorts the entire catalog before paginating matching records", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce(
        batch(
          [
            opportunity("unrelated", { score: 100 }),
            opportunity("older", {
              businessName: "River Cafe",
              signalDate: "2026-11-29",
            }),
          ],
          "raw-next",
        ),
      )
      .mockResolvedValueOnce(
        batch([
          opportunity("newer", {
            address: "42 River Road",
            signalDate: "2026-12-02",
          }),
          opportunity("wrong-bucket", {
            businessName: "River Books",
            bucket: "REVIEW",
          }),
        ]),
      );
    const response = await handlePublicOpportunityList(
      new Request(
        "https://signflow.test/api/public-opportunities?q=RIVER&bucket=HOT&sort=newest&limit=1",
      ),
      { load, traceId: () => "trace-public" },
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.items.map((item: OpportunityRecord) => item.id)).toEqual([
      "newer",
    ]);
    expect(body.totalCount).toBe(2);
    expect(body.nextCursor).toEqual(expect.any(String));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["q", "x".repeat(201), "DISCOVERY_QUERY_TOO_LONG"],
    ["bucket", "ARCHIVE", "DISCOVERY_BUCKET_INVALID"],
    ["sort", "priority", "DISCOVERY_SORT_INVALID"],
  ])(
    "rejects invalid discovery %s before fetching sources",
    async (key, value, code) => {
      const load = vi.fn();
      const response = await handlePublicOpportunityList(
        new Request(
          `https://signflow.test/api/public-opportunities?${key}=${value}`,
        ),
        { load, traceId: () => "trace-invalid-query" },
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        code,
        traceId: "trace-invalid-query",
      });
      expect(load).not.toHaveBeenCalled();
    },
  );

  it("binds result cursors to canonical discovery filters", async () => {
    const load = vi
      .fn()
      .mockResolvedValue(
        batch([
          opportunity("a", { businessName: "River Cafe" }),
          opportunity("b", { businessName: "River Books" }),
        ]),
      );
    const first = await handlePublicOpportunityList(
      new Request(
        "https://signflow.test/api/public-opportunities?q=River&bucket=HOT&limit=1",
      ),
      { load, traceId: () => "trace-public" },
    );
    const { nextCursor } = await first.json();
    expect(nextCursor).toEqual(expect.any(String));

    for (const query of [
      "q=Other&bucket=HOT",
      "q=River&bucket=REVIEW",
      "q=River&bucket=HOT&sort=newest",
    ]) {
      const response = await handlePublicOpportunityList(
        new Request(
          `https://signflow.test/api/public-opportunities?${query}&cursor=${nextCursor}`,
        ),
        { load, traceId: () => "trace-public" },
      );
      expect(response.status).toBe(400);
      expect((await response.json()).code).toBe(
        "PUBLIC_OPPORTUNITY_CURSOR_INVALID",
      );
    }
    expect(load).toHaveBeenCalledTimes(1);

    const equivalent = await handlePublicOpportunityList(
      new Request(
        `https://signflow.test/api/public-opportunities?sort=score-desc&bucket=HOT&q=%20river%20&limit=2&cursor=${nextCursor}`,
      ),
      { load, traceId: () => "trace-public" },
    );
    expect(equivalent.status).toBe(200);
    expect(
      (await equivalent.json()).items.map((item: OpportunityRecord) => item.id),
    ).toEqual(["b"]);
  });

  it("keeps legacy cursors for the default query and rejects filtered legacy reuse", async () => {
    const cursor = Buffer.from(
      JSON.stringify({
        version: 1,
        snapshotAt: "2026-12-01T00:00:00.000Z",
        offset: 1,
      }),
    ).toString("base64url");
    const load = vi
      .fn()
      .mockResolvedValue(batch([opportunity("a"), opportunity("b")]));
    const response = await handlePublicOpportunityList(
      new Request(
        `https://signflow.test/api/public-opportunities?cursor=${cursor}`,
      ),
      { load, traceId: () => "trace-public" },
    );
    expect(response.status).toBe(200);
    expect(
      (await response.json()).items.map((item: OpportunityRecord) => item.id),
    ).toEqual(["b"]);

    const filtered = await handlePublicOpportunityList(
      new Request(
        `https://signflow.test/api/public-opportunities?q=Example&cursor=${cursor}`,
      ),
      { load, traceId: () => "trace-public" },
    );
    expect(filtered.status).toBe(400);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("supports the production route without an injected trace generator", async () => {
    const response = await handlePublicOpportunityList(
      new Request("https://signflow.test/api/public-opportunities"),
      { load: async () => batch([]) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-trace-id")).toMatch(/^[a-f0-9-]{36}$/);
  });

  it("can resume a maximum-length non-ASCII query cursor", async () => {
    const query = "界".repeat(200);
    const load = vi
      .fn()
      .mockResolvedValue(
        batch([
          opportunity("a", { businessName: query }),
          opportunity("b", { businessName: query }),
        ]),
      );
    const params = new URLSearchParams({ q: query, limit: "1" });
    const firstResponse = await handlePublicOpportunityList(
      new Request(`https://signflow.test/api/public-opportunities?${params}`),
      { load, traceId: () => "trace-public" },
    );
    const first = await firstResponse.json();
    params.set("cursor", first.nextCursor);
    const response = await handlePublicOpportunityList(
      new Request(`https://signflow.test/api/public-opportunities?${params}`),
      { load, traceId: () => "trace-public" },
    );
    expect(response.status).toBe(200);
    expect(
      (await response.json()).items.map((item: OpportunityRecord) => item.id),
    ).toEqual(["b"]);
  });
});
