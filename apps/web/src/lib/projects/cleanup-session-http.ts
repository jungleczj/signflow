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
  localPreviewAvailable?: () => boolean;
  executeJob?: (
    jobId: string,
    traceId: string,
    correctionText: string | null,
  ) => Promise<unknown>;
  scheduleJob?: (
    jobId: string,
    traceId: string,
    correctionText: string | null,
  ) => void;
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
          localPreviewAvailable: d.localPreviewAvailable?.() === true,
          writesApproved: d.writesApproved(context),
        },
        traceId: trace,
      },
      { headers: headers() },
    );
  } catch {
    logCleanupHttpEvent("warn", "cleanup.session.read_failed", {
      traceId: trace,
      errorCode: "CLEANUP_READ_FAILED",
    });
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
  let operationForLog: CleanupOperation | null = null;
  let jobIdForLog: string | null = null;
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
      // Cached clients from the retired two-step flow can still submit DETECT.
      // The current product contract is one direct full-image edit, so keep
      // those clients on the same persisted GENERATE/REFINE path instead of
      // reviving a separate detection job and a second provider request.
      if (operation === "DETECT") {
        operation = payload.cleanupVersionId ? "REFINE" : "GENERATE";
      }
      operationForLog = operation;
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
    if (operation === "GENERATE" || operation === "REFINE") {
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
    jobIdForLog = result.jobId;
    let executionDeferred = false;
    if (result.jobId && d.scheduleJob) {
      try {
        d.scheduleJob(
          result.jobId,
          trace,
          typeof payload.correctionText === "string"
            ? payload.correctionText
            : null,
        );
      } catch {
        executionDeferred = true;
        logCleanupHttpEvent("warn", "cleanup.session.execution_deferred", {
          traceId: trace,
          jobId: result.jobId,
          operation,
          errorCode: "CLEANUP_EXECUTION_DEFERRED",
        });
      }
    } else if (result.jobId && d.executeJob) {
      try {
        await d.executeJob(
          result.jobId,
          trace,
          typeof payload.correctionText === "string"
            ? payload.correctionText
            : null,
        );
      } catch {
        executionDeferred = true;
        console.warn("cleanup.session.execution_deferred", {
          traceId: trace,
          jobId: result.jobId,
          operation,
          errorCode: "CLEANUP_EXECUTION_DEFERRED",
        });
      }
    }
    return Response.json(
      { result, traceId: trace },
      {
        status: result.replayed
          ? 200
          : result.jobId &&
              (Boolean(d.scheduleJob) || !d.executeJob || executionDeferred)
            ? 202
            : 201,
        headers: headers(),
      },
    );
  } catch (reason) {
    const denied =
      reason instanceof Error && reason.message === "PROJECT_ACCESS_DENIED";
    const errorCode = denied ? "CLEANUP_WRITE_DENIED" : "CLEANUP_COMMAND_CONFLICT";
    logCleanupHttpEvent("warn", "cleanup.session.command_failed", {
      traceId: trace,
      errorCode,
      ...(operationForLog ? { operation: operationForLog } : {}),
      ...(jobIdForLog ? { jobId: jobIdForLog } : {}),
    });
    return error(errorCode, denied ? 403 : 409, trace);
  }
}

function logCleanupHttpEvent(
  level: "warn" | "error",
  event: string,
  fields: Readonly<Record<string, string>>,
): void {
  try {
    console[level](event, fields);
  } catch {
    // Logging must not change the request result.
  }
}

function operationCapability(
  raw: unknown,
  op: CleanupOperation,
  d: CleanupSessionHttpDependencies,
) {
  const cap = d.capability(op);
  if (!cap.available) return cap;
  // Direct full-image generation and refinement are explicit user actions.
  // Their page-load availability depends on the server executor and credential,
  // not on a registry evaluation label. DETECT remains a legacy capability.
  if (op === "GENERATE" || op === "REFINE") return cap;
  if (op !== "DETECT") return cap;
  const r = raw as {
    capabilities?: Record<
      string,
      { available?: boolean; reason?: string | null }
    >;
  };
  if (r.capabilities?.detect?.available !== true) {
    return { available: false, code: "CLEANUP_MODEL_NOT_APPROVED" };
  }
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
