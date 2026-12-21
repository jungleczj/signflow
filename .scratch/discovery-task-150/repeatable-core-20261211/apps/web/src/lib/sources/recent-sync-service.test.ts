import { describe, expect, it, vi } from "vitest";
import { syncRecentSources } from "./recent-sync-service";
import type { SourceSyncDependencies } from "./sync-service";
function deps(
  run = vi.fn(async () => ({
    logicalSignals: 1,
    opportunitiesCreated: 1,
    quarantined: 0,
    replayed: false,
    nextCursor: null as string | null,
  })),
): SourceSyncDependencies {
  return {
    now: () => new Date("2026-12-03T12:00:00Z"),
    loadSourceStates: async () => [
      {
        sourceDefinitionId: "1",
        sourceKey: "austin.sign_banner_permits",
        currentCursor: "old-history",
      },
    ],
    runSource: run,
    recordSourceFailure: vi.fn(async () => {}),
  };
}
const command = {
  organizationId: "7",
  actorUserId: "actor",
  limit: 100,
  traceId: "refresh-1",
  signal: new AbortController().signal,
  maxPagesPerSource: 2,
};
describe("recent source refresh", () => {
  it("starts at latest instead of historical cursor and preserves the historical checkpoint", async () => {
    const d = deps();
    const r = await syncRecentSources(command, d);
    expect(d.runSource).toHaveBeenCalledWith(
      expect.objectContaining({
        since: "2026-11-03T12:00:00.000Z",
        direction: "desc",
        preserveCursor: "old-history",
      }),
    );
    expect(d.runSource).not.toHaveBeenCalledWith(
      expect.objectContaining({ cursor: "old-history" }),
    );
    expect(r.hasMoreSources).toBe(0);
    expect(r.windowDays).toBe(30);
  });
  it("follows recent cursors inside one bounded request and reports incomplete coverage", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({
        logicalSignals: 1,
        opportunitiesCreated: 1,
        quarantined: 0,
        replayed: false,
        nextCursor: "recent-2",
      })
      .mockResolvedValueOnce({
        logicalSignals: 1,
        opportunitiesCreated: 1,
        quarantined: 0,
        replayed: false,
        nextCursor: "recent-3",
      });
    const r = await syncRecentSources(command, deps(run));
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1]?.[0].cursor).toBe("recent-2");
    expect(r.hasMoreSources).toBe(1);
  });
  it("records failure instead of marking a broken source complete", async () => {
    const d = deps(
      vi.fn().mockRejectedValue(new Error("SOURCE_RESPONSE_INVALID")),
    );
    const r = await syncRecentSources(command, d);
    expect(r.failedSources).toBe(1);
    expect(r.hasMoreSources).toBe(1);
    expect(d.recordSourceFailure).toHaveBeenCalledOnce();
  });
  it("rejects cancelled requests and a missing configuration", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      syncRecentSources({ ...command, signal: controller.signal }, deps()),
    ).rejects.toThrow();
    await expect(
      syncRecentSources(command, {
        ...deps(),
        loadSourceStates: async () => [],
      }),
    ).rejects.toThrow("SOURCE_SYNC_NOT_CONFIGURED");
  });
});
