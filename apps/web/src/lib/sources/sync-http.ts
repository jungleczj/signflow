import type {
  SourceSyncResult,
  SyncEnabledSourcesCommand,
} from "./sync-service";

export type SourceSyncHttpDependencies = Readonly<{
  verifiedActorUserId: () => Promise<string | null>;
  findActiveOrganizationId: (actorUserId: string) => Promise<string | null>;
  sync: (command: SyncEnabledSourcesCommand) => Promise<SourceSyncResult>;
  recentSync?: (
    command: SyncEnabledSourcesCommand,
  ) => Promise<SourceSyncResult>;
  traceId?: () => string;
}>;

export async function handleSourceSync(
  request: Request,
  dependencies: SourceSyncHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };

  try {
    const actorUserId = await dependencies.verifiedActorUserId();
    if (!actorUserId) {
      return Response.json(
        { code: "AUTHENTICATION_REQUIRED", traceId },
        { status: 401, headers },
      );
    }

    const organizationId =
      await dependencies.findActiveOrganizationId(actorUserId);
    if (!organizationId) {
      return Response.json(
        { code: "ACTIVE_MEMBERSHIP_REQUIRED", traceId },
        { status: 403, headers },
      );
    }

    const mode = new URL(request.url).searchParams.get("mode");
    if (mode && mode !== "recent")
      return Response.json(
        { code: "SOURCE_SYNC_MODE_INVALID", traceId },
        { status: 400, headers },
      );
    const sync =
      mode === "recent" ? dependencies.recentSync : dependencies.sync;
    if (!sync) throw new Error("SOURCE_SYNC_MODE_UNAVAILABLE");
    const result = await sync({
      organizationId,
      actorUserId,
      limit: mode === "recent" ? 500 : 100,
      maxPagesPerSource: mode === "recent" ? 3 : 1,
      traceId,
      signal: request.signal,
    });
    return Response.json(result, {
      status: result.hasMoreSources > 0 ? 202 : 200,
      headers,
    });
  } catch {
    return Response.json(
      { code: "SOURCE_SYNC_FAILED", traceId },
      { status: 502, headers },
    );
  }
}
