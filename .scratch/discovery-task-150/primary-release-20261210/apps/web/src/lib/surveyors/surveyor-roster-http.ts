export type SurveyorRosterStatus = "active" | "disabled";

export type SurveyorRosterEntry = Readonly<{
  id: string;
  email: string;
  status: SurveyorRosterStatus;
  version: number;
}>;

export type AddSurveyorCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  email: string;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type SetSurveyorStatusCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  surveyorId: string;
  expectedVersion: number;
  status: SurveyorRosterStatus;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type SurveyorMutationResult = Readonly<{
  surveyorId: string;
  version: number;
  replayed: boolean;
}>;

export type SurveyorRosterPort = Readonly<{
  list(actorUserId: string): Promise<readonly SurveyorRosterEntry[]>;
  add(command: AddSurveyorCommand): Promise<SurveyorMutationResult>;
  setStatus(command: SetSurveyorStatusCommand): Promise<SurveyorMutationResult & {
    status: SurveyorRosterStatus;
  }>;
}>;

type ActiveMembership = Readonly<{
  organizationId: string;
  actorUserId: string;
  role: string;
}>;

export type SurveyorRosterHttpDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  findActiveMembership(actorUserId: string): Promise<ActiveMembership | null>;
  rosterPort: SurveyorRosterPort;
  traceId?: () => string;
  hashCommand?: (canonicalCommand: string) => Promise<string>;
}>;

export class SurveyorRosterDatabaseError extends Error {
  readonly code = "SURVEYOR_ROSTER_DATABASE_ERROR";

  constructor(
    readonly resource: string,
    readonly databaseCode: string | null = null,
    readonly databaseMessage: string | null = null,
  ) {
    super(`Surveyor roster database operation failed: ${resource}.`);
    this.name = "SurveyorRosterDatabaseError";
  }
}

const ADMIN_ROLES = new Set(["owner", "admin"]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleSurveyorRosterList(
  _request: Request,
  dependencies: SurveyorRosterHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    const surveyors = await dependencies.rosterPort.list(context.actorUserId);
    return Response.json({ surveyors, traceId }, { status: 200, headers });
  } catch (error) {
    return databaseFailure(error, traceId, headers, "SURVEYOR_ROSTER_LIST_FAILED");
  }
}

export async function handleAddSurveyor(
  request: Request,
  dependencies: SurveyorRosterHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200) {
    return json(
      idempotencyKey ? "IDEMPOTENCY_KEY_INVALID" : "IDEMPOTENCY_KEY_REQUIRED",
      400,
      traceId,
      headers,
    );
  }

  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    if (!ADMIN_ROLES.has(context.role)) {
      return json("SURVEYOR_ADMIN_ROLE_REQUIRED", 403, traceId, headers);
    }
    const body = await readJsonObject(request);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!EMAIL.test(email) || email.length > 320) {
      return json("SURVEYOR_EMAIL_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      action: "ADD_ORGANIZATION_SURVEYOR",
      email,
    });
    const commandHash = await (dependencies.hashCommand ?? sha256)(canonical);
    const result = await dependencies.rosterPort.add({
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      email,
      idempotencyKey,
      commandHash,
      traceId,
    });
    return Response.json({ result, traceId }, {
      status: result.replayed ? 200 : 201,
      headers,
    });
  } catch (error) {
    return databaseFailure(error, traceId, headers, "SURVEYOR_ADD_FAILED");
  }
}

export async function handleSetSurveyorStatus(
  request: Request,
  surveyorId: string,
  dependencies: SurveyorRosterHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200) {
    return json(
      idempotencyKey ? "IDEMPOTENCY_KEY_INVALID" : "IDEMPOTENCY_KEY_REQUIRED",
      400,
      traceId,
      headers,
    );
  }

  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    if (!ADMIN_ROLES.has(context.role)) {
      return json("SURVEYOR_ADMIN_ROLE_REQUIRED", 403, traceId, headers);
    }
    const body = await readJsonObject(request);
    const status = body?.status;
    const expectedVersion = body?.expectedVersion;
    if (
      !/^[1-9]\d*$/.test(surveyorId) ||
      (status !== "active" && status !== "disabled") ||
      !Number.isSafeInteger(expectedVersion) ||
      Number(expectedVersion) < 1
    ) {
      return json("SURVEYOR_STATUS_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      action: "SET_ORGANIZATION_SURVEYOR_STATUS",
      surveyorId,
      expectedVersion,
      status,
    });
    const commandHash = await (dependencies.hashCommand ?? sha256)(canonical);
    const result = await dependencies.rosterPort.setStatus({
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      surveyorId,
      expectedVersion: Number(expectedVersion),
      status,
      idempotencyKey,
      commandHash,
      traceId,
    });
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch (error) {
    return databaseFailure(error, traceId, headers, "SURVEYOR_STATUS_FAILED");
  }
}

async function authenticatedContext(
  dependencies: SurveyorRosterHttpDependencies,
  traceId: string,
  headers: HeadersInit,
): Promise<ActiveMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("SURVEYOR_ROSTER_ACCESS_DENIED", 403, traceId, headers);
  }
  return membership;
}

function databaseFailure(
  error: unknown,
  traceId: string,
  headers: HeadersInit,
  fallbackCode: string,
): Response {
  if (!(error instanceof SurveyorRosterDatabaseError)) {
    return json(fallbackCode, 500, traceId, headers);
  }
  const message = error.databaseMessage ?? "";
  if (message === "SURVEYOR_EMAIL_EXISTS") {
    return json("SURVEYOR_EMAIL_EXISTS", 409, traceId, headers);
  }
  if (message === "VERSION_CONFLICT" || message === "IDEMPOTENCY_CONFLICT") {
    return json(message, 409, traceId, headers);
  }
  if (error.databaseCode === "42501") {
    return json("SURVEYOR_ROSTER_ACCESS_DENIED", 403, traceId, headers);
  }
  if (error.databaseCode?.startsWith("22")) {
    return json("SURVEYOR_COMMAND_INVALID", 400, traceId, headers);
  }
  return json(fallbackCode, 502, traceId, headers);
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? body as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function responseHeaders(traceId: string): HeadersInit {
  return { "cache-control": "private, no-store", "x-trace-id": traceId };
}

function json(code: string, status: number, traceId: string, headers: HeadersInit): Response {
  return Response.json({ code, traceId }, { status, headers });
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
