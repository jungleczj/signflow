import { describe, expect, it, vi } from "vitest";

import type { SourceConnector } from "@signflow/source-connectors";
import { sha256 } from "@signflow/opportunity-core";

import { runSource } from "./run-source";
import { mapSignageSourceRecord } from "../../../packages/vertical-signage/src/signal-mapping";

describe("source run orchestration", () => {
  it("commits valid and connector-quarantined evidence in one bounded page", async () => {
    const signal = new AbortController().signal;
    const rawEnvelope = Object.freeze({ unexpected: "shape" });
    const connector: SourceConnector = {
      sourceKey: "texas.sales_tax_locations.austin",
      fetchPage: vi.fn(async () => ({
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
      }) as const),
    };
    const commitAtomically = vi.fn(async (input) => ({
      logicalSignals: input.records.length,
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
      { connector, commitAtomically, mapper: mapSignageSourceRecord, telemetry },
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
      quarantined: 1,
      replayed: false,
    });
    expect(telemetry.record).toHaveBeenCalledWith({
      event: "SOURCE_PAGE_COMMITTED",
      sourceKey: connector.sourceKey,
      logicalSignals: 0,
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
});
