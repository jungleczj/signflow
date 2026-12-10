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
import type {
  AddProjectSignCommand,
  DeleteProjectSignCommand,
  ProjectWorkflowAction,
  ProjectWorkflowCommand,
  ProjectSignShape,
  UpsertProjectSignPlacementCommand,
  UpdateProjectSignCommand,
  UpdateProjectDetailsCommand,
} from "./supabase-project-port";
import { ProjectDatabaseError } from "./supabase-project-port";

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
  /**
   * Optional post-create hook for quota accounting. Must never throw into the
   * core create flow: billing telemetry is best-effort in shadow mode. Called
   * only on a genuine CREATED result (not a replay).
   */
  onProjectCreated?: (input: {
    organizationId: string;
    projectId: string;
    idempotencyKey: string;
  }) => Promise<void>;
  /**
   * Optional pre-create quota gate. Returning false blocks the Project with a
   * quota response. Absent hook = legacy behaviour (never blocks). Kept out of
   * workflow-core so deterministic creation stays billing-agnostic.
   */
  checkQuota?: (input: {
    organizationId: string;
    actorUserId: string;
    idempotencyKey: string;
  }) => Promise<boolean>;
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
const SIGN_SHAPES = new Set<ProjectSignShape>([
  "MONUMENT",
  "WALL",
  "PYLON",
  "DIAMOND",
]);
const SIGN_SERVER_FIELDS = new Set([
  "organizationId",
  "actorUserId",
  "idempotencyKey",
  "traceId",
  "commandHash",
]);
const DETAILS_SERVER_FIELDS = new Set([
  "organizationId",
  "actorUserId",
  "idempotencyKey",
  "traceId",
  "commandHash",
]);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

    if (typeof dependencies.checkQuota === "function") {
      let allowed = true;
      try {
        allowed = await dependencies.checkQuota({
          organizationId: membership.organizationId,
          actorUserId,
          idempotencyKey,
        });
      } catch {
        // A billing outage must not block core Project creation.
        console.warn("billing.project_quota_check_failed", { traceId });
      }
      if (!allowed) return json("PROJECT_QUOTA_EXCEEDED", 403, traceId, headers);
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
    if (
      result.status === "CREATED" &&
      typeof dependencies.onProjectCreated === "function"
    ) {
      try {
        await dependencies.onProjectCreated({
          organizationId: membership.organizationId,
          projectId: result.projectId,
          idempotencyKey,
        });
      } catch {
        // Billing telemetry must never fail a committed Project creation.
        console.warn("billing.project_usage_record_failed", { traceId });
      }
    }
    return createResultResponse(result, traceId, headers);
  } catch (error) {
    if (error instanceof ProjectDatabaseError) {
      const databaseCode = error.databaseCode;
      const code = databaseCode?.startsWith("23")
        ? "PROJECT_DATABASE_CONSTRAINT"
        : databaseCode?.startsWith("22")
          ? "PROJECT_DATABASE_INPUT_INVALID"
          : "PROJECT_DATABASE_OPERATION_FAILED";
      return Response.json(
        {
          code,
          resource: error.resource,
          databaseCode,
          traceId,
        },
        {
          status: databaseCode?.startsWith("23") || databaseCode?.startsWith("22") ? 422 : 502,
          headers,
        },
      );
    }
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

export async function handleUpdateProjectDetails(
  request: Request,
  projectId: string,
  dependencies: ProjectHttpDependencies,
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
    const body = await readJsonObject(request);
    const input = body && parseProjectDetailsInput(body);
    if (!input || !/^[1-9]\d*$/.test(projectId)) {
      return json("PROJECT_DETAILS_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      projectId,
      ...input,
    });
    const command: UpdateProjectDetailsCommand = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      ...input,
      idempotencyKey,
      commandHash: await (dependencies.hashCommand ?? sha256)(canonical),
      traceId,
    };
    const updateDetails = requireProjectionPort(dependencies).updateDetails;
    if (!updateDetails) throw new Error("PROJECT_DETAILS_PORT_REQUIRED");
    const result = await updateDetails(command);
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch (error) {
    if (error instanceof ProjectDatabaseError) {
      if (error.databaseMessage === "PROJECT_VERSION_CONFLICT" || error.databaseCode === "40001") {
        return json("PROJECT_VERSION_CONFLICT", 409, traceId, headers);
      }
      if (error.databaseMessage === "IDEMPOTENCY_CONFLICT" || error.databaseCode === "23505") {
        return json("PROJECT_DETAILS_CONFLICT", 409, traceId, headers);
      }
      if (error.databaseCode === "42501") {
        return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
      }
      if (error.databaseCode === "P0002") {
        return json("PROJECT_NOT_FOUND", 404, traceId, headers);
      }
      if (error.databaseCode?.startsWith("22") || error.databaseCode?.startsWith("23")) {
        return json("PROJECT_DETAILS_BODY_INVALID", 400, traceId, headers);
      }
      return json("PROJECT_DETAILS_DATABASE_FAILED", 502, traceId, headers);
    }
    return json("PROJECT_DETAILS_UNEXPECTED", 500, traceId, headers);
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

export async function handleProjectWorkflowAction(
  request: Request,
  projectId: string,
  dependencies: ProjectHttpDependencies,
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
    const body = await readJsonObject(request);
    const action = body && workflowAction(body.action);
    const expectedVersion = body && positiveInteger(body.expectedVersion);
    const payload = body && record(body.payload);
    const normalizedPayload =
      action && payload ? workflowPayload(action, payload) : null;
    if (!action || expectedVersion === null || !normalizedPayload) {
      return json("PROJECT_WORKFLOW_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      action,
      organizationId: context.organizationId,
      projectId,
      expectedVersion,
      payload: normalizedPayload,
    });
    const command: ProjectWorkflowCommand = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      expectedVersion,
      action,
      payload: normalizedPayload,
      idempotencyKey,
      commandHash: await (dependencies.hashCommand ?? sha256)(canonical),
      traceId,
    };
    const port = requireProjectionPort(dependencies).advanceWorkflow;
    if (!port) throw new Error("PROJECT_WORKFLOW_PORT_REQUIRED");
    const result = await port(command);
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch {
    return json("PROJECT_WORKFLOW_CONFLICT", 409, traceId, headers);
  }
}

export async function handleAddProjectSign(
  request: Request,
  projectId: string,
  dependencies: ProjectHttpDependencies,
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
    const body = await readJsonObject(request);
    const input = body && parseProjectSignInput(body);
    if (!input || !/^[1-9]\d*$/.test(projectId)) {
      return json("PROJECT_SIGN_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      projectId,
      ...input,
    });
    const command: AddProjectSignCommand = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      ...input,
      idempotencyKey,
      commandHash: await (dependencies.hashCommand ?? sha256)(canonical),
      traceId,
    };
    const addSign = requireProjectionPort(dependencies).addSign;
    if (!addSign) throw new Error("PROJECT_SIGN_PORT_REQUIRED");
    const result = await addSign(command);
    return Response.json(
      { result, traceId },
      { status: result.replayed ? 200 : 201, headers },
    );
  } catch (error) {
    if (error instanceof ProjectDatabaseError) {
      if (error.databaseCode === "40001" || error.databaseCode === "23505") {
        return json("PROJECT_SIGN_CONFLICT", 409, traceId, headers);
      }
      if (error.databaseCode === "42501") {
        return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
      }
      if (error.databaseCode === "P0002") {
        return json("PROJECT_NOT_FOUND", 404, traceId, headers);
      }
      if (error.databaseCode?.startsWith("22") || error.databaseCode?.startsWith("23")) {
        return json("PROJECT_SIGN_BODY_INVALID", 422, traceId, headers);
      }
    }
    return json("PROJECT_SIGN_UNEXPECTED", 500, traceId, headers);
  }
}

