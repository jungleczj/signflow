import type { SignalMapper } from "@signflow/opportunity-core";
import type { SourceConnector } from "@signflow/source-connectors";

import { ingestPage, type IngestPorts } from "./ingest-page";
import type { SourceRunTelemetry } from "./telemetry";

export type RunSourceCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  sourceDefinitionId: string;
  sourceKey: string;
  cursor?: string;
  limit: number;
  idempotencyKey: string;
  traceId: string;
  signal: AbortSignal;
}>;

export type RunSourceDependencies = IngestPorts &
  Readonly<{
    connector: SourceConnector;
    mapper: SignalMapper;
    telemetry: SourceRunTelemetry;
  }>;

export async function runSource(
  command: RunSourceCommand,
  dependencies: RunSourceDependencies,
) {
  if (dependencies.connector.sourceKey !== command.sourceKey) {
    throw new Error("SOURCE_CONNECTOR_MISMATCH");
  }
  const page = await dependencies.connector.fetchPage({
    ...(command.cursor ? { cursor: command.cursor } : {}),
    limit: command.limit,
    signal: command.signal,
  });
  const result = await ingestPage(
    {
      organizationId: command.organizationId,
      actorUserId: command.actorUserId,
      sourceDefinitionId: command.sourceDefinitionId,
      sourceKey: command.sourceKey,
      records: page.records,
      quarantinedRecords: page.quarantined,
      ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
      idempotencyKey: command.idempotencyKey,
      traceId: command.traceId,
    },
    dependencies,
    dependencies.mapper,
  );
  dependencies.telemetry.record({
    event: "SOURCE_PAGE_COMMITTED",
    sourceKey: command.sourceKey,
    logicalSignals: result.logicalSignals,
    quarantined: result.quarantined,
    replayed: result.replayed,
    traceId: command.traceId,
  });
  return result;
}
