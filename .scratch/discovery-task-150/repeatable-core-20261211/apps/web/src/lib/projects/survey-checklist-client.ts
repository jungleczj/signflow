import type {
  CheckResponse,
  CheckUpdate,
  ChecklistSnapshot,
} from "@signflow/workflow-core";
import { publishProjectArtifactChange } from "./project-artifacts-events";

export type ChecklistSaveResult = Readonly<{
  projectId: string;
  item: CheckResponse;
  replayed: boolean;
}>;
export type ChecklistFetcher = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export class SurveyChecklistError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(`${code}${traceId ? ` · Trace ${traceId}` : ""}`);
    this.name = "SurveyChecklistError";
  }
}

export function parseCheckResponse(value: unknown): CheckResponse {
  const item = record(value);
  if (
    typeof item.key !== "string" ||
    !/^[a-z][a-z0-9_]{0,63}$/.test(item.key) ||
    typeof item.label !== "string" ||
    !item.label.trim() ||
    item.answerType !== "CHECK" ||
    typeof item.checked !== "boolean" ||
    typeof item.answered !== "boolean" ||
    !Number.isSafeInteger(item.version) ||
    Number(item.version) < 0 ||
    (item.answered
      ? Number(item.version) < 1 ||
        typeof item.savedAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T/.test(item.savedAt) ||
        !Number.isFinite(Date.parse(item.savedAt))
      : item.version !== 0 || item.savedAt !== null || item.checked !== false)
  )
    throw invalid();
  return item as CheckResponse;
}

export function parseChecklistSnapshot(
  value: unknown,
  projectId: string,
): ChecklistSnapshot {
  const data = record(value);
  if (
    data.projectId !== projectId ||
    typeof data.organizationId !== "string" ||
    !/^[1-9]\d*$/.test(data.organizationId) ||
    typeof data.templateKey !== "string" ||
    !data.templateKey.trim() ||
    !Number.isSafeInteger(data.templateVersion) ||
    Number(data.templateVersion) < 1 ||
    typeof data.canEdit !== "boolean" ||
    !Array.isArray(data.items) ||
    data.items.length === 0
  )
    throw invalid();
  const items = data.items.map(parseCheckResponse);
  if (new Set(items.map((item) => item.key)).size !== items.length)
    throw invalid();
  return {
    projectId,
    organizationId: data.organizationId,
    templateKey: data.templateKey,
    templateVersion: Number(data.templateVersion),
    canEdit: data.canEdit,
    items,
  };
}

export function parseChecklistSave(
  value: unknown,
  command: CheckUpdate,
): ChecklistSaveResult {
  const data = record(value);
  const item = parseCheckResponse(data.item);
  if (
    data.projectId !== command.projectId ||
    item.key !== command.itemKey ||
    item.checked !== command.checked ||
    !item.answered ||
    item.version !== command.expectedVersion + 1 ||
    typeof data.replayed !== "boolean"
  )
    throw invalid();
  return { projectId: command.projectId, item, replayed: data.replayed };
}

export async function loadSurveyChecklist(
  projectId: string,
  signal?: AbortSignal,
  fetcher: ChecklistFetcher = fetch,
): Promise<ChecklistSnapshot> {
  return perform(
    `/api/projects/${encodeURIComponent(projectId)}/survey-checklist`,
    { cache: "no-store", credentials: "same-origin", signal },
    fetcher,
    (body) => parseChecklistSnapshot(body.snapshot, projectId),
  );
}

export async function saveSurveyCheck(
  command: CheckUpdate,
  signal?: AbortSignal,
  fetcher: ChecklistFetcher = fetch,
): Promise<ChecklistSaveResult> {
  const result = await perform(
    `/api/projects/${encodeURIComponent(command.projectId)}/survey-checklist`,
    {
      method: "PATCH",
      credentials: "same-origin",
      signal,
      headers: {
        "content-type": "application/json",
        "idempotency-key": command.idempotencyKey,
      },
      body: JSON.stringify({
        itemKey: command.itemKey,
        checked: command.checked,
        expectedVersion: command.expectedVersion,
      }),
    },
    fetcher,
    (body) => parseChecklistSave(body.result, command),
  );
  publishProjectArtifactChange(command.projectId);
  return result;
}

async function perform<T>(
  url: string,
  init: RequestInit,
  fetcher: ChecklistFetcher,
  parse: (body: Record<string, unknown>) => T,
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(url, init);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new SurveyChecklistError("SURVEY_CHECKLIST_NETWORK_FAILED", null, 0);
  }
  let body: Record<string, unknown>;
  try {
    body = record(await response.json());
  } catch {
    body = {};
  }
  const trace =
    response.headers.get("x-trace-id") ??
    (typeof body.traceId === "string" ? body.traceId : null);
  if (!response.ok)
    throw new SurveyChecklistError(
      typeof body.code === "string" ? body.code : "SURVEY_CHECKLIST_FAILED",
      trace,
      response.status,
    );
  try {
    return parse(body);
  } catch (error) {
    if (error instanceof SurveyChecklistError)
      throw new SurveyChecklistError(
        error.code,
        trace ?? error.traceId,
        error.status,
      );
    throw error;
  }
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function invalid() {
  return new SurveyChecklistError(
    "SURVEY_CHECKLIST_RESPONSE_INVALID",
    null,
    502,
  );
}
