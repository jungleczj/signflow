import type {
  CreateProjectCommand,
  CreateProjectResult,
  ProjectCreationPort,
  ProjectOpportunityLinkCommand,
  ProjectOpportunityLinkResult,
} from "@signflow/workflow-core";

type ApiError = Readonly<{ message: string; code?: string }>;
type ApiResult = Readonly<{ data: unknown; error: ApiError | null }>;

export type SupabaseProjectClientLike = Readonly<{
  rpc(
    name: string,
    args: Readonly<Record<string, unknown>>,
  ): PromiseLike<ApiResult>;
}>;

export class ProjectDatabaseError extends Error {
  readonly code = "PROJECT_DATABASE_ERROR";

  constructor(
    readonly resource: string,
    readonly databaseCode: string | null = null,
    readonly databaseMessage: string | null = null,
  ) {
    super(`Project database operation failed: ${resource}.`);
    this.name = "ProjectDatabaseError";
  }
}

export type ProjectProjectionPort = Readonly<{
  listProjects: (
    actorUserId: string,
    limit: number,
    cursor: Readonly<{ updatedAt: string; id: string }> | null,
  ) => Promise<unknown>;
  loadProject: (actorUserId: string, projectId: string) => Promise<unknown>;
  linkOpportunity: (
    input: ProjectOpportunityLinkCommand,
  ) => Promise<ProjectOpportunityLinkResult>;
  unlinkOpportunity: (
    input: ProjectOpportunityLinkCommand,
  ) => Promise<ProjectOpportunityLinkResult>;
  advanceWorkflow?: (
    input: ProjectWorkflowCommand,
  ) => Promise<ProjectWorkflowResult>;
  addSign?: (input: AddProjectSignCommand) => Promise<AddProjectSignResult>;
  upsertSignPlacement?: (
    input: UpsertProjectSignPlacementCommand,
  ) => Promise<UpsertProjectSignPlacementResult>;
  updateSign?: (
    input: UpdateProjectSignCommand,
  ) => Promise<UpdateProjectSignResult>;
  deleteSign?: (
    input: DeleteProjectSignCommand,
  ) => Promise<DeleteProjectSignResult>;
  updateDetails?: (
    input: UpdateProjectDetailsCommand,
  ) => Promise<UpdateProjectDetailsResult>;
}>;

export type UpdateProjectDetailsCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
  expectedVersion: number;
  clientName: string;
  site: Readonly<{
    addressLine1: string;
    city: string;
    region: string;
    postalCode: string;
    countryCode: "US";
    latitude: number | null;
    longitude: number | null;
  }>;
  contacts: readonly Readonly<{
    id: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    role: "PRIMARY" | "ADDITIONAL";
  }>[];
  surveyorRosterIds: readonly string[];
  notes: string;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type UpdateProjectDetailsResult = Readonly<{
  projectId: string;
  resultingVersion: number;
  replayed: boolean;
}>;

export type ProjectSignShape = "MONUMENT" | "WALL" | "PYLON" | "DIAMOND";

export type AddProjectSignCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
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
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type AddProjectSignResult = Readonly<{
  projectId: string;
  signId: string;
  resultingVersion: number;
  replayed: boolean;
}>;

export type UpsertProjectSignPlacementCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
  signId: string;
  mapId: string;
  expectedVersion: number;
  x: number;
  y: number;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type UpsertProjectSignPlacementResult = Readonly<{
  projectId: string;
  signId: string;
  mapId: string;
  resultingVersion: number;
  replayed: boolean;
}>;

export type UpdateProjectSignCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
  signId: string;
  expectedVersion: number;
  name: string;
  color: string;
  pinShape: ProjectSignShape;
  border: boolean;
  pinLabel: string;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type UpdateProjectSignResult = Readonly<{
  projectId: string;
  signId: string;
  resultingVersion: number;
  replayed: boolean;
}>;

export type DeleteProjectSignCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
  signId: string;
  expectedVersion: number;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type DeleteProjectSignResult = UpdateProjectSignResult;

export type ProjectWorkflowAction =
  | "SAVE_SURVEY"
  | "SELECT_CONCEPT"
  | "PUBLISH_PROPOSAL"
  | "EXECUTE_AGREEMENT"
  | "RELEASE_HANDOFF";

export type ProjectWorkflowCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
  expectedVersion: number;
  action: ProjectWorkflowAction;
  payload: Readonly<Record<string, unknown>>;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type ProjectWorkflowResult = Readonly<{
  projectId: string;
  resultingVersion: number;
  milestone: string;
  eventId: string;
  replayed: boolean;
}>;

