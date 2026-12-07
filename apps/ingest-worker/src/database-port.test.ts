import { describe, expect, it, vi } from "vitest";

import type { PreparedIngestion } from "@signflow/opportunity-core";

import { createDatabaseIngestPorts } from "./database-port";

describe("database ingestion port", () => {
  it("sends an explicit null checkpoint when a recent scan preserves an empty historic cursor", async () => {
    const calls: Record<string, unknown>[] = [];
    const execute = async (_name: string, args: Record<string, unknown>) => {
      calls.push(args);
      return [
        {
          logical_signals: 0,
          opportunities_created: 0,
          quarantined_count: 0,
          replayed: false,
        },
      ];
    };
    await createDatabaseIngestPorts(execute).commitAtomically({
      organizationId: "7",
      actorUserId: "actor",
      sourceDefinitionId: "1",
      sourceKey: "austin.sign_banner_permits",
      records: [],
      quarantinedRecords: [],
      quarantined: 0,
      idempotencyKey: "recent",
      commandHash: "sha256:command",
      traceId: "trace",
    });
    expect(calls[0]?.p_next_cursor).toBeNull();
  });
  it("calls the single transactional function with command identity and serialized records", async () => {
    const execute = vi.fn(async () => [
      {
        logical_signals: 1,
        opportunities_created: 1,
        quarantined_count: 0,
        replayed: false,
      },
    ]);
    const ports = createDatabaseIngestPorts(execute);
    const prepared = {
      organizationId: "42",
      actorUserId: "40000000-0000-0000-0000-000000000004",
      sourceDefinitionId: "7",
      sourceKey: "texas.sales_tax_locations.austin",
      records: [],
      quarantinedRecords: [],
      quarantined: 0,
      nextCursor: "cursor-2",
      idempotencyKey: "run-1",
      commandHash: "sha256:command",
      traceId: "trace-1",
    } as PreparedIngestion;

    await expect(ports.commitAtomically(prepared)).resolves.toEqual({
      logicalSignals: 1,
      opportunitiesCreated: 1,
      quarantined: 0,
      replayed: false,
    });
    expect(execute).toHaveBeenCalledWith(
      "private.ingest_and_materialize_source_page",
      {
        p_organization_id: "42",
        p_actor_user_id: "40000000-0000-0000-0000-000000000004",
        p_source_definition_id: "7",
        p_source_key: "texas.sales_tax_locations.austin",
        p_records: [],
        p_next_cursor: "cursor-2",
        p_idempotency_key: "run-1",
        p_command_hash: "sha256:command",
        p_trace_id: "trace-1",
      },
    );
  });

  it("rejects a malformed database response", async () => {
    const ports = createDatabaseIngestPorts(vi.fn(async () => []));
    await expect(
      ports.commitAtomically({
        organizationId: "42",
        actorUserId: "40000000-0000-0000-0000-000000000004",
        sourceDefinitionId: "7",
        sourceKey: "texas.sales_tax_locations.austin",
        records: [],
        quarantinedRecords: [],
        quarantined: 0,
        idempotencyKey: "run-1",
        commandHash: "sha256:command",
        traceId: "trace-1",
      } as PreparedIngestion),
    ).rejects.toThrow("INGEST_DATABASE_RESPONSE_INVALID");
  });
});
