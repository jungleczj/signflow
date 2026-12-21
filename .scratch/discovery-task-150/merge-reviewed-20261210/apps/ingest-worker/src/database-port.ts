import type { PreparedIngestion } from "@signflow/opportunity-core";

import type { IngestPorts } from "./ingest-page";
import { toDatabaseRecords } from "./normalize";

type DatabaseIngestRow = Readonly<{
  logical_signals: number;
  opportunities_created: number;
  quarantined_count: number;
  replayed: boolean;
}>;

export type DatabaseFunctionExecutor = (
  functionName: "private.ingest_and_materialize_source_page",
  arguments_: Readonly<Record<string, unknown>>,
) => Promise<readonly unknown[]>;

export function createDatabaseIngestPorts(
  execute: DatabaseFunctionExecutor,
): IngestPorts {
  return {
    async commitAtomically(input) {
      const rows = await execute("private.ingest_and_materialize_source_page", {
        p_organization_id: input.organizationId,
        p_actor_user_id: input.actorUserId,
        p_source_definition_id: input.sourceDefinitionId,
        p_source_key: input.sourceKey,
        p_records: toDatabaseRecords(input),
        p_next_cursor: input.nextCursor ?? null,
        p_idempotency_key: input.idempotencyKey,
        p_command_hash: input.commandHash,
        p_trace_id: input.traceId,
      });
      const row = rows[0];
      if (!isDatabaseIngestRow(row) || rows.length !== 1) {
        throw new Error("INGEST_DATABASE_RESPONSE_INVALID");
      }
      return Object.freeze({
        logicalSignals: row.logical_signals,
        opportunitiesCreated: row.opportunities_created,
        quarantined: row.quarantined_count,
        replayed: row.replayed,
      });
    },
  };
}

function isDatabaseIngestRow(value: unknown): value is DatabaseIngestRow {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const row = value as Partial<DatabaseIngestRow>;
  return (
    Number.isSafeInteger(row.logical_signals) &&
    (row.logical_signals ?? -1) >= 0 &&
    Number.isSafeInteger(row.opportunities_created) &&
    (row.opportunities_created ?? -1) >= 0 &&
    Number.isSafeInteger(row.quarantined_count) &&
    (row.quarantined_count ?? -1) >= 0 &&
    typeof row.replayed === "boolean"
  );
}
