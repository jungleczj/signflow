import { describe, expect, it, vi } from "vitest";

import { completeSourceSync } from "./complete-source-sync";

describe("completeSourceSync", () => {
  it("continues bounded HTTP batches until every source reports completion", async () => {
    const requestBatch = vi
      .fn()
      .mockResolvedValueOnce({ hasMoreSources: 2, traceId: "trace-1" })
      .mockResolvedValueOnce({ hasMoreSources: 1, traceId: "trace-2" })
      .mockResolvedValueOnce({ hasMoreSources: 0, traceId: "trace-3" });

    await expect(completeSourceSync(requestBatch)).resolves.toEqual({
      batchesRun: 3,
      traceId: "trace-3",
    });
    expect(requestBatch).toHaveBeenCalledTimes(3);
  });

  it("fails closed instead of looping forever", async () => {
    const requestBatch = vi.fn().mockResolvedValue({
      hasMoreSources: 1,
      traceId: "trace-loop",
    });

    await expect(completeSourceSync(requestBatch, 2)).rejects.toThrow(
      "SOURCE_SYNC_CONTINUATION_LIMIT",
    );
    expect(requestBatch).toHaveBeenCalledTimes(2);
  });
});
