import type { SignalMapper } from "@signflow/opportunity-core";
import type { SourceConnector } from "@signflow/source-connectors";

import {
  ingestPage,
  type IngestCommitResult,
  type IngestPorts,
} from "./ingest-page";
import type { SourceRunTelemetry } from "./telemetry";

export type RunSourceCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  sourceDefinitionId: string;
  sourceKey: string;
  cursor?: string;
  priorCursors?: readonly string[];
  since?: string;
  direction?: "asc" | "desc";
  preserveCursor?: string | null;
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

export type RunSourceResult = IngestCommitResult &
  Readonly<{ nextCursor: string | null }>;

export async function runSource(
  command: RunSourceCommand,
  dependencies: RunSourceDependencies,
): Promise<RunSourceResult> {
  command.signal.throwIfAborted();
  if (dependencies.connector.sourceKey !== command.sourceKey) {
    throw new Error("SOURCE_CONNECTOR_MISMATCH");
  }
  const page = await dependencies.connector.fetchPage({
    ...(command.cursor ? { cursor: command.cursor } : {}),
    ...(command.since ? { since: command.since } : {}),
    ...(command.direction ? { direction: command.direction } : {}),
    limit: command.limit,
    signal: command.signal,
  });
  command.signal.throwIfAborted();
  if (page.nextCursor !== undefined) {
    if (!page.nextCursor.trim()) throw new Error("SOURCE_CURSOR_INVALID");
    if (
      page.nextCursor === command.cursor ||
      command.priorCursors?.includes(page.nextCursor)
    ) {
      throw new Error("SOURCE_CURSOR_DID_NOT_ADVANCE");
    }
  }
  const checkpoint =
    command.preserveCursor !== undefined
      ? command.preserveCursor
      : (page.nextCursor ?? command.cursor);
  const result = await ingestPage(
    {
      organizationId: command.organizationId,
      actorUserId: command.actorUserId,
      sourceDefinitionId: command.sourceDefinitionId,
      sourceKey: command.sourceKey,
      records: page.records,
      quarantinedRecords: page.quarantined,
      ...(checkpoint ? { nextCursor: checkpoint } : {}),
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
    opportunitiesCreated: result.opportunitiesCreated,
    quarantined: result.quarantined,
    replayed: result.replayed,
    traceId: command.traceId,
  });
  return Object.freeze({
    ...result,
    nextCursor: page.nextCursor ?? null,
  });
}
