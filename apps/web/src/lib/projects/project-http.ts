import { validateSignageProjectPayload } from "@signflow/vertical-signage";
import {
  createProject,
  linkOpportunity,
  unlinkOpportunity,
  type CreateProjectCommand,
  type CreateProjectResult,
  type ProjectCreationPort,
  type ProjectOrigin,
} from "@signflow/workflow-core";
import {
  normalizeProjectPage,
  normalizeProjectWorkspace,
  ProjectProjectionInvalidError,
} from "./project-read-model";
import type { ProjectProjectionPort } from "./supabase-project-port";

export type ActiveProjectMembership = Readonly<{
  organizationId: string;
  actorUserId: string;
  role: string;
}>;

export interface ProjectHttpDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  projectCreationPort: ProjectCreationPort;
  projectProjectionPort?: ProjectProjectionPort;
  traceId?: () => string;
  hashCommand?: (canonicalCommand: string) => Promise<string>;
}

const SERVER_FIELDS = new Set([
  "organizationId",
  "actorUserId",
  "idempotencyKey",
  "traceId",
  "verticalKey",
  "commandHash",
]);
const ORIGINS = new Set<ProjectOrigin>([
  "MANUAL",
  "OPPORTUNITY_CONVERSION",
  "CRM_IMPORT",
]);
const MAP_TYPES = new Set(["SATELLITE", "FLOOR_PLAN", "INTERIOR"] as const);
const CONTACT_ROLES = new Set(["PRIMARY", "ADDITIONAL"] as const);

export async function handleCreateProject(
  request: Request,
  dependencies: ProjectHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return json("IDEMPOTENCY_KEY_REQUIRED", 400, traceId, headers);
  }
  if (idempotencyKey.length > 200) {
    return json("IDEMPOTENCY_KEY_INVALID", 400, traceId, headers);
  }

  try {
    const actorUserId = await dependencies.verifiedActorUserId();
    if (!actorUserId) {
      return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
    }
    const membership = await dependencies.findActiveMembership(actorUserId);
    if (!membership || membership.actorUserId !== actorUserId) {
      return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
    }

    const body = await readJsonObject(request);
    const input = body && parseProjectInput(body);
    if (!input) {
      return json("PROJECT_BODY_INVALID", 400, traceId, headers);
    }

    const command: CreateProjectCommand = {
      ...input,
      organizationId: membership.organizationId,
      actorUserId,
      idempotencyKey,
      traceId,
      verticalKey: "SIGNAGE",
    };
    const result = await createProject(command, dependencies.projectCreationPort);
    return createResultResponse(result, traceId, headers);
  } catch {
    return json("PROJECT_CREATE_UNEXPECTED", 500, traceId, headers);
  }
}

export async function handleProjectList(
  request: Request,
  dependencies: ProjectHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    const projectionPort = requireProjectionPort(dependencies);
    const search = new URL(request.url).searchParams;
    const limit = readLimit(search.get("limit"));
    const cursor = readCursor(search);
    const page = normalizeProjectPage(
      context.organizationId,
      await projectionPort.listProjects(context.actorUserId, limit, cursor),
    );
    return Response.json({ ...page, traceId }, { status: 200, headers });
  } catch (error) {
    if (error instanceof ProjectRequestInvalidError) {
      return json(error.code, 400, traceId, headers);
    }
    return json("PROJECT_LIST_UNEXPECTED", 500, traceId, headers);
  }
}

export async function handleProjectDetail(
  _request: Request,
  projectId: string,
  dependencies: ProjectHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    const workspace = normalizeProjectWorkspace(
      context.organizationId,
      await requireProjectionPort(dependencies).loadProject(
        context.actorUserId,
        projectId,
      ),
    );
    return Response.json({ workspace, traceId }, { status: 200, headers });
  } catch (error) {
    if (error instanceof ProjectProjectionInvalidError) {
      return json("PROJECT_NOT_FOUND", 404, traceId, headers);
    }
    return json("PROJECT_DETAIL_UNEXPECTED", 500, traceId, headers);
  }
}