export async function handleUpsertProjectSignPlacement(
  request: Request,
  projectId: string,
  signId: string,
  dependencies: ProjectHttpDependencies,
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
    const body = await readJsonObject(request);
    const input = body && parseProjectSignPlacementUpdate(body);
    if (
      !input ||
      !/^[1-9]\d*$/.test(projectId) ||
      !/^[1-9]\d*$/.test(signId)
    ) {
      return json("PROJECT_SIGN_PLACEMENT_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      projectId,
      signId,
      ...input,
    });
    const command: UpsertProjectSignPlacementCommand = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      signId,
      ...input,
      idempotencyKey,
      commandHash: await (dependencies.hashCommand ?? sha256)(canonical),
      traceId,
    };
    const upsertPlacement = requireProjectionPort(dependencies).upsertSignPlacement;
    if (!upsertPlacement) throw new Error("PROJECT_SIGN_PLACEMENT_PORT_REQUIRED");
    const result = await upsertPlacement(command);
    let confirmedPlacement: {
      signId: string;
      mapId: string;
      pinId: string;
      x: number;
      y: number;
    } | null = null;
    try {
      const projection = normalizeProjectWorkspace(
        context.organizationId,
        await requireProjectionPort(dependencies).loadProject(context.actorUserId, projectId),
      );
      const sign = projection.signs.find((candidate) => String(candidate.id) === signId);
      const pin = sign?.placements.find((candidate) => String(candidate.map_id) === input.mapId);
      if (pin &&
          Math.abs(Number(pin.x) - input.x) <= 0.000001 &&
          Math.abs(Number(pin.y) - input.y) <= 0.000001 &&
          /^[1-9]\d*$/.test(String(pin.id))) {
        confirmedPlacement = {
          signId,
          mapId: input.mapId,
          pinId: String(pin.id),
          x: Number(pin.x),
          y: Number(pin.y),
        };
      }
    } catch {
      return json("PROJECT_SIGN_PLACEMENT_READBACK_FAILED", 502, traceId, headers);
    }
    if (!confirmedPlacement || result.projectId !== projectId ||
        result.signId !== signId || result.mapId !== input.mapId) {
      return json("PROJECT_SIGN_PLACEMENT_NOT_CONFIRMED", 502, traceId, headers);
    }
    return Response.json({ result, confirmedPlacement, traceId }, { status: 200, headers });
  } catch (error) {
    if (error instanceof ProjectDatabaseError) {
      if (["42702", "42P10", "PGRST202"].includes(error.databaseCode ?? "")) {
        return Response.json(
          {
            code: "PROJECT_SIGN_PLACEMENT_SCHEMA_OUTDATED",
            databaseCode: error.databaseCode,
            resource: error.resource,
            traceId,
          },
          { status: 503, headers },
        );
      }
      if (error.databaseCode === "40001" || error.databaseCode === "23505") {
        return json("PROJECT_SIGN_PLACEMENT_CONFLICT", 409, traceId, headers);
      }
      if (error.databaseCode === "42501") {
        return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
      }
      if (error.databaseCode === "P0002") {
        return json("PROJECT_SIGN_OR_MAP_NOT_FOUND", 404, traceId, headers);
      }
      if (error.databaseCode?.startsWith("22") || error.databaseCode?.startsWith("23")) {
        return json("PROJECT_SIGN_PLACEMENT_BODY_INVALID", 422, traceId, headers);
      }
    }
    return json("PROJECT_SIGN_PLACEMENT_UNEXPECTED", 500, traceId, headers);
  }
}

