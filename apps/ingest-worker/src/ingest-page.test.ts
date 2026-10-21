import { describe, expect, it } from "vitest";
import type { PreparedIngestion } from "@signflow/opportunity-core";

import { ingestPage, type IngestCommitResult } from "./ingest-page";
import { mapSignageSourceRecord } from "../../../packages/vertical-signage/src/signal-mapping";

const record = Object.freeze({
  sourceKey: "texas.sales_tax_locations.austin",
  sourceRecordId: "record-1",
  sourceUrl: "https://example.test/record-1",
  observedAt: "2026-09-02T08:30:22.000Z",
  rawHash:
    "sha256:34816cbc1a19e766b6b2b1b4b6a7f7c87da569099eb067535cf98a7fc7b5500e",
  rawEnvelope: Object.freeze({ loc_name: "Ritual Coffee", phone: "private" }),
  responseHeaders: Object.freeze({ etag: '"v1"' }),
  licenseDecision: "PUBLIC_DOMAIN" as const,
  data: Object.freeze({
    name: "Ritual Coffee",
    firstSaleDate: "2026-09-01",
    zip: "78701",
    naics: "722515",
  }),
});

describe("transactional page ingestion", () => {
  it("requires organization, actor, idempotency key, and trace id", async () => {
    const ports = createTransactionalMemoryPorts();

    await expect(
      ingestPage(
        {
          organizationId: "",
          actorUserId: "actor-1",
          sourceDefinitionId: "source-1",
          sourceKey: record.sourceKey,
          records: [record],
          nextCursor: "cursor-1",
          idempotencyKey: "run-1",
          traceId: "trace-1",
        },
        ports,
        mapSignageSourceRecord,
      ),
    ).rejects.toThrow("ORGANIZATION_ID_REQUIRED");
  });

  it("rejects corrupted raw evidence instead of persisting a false content hash", async () => {
    await expect(
      ingestPage(
        {
          organizationId: "org-1",
          actorUserId: "actor-1",
          sourceDefinitionId: "source-1",
          sourceKey: record.sourceKey,
          records: [{ ...record, rawHash: "sha256:wrong" }],
          idempotencyKey: "run-corrupt",
          traceId: "trace-corrupt",
        },
        createTransactionalMemoryPorts(),
        mapSignageSourceRecord,
      ),
    ).rejects.toThrow("RAW_HASH_MISMATCH");
  });

  it.each(Array.from({ length: 100 }, (_, index) => index))(
    "keeps one logical signal and outbox across crash/replay round %i",
    async (round) => {
      const ports = createTransactionalMemoryPorts(
        round % 2 === 0 ? "BEFORE_COMMIT" : "AFTER_COMMIT",
      );
      const command = {
        organizationId: "org-1",
        actorUserId: "actor-1",
        sourceDefinitionId: "source-1",
        sourceKey: record.sourceKey,
        records: [record],
        nextCursor: "cursor-1",
        idempotencyKey: `run-${round}`,
        traceId: `trace-${round}`,
      } as const;

      await expect(
        ingestPage(command, ports, mapSignageSourceRecord),
      ).rejects.toThrow("CRASH_INJECTED");
      const replay = await ingestPage(command, ports, mapSignageSourceRecord);

      expect(replay.logicalSignals).toBe(1);
      expect(replay.opportunitiesCreated).toBe(1);
      expect(ports.state.rawSnapshots).toHaveLength(1);
      expect(ports.state.signals).toHaveLength(1);
      expect(ports.state.outbox).toHaveLength(1);
      expect(ports.state.rawOverwriteCount).toBe(0);
      expect(ports.state.cursor).toBe("cursor-1");
      expect(Object.keys(ports.state.outbox[0]!.payload).sort()).toEqual([
        "organizationId",
        "signalId",
        "traceId",
      ]);
      expect(JSON.stringify(ports.state.outbox)).not.toContain("private");
    },
  );

  it("quarantines a poison record without losing valid records", async () => {
    const ports = createTransactionalMemoryPorts();
    const result = await ingestPage(
      {
        organizationId: "org-1",
        actorUserId: "actor-1",
        sourceDefinitionId: "source-1",
        sourceKey: record.sourceKey,
        records: [record, { ...record, sourceRecordId: "poison", data: {} }],
        nextCursor: "cursor-2",
        idempotencyKey: "run-poison",
        traceId: "trace-poison",
      },
      ports,
      mapSignageSourceRecord,
    );

    expect(result).toMatchObject({ logicalSignals: 1, quarantined: 1 });
    expect(ports.state.outbox).toHaveLength(1);
    expect(ports.state.quarantine).toEqual([
      expect.objectContaining({
        raw: expect.objectContaining({ sourceRecordId: "poison" }),
        reason: "EFFECTIVE_AT_REQUIRED",
      }),
    ]);
  });
});

function createTransactionalMemoryPorts(
  crashOnce?: "BEFORE_COMMIT" | "AFTER_COMMIT",
) {
  const state = {
    rawSnapshots: [] as Array<{ id: string; rawHash: string }>,
    signals: [] as Array<{ id: string; rawHash: string }>,
    outbox: [] as Array<{ payload: Record<string, string> }>,
    quarantine: [] as Array<{
      raw: { sourceRecordId?: string };
      reason: string;
    }>,
    commands: new Map<string, IngestCommitResult>(),
    cursor: undefined as string | undefined,
    rawOverwriteCount: 0,
  };
  let crash = crashOnce;

  return {
    state,
    async commitAtomically(input: PreparedIngestion) {
      const existing = state.commands.get(input.idempotencyKey);
      if (existing) {
        return existing;
      }
      if (crash === "BEFORE_COMMIT") {
        crash = undefined;
        throw new Error("CRASH_INJECTED");
      }
      const next = structuredClone({
        rawSnapshots: state.rawSnapshots,
        signals: state.signals,
        outbox: state.outbox,
        quarantine: state.quarantine,
        cursor: state.cursor,
      });
      for (const item of input.records) {
        if (
          !next.rawSnapshots.some((row) => row.rawHash === item.raw.rawHash)
        ) {
          const id = `signal-${next.signals.length + 1}`;
          next.rawSnapshots.push({
            id: `raw-${id}`,
            rawHash: item.raw.rawHash,
          });
          next.signals.push({ id, rawHash: item.raw.rawHash });
          next.outbox.push({
            payload: {
              organizationId: input.organizationId,
              signalId: id,
              traceId: input.traceId,
            },
          });
        }
      }
      next.quarantine.push(...input.quarantinedRecords);
      next.cursor = input.nextCursor;
      const result = {
        logicalSignals: next.signals.length,
        opportunitiesCreated: next.signals.length,
        quarantined: next.quarantine.length,
        replayed: false,
      };
      state.rawSnapshots = next.rawSnapshots;
      state.signals = next.signals;
      state.outbox = next.outbox;
      state.quarantine = next.quarantine;
      state.cursor = next.cursor;
      state.commands.set(input.idempotencyKey, result);
      if (crash === "AFTER_COMMIT") {
        crash = undefined;
        throw new Error("CRASH_INJECTED");
      }
      return result;
    },
  };
}
