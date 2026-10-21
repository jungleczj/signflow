import type { CreateProjectCommand } from "@signflow/workflow-core";

export type ProjectCreationInput = Omit<
  CreateProjectCommand,
  | "organizationId"
  | "actorUserId"
  | "idempotencyKey"
  | "traceId"
  | "verticalKey"
>;

export type ProjectCapabilityInput = Omit<
  ProjectCreationInput,
  "origin" | "originOpportunityId" | "externalImportRef"
>;

export type ProjectCreationClientResult = Readonly<{
  projectId: string;
  replayed: boolean;
  traceId: string | null;
}>;

export type ProjectMapAssetUploadResult = Readonly<{
  assetHash: string;
  replayed: boolean;
  traceId: string | null;
}>;

export type ProjectCreationClient = (
  input: ProjectCreationInput,
  idempotencyKey: string,
) => Promise<ProjectCreationClientResult>;

type FetchProject = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export function createManualProjectIntentKey(
  randomUuid: () => string = () => crypto.randomUUID(),
): string {
  return `project-manual:v1:${randomUuid()}`;
}

export function manualProjectInput(
  capability: ProjectCapabilityInput,
): ProjectCreationInput {
  return {
    ...capability,
    origin: "MANUAL",
    originOpportunityId: null,
    externalImportRef: null,
  };
}

export function crmImportedProjectInput(
  capability: ProjectCapabilityInput,
  externalImportRef: string,
): ProjectCreationInput {
  return {
    ...capability,
    origin: "CRM_IMPORT",
    originOpportunityId: null,
    externalImportRef,
  };
}

export async function submitProjectCreation(
  input: ProjectCreationInput,
  idempotencyKey: string,
  fetcher: FetchProject = fetch,
): Promise<ProjectCreationClientResult> {
  if (
    input.maps.some((map) => map.type !== "SATELLITE" && map.assetHash === null)
  ) {
    throw new ProjectCreationError("MAP_ASSET_UPLOAD_REQUIRED", null, 0);
  }
  const response = await fetcher("/api/projects", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify(input),
  });
  const body = (await response.json()) as {
    projectId?: unknown;
    replayed?: unknown;
    traceId?: unknown;
    code?: unknown;
  };
  const traceId =
    response.headers.get("x-trace-id") ??
    (typeof body.traceId === "string" ? body.traceId : null);
  if (!response.ok || typeof body.projectId !== "string") {
    throw new ProjectCreationError(
      typeof body.code === "string" ? body.code : "PROJECT_CREATE_FAILED",
      traceId,
      response.status,
    );
  }
  return {
    projectId: body.projectId,
    replayed: body.replayed === true,
    traceId,
  };
}

export async function uploadProjectMapAsset(
  file: File,
  fetcher: FetchProject = fetch,
): Promise<ProjectMapAssetUploadResult> {
  const form = new FormData();
  form.set("file", file);
  const response = await fetcher("/api/projects/map-assets", {
    method: "POST",
    credentials: "same-origin",
    body: form,
  });
  const body = (await response.json()) as {
    assetHash?: unknown;
    replayed?: unknown;
    traceId?: unknown;
    code?: unknown;
  };
  const traceId =
    response.headers.get("x-trace-id") ??
    (typeof body.traceId === "string" ? body.traceId : null);
  if (
    !response.ok ||
    typeof body.assetHash !== "string" ||
    !/^[0-9a-f]{64}$/.test(body.assetHash)
  ) {
    throw new ProjectMapAssetUploadError(
      typeof body.code === "string" ? body.code : "MAP_ASSET_UPLOAD_FAILED",
      traceId,
      response.status,
    );
  }
  return {
    assetHash: body.assetHash,
    replayed: body.replayed === true,
    traceId,
  };
}

export class ProjectCreationError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(code);
  }
}

export class ProjectMapAssetUploadError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(code);
  }
}