export async function handleUpdateProjectSign(
  request: Request,
  projectId: string,
  signId: string,
  dependencies: ProjectHttpDependencies,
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
    const body = await readJsonObject(request);
    const input = body && parseProjectSignDetailsUpdate(body);
    if (!input || !numericId(projectId) || !numericId(signId)) {
      return json("PROJECT_SIGN_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      projectId,
      signId,
      ...input,
    });
    const command: UpdateProjectSignCommand = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      signId,
      ...input,
      idempotencyKey,
      commandHash: await (dependencies.hashCommand ?? sha256)(canonical),
      traceId,
    };
    const updateSign = requireProjectionPort(dependencies).updateSign;
    if (!updateSign) throw new Error("PROJECT_SIGN_UPDATE_PORT_REQUIRED");
    const result = await updateSign(command);
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch (error) {
    return projectSignMutationError(error, "UPDATE", traceId, headers);
  }
}

export async function handleDeleteProjectSign(
  request: Request,
  projectId: string,
  signId: string,
  dependencies: ProjectHttpDependencies,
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
    const body = await readJsonObject(request);
    const expectedVersion = body && hasOnlyKeys(body, ["expectedVersion"])
      ? positiveInteger(body.expectedVersion)
      : null;
    if (expectedVersion === null || !numericId(projectId) || !numericId(signId)) {
      return json("PROJECT_SIGN_DELETE_BODY_INVALID", 400, traceId, headers);
    }
    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      projectId,
      signId,
      expectedVersion,
    });
    const command: DeleteProjectSignCommand = {
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      signId,
      expectedVersion,
      idempotencyKey,
      commandHash: await (dependencies.hashCommand ?? sha256)(canonical),
      traceId,
    };
    const deleteSign = requireProjectionPort(dependencies).deleteSign;
    if (!deleteSign) throw new Error("PROJECT_SIGN_DELETE_PORT_REQUIRED");
    const result = await deleteSign(command);
    return Response.json({ result, traceId }, { status: 200, headers });
  } catch (error) {
    return projectSignMutationError(error, "DELETE", traceId, headers);
  }
}