export async function handleProjectOpportunityLink(
  request: Request,
  projectId: string,
  action: "link" | "unlink",
  dependencies: ProjectHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return json("IDEMPOTENCY_KEY_REQUIRED", 400, traceId, headers);
  }
  if (idempotencyKey.length > 200) {
    return json("IDEMPOTENCY_KEY_INVALID", 400, traceId, headers);
  }
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    const body = await readJsonObject(request);
    const opportunityId = body && text(body.opportunityId);
    const expectedVersion = body && positiveInteger(body.expectedVersion);
    if (!opportunityId || expectedVersion === null) {
      return json("PROJECT_LINK_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      action,
      organizationId: context.organizationId,
      projectId,
      opportunityId,
      expectedVersion,
    });
    const commandHash = await (dependencies.hashCommand ?? sha256)(canonical);
    const port = requireProjectionPort(dependencies);
    const command = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      opportunityId,
      expectedVersion,
      idempotencyKey,
      commandHash,
      traceId,
    };
    const linkPort = {
      linkAtomically: port.linkOpportunity,
      unlinkAtomically: port.unlinkOpportunity,
    };
    const result =
      action === "link"
        ? await linkOpportunity(command, linkPort)
        : await unlinkOpportunity(command, linkPort);
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch {
    return json("PROJECT_LINK_CONFLICT", 409, traceId, headers);
  }
}

type ProjectUserInput = Omit<
  CreateProjectCommand,
  | "organizationId"
  | "actorUserId"
  | "idempotencyKey"
  | "traceId"
  | "verticalKey"
>;

function parseProjectInput(body: Record<string, unknown>): ProjectUserInput | null {
  if ([...SERVER_FIELDS].some((field) => Object.hasOwn(body, field))) return null;
  if (typeof body.origin !== "string" || !ORIGINS.has(body.origin as ProjectOrigin)) {
    return null;
  }
  const client = record(body.client);
  const project = record(body.project);
  const site = record(body.site);
  if (!client || !project || !site) return null;

  const clientName = text(client.name);
  const projectName = text(project.name);
  const notes =
    project.notes === undefined ? "" : optionalText(project.notes, true);
  const addressLine1 = text(site.addressLine1);
  const city = text(site.city);
  const region = text(site.region);
  const postalCode = text(site.postalCode);
  if (
    !clientName ||
    !projectName ||
    notes === null ||
    !addressLine1 ||
    !city ||
    !region ||
    !postalCode ||
    site.countryCode !== "US"
  ) {
    return null;
  }
  const latitude = nullableCoordinate(site.latitude, -90, 90);
  const longitude = nullableCoordinate(site.longitude, -180, 180);
  if (latitude === undefined || longitude === undefined) return null;
  if ((latitude === null) !== (longitude === null)) return null;

  if (!Array.isArray(body.contacts) || !Array.isArray(body.maps)) return null;
  const contacts = body.contacts.map(parseContact);
  const maps = body.maps.map(parseMap);
  if (contacts.some((item) => item === null) || maps.some((item) => item === null)) {
    return null;
  }
  const parsedContacts = contacts.filter(isPresent);
  const parsedMaps = maps.filter(isPresent);
  if (hasDuplicate(parsedMaps.map((map) => map.clientMapId))) return null;

  const signage = validateSignageProjectPayload(body.verticalPayload, parsedMaps);
  if (!signage.ok) return null;

  const originOpportunityId = nullableText(body.originOpportunityId);
  const externalImportRef = nullableText(body.externalImportRef);
  if (originOpportunityId === undefined || externalImportRef === undefined) return null;

  return {
    origin: body.origin as ProjectOrigin,
    originOpportunityId,
    externalImportRef,
    client: { name: clientName },
    project: { name: projectName, notes },
    site: {
      addressLine1,
      city,
      region,
      postalCode,
      countryCode: "US",
      latitude,
      longitude,
    },
    contacts: parsedContacts,
    maps: parsedMaps,
    verticalPayload: signage.payload,
  };
}

