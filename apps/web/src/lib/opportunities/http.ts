import {
  OpportunityAccessDeniedError,
  loadOpportunityWorkspace,
  type OpportunityQueryPort,
  type OpportunityWorkspaceCursor,
} from "./query-service";
import { OpportunityQueryFailedError } from "./supabase-port";

export type OpportunityListHttpDependencies = Readonly<{
  verifiedActorUserId: () => Promise<string | null>;
  queryPort: OpportunityQueryPort;
  traceId?: () => string;
}>;

export async function handleOpportunityList(
  request: Request,
  dependencies: OpportunityListHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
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

    const searchParams = new URL(request.url).searchParams;
    const limit = readLimit(searchParams.get("limit"));
    const cursor = readCursor(searchParams);
    const result = await loadOpportunityWorkspace(
      dependencies.queryPort,
      actorUserId,
      limit,
      cursor,
    );
    return Response.json(
      {
        state: result.state,
        organization: result.workspace.organization,
        items: result.workspace.opportunities,
        sourceHealth: result.workspace.sourceHealth,
        nextCursor: result.nextCursor,
        traceId,
      },
      { status: 200, headers },
    );
  } catch (error) {
    if (error instanceof OpportunityCursorInvalidError) {
      return Response.json(
        { code: error.code, traceId },
        { status: 400, headers },
      );
    }
    if (error instanceof OpportunityAccessDeniedError) {
      return Response.json(
        { code: error.code, traceId },
        { status: 403, headers },
      );
    }
    if (error instanceof OpportunityQueryFailedError) {
      return Response.json(
        { code: error.code, resource: error.resource, traceId },
        { status: 502, headers },
      );
    }
    return Response.json(
      { code: "OPPORTUNITY_QUERY_UNEXPECTED", traceId },
      { status: 500, headers },
    );
  }
}

class OpportunityCursorInvalidError extends Error {
  readonly code = "OPPORTUNITY_CURSOR_INVALID";
}

function readCursor(
  searchParams: URLSearchParams,
): OpportunityWorkspaceCursor | null {
  const createdAt = searchParams.get("afterCreatedAt");
  const id = searchParams.get("afterId");
  if (createdAt === null && id === null) return null;
  if (createdAt === null || id === null)
    throw new OpportunityCursorInvalidError();
  const parsedDate = new Date(createdAt);
  if (Number.isNaN(parsedDate.getTime()) || !/^[1-9]\d*$/.test(id)) {
    throw new OpportunityCursorInvalidError();
  }
  return Object.freeze({ createdAt: parsedDate.toISOString(), id });
}

function readLimit(raw: string | null): number {
  if (!raw) return 100;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed)) return 100;
  return Math.max(1, Math.min(500, parsed));
}