type ProjectSignInput = Readonly<{
  expectedVersion: number;
  name: string;
  color: string;
  pinShape: ProjectSignShape;
  border: boolean;
  pinLabel: string;
  placement?: Readonly<{
    mapId: string;
    x: number;
    y: number;
  }>;
}>;

type ProjectDetailsInput = Omit<
  UpdateProjectDetailsCommand,
  | "organizationId"
  | "actorUserId"
  | "projectId"
  | "idempotencyKey"
  | "commandHash"
  | "traceId"
>;

function parseProjectDetailsInput(body: Record<string, unknown>): ProjectDetailsInput | null {
  if ([...DETAILS_SERVER_FIELDS].some((field) => Object.hasOwn(body, field))) return null;
  if (!hasOnlyKeys(body, [
    "expectedVersion",
    "clientName",
    "site",
    "contacts",
    "surveyorUserIds",
    "notes",
  ])) return null;
  const expectedVersion = positiveInteger(body.expectedVersion);
  const clientName = text(body.clientName);
  const site = record(body.site);
  if (
    expectedVersion === null ||
    !clientName ||
    clientName.length > 240 ||
    !site ||
    !hasOnlyKeys(site, [
      "addressLine1", "city", "region", "postalCode", "countryCode",
      "latitude", "longitude",
    ])
  ) return null;
  const addressLine1 = text(site.addressLine1);
  const city = text(site.city);
  const region = text(site.region);
  const postalCode = text(site.postalCode);
  const latitude = nullableCoordinate(site.latitude, -90, 90);
  const longitude = nullableCoordinate(site.longitude, -180, 180);
  if (
    !addressLine1 ||
    !city ||
    !region ||
    !/^[A-Z]{2}$/.test(region) ||
    !postalCode ||
    !/^\d{5}(?:-\d{4})?$/.test(postalCode) ||
    site.countryCode !== "US" ||
    latitude === undefined ||
    longitude === undefined ||
    (latitude === null) !== (longitude === null)
  ) return null;

  if (!Array.isArray(body.contacts) || !Array.isArray(body.surveyorUserIds)) return null;
  const contacts = body.contacts.map(parseProjectDetailsContact);
  if (contacts.some((contact) => contact === null)) return null;
  const parsedContacts = contacts.filter(isPresent);
  if (parsedContacts.filter((contact) => contact.role === "PRIMARY").length > 1) return null;
  const persistedIds = parsedContacts.flatMap((contact) => contact.id ? [contact.id] : []);
  if (hasDuplicate(persistedIds)) return null;

  const surveyorUserIds = body.surveyorUserIds.map((value) => (
    typeof value === "string" && /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value)
      ? value
      : null
  ));
  if (surveyorUserIds.some((id) => id === null)) return null;
  const parsedSurveyorIds = surveyorUserIds.filter(isPresent);
  if (hasDuplicate(parsedSurveyorIds)) return null;
  if (typeof body.notes !== "string") return null;

  return {
    expectedVersion,
    clientName,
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
    surveyorUserIds: parsedSurveyorIds,
    notes: body.notes.trim(),
  };
}

