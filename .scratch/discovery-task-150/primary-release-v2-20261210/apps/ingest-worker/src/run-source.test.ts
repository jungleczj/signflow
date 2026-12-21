import { describe, expect, it, vi } from "vitest";

import type { SourceConnector } from "@signflow/source-connectors";
import { sha256 } from "@signflow/opportunity-core";

import { runSource } from "./run-source";
import { mapSignageSourceRecord } from "../../../packages/vertical-signage/src/signal-mapping";

describe("source run orchestration", () => {
  it("passes a recent descending window but preserves the historic write checkpoint", async () => {
    const fetchPage = vi.fn(async () => ({
      records: [],
      quarantined: [],
      nextCursor: "recent-next",
    }));
    const commitAtomically = vi.fn(async () => ({
      logicalSignals: 0,
      opportunitiesCreated: 0,
      quarantined: 0,
      replayed: false,
    }));
    const result = await runSource(
      {
        organizationId: "7",
        actorUserId: "actor",
        sourceDefinitionId: "1",
        sourceKey: "austin.sign_banner_permits",
        since: "2026-11-03T00:00:00Z",
        direction: "desc",
        preserveCursor: "history-checkpoint",
        limit: 100,
        idempotencyKey: "recent-check",
        traceId: "trace",
        signal: new AbortController().signal,
      },
      {
        connector: { sourceKey: "austin.sign_banner_permits", fetchPage },
        mapper: mapSignageSourceRecord,
        commitAtomically,
        telemetry: { record() {} },
      },
    );
    expect(fetchPage).toHaveBeenCalledWith(
      expect.objectContaining({
        since: "2026-11-03T00:00:00Z",
        direction: "desc",
      }),
    );
    expect(commitAtomically).toHaveBeenCalledWith(
      expect.objectContaining({ nextCursor: "history-checkpoint" }),
    );
    expect(result.nextCursor).toBe("recent-next");
  });
  it("commits valid and connector-quarantined evidence in one bounded page", async () => {
    const signal = new AbortController().signal;
    const rawEnvelope = Object.freeze({ unexpected: "shape" });
    const connector: SourceConnector = {
      sourceKey: "texas.sales_tax_locations.austin",
      fetchPage: vi.fn(
        async () =>
          ({
            records: [],
            quarantined: [
              {
                sourceKey: "texas.sales_tax_locations.austin",
                sourceRecordId: "bad-1",
                sourceUrl: "https://example.test/bad-1",
                observedAt: "2026-09-02T08:30:22.000Z",
                rawHash: sha256(rawEnvelope),
                rawEnvelope,
                responseHeaders: Object.freeze({ etag: '"v1"' }),
                licenseDecision: "PUBLIC_DOMAIN",
                reason: "SCHEMA_DRIFT",
              },
            ],
            nextCursor: "cursor-2",
          }) as const,
      ),
    };
    const commitAtomically = vi.fn(async (input) => ({
      logicalSignals: input.records.length,
      opportunitiesCreated: input.records.length,
      quarantined: input.quarantinedRecords.length,
      replayed: false,
    }));
    const telemetry = { record: vi.fn() };

    const result = await runSource(
      {
        organizationId: "org-1",
        actorUserId: "actor-1",
        sourceDefinitionId: "source-1",
        sourceKey: connector.sourceKey,
        cursor: "cursor-1",
        limit: 20,
        idempotencyKey: "run-1",
        traceId: "trace-1",
        signal,
      },
      {
        connector,
        commitAtomically,
        mapper: mapSignageSourceRecord,
        telemetry,
      },
    );

    expect(connector.fetchPage).toHaveBeenCalledWith({
      cursor: "cursor-1",
      limit: 20,
      signal,
    });
    expect(commitAtomically).toHaveBeenCalledWith(
      expect.objectContaining({
        quarantinedRecords: [
          expect.objectContaining({ reason: "SCHEMA_DRIFT" }),
        ],
        nextCursor: "cursor-2",
      }),
    );
    expect(result).toEqual({
      logicalSignals: 0,
      opportunitiesCreated: 0,
      quarantined: 1,
      replayed: false,
      nextCursor: "cursor-2",
    });
    expect(telemetry.record).toHaveBeenCalledWith({
      event: "SOURCE_PAGE_COMMITTED",
      sourceKey: connector.sourceKey,
      logicalSignals: 0,
      opportunitiesCreated: 0,
      quarantined: 1,
      replayed: false,
      traceId: "trace-1",
    });
  });

  it("rejects a mismatched connector before any network request", async () => {
    const connector: SourceConnector = {
      sourceKey: "austin.sign_banner_permits",
      fetchPage: vi.fn(),
    };

    await expect(
      runSource(
        {
          organizationId: "org-1",
          actorUserId: "actor-1",
          sourceDefinitionId: "source-1",
          sourceKey: "texas.sales_tax_locations.austin",
          limit: 20,
          idempotencyKey: "run-1",
          traceId: "trace-1",
          signal: new AbortController().signal,
        },
        {
          connector,
          commitAtomically: vi.fn(),
          mapper: mapSignageSourceRecord,
          telemetry: { record: vi.fn() },
        },
      ),
    ).rejects.toThrow("SOURCE_CONNECTOR_MISMATCH");
    expect(connector.fetchPage).not.toHaveBeenCalled();
  });

  it("keeps the requested cursor when a real source page is empty", async () => {
    const connector: SourceConnector = {
      sourceKey: "austin.sign_banner_permits",
      fetchPage: vi.fn(async () => ({ records: [], quarantined: [] })),
    };
    const commitAtomically = vi.fn(async () => ({
      logicalSignals: 0,
      opportunitiesCreated: 0,
      quarantined: 0,
      replayed: false,
    }));

    await runSource(
      {
        organizationId: "org-1",
        actorUserId: "actor-1",
        sourceDefinitionId: "source-1",
        sourceKey: connector.sourceKey,
        cursor: "bootstrap-cursor",
        limit: 20,
        idempotencyKey: "run-empty-1",
        traceId: "trace-empty-1",
        signal: new AbortController().signal,
      },
      {
        connector,
        commitAtomically,
        mapper: mapSignageSourceRecord,
        telemetry: { record: vi.fn() },
      },
    );

    expect(commitAtomically).toHaveBeenCalledWith(
      expect.objectContaining({ nextCursor: "bootstrap-cursor" }),
    );
  });

  it("rejects a repeated or earlier cursor before committing the fetched page", async () => {
    const connector: SourceConnector = {
      sourceKey: "austin.sign_banner_permits",
      fetchPage: vi.fn(async () => ({
        records: [],
        quarantined: [],
        nextCursor: "cursor-1",
      })),
    };
    const commitAtomically = vi.fn();

    await expect(
      runSource(
        {
          organizationId: "org-1",
          actorUserId: "actor-1",
          sourceDefinitionId: "source-1",
          sourceKey: connector.sourceKey,
          cursor: "cursor-2",
          priorCursors: ["cursor-1", "cursor-2"],
          limit: 20,
          idempotencyKey: "run-cursor-loop",
          traceId: "trace-cursor-loop",
          signal: new AbortController().signal,
        },
        {
          connector,
          commitAtomically,
          mapper: mapSignageSourceRecord,
          telemetry: { record: vi.fn() },
        },
      ),
    ).rejects.toThrow("SOURCE_CURSOR_DID_NOT_ADVANCE");
    expect(commitAtomically).not.toHaveBeenCalled();
  });

  it("does not commit when the request is aborted after fetching a page", async () => {
    const controller = new AbortController();
    const abortReason = new DOMException("Request cancelled", "AbortError");
    const connector: SourceConnector = {
      sourceKey: "austin.sign_banner_permits",
      fetchPage: vi.fn(async () => {
        controller.abort(abortReason);
        return { records: [], quarantined: [], nextCursor: "cursor-2" };
      }),
    };
    const commitAtomically = vi.fn();

    await expect(
      runSource(
        {
          organizationId: "org-1",
          actorUserId: "actor-1",
          sourceDefinitionId: "source-1",
          sourceKey: connector.sourceKey,
          cursor: "cursor-1",
          limit: 20,
          idempotencyKey: "run-aborted",
          traceId: "trace-aborted",
          signal: controller.signal,
        },
        {
          connector,
          commitAtomically,
          mapper: mapSignageSourceRecord,
          telemetry: { record: vi.fn() },
        },
      ),
    ).rejects.toBe(abortReason);
    expect(commitAtomically).not.toHaveBeenCalled();
  });
});
