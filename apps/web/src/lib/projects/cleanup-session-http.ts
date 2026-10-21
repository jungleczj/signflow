import type { ActiveProjectMembership } from "./project-http";
import {
  cleanupOperation,
  cleanupPayload,
  cleanupCommandResult,
  cleanupWorkspaceFromApi,
  type CleanupOperation,
} from "./cleanup-session-contract";

export interface CleanupSessionHttpDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actor: string,
  ) => Promise<ActiveProjectMembership | null>;
  loadWorkspace: (
    actor: string,
    project: string,
    sign: string,
    photo: string,
  ) => Promise<unknown>;
  applyCommand: (input: {
    projectId: string;
    signId: string;
    operation: CleanupOperation;
    payload: Readonly<Record<string, unknown>>;
    idempotencyKey: string;
    commandHash: string;
    traceId: string;
  }) => Promise<unknown>;
  capability: (operation?: CleanupOperation) => {
    available: boolean;
    code: string;
  };
  writesApproved: (context?: ActiveProjectMembership) => boolean;
  traceId?: () => string;
}
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d{0,18}$/.test(value);
export async function handleLegacyCleanup(
  request: Request,
  projectId: string,
  d: CleanupSessionHttpDependencies,
) {
  void request;
  const trace = d.traceId?.() ?? crypto.randomUUID();
  try {
    const context = await identity(d);
    if (context instanceof Response) return context;
    if (!id(projectId)) return error("CLEANUP_BODY_INVALID", 400, trace);
    return error("CLEANUP_SESSION_REQUIRED", 410, trace);
  } catch {
    return error("PROJECT_ACCESS_DENIED", 403, trace);
  }
}
export async function handleCleanupSessionRead(
  request: Request,
  projectId: string,
  d: CleanupSessionHttpDependencies,
) {
  const trace = d.traceId?.() ?? crypto.randomUUID();
  try {
    const context = await identity(d);
    if (context instanceof Response) return context;
    const q = new URL(request.url).searchParams,
      sign = q.get("signId"),
      photo = q.get("photoVersionId");
    if (!id(projectId) || !id(sign) || !id(photo))
      return error("CLEANUP_BODY_INVALID", 400, trace);
    const raw = await d.loadWorkspace(
      context.actorUserId,
      projectId,
      sign,
      photo,
    );
    const workspace = cleanupWorkspaceFromApi(raw);
    if (
      workspace.organizationId !== context.organizationId ||
      workspace.projectId !== projectId ||
      workspace.signId !== sign ||
      workspace.photoVersionId !== photo
    )
      return error("PROJECT_ACCESS_DENIED", 403, trace);
    const capability = operationCapability(raw, "GENERATE", d);
    return Response.json(
      {
        workspace: {
          ...workspace,
          capability,
          operationCapabilities: {
            detect: operationCapability(raw, "DETECT", d),
            refine: operationCapability(raw, "REFINE", d),
          },
          writesApproved: d.writesApproved(context),
        },
        traceId: trace,
      },
      { headers: headers() },
    );
  } catch {
    return error("CLEANUP_READ_FAILED", 500, trace);
  }
}
export async function handleCleanupSessionCommand(
  request: Request,
  projectId: string,
  d: CleanupSessionHttpDependencies,
) {
  const trace = d.traceId?.() ?? crypto.randomUUID(),
    key = request.headers.get("idempotency-key")?.trim();
  if (!key || key.length > 200)
    return error("IDEMPOTENCY_KEY_REQUIRED", 400, trace);
  try {
    const context = await identity(d);
    if (context instanceof Response) return context;
    if (!d.writesApproved(context))
      return error("CLEANUP_UI_ACCEPTANCE_REQUIRED", 403, trace);
    const text = await request.text();
    if (text.length > 150000) return error("CLEANUP_BODY_INVALID", 400, trace);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      return error("CLEANUP_BODY_INVALID", 400, trace);
    }
    if (!body || !id(projectId) || !id(body.signId))
      return error("CLEANUP_BODY_INVALID", 400, trace);
    let operation: CleanupOperation, payload: Readonly<Record<string, unknown>>;
    try {
      operation = cleanupOperation(body.operation);
      payload = cleanupPayload(operation, body.payload);
    } catch {
      return error("CLEANUP_BODY_INVALID", 400, trace);
    }
    const raw = await d.loadWorkspace(
      context.actorUserId,
      projectId,
      body.signId,
      String(payload.photoVersionId),
    );
    const workspace = cleanupWorkspaceFromApi(raw);
    if (
      workspace.organizationId !== context.organizationId ||
      workspace.projectId !== projectId ||
      workspace.signId !== body.signId ||
      workspace.photoVersionId !== payload.photoVersionId
    )
      return error("PROJECT_ACCESS_DENIED", 403, trace);
    if (!workspace.sourceCurrent)
      return error("CLEANUP_SOURCE_STALE", 409, trace);
    if (
      operation === "DETECT" ||
      operation === "GENERATE" ||
      operation === "REFINE"
    ) {
      const cap = operationCapability(raw, operation, d);
      if (!cap.available) return error(cap.code, 503, trace);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      signId: body.signId,
      operation,
      payload,
    });
    const bytes = new TextEncoder().encode(canonical);
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    const result = cleanupCommandResult(
      await d.applyCommand({
        projectId,
        signId: body.signId,
        operation,
        payload,
        idempotencyKey: key,
        commandHash: hash,
        traceId: trace,
      }),
    );
    return Response.json(
      { result, traceId: trace },
      {
        status: result.replayed ? 200 : result.jobId ? 202 : 201,
        headers: headers(),
      },
    );
  } catch {
    return error("CLEANUP_COMMAND_CONFLICT", 409, trace);
  }
}
function operationCapability(
  raw: unknown,
  op: CleanupOperation,
  d: CleanupSessionHttpDependencies,
) {
  const cap = d.capability(op);
  if (!cap.available) return cap;
  const r = raw as { capabilities?: Record<string, { available?: boolean }> };
  const key =
    op === "DETECT" ? "detect" : op === "REFINE" ? "refine" : "generate";
  if (r.capabilities?.[key]?.available !== true)
    return { available: false, code: "CLEANUP_MODEL_NOT_APPROVED" };
  return cap;
}
async function identity(d: CleanupSessionHttpDependencies) {
  const actor = await d.verifiedActorUserId();
  if (!actor) return error("AUTHENTICATION_REQUIRED", 401, "identity");
  const m = await d.findActiveMembership(actor);
  if (!m || m.actorUserId !== actor)
    return error("PROJECT_ACCESS_DENIED", 403, "identity");
  return m;
}
function headers() {
  return { "cache-control": "private, no-store" };
}
function error(code: string, status: number, traceId: string) {
  return Response.json({ code, traceId }, { status, headers: headers() });
}
