import { describe, expect, it, vi } from "vitest";

import { createBootstrapCursor } from "@signflow/source-connectors";

import { syncEnabledSources } from "./sync-service";

describe("syncEnabledSources", () => {
  const noopRecordSourceFailure = async () => {};

  it("continues each source until its cursor is exhausted and aggregates every committed page", async () => {
    const runSource = vi.fn(async ({ sourceKey, cursor }) => {
      if (sourceKey === "austin.sign_banner_permits") {
        if (cursor === "sign-bootstrap") {
          return {
            logicalSignals: 100,
            opportunitiesCreated: 90,
            quarantined: 1,
            replayed: false,
            nextCursor: "sign-page-2",
          };
        }
        return {
          logicalSignals: 23,
          opportunitiesCreated: 20,
          quarantined: 0,
          replayed: false,
          nextCursor: null,
        };
      }
      return {
        logicalSignals: 42,
        opportunitiesCreated: 38,
        quarantined: 2,
        replayed: false,
        nextCursor: null,
      };
    });

    const result = await syncEnabledSources(
      {
        organizationId: "42",
        actorUserId: "10000000-0000-4000-8000-000000000001",
        limit: 100,
        traceId: "trace-full",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-04T12:00:00.000Z"),
        loadSourceStates: async () => [
          {
            sourceDefinitionId: "11",
            sourceKey: "austin.sign_banner_permits",
            currentCursor: "sign-bootstrap",
          },
          {
            sourceDefinitionId: "12",
            sourceKey: "texas.sales_tax_locations.austin",
            currentCursor: "tax-bootstrap",
          },
        ],
        runSource,
        recordSourceFailure: noopRecordSourceFailure,
      },
    );

    expect(runSource).toHaveBeenCalledTimes(3);
    expect(runSource).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceKey: "austin.sign_banner_permits",
        cursor: "sign-page-2",
        traceId: "trace-full:1:2",
      }),
    );
    expect(result).toEqual({
      sourcesRun: 2,
      pagesRun: 3,
      completedSources: 2,
      hasMoreSources: 0,
      logicalSignals: 165,
      opportunitiesCreated: 148,
      quarantined: 3,
      replayedPages: 0,
      replayedSources: 0,
      traceId: "trace-full",
    });

    const commands = runSource.mock.calls.map(([command]) => command);
    expect(
      new Set(commands.map(({ idempotencyKey }) => idempotencyKey)).size,
    ).toBe(commands.length);
    expect(new Set(commands.map(({ traceId }) => traceId)).size).toBe(
      commands.length,
    );
  });

  it("starts the first page of all four enabled sources in parallel", async () => {
    const sourceKeys = [
      "austin.sign_banner_permits",
      "austin.construction_permits.commercial",
      "austin.certificates_of_occupancy",
      "texas.sales_tax_locations.austin",
    ];
    const started = new Set<string>();
    let releaseFirstWave: (() => void) | undefined;
    const firstWave = new Promise<void>((resolve) => {
      releaseFirstWave = resolve;
    });
    const runSource = vi.fn(async ({ sourceKey }) => {
      started.add(sourceKey);
      if (started.size === sourceKeys.length) releaseFirstWave?.();
      await firstWave;
      return {
        logicalSignals: 1,
        opportunitiesCreated: 1,
        quarantined: 0,
        replayed: false,
        nextCursor: null,
      };
    });

    const result = await syncEnabledSources(
      {
        organizationId: "42",
        actorUserId: "10000000-0000-4000-8000-000000000001",
        limit: 100,
        traceId: "trace-parallel",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-04T12:00:00.000Z"),
        loadSourceStates: async () =>
          sourceKeys.map((sourceKey, index) => ({
            sourceDefinitionId: String(index + 1),
            sourceKey,
            currentCursor: `cursor-${index + 1}`,
          })),
        runSource,
        recordSourceFailure: noopRecordSourceFailure,
      },
    );

    expect(started).toEqual(new Set(sourceKeys));
    expect(result).toMatchObject({
      sourcesRun: 4,
      pagesRun: 4,
      completedSources: 4,
    });
  });

  it("returns explicit continuation instead of exceeding the request page budget", async () => {
    let page = 0;
    const runSource = vi.fn(async () => {
      page += 1;
      return {
        logicalSignals: 1,
        opportunitiesCreated: 1,
        quarantined: 0,
        replayed: false,
        nextCursor: `cursor-${page + 1}`,
      };
    });

    const result = await syncEnabledSources(
      {
        organizationId: "42",
        actorUserId: "10000000-0000-4000-8000-000000000001",
        limit: 100,
        traceId: "trace-page-limit",
        signal: new AbortController().signal,
        maxPagesPerSource: 1,
      },
      {
        now: () => new Date("2026-09-04T12:00:00.000Z"),
        loadSourceStates: async () => [
          {
            sourceDefinitionId: "11",
            sourceKey: "austin.sign_banner_permits",
            currentCursor: "cursor-1",
          },
        ],
        runSource,
        recordSourceFailure: noopRecordSourceFailure,
      },
    );
    expect(runSource).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      pagesRun: 1,
      completedSources: 0,
      hasMoreSources: 1,
    });
  });

  it("uses persisted cursors, bootstraps new sources, and aggregates real commits", async () => {
    const runSource = vi
      .fn()
      .mockResolvedValueOnce({
        logicalSignals: 8,
        opportunitiesCreated: 6,
        quarantined: 1,
        replayed: false,
      })
      .mockResolvedValueOnce({
        logicalSignals: 4,
        opportunitiesCreated: 3,
        quarantined: 0,
        replayed: true,
      });

    const result = await syncEnabledSources(
      {
        organizationId: "42",
        actorUserId: "10000000-0000-4000-8000-000000000001",
        limit: 100,
        traceId: "trace-root",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-04T12:00:00.000Z"),
        loadSourceStates: async () => [
          {
            sourceDefinitionId: "11",
            sourceKey: "austin.sign_banner_permits",
            currentCursor: null,
          },
          {
            sourceDefinitionId: "12",
            sourceKey: "texas.sales_tax_locations.austin",
            currentCursor: "persisted-cursor",
          },
        ],
        runSource,
        recordSourceFailure: noopRecordSourceFailure,
      },
    );

    expect(runSource).toHaveBeenCalledTimes(2);
    expect(runSource).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sourceDefinitionId: "11",
        sourceKey: "austin.sign_banner_permits",
        cursor: createBootstrapCursor(
          "austin.sign_banner_permits",
          "2026-03-08T12:00:00.000Z",
        ),
        idempotencyKey: expect.stringMatching(/^source-sync:42:11:/),
        traceId: "trace-root:1",
      }),
    );
    expect(runSource).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        sourceDefinitionId: "12",
        cursor: "persisted-cursor",
        traceId: "trace-root:2",
      }),
    );
    expect(result).toEqual({
      sourcesRun: 2,
      pagesRun: 2,
      completedSources: 2,
      hasMoreSources: 0,
      logicalSignals: 12,
      opportunitiesCreated: 9,
      quarantined: 1,
      replayedPages: 1,
      replayedSources: 1,
      traceId: "trace-root",
    });
  });

  it("rejects an empty registry and bounded input violations", async () => {
    const dependencies = {
      now: () => new Date("2026-09-04T12:00:00.000Z"),
      loadSourceStates: async () => [],
      runSource: vi.fn(),
      recordSourceFailure: noopRecordSourceFailure,
    };
    const command = {
      organizationId: "42",
      actorUserId: "10000000-0000-4000-8000-000000000001",
      limit: 100,
      traceId: "trace-root",
      signal: new AbortController().signal,
    };

    await expect(syncEnabledSources(command, dependencies)).rejects.toThrow(
      "SOURCE_SYNC_NOT_CONFIGURED",
    );
    await expect(
      syncEnabledSources({ ...command, limit: 1001 }, dependencies),
    ).rejects.toThrow("SOURCE_SYNC_LIMIT_INVALID");
  });

  it("identifies the source that failed without exposing response payloads", async () => {
    const recordSourceFailure = vi.fn();
    await expect(
      syncEnabledSources(
        {
          organizationId: "42",
          actorUserId: "10000000-0000-4000-8000-000000000001",
          limit: 50,
          traceId: "trace-root",
          signal: new AbortController().signal,
        },
        {
          now: () => new Date("2026-09-07T12:00:00.000Z"),
          loadSourceStates: async () => [
            {
              sourceDefinitionId: "11",
              sourceKey: "austin.sign_banner_permits",
              currentCursor: null,
            },
          ],
          runSource: async () => {
            throw new DOMException("The operation timed out", "TimeoutError");
          },
          recordSourceFailure,
        },
      ),
    ).rejects.toThrow(
      "SOURCE_SYNC_FAILED:austin.sign_banner_permits:TimeoutError",
    );
    expect(recordSourceFailure).toHaveBeenCalledWith({
      organizationId: "42",
      actorUserId: "10000000-0000-4000-8000-000000000001",
      sourceDefinitionId: "11",
      sourceKey: "austin.sign_banner_permits",
      errorCode: "TimeoutError",
      traceId: "trace-root:1",
    });
  });

  it("preserves the upstream failure when health recording also fails", async () => {
    await expect(
      syncEnabledSources(
        {
          organizationId: "42",
          actorUserId: "10000000-0000-4000-8000-000000000001",
          limit: 50,
          traceId: "trace-root",
          signal: new AbortController().signal,
        },
        {
          now: () => new Date("2026-09-07T12:00:00.000Z"),
          loadSourceStates: async () => [
            {
              sourceDefinitionId: "11",
              sourceKey: "austin.sign_banner_permits",
              currentCursor: null,
            },
          ],
          runSource: async () => {
            throw new DOMException("The operation timed out", "TimeoutError");
          },
          recordSourceFailure: async () => {
            throw new Error("SOURCE_SYNC_FAILURE_RECORD_FAILED");
          },
        },
      ),
    ).rejects.toThrow(
      "SOURCE_SYNC_FAILED:austin.sign_banner_permits:TimeoutError",
    );
  });

  it("stops before starting another page when the request is aborted between pages", async () => {
    const controller = new AbortController();
    const abortReason = new DOMException("Request cancelled", "AbortError");
    const runSource = vi.fn(async () => {
      controller.abort(abortReason);
      return {
        logicalSignals: 100,
        opportunitiesCreated: 90,
        quarantined: 0,
        replayed: false,
        nextCursor: "cursor-2",
      };
    });

    await expect(
      syncEnabledSources(
        {
          organizationId: "42",
          actorUserId: "10000000-0000-4000-8000-000000000001",
          limit: 100,
          traceId: "trace-aborted",
          signal: controller.signal,
        },
        {
          now: () => new Date("2026-09-04T12:00:00.000Z"),
          loadSourceStates: async () => [
            {
              sourceDefinitionId: "11",
              sourceKey: "austin.sign_banner_permits",
              currentCursor: "cursor-1",
            },
          ],
          runSource,
          recordSourceFailure: noopRecordSourceFailure,
        },
      ),
    ).rejects.toBe(abortReason);
    expect(runSource).toHaveBeenCalledTimes(1);
  });
});
