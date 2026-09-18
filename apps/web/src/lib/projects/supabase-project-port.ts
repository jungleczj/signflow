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

  constructor(readonly resource: string) {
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
        JSON.stringify(command),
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
  };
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
  throw new ProjectDatabaseError("create_project");
}

function firstRow(result: ApiResult, resource: string): Record<string, unknown> {
  throwOnError(result.error, resource);
  if (!Array.isArray(result.data) || !isRecord(result.data[0])) {
    throw new ProjectDatabaseError(resource);
  }
  return result.data[0];
}

function throwOnError(error: ApiError | null, resource: string): void {
  if (error) throw new ProjectDatabaseError(resource);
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