function parseProjectDetailsContact(
  value: unknown,
): UpdateProjectDetailsCommand["contacts"][number] | null {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, ["id", "name", "email", "phone", "role"])) return null;
  const id = candidate.id === null ? null : (
    typeof candidate.id === "string" && /^[1-9]\d*$/.test(candidate.id)
      ? candidate.id
      : undefined
  );
  const name = text(candidate.name);
  const email = nullableText(candidate.email);
  const phone = nullableText(candidate.phone);
  if (
    id === undefined ||
    !name ||
    email === undefined ||
    (email !== null && !EMAIL.test(email)) ||
    phone === undefined ||
    !CONTACT_ROLES.has(candidate.role as "PRIMARY" | "ADDITIONAL")
  ) return null;
  return {
    id,
    name,
    email: email?.toLowerCase() ?? null,
    phone,
    role: candidate.role as "PRIMARY" | "ADDITIONAL",
  };
}

function parseProjectSignInput(body: Record<string, unknown>): ProjectSignInput | null {
  if ([...SIGN_SERVER_FIELDS].some((field) => Object.hasOwn(body, field))) return null;
  if (!hasOnlyKeys(body, [
    "expectedVersion",
    "name",
    "color",
    "pinShape",
    "border",
    "pinLabel",
    "placement",
  ])) return null;
  const expectedVersion = positiveInteger(body.expectedVersion);
  const name = text(body.name);
  const color = text(body.color);
  const pinLabel = text(body.pinLabel);
  if (
    expectedVersion === null ||
    !name ||
    name.length > 160 ||
    !color ||
    !/^#[0-9A-F]{6}$/.test(color) ||
    !SIGN_SHAPES.has(body.pinShape as ProjectSignShape) ||
    typeof body.border !== "boolean" ||
    !pinLabel ||
    pinLabel.length > 3
  ) return null;
  const placement = body.placement === undefined
    ? undefined
    : parseProjectSignPlacement(body.placement);
  if (body.placement !== undefined && !placement) return null;
  return {
    expectedVersion,
    name,
    color,
    pinShape: body.pinShape as ProjectSignShape,
    border: body.border,
    pinLabel,
    ...(placement ? { placement } : {}),
  };
}

function parseProjectSignPlacement(
  value: unknown,
): Readonly<{ mapId: string; x: number; y: number }> | null {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, ["mapId", "x", "y"])) return null;
  const mapId = typeof candidate.mapId === "string" && /^[1-9]\d*$/.test(candidate.mapId)
    ? candidate.mapId
    : null;
  const x = typeof candidate.x === "number" && Number.isFinite(candidate.x)
    ? candidate.x
    : null;
  const y = typeof candidate.y === "number" && Number.isFinite(candidate.y)
    ? candidate.y
    : null;
  if (!mapId || x === null || y === null || x < 0 || x > 1 || y < 0 || y > 1) {
    return null;
  }
  return { mapId, x, y };
}

function parseProjectSignPlacementUpdate(
  body: Record<string, unknown>,
): Readonly<{ expectedVersion: number; mapId: string; x: number; y: number }> | null {
  if ([...SIGN_SERVER_FIELDS].some((field) => Object.hasOwn(body, field))) return null;
  if (!hasOnlyKeys(body, ["expectedVersion", "mapId", "x", "y"])) return null;
  const expectedVersion = positiveInteger(body.expectedVersion);
  const placement = parseProjectSignPlacement({
    mapId: body.mapId,
    x: body.x,
    y: body.y,
  });
  return expectedVersion && placement
    ? { expectedVersion, ...placement }
    : null;
}

