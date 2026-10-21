import { createHash } from "node:crypto";

import type {
  RunSourceCommand,
  RunSourceResult,
} from "@signflow/ingest-worker";
import { createBootstrapCursor } from "@signflow/source-connectors";

export type SourceSyncState = Readonly<{
  sourceDefinitionId: string;
  sourceKey: string;
  currentCursor: string | null;
}>;

export type SourceSyncDependencies = Readonly<{
  now: () => Date;
  loadSourceStates: (
    input: Readonly<{
      organizationId: string;
      actorUserId: string;
    }>,
  ) => Promise<readonly SourceSyncState[]>;
  runSource: (command: RunSourceCommand) => Promise<RunSourceResult>;
  recordSourceFailure: (
    input: Readonly<{
      organizationId: string;
      actorUserId: string;
      sourceDefinitionId: string;
      sourceKey: string;
      errorCode: string;
      traceId: string;
    }>,
  ) => Promise<void>;
}>;

export type SyncEnabledSourcesCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  limit: number;
  traceId: string;
  signal: AbortSignal;
  maxPagesPerSource?: number;
}>;

export type SourceSyncResult = Readonly<{
  sourcesRun: number;
  pagesRun: number;
  completedSources: number;
  hasMoreSources: number;
  logicalSignals: number;
  opportunitiesCreated: number;
  quarantined: number;
  replayedPages: number;
  replayedSources: number;
  traceId: string;
}>;

export async function syncEnabledSources(
  command: SyncEnabledSourcesCommand,
  dependencies: SourceSyncDependencies,
): Promise<SourceSyncResult> {
  assertCommand(command);
  const states = await dependencies.loadSourceStates(command);
  if (states.length === 0) throw new Error("SOURCE_SYNC_NOT_CONFIGURED");

  const bootstrapSince = new Date(dependencies.now());
  bootstrapSince.setUTCDate(bootstrapSince.getUTCDate() - 180);

  const sourceRuns = await Promise.all(
    states.map(async (state, index) => {
      let cursor =
        state.currentCursor ??
        createBootstrapCursor(state.sourceKey, bootstrapSince.toISOString());
      const pages: RunSourceResult[] = [];
      const seenCursors = new Set<string>();

      const pageBudget = command.maxPagesPerSource ?? 100;
      for (let pageNumber = 1; pageNumber <= pageBudget; pageNumber += 1) {
        const sourceTraceId =
          pageNumber === 1
            ? `${command.traceId}:${index + 1}`
            : `${command.traceId}:${index + 1}:${pageNumber}`;
        command.signal.throwIfAborted();
        if (seenCursors.has(cursor)) {
          throw new Error(
            `SOURCE_SYNC_FAILED:${state.sourceKey}:CURSOR_DID_NOT_ADVANCE`,
          );
        }
        seenCursors.add(cursor);
        try {
          const page = await dependencies.runSource({
            organizationId: command.organizationId,
            actorUserId: command.actorUserId,
            sourceDefinitionId: state.sourceDefinitionId,
            sourceKey: state.sourceKey,
            cursor,
            priorCursors: [...seenCursors],
            limit: command.limit,
            idempotencyKey: createIdempotencyKey(
              command.organizationId,
              state.sourceDefinitionId,
              cursor,
              command.limit,
            ),
            traceId: sourceTraceId,
            signal: command.signal,
          });
          command.signal.throwIfAborted();
          pages.push(page);
          if (page.nextCursor === null || page.nextCursor === undefined) {
            return Object.freeze({ completed: true, pages });
          }
          if (!page.nextCursor.trim()) {
            throw new Error("SOURCE_CURSOR_INVALID");
          }
          cursor = page.nextCursor;
          if (pageNumber === pageBudget) {
            return Object.freeze({ completed: false, pages });
          }
        } catch (error) {
          if (command.signal.aborted) throw command.signal.reason;
          const code =
            error instanceof Error && error.message.startsWith("SOURCE_")
              ? error.message
              : error instanceof Error
                ? error.name
                : "UnknownError";
          try {
            await dependencies.recordSourceFailure({
              organizationId: command.organizationId,
              actorUserId: command.actorUserId,
              sourceDefinitionId: state.sourceDefinitionId,
              sourceKey: state.sourceKey,
              errorCode: code,
              traceId: sourceTraceId,
            });
          } catch {
            // Health telemetry is best-effort and must not mask the source error.
          }
          throw new Error(`SOURCE_SYNC_FAILED:${state.sourceKey}:${code}`, {
            cause: error,
          });
        }
      }

      return Object.freeze({ completed: false, pages });
    }),
  );

  const results = sourceRuns.flatMap(({ pages }) => pages);
  const replayedSourceKeys = new Set<string>();
  sourceRuns.forEach(({ pages }, index) => {
    if (pages.some(({ replayed }) => replayed)) {
      replayedSourceKeys.add(states[index]?.sourceKey ?? String(index));
    }
  });

  return Object.freeze({
    sourcesRun: sourceRuns.length,
    pagesRun: results.length,
    completedSources: sourceRuns.filter(({ completed }) => completed).length,
    hasMoreSources: sourceRuns.filter(({ completed }) => !completed).length,
    logicalSignals: sum(results, "logicalSignals"),
    opportunitiesCreated: sum(results, "opportunitiesCreated"),
    quarantined: sum(results, "quarantined"),
    replayedPages: results.filter(({ replayed }) => replayed).length,
    replayedSources: replayedSourceKeys.size,
    traceId: command.traceId,
  });
}

function assertCommand(command: SyncEnabledSourcesCommand): void {
  if (
    !command.organizationId.trim() ||
    !command.actorUserId.trim() ||
    !command.traceId.trim()
  ) {
    throw new Error("SOURCE_SYNC_COMMAND_INVALID");
  }
  if (
    !Number.isSafeInteger(command.limit) ||
    command.limit < 1 ||
    command.limit > 1000
  ) {
    throw new Error("SOURCE_SYNC_LIMIT_INVALID");
  }
  if (
    command.maxPagesPerSource !== undefined &&
    (!Number.isSafeInteger(command.maxPagesPerSource) ||
      command.maxPagesPerSource < 1 ||
      command.maxPagesPerSource > 100)
  ) {
    throw new Error("SOURCE_SYNC_PAGE_BUDGET_INVALID");
  }
  if (command.signal.aborted) throw command.signal.reason;
}

function createIdempotencyKey(
  organizationId: string,
  sourceDefinitionId: string,
  cursor: string,
  limit: number,
): string {
  const digest = createHash("sha256")
    .update(`${cursor}:${limit}`)
    .digest("hex")
    .slice(0, 24);
  return `source-sync:${organizationId}:${sourceDefinitionId}:${digest}`;
}

function sum(
  results: readonly RunSourceResult[],
  key: "logicalSignals" | "opportunitiesCreated" | "quarantined",
): number {
  return results.reduce((total, result) => total + result[key], 0);
}
