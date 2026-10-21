import type {
  SurveyorMutationResult,
  SurveyorRosterEntry,
  SurveyorRosterStatus,
} from "./surveyor-roster-http";

type FetchSurveyors = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export class SurveyorRosterClientError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(code);
    this.name = "SurveyorRosterClientError";
  }
}

export async function loadSurveyorRoster(
  fetcher: FetchSurveyors = fetch,
): Promise<readonly SurveyorRosterEntry[]> {
  const response = await fetcher("/api/organization/surveyors", {
    credentials: "same-origin",
    cache: "no-store",
  });
  const body = await bodyObject(response);
  if (!response.ok || !Array.isArray(body.surveyors)) {
    throw clientError(response, body, "SURVEYOR_ROSTER_LOAD_FAILED");
  }
  return body.surveyors.map(rosterEntry);
}

export async function addSurveyor(
  email: string,
  idempotencyKey: string,
  fetcher: FetchSurveyors = fetch,
): Promise<SurveyorMutationResult> {
  const response = await fetcher("/api/organization/surveyors", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({ email }),
  });
  const body = await bodyObject(response);
  if (!response.ok) throw clientError(response, body, "SURVEYOR_ADD_FAILED");
  return mutationResult(body.result, "SURVEYOR_ADD_FAILED");
}

export async function setSurveyorStatus(
  surveyorId: string,
  status: SurveyorRosterStatus,
  expectedVersion: number,
  idempotencyKey: string,
  fetcher: FetchSurveyors = fetch,
): Promise<SurveyorMutationResult & { status: SurveyorRosterStatus }> {
  const response = await fetcher(`/api/organization/surveyors/${surveyorId}`, {
    method: "PATCH",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({ status, expectedVersion }),
  });
  const body = await bodyObject(response);
  if (!response.ok) throw clientError(response, body, "SURVEYOR_STATUS_FAILED");
  const result = object(body.result);
  const mutation = mutationResult(result, "SURVEYOR_STATUS_FAILED");
  const returnedStatus = rosterStatus(result.status);
  if (!returnedStatus) throw new SurveyorRosterClientError("SURVEYOR_STATUS_FAILED", trace(response, body), response.status);
  return { ...mutation, status: returnedStatus };
}

function rosterEntry(value: unknown): SurveyorRosterEntry {
  const row = object(value);
  const id = positiveId(row.id);
  const email = text(row.email);
  const status = rosterStatus(row.status);
  const version = positiveInteger(row.version);
  if (!id || !email || !status || version === null) {
    throw new SurveyorRosterClientError("SURVEYOR_ROSTER_LOAD_FAILED", null, 200);
  }
  return { id, email, status, version };
}

function mutationResult(value: unknown, code: string): SurveyorMutationResult {
  const row = object(value);
  const surveyorId = positiveId(row.surveyorId);
  const version = positiveInteger(row.version);
  if (!surveyorId || version === null || typeof row.replayed !== "boolean") {
    throw new SurveyorRosterClientError(code, null, 200);
  }
  return { surveyorId, version, replayed: row.replayed };
}

async function bodyObject(response: Response): Promise<Record<string, unknown>> {
  try {
    return object(await response.json());
  } catch {
    return {};
  }
}

function clientError(
  response: Response,
  body: Record<string, unknown>,
  fallback: string,
): SurveyorRosterClientError {
  return new SurveyorRosterClientError(
    text(body.code) ?? fallback,
    trace(response, body),
    response.status,
  );
}

function trace(response: Response, body: Record<string, unknown>): string | null {
  return response.headers.get("x-trace-id") ?? text(body.traceId);
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function positiveId(value: unknown): string | null {
  const candidate = String(value ?? "");
  return /^[1-9]\d*$/.test(candidate) ? candidate : null;
}

function positiveInteger(value: unknown): number | null {
  const candidate = Number(value);
  return Number.isSafeInteger(candidate) && candidate > 0 ? candidate : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function rosterStatus(value: unknown): SurveyorRosterStatus | null {
  return value === "active" || value === "disabled" ? value : null;
}
