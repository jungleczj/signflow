import type {
  ProjectAssetHttpDependencies,
  ProjectAssetKind,
} from "./project-assets";

type ApiError = Readonly<{ message: string; code?: string }>;
type ApiResult = Readonly<{ data: unknown; error: ApiError | null }>;

export type SupabaseMockupClientLike = Readonly<{
  rpc(
    name: string,
    args: Readonly<Record<string, unknown>>,
  ): PromiseLike<ApiResult>;
}>;

export type MockupCommand =
  | "UPLOAD_PHOTO"
  | "UPLOAD_ARTWORK"
  | "CALIBRATE_PHOTO"
  | "REQUEST_CLEANUP"
  | "CREATE_CONCEPT"
  | "REFINE_CONCEPT"
  | "RECORD_RENDER_ASSET"
  | "ACCEPT_CONCEPT"
  | "REVISE_CONCEPT";

export type MockupCommandInput = Readonly<{
  projectId: string;
  signId: string;
  command: MockupCommand;
  payload: Readonly<Record<string, unknown>>;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type MockupCommandResult = Readonly<{
  artifactId: string;
  replayed: boolean;
}>;

export interface MockupProjectionPort {
  recordAsset: ProjectAssetHttpDependencies["recordAsset"];
  applyCommand: (input: MockupCommandInput) => Promise<MockupCommandResult>;
  loadWorkspace: (actorUserId: string, projectId: string) => Promise<unknown>;
}

export function createSupabaseMockupPort(
  client: SupabaseMockupClientLike,
): MockupProjectionPort {
  async function applyCommand(
    input: MockupCommandInput,
  ): Promise<MockupCommandResult> {
    const row = firstRow(
      await client.rpc("apply_mockup_command", {
        p_project_id: input.projectId,
        p_sign_id: input.signId,
        p_command: input.command,
        p_payload: input.payload,
        p_idempotency_key: input.idempotencyKey,
        p_command_hash: input.commandHash,
        p_trace_id: input.traceId,
      }),
      "apply_mockup_command",
    );
    const artifactId = id(row.artifact_id);
    if (!artifactId || typeof row.replayed !== "boolean") {
      throw new MockupDatabaseError("apply_mockup_command");
    }
    return { artifactId, replayed: row.replayed };
  }

  return {
    applyCommand,
    async recordAsset(input) {
      if (input.kind === "ARTWORK") {
        if (!input.photoVersionId) {
          throw new MockupDatabaseError("upload_artwork_to_photo");
        }
        const row = firstRow(
          await client.rpc("upload_artwork_to_photo", {
            p_project_id: input.projectId,
            p_sign_id: input.signId,
            p_photo_version_id: input.photoVersionId,
            p_payload: {
              assetHash: input.assetHash,
              objectPath: input.objectPath,
              contentType: input.contentType,
              widthPixels: input.widthPixels,
              heightPixels: input.heightPixels,
              uploadMode: input.uploadMode ?? "REPLACE",
              expectedCurrentGenerationId:
                input.expectedCurrentGenerationId ?? null,
              ...(input.uploadMode === "REPLACE_ASSIGNMENT" &&
              input.replaceArtworkVersionId
                ? { replaceArtworkVersionId: input.replaceArtworkVersionId }
                : {}),
            },
            p_idempotency_key: input.idempotencyKey,
            p_command_hash: input.commandHash,
            p_trace_id: input.traceId,
          }),
          "upload_artwork_to_photo",
        );
        const assetVersionId = id(row.artifact_id);
        if (!assetVersionId || typeof row.replayed !== "boolean") {
          throw new MockupDatabaseError("upload_artwork_to_photo");
        }
        return { assetVersionId, replayed: row.replayed };
      }
      const command = assetCommand(input.kind);
      const result = await applyCommand({
        projectId: input.projectId,
        signId: input.signId,
        command,
        payload: {
          assetHash: input.assetHash,
          objectPath: input.objectPath,
          contentType: input.contentType,
          widthPixels: input.widthPixels,
          heightPixels: input.heightPixels,
          capturedAt: input.capturedAt,
        },
        idempotencyKey: input.idempotencyKey,
        commandHash: input.commandHash,
        traceId: input.traceId,
      });
      return {
        assetVersionId: result.artifactId,
        replayed: result.replayed,
      };
    },
    async loadWorkspace(actorUserId, projectId) {
      const result = await client.rpc("project_mockup_workspace", {
        p_actor_user_id: actorUserId,
        p_project_id: projectId,
      });
      if (result.error || result.data === null || Array.isArray(result.data)) {
        throw new MockupDatabaseError(
          "project_mockup_workspace",
          result.error?.code ?? null,
        );
      }
      return result.data;
    },
  };
}

export class MockupDatabaseError extends Error {
  readonly code = "MOCKUP_DATABASE_ERROR";

  constructor(
    readonly resource: string,
    readonly databaseCode: string | null = null,
  ) {
    super(`Mockup database operation failed: ${resource}.`);
    this.name = "MockupDatabaseError";
  }
}

function assetCommand(kind: ProjectAssetKind): MockupCommand {
  return kind === "PHOTO" ? "UPLOAD_PHOTO" : "UPLOAD_ARTWORK";
}

function firstRow(
  result: ApiResult,
  resource: string,
): Record<string, unknown> {
  if (
    result.error ||
    !Array.isArray(result.data) ||
    !isRecord(result.data[0])
  ) {
    throw new MockupDatabaseError(resource, result.error?.code ?? null);
  }
  return result.data[0];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function id(value: unknown): string | null {
  return typeof value === "number" || typeof value === "string"
    ? String(value)
    : null;
}
