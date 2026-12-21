import type { OpportunityQueryPort } from "./query-service";
import { OpportunityAccessDeniedError } from "./query-service";
import { OpportunityProjectionIntegrityError } from "./query-service";
import type { OpportunityRecord } from "./read-model";
import { loadDiscoveryWorkspace } from "./discovery-service";
export async function handleDiscoveryList(dependencies: {
  verifiedActorUserId: () => Promise<string | null>;
  queryPort: OpportunityQueryPort;
  traceId?: () => string;
  now?: () => Date;
  readArchive?: (organizationId: string, asOf: string) => Promise<{
    items: readonly OpportunityRecord[];
    state: "ARCHIVED" | "UNAVAILABLE";
  }>;
  archiveOnly?: boolean;
}) {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  try {
    const actor = await dependencies.verifiedActorUserId();
    if (!actor)
      return Response.json(
        { code: "AUTHENTICATION_REQUIRED", traceId },
        { status: 401, headers },
      );
    const asOf = (dependencies.now?.() ?? new Date()).toISOString();
    if (dependencies.archiveOnly)
      return await readArchiveOnly(dependencies, actor, asOf, traceId, headers);
    const result = await loadDiscoveryWorkspace(
      dependencies.queryPort,
      actor,
      dependencies.now,
    );
    let archived: readonly OpportunityRecord[] = [];
    let archiveState: "ARCHIVED" | "UNAVAILABLE" | undefined;
    if (dependencies.readArchive) {
      try {
        const archive = await dependencies.readArchive(
          result.workspace.organization.id,
          result.snapshotAt,
        );
        archived = archive.items;
        archiveState = archive.state;
      } catch {
        // Preserve the existing workspace on transport failures, while making
        // source unavailability explicit rather than claiming an empty lookup.
        archiveState = "UNAVAILABLE";
      }
      if (archived.some((record) =>
        record.organizationId !== result.workspace.organization.id ||
        !/^discovery:\d+$/.test(record.id)
      ) || new Set(archived.map((record) => record.id)).size !== archived.length) {
        throw new OpportunityProjectionIntegrityError("discovery_archive", result.workspace.organization.id);
      }
    }
    const items = [...result.workspace.opportunities, ...archived];
    return Response.json(
      {
        state: archiveState === "UNAVAILABLE" ? "SOURCE_DEGRADED" : result.state === "EMPTY" && items.length ? "READY" : result.state,
        organization: result.workspace.organization,
        items,
        ...(archiveState ? { archiveState } : {}),
        sourceHealth: result.workspace.sourceHealth,
        nextCursor: null,
        snapshotAt: result.snapshotAt,
        scope: result.scope,
        traceId,
      },
      { headers },
    );
  } catch (error) {
    return Response.json(
      {
        code:
          error instanceof OpportunityAccessDeniedError
            ? "OPPORTUNITY_ACCESS_DENIED"
            : "DISCOVERY_QUERY_FAILED",
        traceId,
      },
      {
        status: error instanceof OpportunityAccessDeniedError ? 403 : 502,
        headers,
      },
    );
  }
}

async function readArchiveOnly(
  dependencies: Parameters<typeof handleDiscoveryList>[0],
  actor: string,
  asOf: string,
  traceId: string,
  headers: Record<string, string>,
) {
  const membership = await dependencies.queryPort.findActiveMembership(actor);
  if (
    !membership ||
    membership.user_id !== actor ||
    membership.status !== "active"
  )
    throw new OpportunityAccessDeniedError();
  if (!dependencies.readArchive)
    throw new Error("DISCOVERY_ARCHIVE_READ_UNAVAILABLE");
  const organizationId = String(membership.organization_id);
  let archived: readonly OpportunityRecord[] = [];
  let archiveState: "ARCHIVED" | "UNAVAILABLE" = "UNAVAILABLE";
  try {
    const archive = await dependencies.readArchive(organizationId, asOf);
    archived = archive.items;
    archiveState = archive.state;
  } catch {
    // Keep source unavailability explicit instead of reporting an empty catalog.
    archiveState = "UNAVAILABLE";
  }
  if (archived.some((record) =>
    record.organizationId !== organizationId ||
    !/^discovery:\d+$/.test(record.id)
  ) || new Set(archived.map((record) => record.id)).size !== archived.length) {
    throw new OpportunityProjectionIntegrityError("discovery_archive", organizationId);
  }
  return Response.json(
    {
      state: archiveState === "UNAVAILABLE" ? "SOURCE_DEGRADED" : archived.length ? "READY" : "EMPTY",
      organization: {
        id: organizationId,
        name: membership.organization_name,
        slug: membership.organization_slug,
        actorUserId: actor,
        role: membership.role,
      },
      items: archived,
      archiveState,
      sourceHealth: [],
      nextCursor: null,
      snapshotAt: asOf,
      scope: "discovery" as const,
      traceId,
    },
    { headers },
  );
}
