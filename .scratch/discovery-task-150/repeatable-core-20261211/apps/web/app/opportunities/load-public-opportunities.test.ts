import { describe, expect, it, vi } from "vitest";

import { loadAllPublicOpportunityBatches } from "./load-public-opportunities";
import { opportunityTestRecord } from "./opportunity.test-fixture";

const records = [opportunityTestRecord("one"), opportunityTestRecord("two")];

describe("loadAllPublicOpportunityBatches", () => {
  it("accumulates every unique batch and reports progressive counts", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        items: [records[0]],
        sourceCount: 4,
        completedSources: 3,
        degradedSources: [],
        quarantined: 0,
        nextCursor: "page-2",
        traceId: "trace-1",
      })
      .mockResolvedValueOnce({
        items: [records[1]],
        sourceCount: 4,
        completedSources: 4,
        degradedSources: [],
        quarantined: 1,
        nextCursor: null,
        traceId: "trace-2",
      });
    const progress = vi.fn();

    const result = await loadAllPublicOpportunityBatches(request, progress);

    expect(request).toHaveBeenNthCalledWith(1, null);
    expect(request).toHaveBeenNthCalledWith(2, "page-2");
    expect(result.items).toEqual([
      records[0],
      records[1],
    ]);
    expect(result.quarantined).toBe(1);
    expect(result.traceId).toBe("trace-2");
    expect(progress.mock.calls.map(([batch]) => batch.items.length)).toEqual([
      1, 2,
    ]);
  });

  it("merges evidence for the same site across source pages", async () => {
    const corroborating = {
      ...records[0]!,
      businessName: "Occupancy opportunity at 5501 N Lamar Blvd",
      signal: "Certificate of occupancy",
      signalDate: "2026-09-12T00:00:00.000Z",
      latitude: null,
      longitude: null,
      sourceCount: 2,
      evidence: [
        ...records[0]!.evidence,
        {
          ...records[1]!.evidence[0]!,
          signalId: "corroborating-signal",
          sourceKey: "austin.certificates_of_occupancy",
          recordId: "co-corroborating",
        },
      ],
    };
    const result = await loadAllPublicOpportunityBatches(
      vi
        .fn()
        .mockResolvedValueOnce({
          items: [records[0]],
          sourceCount: 4,
          completedSources: 3,
          degradedSources: [],
          quarantined: 0,
          nextCursor: "page-2",
          traceId: "trace-1",
        })
        .mockResolvedValueOnce({
          items: [corroborating],
          sourceCount: 4,
          completedSources: 4,
          degradedSources: [],
          quarantined: 0,
          nextCursor: null,
          traceId: "trace-2",
        }),
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.sourceCount).toBe(2);
    expect(result.items[0]?.evidence).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      businessName: records[0]!.businessName,
      signal: records[0]!.signal,
      signalDate: "2026-09-12T00:00:00.000Z",
      latitude: records[0]!.latitude,
      longitude: records[0]!.longitude,
    });
  });

  it("does not restore mirrored evidence while accumulating source pages", async () => {
    const mirrored = {
      ...records[0]!,
      evidence: [
        {
          ...records[0]!.evidence[0]!,
          signalId: "mirrored-occupancy-signal",
          sourceKey: "austin.certificates_of_occupancy",
          source: "City of Austin",
        },
      ],
    };
    const result = await loadAllPublicOpportunityBatches(
      vi
        .fn()
        .mockResolvedValueOnce({
          items: [records[0]],
          sourceCount: 4,
          completedSources: 3,
          degradedSources: [],
          quarantined: 0,
          nextCursor: "page-2",
          traceId: "trace-1",
        })
        .mockResolvedValueOnce({
          items: [mirrored],
          sourceCount: 4,
          completedSources: 4,
          degradedSources: [],
          quarantined: 0,
          nextCursor: null,
          traceId: "trace-2",
        }),
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.evidence).toHaveLength(1);
    expect(result.items[0]?.sourceCount).toBe(1);
  });

  it("fails closed on non-advancing cursors", async () => {
    await expect(
      loadAllPublicOpportunityBatches(
        vi
          .fn()
          .mockResolvedValueOnce({
            items: [records[0]],
            sourceCount: 4,
            completedSources: 3,
            degradedSources: [],
            quarantined: 0,
            nextCursor: "same",
            traceId: "trace-1",
          })
          .mockResolvedValueOnce({
            items: [],
            sourceCount: 4,
            completedSources: 3,
            degradedSources: [],
            quarantined: 0,
            nextCursor: "same",
            traceId: "trace-2",
          }),
      ),
    ).rejects.toThrow("PUBLIC_OPPORTUNITY_CURSOR_DID_NOT_ADVANCE");
  });
});
