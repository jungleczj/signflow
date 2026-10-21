import { describe, expect, it, vi } from "vitest";

import { handlePublicOpportunityList } from "./public-opportunity-http";

describe("handlePublicOpportunityList", () => {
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
});
