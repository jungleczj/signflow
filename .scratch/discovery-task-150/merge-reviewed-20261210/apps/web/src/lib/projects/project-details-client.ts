import type { ProjectDetailsUpdateInput } from "../../../app/projects/[projectId]/project-details-model";
import { publishProjectArtifactChange } from "./project-artifacts-events";

type FetchProjectDetails = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export type ProjectDetailsUpdateResult = Readonly<{
  projectId: string;
  resultingVersion: number;
  replayed: boolean;
  traceId: string | null;
}>;

export class ProjectDetailsUpdateError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(code);
    this.name = "ProjectDetailsUpdateError";
  }
}

export function projectDetailsIntentKey(
  projectId: string,
  expectedVersion: number,
  randomUuid: () => string = () => crypto.randomUUID(),
): string {
  return `project-details:${projectId}:${expectedVersion}:${randomUuid()}`;
}

export async function submitProjectDetailsUpdate(
  projectId: string,
  input: ProjectDetailsUpdateInput,
  idempotencyKey: string,
  fetcher: FetchProjectDetails = fetch,
): Promise<ProjectDetailsUpdateResult> {
  const response = await fetcher(`/api/projects/${projectId}`, {
    method: "PATCH",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify(input),
  });
  const body = await responseObject(response);
  const traceId = response.headers.get("x-trace-id") ?? text(body.traceId);
  if (!response.ok) {
    throw new ProjectDetailsUpdateError(
      text(body.code) ?? "PROJECT_DETAILS_UPDATE_FAILED",
      traceId,
      response.status,
    );
  }
  const result = object(body.result);
  const returnedProjectId = positiveId(result.projectId);
  const resultingVersion = positiveInteger(result.resultingVersion);
  if (
    !returnedProjectId ||
    returnedProjectId !== projectId ||
    resultingVersion === null ||
    typeof result.replayed !== "boolean"
  ) {
    throw new ProjectDetailsUpdateError(
      "PROJECT_DETAILS_RESPONSE_INVALID",
      traceId,
      response.status,
    );
  }
  publishProjectArtifactChange(projectId);
  return {
    projectId: returnedProjectId,
    resultingVersion,
    replayed: result.replayed,
    traceId,
  };
}

async function responseObject(response: Response): Promise<Record<string, unknown>> {
  try {
    return object(await response.json());
  } catch {
    return {};
  }
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function positiveId(value: unknown): string | null {
  const candidate = String(value ?? "");
  return /^[1-9]\d*$/.test(candidate) ? candidate : null;
}

function positiveInteger(value: unknown): number | null {
  const candidate = Number(value);
  return Number.isSafeInteger(candidate) && candidate > 0 ? candidate : null;
}