export function createSupabaseProjectPort(
  client: SupabaseProjectClientLike,
  options: Readonly<{
    hashCommand?: (canonicalCommand: string) => Promise<string>;
  }> = {},
): ProjectCreationPort & ProjectProjectionPort {
  return {
    async createAtomically(command) {
      const commandHash = await (options.hashCommand ?? sha256)(
        JSON.stringify(idempotentProjectCommand(command)),
      );
      const result = await client.rpc("create_project", {
        p_command: { ...command, commandHash },
      });
      const rejection = knownCreateRejection(result.error);
      if (rejection) return rejection;
      const row = firstRow(result, "create_project");
      const projectId = id(row.project_id);
      if (!projectId || typeof row.replayed !== "boolean") {
        throw new ProjectDatabaseError("create_project");
      }
      return {
        status: row.replayed ? "REPLAYED" : "CREATED",
        projectId,
      } satisfies CreateProjectResult;
    },

    async listProjects(actorUserId, limit, cursor) {
      const result = await client.rpc("projects_page", {
        p_actor_user_id: actorUserId,
        p_limit: limit,
        p_after_updated_at: cursor?.updatedAt ?? null,
        p_after_id: cursor?.id ?? null,
      });
      return firstRow(result, "projects_page");
    },

    async loadProject(actorUserId, projectId) {
      const result = await client.rpc("project_workspace", {
        p_actor_user_id: actorUserId,
        p_project_id: projectId,
      });
      throwOnError(result.error, "project_workspace");
      if (result.data === null || Array.isArray(result.data)) {
        throw new ProjectDatabaseError("project_workspace");
      }
      return result.data;
    },

    linkOpportunity(input) {
      return executeLink(client, "link_project_opportunity", input);
    },

    unlinkOpportunity(input) {
      return executeLink(client, "unlink_project_opportunity", input);
    },

    async advanceWorkflow(input) {
      const row = firstRow(
        await client.rpc("advance_project_workflow", {
          p_project_id: input.projectId,
          p_expected_version: input.expectedVersion,
          p_action: input.action,
          p_payload: input.payload,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
        "advance_project_workflow",
      );
      const projectId = id(row.project_id);
      const resultingVersion = Number(row.resulting_version);
      const milestone = string(row.milestone);
      const eventId = id(row.event_id);
      if (
        !projectId ||
        !Number.isSafeInteger(resultingVersion) ||
        resultingVersion < 1 ||
        !milestone ||
        !eventId ||
        typeof row.replayed !== "boolean"
      ) {
        throw new ProjectDatabaseError("advance_project_workflow");
      }
      return {
        projectId,
        resultingVersion,
        milestone,
        eventId,
        replayed: row.replayed,
      };
    },

    async addSign(input) {
      const functionName = input.placement
        ? input.pinShape === "DIAMOND"
          ? "add_diamond_project_sign"
          : "add_project_sign_with_placement"
        : "add_project_sign";
      const row = firstRow(
        await client.rpc(functionName, {
          p_project_id: input.projectId,
          p_expected_version: input.expectedVersion,
          p_name: input.name,
          p_color: input.color,
          p_border: input.border,
          p_pin_label: input.pinLabel,
          ...(functionName === "add_diamond_project_sign" ? {} : {
            p_pin_shape: input.pinShape,
          }),
          ...(input.placement ? {
            p_map_id: input.placement.mapId,
            p_x: input.placement.x,
            p_y: input.placement.y,
          } : {}),
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
        functionName,
      );
      const projectId = id(row.project_id);
      const signId = id(row.sign_id);
      const resultingVersion = Number(row.resulting_version);
      if (
        !projectId ||
        !signId ||
        !Number.isSafeInteger(resultingVersion) ||
        resultingVersion < 1 ||
        typeof row.replayed !== "boolean"
      ) {
        throw new ProjectDatabaseError(functionName);
      }
      return {
        projectId,
        signId,
        resultingVersion,
        replayed: row.replayed,
      };
    },

    async upsertSignPlacement(input) {
      const row = firstRow(
        await client.rpc("upsert_project_sign_placement", {
          p_project_id: input.projectId,
          p_sign_id: input.signId,
          p_map_id: input.mapId,
          p_expected_version: input.expectedVersion,
          p_x: input.x,
          p_y: input.y,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
        "upsert_project_sign_placement",
      );
      const projectId = id(row.project_id);
      const signId = id(row.sign_id);
      const mapId = id(row.map_id);
      const resultingVersion = Number(row.resulting_version);
      if (
        !projectId ||
        !signId ||
        !mapId ||
        !Number.isSafeInteger(resultingVersion) ||
        resultingVersion < 1 ||
        typeof row.replayed !== "boolean"
      ) {
        throw new ProjectDatabaseError("upsert_project_sign_placement");
      }
      return {
        projectId,
        signId,
        mapId,
        resultingVersion,
        replayed: row.replayed,
      };
    },

    async updateSign(input) {
      return signMutationResult(
        await client.rpc("update_project_sign", {
          p_project_id: input.projectId,
          p_sign_id: input.signId,
          p_expected_version: input.expectedVersion,
          p_name: input.name,
          p_color: input.color,
          p_pin_shape: input.pinShape,
          p_border: input.border,
          p_pin_label: input.pinLabel,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
        "update_project_sign",
      );
    },

    async deleteSign(input) {
      return signMutationResult(
        await client.rpc("delete_project_sign", {
          p_project_id: input.projectId,
          p_sign_id: input.signId,
          p_expected_version: input.expectedVersion,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
        "delete_project_sign",
      );
    },

    async updateDetails(input) {
      const payload = {
        clientName: input.clientName,
        site: input.site,
        contacts: input.contacts,
        surveyorRosterIds: input.surveyorRosterIds,
        notes: input.notes,
      };
      const row = firstRow(
        await client.rpc("update_project_details", {
          p_project_id: input.projectId,
          p_expected_version: input.expectedVersion,
          p_payload: payload,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
        "update_project_details",
      );
      const projectId = id(row.project_id);
      const resultingVersion = Number(row.resulting_version);
      if (
        !projectId ||
        !Number.isSafeInteger(resultingVersion) ||
        resultingVersion < 1 ||
        typeof row.replayed !== "boolean"
      ) {
        throw new ProjectDatabaseError("update_project_details");
      }
      return { projectId, resultingVersion, replayed: row.replayed };
    },
  };
}

function signMutationResult(
  result: ApiResult,
  resource: "update_project_sign" | "delete_project_sign",
): UpdateProjectSignResult {
  const row = firstRow(result, resource);
  const projectId = id(row.project_id);
  const signId = id(row.sign_id);
  const resultingVersion = Number(row.resulting_version);
  if (
    !projectId ||
    !signId ||
    !Number.isSafeInteger(resultingVersion) ||
    resultingVersion < 1 ||
    typeof row.replayed !== "boolean"
  ) {
    throw new ProjectDatabaseError(resource);
  }
  return {
    projectId,
    signId,
    resultingVersion,
    replayed: row.replayed,
  };
}

function idempotentProjectCommand(
  command: CreateProjectCommand,
): Omit<CreateProjectCommand, "traceId"> {
  const { traceId: _requestTrace, ...businessCommand } = command;
  return businessCommand;
}

async function executeLink(
  client: SupabaseProjectClientLike,
  functionName: "link_project_opportunity" | "unlink_project_opportunity",
  input: ProjectOpportunityLinkCommand,
): Promise<ProjectOpportunityLinkResult> {
  const row = firstRow(
    await client.rpc(functionName, {
      p_project_id: input.projectId,
      p_opportunity_id: input.opportunityId,
      p_expected_version: input.expectedVersion,
      p_idempotency_key: input.idempotencyKey,
      p_command_hash: input.commandHash,
      p_trace_id: input.traceId,
    }),
    functionName,
  );
  const projectId = id(row.project_id);
  const opportunityId = id(row.opportunity_id);
  const resultingVersion = Number(row.resulting_version);
  const actorUserId = id(row.actor_user_id);
  const occurredAt = string(row.occurred_at);
  const before = linkState(row.before_state);
  const after = linkState(row.after_state);
  if (
    !projectId ||
    !opportunityId ||
    !Number.isSafeInteger(resultingVersion) ||
    resultingVersion < 1 ||
    typeof row.replayed !== "boolean" ||
    !actorUserId ||
    !occurredAt ||
    Number.isNaN(Date.parse(occurredAt)) ||
    !before ||
    !after
  ) {
    throw new ProjectDatabaseError(functionName);
  }
  return {
    projectId,
    opportunityId,
    resultingVersion,
    replayed: row.replayed,
    audit: {
      actorUserId,
      occurredAt: new Date(occurredAt).toISOString(),
      before,
      after,
    },
  };
}

function knownCreateRejection(
  error: ApiError | null,
): Extract<CreateProjectResult, { status: "REJECTED" }> | null {
  if (!error) return null;
  for (const reason of [
    "IDEMPOTENCY_CONFLICT",
    "OPPORTUNITY_NOT_CONFIRMED",
  ] as const) {
    if (error.message.includes(reason)) return { status: "REJECTED", reason };
  }
  throw new ProjectDatabaseError("create_project", error.code ?? null);
}

function firstRow(result: ApiResult, resource: string): Record<string, unknown> {
  throwOnError(result.error, resource);
  if (!Array.isArray(result.data) || !isRecord(result.data[0])) {
    throw new ProjectDatabaseError(resource);
  }
  return result.data[0];
}

function throwOnError(error: ApiError | null, resource: string): void {
  if (error) {
    throw new ProjectDatabaseError(
      resource,
      error.code ?? null,
      error.message ?? null,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function id(value: unknown): string | null {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : null;
}

function string(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function linkState(
  value: unknown,
): Readonly<{ opportunityId: string; linked: boolean }> | null {
  if (!isRecord(value)) return null;
  const opportunityId = id(value.opportunityId);
  if (!opportunityId || typeof value.linked !== "boolean") return null;
  return { opportunityId, linked: value.linked };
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
