import type {
  AddProjectSignResult,
  DeleteProjectSignResult,
  ProjectSignShape,
  UpdateProjectSignResult,
  UpsertProjectSignPlacementResult,
} from "./supabase-project-port";
import { publishProjectArtifactChange } from "./project-artifacts-events";

export type AddProjectSignInput = Readonly<{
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
}>;

type FetchProjectSign = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export class ProjectSignRequestError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly traceId: string | null,
    readonly databaseCode: string | null = null,
  ) {
    super(`${code}${databaseCode ? ` (${databaseCode})` : ""}.${traceId ? ` Trace ${traceId}.` : ""}`);
    this.name = "ProjectSignRequestError";
  }
}

export type UpsertProjectSignPlacementInput = Readonly<{
  projectId: string;
  signId: string;
  mapId: string;
  expectedVersion: number;
  x: number;
  y: number;
}>;

export type UpdateProjectSignInput = Readonly<{
  projectId: string;
  signId: string;
  expectedVersion: number;
  name: string;
  color: string;
  pinShape: ProjectSignShape;
  border: boolean;
  pinLabel: string;
}>;

export type DeleteProjectSignInput = Readonly<{
  projectId: string;
  signId: string;
  expectedVersion: number;
}>;

export async function submitProjectSign(
  input: AddProjectSignInput,
  fetcher: FetchProjectSign = fetch,
): Promise<AddProjectSignResult> {
  const normalized = {
    expectedVersion: input.expectedVersion,
    name: input.name.trim(),
    color: input.color.toUpperCase(),
    pinShape: input.pinShape,
    border: input.border,
    pinLabel: input.pinLabel.trim().toUpperCase(),
    ...(input.placement ? {
      placement: {
        mapId: input.placement.mapId,
        x: input.placement.x,
        y: input.placement.y,
      },
    } : {}),
  };
  const intentHash = await sha256(JSON.stringify({
    projectId: input.projectId,
    ...normalized,
  }));
  const response = await fetcher(
    `/api/projects/${encodeURIComponent(input.projectId)}/signs`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `project-sign:v1:${intentHash}`,
      },
      body: JSON.stringify(normalized),
    },
  );
  const body = (await response.json()) as {
    result?: AddProjectSignResult;
    code?: string;
    traceId?: string;
  };
  if (!response.ok || !body.result) {
    const suffix = body.traceId ? ` Trace ${body.traceId}.` : "";
    throw new Error(`${body.code ?? "PROJECT_SIGN_REQUEST_FAILED"}.${suffix}`);
  }
  publishProjectArtifactChange(input.projectId);
  return body.result;
}

export async function submitProjectSignPlacement(
  input: UpsertProjectSignPlacementInput,
  fetcher: FetchProjectSign = fetch,
): Promise<UpsertProjectSignPlacementResult> {
  const normalized = {
    expectedVersion: input.expectedVersion,
    mapId: input.mapId,
    x: input.x,
    y: input.y,
  };
  const intentHash = await sha256(JSON.stringify({
    projectId: input.projectId,
    signId: input.signId,
    ...normalized,
  }));
  const response = await fetcher(
    `/api/projects/${encodeURIComponent(input.projectId)}/signs/${encodeURIComponent(input.signId)}/placement`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `project-sign-placement:v1:${intentHash}`,
      },
      body: JSON.stringify(normalized),
    },
  );
  const body = (await response.json()) as {
    result?: UpsertProjectSignPlacementResult;
    code?: string;
    databaseCode?: string;
    traceId?: string;
  };
  if (!response.ok || !body.result) {
    const databaseCode = /^[A-Z0-9]{5,8}$/.test(body.databaseCode ?? "")
      ? body.databaseCode ?? null
      : null;
    throw new ProjectSignRequestError(
      body.code ?? "PROJECT_SIGN_PLACEMENT_REQUEST_FAILED",
      response.status,
      body.traceId ?? null,
      databaseCode,
    );
  }
  publishProjectArtifactChange(input.projectId);
  return body.result;
}

export async function submitProjectSignDetails(
  input: UpdateProjectSignInput,
  fetcher: FetchProjectSign = fetch,
): Promise<UpdateProjectSignResult> {
  const normalized = {
    expectedVersion: input.expectedVersion,
    name: input.name.trim(),
    color: input.color.toUpperCase(),
    pinShape: input.pinShape,
    border: input.border,
    pinLabel: input.pinLabel.trim().toUpperCase(),
  };
  const intentHash = await sha256(JSON.stringify({
    projectId: input.projectId,
    signId: input.signId,
    ...normalized,
  }));
  const response = await fetcher(
    `/api/projects/${encodeURIComponent(input.projectId)}/signs/${encodeURIComponent(input.signId)}`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `project-sign-details:v1:${intentHash}`,
      },
      body: JSON.stringify(normalized),
    },
  );
  const result = await projectSignMutationResult<UpdateProjectSignResult>(response, "PROJECT_SIGN_UPDATE_REQUEST_FAILED");
  publishProjectArtifactChange(input.projectId);
  return result;
}

export async function deleteProjectSign(
  input: DeleteProjectSignInput,
  fetcher: FetchProjectSign = fetch,
): Promise<DeleteProjectSignResult> {
  const normalized = { expectedVersion: input.expectedVersion };
  const intentHash = await sha256(JSON.stringify({
    projectId: input.projectId,
    signId: input.signId,
    ...normalized,
  }));
  const response = await fetcher(
    `/api/projects/${encodeURIComponent(input.projectId)}/signs/${encodeURIComponent(input.signId)}`,
    {
      method: "DELETE",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `project-sign-delete:v1:${intentHash}`,
      },
      body: JSON.stringify(normalized),
    },
  );
  const result = await projectSignMutationResult<DeleteProjectSignResult>(response, "PROJECT_SIGN_DELETE_REQUEST_FAILED");
  publishProjectArtifactChange(input.projectId);
  return result;
}

async function projectSignMutationResult<T>(
  response: Response,
  fallbackCode: string,
): Promise<T> {
  const body = (await response.json()) as {
    result?: T;
    code?: string;
    traceId?: string;
  };
  if (!response.ok || !body.result) {
    const suffix = body.traceId ? ` Trace ${body.traceId}.` : "";
    throw new Error(`${body.code ?? fallbackCode}.${suffix}`);
  }
  return body.result;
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