function parseProjectSignDetailsUpdate(
  body: Record<string, unknown>,
): Omit<
  UpdateProjectSignCommand,
  | "organizationId"
  | "actorUserId"
  | "projectId"
  | "signId"
  | "idempotencyKey"
  | "commandHash"
  | "traceId"
> | null {
  if ([...SIGN_SERVER_FIELDS].some((field) => Object.hasOwn(body, field))) return null;
  if (!hasOnlyKeys(body, [
    "expectedVersion",
    "name",
    "color",
    "pinShape",
    "border",
    "pinLabel",
  ])) return null;
  const parsed = parseProjectSignInput({ ...body });
  if (!parsed || parsed.placement) return null;
  return parsed;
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

function numericId(value: string): boolean {
  return /^[1-9]\d*$/.test(value);
}

function projectSignMutationError(
  error: unknown,
  action: "UPDATE" | "DELETE",
  traceId: string,
  headers: HeadersInit,
): Response {
  if (error instanceof ProjectDatabaseError) {
    if (action === "DELETE" && error.databaseMessage === "PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN") {
      return json("PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN", 409, traceId, headers);
    }
    if (error.databaseCode === "40001" || error.databaseCode === "23505") {
      return json(`PROJECT_SIGN_${action}_CONFLICT`, 409, traceId, headers);
    }
    if (error.databaseCode === "42501") {
      return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
    }
    if (error.databaseCode === "P0002") {
      return json("PROJECT_SIGN_NOT_FOUND", 404, traceId, headers);
    }
    if (error.databaseCode === "23503" && action === "DELETE") {
      return json("PROJECT_SIGN_IN_USE", 409, traceId, headers);
    }
    if (error.databaseCode?.startsWith("22") || error.databaseCode?.startsWith("23")) {
      return json(`PROJECT_SIGN_${action}_BODY_INVALID`, 422, traceId, headers);
    }
  }
  return json(`PROJECT_SIGN_${action}_UNEXPECTED`, 500, traceId, headers);
}

function workflowAction(value: unknown): ProjectWorkflowAction | null {
  return value === "SAVE_SURVEY" ||
    value === "SELECT_CONCEPT" ||
    value === "PUBLISH_PROPOSAL" ||
    value === "EXECUTE_AGREEMENT" ||
    value === "RELEASE_HANDOFF"
    ? value
    : null;
}

function workflowPayload(
  action: ProjectWorkflowAction,
  payload: Record<string, unknown>,
): Readonly<Record<string, unknown>> | null {
  if (action === "SAVE_SURVEY") {
    if (!hasOnlyKeys(payload, ["measurementReference", "conditions"])) return null;
    const measurementReference = text(payload.measurementReference);
    const conditions = text(payload.conditions);
    return measurementReference && conditions
      ? { measurementReference, conditions }
      : null;
  }
  if (action === "SELECT_CONCEPT") {
    if (!hasOnlyKeys(payload, ["conceptName"])) return null;
    const conceptName = text(payload.conceptName);
    return conceptName ? { conceptName } : null;
  }
  if (action === "PUBLISH_PROPOSAL") {
    if (!hasOnlyKeys(payload, ["priceCents", "published"])) return null;
    const priceCents = positiveInteger(payload.priceCents);
    return priceCents && payload.published === true
      ? { priceCents, published: true }
      : null;
  }
  if (action === "EXECUTE_AGREEMENT") {
    if (!hasOnlyKeys(payload, ["ceremonyId", "contentHash"])) return null;
    const ceremonyId = text(payload.ceremonyId);
    const contentHash = text(payload.contentHash);
    return ceremonyId && contentHash ? { ceremonyId, contentHash } : null;
  }
  return Object.keys(payload).length === 0 ? {} : null;
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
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
