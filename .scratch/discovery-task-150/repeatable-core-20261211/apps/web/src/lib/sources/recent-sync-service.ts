import { createHash } from "node:crypto";
import type {
  SourceSyncDependencies,
  SyncEnabledSourcesCommand,
  SourceSyncResult,
} from "./sync-service";

// A single explicit refresh scans newest-first. Its reads never replace the
// historical backfill checkpoint; existing immutable snapshots stay untouched.
export async function syncRecentSources(
  command: SyncEnabledSourcesCommand,
  dependencies: SourceSyncDependencies,
): Promise<
  SourceSyncResult & {
    windowDays: 30;
    failedSources: number;
    checkedAt: string;
  }
> {
  command.signal.throwIfAborted();
  if (
    !command.organizationId.trim() ||
    !command.actorUserId.trim() ||
    !command.traceId.trim() ||
    !Number.isSafeInteger(command.limit) ||
    command.limit < 1 ||
    command.limit > 500
  )
    throw new Error("SOURCE_SYNC_COMMAND_INVALID");
  const budget = command.maxPagesPerSource ?? 3;
  if (!Number.isSafeInteger(budget) || budget < 1 || budget > 10)
    throw new Error("SOURCE_SYNC_PAGE_BUDGET_INVALID");
  const asOf = dependencies.now();
  const since = new Date(asOf.getTime() - 30 * 86400000).toISOString();
  const states = await dependencies.loadSourceStates(command);
  if (!states.length) throw new Error("SOURCE_SYNC_NOT_CONFIGURED");
  const deadline = AbortSignal.timeout(25_000);
  const signal = AbortSignal.any([command.signal, deadline]);
  const runs = await Promise.all(
    states.map(async (state, index) => {
      let cursor: string | undefined;
      const seen = new Set<string>();
      const pages = [];
      try {
        for (let i = 0; i < budget; i++) {
          signal.throwIfAborted();
          const digest = createHash("sha256")
            .update(
              [
                command.traceId,
                state.sourceKey,
                since,
                cursor ?? "latest",
              ].join(":"),
            )
            .digest("hex")
            .slice(0, 32);
          const page = await dependencies.runSource({
            ...command,
            signal,
            sourceDefinitionId: state.sourceDefinitionId,
            sourceKey: state.sourceKey,
            ...(cursor ? { cursor } : {}),
            since,
            direction: "desc",
            preserveCursor: state.currentCursor,
            priorCursors: [...seen],
            idempotencyKey: `source-recent:${command.organizationId}:${state.sourceDefinitionId}:${digest}`,
            traceId: `${command.traceId}:${index + 1}:${i + 1}`,
          });
          pages.push(page);
          if (!page.nextCursor) return { pages, complete: true, failed: false };
          if (seen.has(page.nextCursor) || !page.nextCursor.trim())
            throw new Error("SOURCE_CURSOR_DID_NOT_ADVANCE");
          seen.add(page.nextCursor);
          cursor = page.nextCursor;
        }
        return { pages, complete: false, failed: false };
      } catch {
        if (command.signal.aborted) throw command.signal.reason;
        await dependencies
          .recordSourceFailure({
            ...command,
            sourceDefinitionId: state.sourceDefinitionId,
            sourceKey: state.sourceKey,
            errorCode: deadline.aborted
              ? "SOURCE_REFRESH_DEADLINE"
              : "SOURCE_RECENT_REFRESH_FAILED",
          })
          .catch(() => {});
        return { pages, complete: false, failed: true };
      }
    }),
  );
  const pages = runs.flatMap((run) => run.pages);
  return {
    sourcesRun: runs.length,
    pagesRun: pages.length,
    completedSources: runs.filter((run) => run.complete).length,
    hasMoreSources: runs.filter((run) => !run.complete).length,
    logicalSignals: pages.reduce((n, p) => n + p.logicalSignals, 0),
    opportunitiesCreated: pages.reduce((n, p) => n + p.opportunitiesCreated, 0),
    quarantined: pages.reduce((n, p) => n + p.quarantined, 0),
    replayedPages: pages.filter((p) => p.replayed).length,
    replayedSources: runs.filter((run) => run.pages.some((p) => p.replayed))
      .length,
    traceId: command.traceId,
    windowDays: 30,
    failedSources: runs.filter((run) => run.failed).length,
    checkedAt: asOf.toISOString(),
  };
}
