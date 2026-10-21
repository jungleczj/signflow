import { describe, expect, it, vi } from "vitest";

import { loadAllOpportunityPages } from "./load-all-pages";

function record(id: string) {
  return { id } as never;
}

function page(
  ids: readonly string[],
  nextCursor: Readonly<{ createdAt: string; id: string }> | null,
) {
  return {
    state: "READY" as const,
    organization: { id: "7", name: "Northstar Signs", role: "owner" },
    items: ids.map(record),
    sourceHealth: [],
    traceId: `trace-${ids[0] ?? "empty"}`,
    nextCursor,
  };
}

describe("loadAllOpportunityPages", () => {
  it("loads every page and returns one deduplicated full result", async () => {
    const requestPage = vi
      .fn()
      .mockResolvedValueOnce(
        page(
          Array.from({ length: 500 }, (_, index) => String(index + 1)),
          { createdAt: "2026-09-04T08:00:00.000Z", id: "500" },
        ),
      )
      .mockResolvedValueOnce(
        page(
          Array.from({ length: 249 }, (_, index) => String(index + 501)),
          null,
        ),
      );

    const result = await loadAllOpportunityPages(requestPage);

    expect(result.items).toHaveLength(749);
    expect(result.items.at(-1)?.id).toBe("749");
    expect(requestPage).toHaveBeenNthCalledWith(1, null);
    expect(requestPage).toHaveBeenNthCalledWith(2, {
      createdAt: "2026-09-04T08:00:00.000Z",
      id: "500",
    });
  });

  it("rejects duplicate records instead of presenting a partial or unstable result", async () => {
    const requestPage = vi
      .fn()
      .mockResolvedValueOnce(
        page(["1", "2"], {
          createdAt: "2026-09-04T08:00:00.000Z",
          id: "2",
        }),
      )
      .mockResolvedValueOnce(page(["2", "3"], null));

    await expect(loadAllOpportunityPages(requestPage)).rejects.toThrow(
      "OPPORTUNITY_PAGE_DUPLICATE",
    );
  });

  it("rejects a non-progressing cursor", async () => {
    const cursor = { createdAt: "2026-09-04T08:00:00.000Z", id: "2" };
    const requestPage = vi
      .fn()
      .mockResolvedValueOnce(page(["1", "2"], cursor))
      .mockResolvedValueOnce(page(["3"], cursor));

    await expect(loadAllOpportunityPages(requestPage)).rejects.toThrow(
      "OPPORTUNITY_CURSOR_DID_NOT_ADVANCE",
    );
  });
});
