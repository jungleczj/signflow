export type OpportunityCommandKind =
  | "review"
  | "assign"
  | "next-action"
  | "suppress";

export type ActiveOpportunityMembership = Readonly<{
  organizationId: string;
  actorUserId: string;
  role: string;
}>;

export type OpportunityDetail = Readonly<{
  id: string;
  organizationId: string;
  version: number;
  [key: string]: unknown;
}>;

export type OpportunityReviewRpcResult = Readonly<{
  resultingStage: string;
  resultingVersion: number;
  replayed: boolean;
}>;

export type OpportunityOperationRpcResult = Readonly<{
  resultingVersion: number;
  replayed: boolean;
}>;

type CommandEnvelope = Readonly<{
  organizationId: string;
  opportunityId: string;
  actorUserId: string;
  expectedVersion: number;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type OpportunityCommandDependencies = Readonly<{
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveOpportunityMembership | null>;
  loadDetail: (
    input: Readonly<{
      organizationId: string;
      opportunityId: string;
      actorUserId: string;
    }>,
  ) => Promise<OpportunityDetail | null>;
  executeReview: (
    input: CommandEnvelope &
      Readonly<{
        action: "START_REVIEW" | "CONFIRM" | "REJECT" | "MERGE";
        mergeTargetOpportunityId: string | null;
        reason: string;
      }>,
  ) => Promise<OpportunityReviewRpcResult>;
  executeAssign: (
    input: CommandEnvelope & Readonly<{ assigneeUserId: string }>,
  ) => Promise<OpportunityOperationRpcResult>;
  executeNextAction: (
    input: CommandEnvelope &
      Readonly<{ nextAction: string; nextActionDueAt: string | null }>,
  ) => Promise<OpportunityOperationRpcResult>;
  executeSuppress: (
    input: CommandEnvelope & Readonly<{ reason: string }>,
  ) => Promise<OpportunityOperationRpcResult>;
  traceId?: () => string;
  hashCommand?: (canonicalCommand: string) => Promise<string>;
}>;

export async function handleOpportunityDetail(
  _request: Request,
  opportunityId: string,
  dependencies: OpportunityCommandDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies);
    if (context instanceof Response) return withHeaders(context, headers);
    const item = await dependencies.loadDetail({
      organizationId: context.organizationId,
      opportunityId,
      actorUserId: context.actorUserId,
    });
    if (!item || item.organizationId !== context.organizationId) {
      return json("OPPORTUNITY_NOT_FOUND", 404, traceId, headers);
    }
    return Response.json({ item, traceId }, { status: 200, headers });
  } catch {
    return json("OPPORTUNITY_QUERY_FAILED", 502, traceId, headers);
  }
}

export async function handleOpportunityCommand(
  request: Request,
  opportunityId: string,
  command: OpportunityCommandKind,
  dependencies: OpportunityCommandDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey)
    return json("IDEMPOTENCY_KEY_REQUIRED", 400, traceId, headers);
  if (idempotencyKey.length > 200)
    return json("IDEMPOTENCY_KEY_INVALID", 400, traceId, headers);

  try {
    const context = await authenticatedContext(dependencies);
    if (context instanceof Response) return withHeaders(context, headers);
    const body = await readJsonObject(request);
    if (!body) return json("COMMAND_BODY_INVALID", 400, traceId, headers);
    const expectedVersion = positiveInteger(body.expectedVersion);
    if (expectedVersion === null)
      return json("EXPECTED_VERSION_INVALID", 400, traceId, headers);
    const detail = await dependencies.loadDetail({
      organizationId: context.organizationId,
      opportunityId,
      actorUserId: context.actorUserId,
    });
    if (!detail || detail.organizationId !== context.organizationId) {
      return json("OPPORTUNITY_NOT_FOUND", 404, traceId, headers);
    }

    const canonical = JSON.stringify({
      command,
      organizationId: context.organizationId,
      opportunityId,
      expectedVersion,
      body,
    });
    const commandHash = await (dependencies.hashCommand ?? sha256)(canonical);
    const envelope: CommandEnvelope = {
      organizationId: context.organizationId,
      opportunityId,
      actorUserId: context.actorUserId,
      expectedVersion,
      idempotencyKey,
      commandHash,
      traceId,
    };
    let result: OpportunityReviewRpcResult | OpportunityOperationRpcResult;

    if (command === "review") {
      const action = body.action;
      if (
        action !== "START_REVIEW" &&
        action !== "CONFIRM" &&
        action !== "REJECT" &&
        action !== "MERGE"
      ) {
        return json("REVIEW_ACTION_INVALID", 400, traceId, headers);
      }
      const reason = requiredText(body.reason);
      if (!reason) return json("REVIEW_REASON_REQUIRED", 400, traceId, headers);
      const mergeTargetOpportunityId = optionalId(
        body.mergeTargetOpportunityId,
      );
      if (action === "MERGE" && !mergeTargetOpportunityId) {
        return json("MERGE_TARGET_REQUIRED", 400, traceId, headers);
      }
      result = await dependencies.executeReview({
        ...envelope,
        action,
        reason,
        mergeTargetOpportunityId,
      });
    } else if (command === "assign") {
      const requestedAssignee = requiredText(body.assigneeUserId);
      const assigneeUserId =
        requestedAssignee === "self" ? context.actorUserId : requestedAssignee;
      if (!assigneeUserId)
        return json("ASSIGNEE_REQUIRED", 400, traceId, headers);
      result = await dependencies.executeAssign({
        ...envelope,
        assigneeUserId,
      });
    } else if (command === "next-action") {
      const nextAction = requiredText(body.nextAction);
      if (!nextAction)
        return json("NEXT_ACTION_REQUIRED", 400, traceId, headers);
      const nextActionDueAt = optionalDate(body.nextActionDueAt);
      if (nextActionDueAt === null)
        return json("NEXT_ACTION_DUE_AT_REQUIRED", 400, traceId, headers);
      result = await dependencies.executeNextAction({
        ...envelope,
        nextAction,
        nextActionDueAt,
      });
    } else {
      const reason = requiredText(body.reason);
      if (!reason)
        return json("SUPPRESSION_REASON_REQUIRED", 400, traceId, headers);
      result = await dependencies.executeSuppress({ ...envelope, reason });
    }
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch {
    return json("OPPORTUNITY_COMMAND_FAILED", 409, traceId, headers);
  }
}

async function authenticatedContext(
  dependencies: OpportunityCommandDependencies,
): Promise<ActiveOpportunityMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId)
    return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return Response.json(
      { code: "OPPORTUNITY_ACCESS_DENIED" },
      { status: 403 },
    );
  }
  return membership;
}

async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}
function requiredText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
function optionalId(value: unknown): string | null {
  return value == null ? null : requiredText(value);
}
function optionalDate(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) return null;
  return new Date(value).toISOString();
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
function responseHeaders(traceId: string): HeadersInit {
  return { "cache-control": "private, no-store", "x-trace-id": traceId };
}
function json(
  code: string,
  status: number,
  traceId: string,
  headers: HeadersInit,
): Response {
  return Response.json({ code, traceId }, { status, headers });
}
function withHeaders(response: Response, headers: HeadersInit): Response {
  for (const [name, value] of Object.entries(headers))
    response.headers.set(name, value);
  return response;
}