function parseContact(value: unknown): CreateProjectCommand["contacts"][number] | null {
  const candidate = record(value);
  if (!candidate || !CONTACT_ROLES.has(candidate.role as "PRIMARY" | "ADDITIONAL")) {
    return null;
  }
  const name = text(candidate.name);
  const email = nullableText(candidate.email);
  const phone = nullableText(candidate.phone);
  if (!name || email === undefined || phone === undefined) return null;
  return {
    name,
    email,
    phone,
    role: candidate.role as "PRIMARY" | "ADDITIONAL",
  };
}

function parseMap(value: unknown): CreateProjectCommand["maps"][number] | null {
  const candidate = record(value);
  if (!candidate || !MAP_TYPES.has(candidate.type as "SATELLITE")) return null;
  const type = candidate.type as "SATELLITE" | "FLOOR_PLAN" | "INTERIOR";
  const clientMapId = text(candidate.clientMapId);
  const label = text(candidate.label);
  const assetHash = nullableText(candidate.assetHash);
  if (!clientMapId || !label || assetHash === undefined) return null;
  if (type !== "SATELLITE" && assetHash === null) return null;
  return {
    clientMapId,
    type,
    label,
    assetHash,
  };
}

function createResultResponse(
  result: CreateProjectResult,
  traceId: string,
  headers: HeadersInit,
): Response {
  if (result.status === "REJECTED") {
    const status =
      result.reason === "IDEMPOTENCY_CONFLICT" ||
      result.reason === "OPPORTUNITY_NOT_CONFIRMED"
        ? 409
        : 400;
    return json(result.reason, status, traceId, headers);
  }
  return Response.json(
    {
      projectId: result.projectId,
      replayed: result.status === "REPLAYED",
      traceId,
    },
    { status: result.status === "CREATED" ? 201 : 200, headers },
  );
}

async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    return record(await request.json());
  } catch {
    return null;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function optionalText(value: unknown, allowBlank: boolean): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || (allowBlank ? "" : null);
}

function nullableText(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function nullableCoordinate(
  value: unknown,
  minimum: number,
  maximum: number,
): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
    ? value
    : undefined;
}

function hasDuplicate(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

function isPresent<T>(value: T | null): value is T {
  return value !== null;
}

async function authenticatedContext(
  dependencies: ProjectHttpDependencies,
  traceId: string,
  headers: HeadersInit,
): Promise<ActiveProjectMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) {
    return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  }
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  }
  return membership;
}

function requireProjectionPort(
  dependencies: ProjectHttpDependencies,
): ProjectProjectionPort {
  if (!dependencies.projectProjectionPort) {
    throw new Error("PROJECT_PROJECTION_PORT_REQUIRED");
  }
  return dependencies.projectProjectionPort;
}

class ProjectRequestInvalidError extends Error {
  readonly code = "PROJECT_CURSOR_INVALID";
}

function readLimit(value: string | null): number {
  if (value === null) return 50;
  if (!/^\d+$/.test(value)) throw new ProjectRequestInvalidError();
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) {
    throw new ProjectRequestInvalidError();
  }
  return parsed;
}

function readCursor(
  search: URLSearchParams,
): Readonly<{ updatedAt: string; id: string }> | null {
  const updatedAt = search.get("afterUpdatedAt");
  const id = search.get("afterId");
  if (updatedAt === null && id === null) return null;
  if (
    updatedAt === null ||
    id === null ||
    Number.isNaN(Date.parse(updatedAt)) ||
    !/^[1-9]\d*$/.test(id)
  ) {
    throw new ProjectRequestInvalidError();
  }
  return { updatedAt: new Date(updatedAt).toISOString(), id };
}

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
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

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
