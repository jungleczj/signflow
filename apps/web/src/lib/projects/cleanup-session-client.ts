import {
  cleanupCommandResult,
  cleanupPayload,
  cleanupWorkspaceFromApi,
  type CleanupOperation,
  type CleanupWorkspace,
  type CleanupCommandResult,
} from "./cleanup-session-contract";
import { publishProjectArtifactChange } from "./project-artifacts-events";

export async function loadCleanupWorkspace(
  projectId: string,
  signId: string,
  photoVersionId: string,
  options: { signal?: AbortSignal } = {},
): Promise<CleanupWorkspace> {
  const query = new URLSearchParams({ signId, photoVersionId });
  const response = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session?${query}`,
    { credentials: "same-origin", cache: "no-store", signal: options.signal },
  );
  const body = await responseBody(response);
  if (!response.ok) throw failure(body, "CLEANUP_READ_FAILED");
  return cleanupWorkspaceFromApi(body.workspace);
}
export async function submitCleanupCommand(
  projectId: string,
  signId: string,
  operation: CleanupOperation,
  payload: Readonly<Record<string, unknown>>,
  idempotencyKey: string = crypto.randomUUID(),
): Promise<CleanupCommandResult> {
  const response = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        signId,
        operation,
        payload: cleanupPayload(operation, payload),
      }),
    },
  );
  const body = await responseBody(response);
  if (!response.ok) throw failure(body, "CLEANUP_COMMAND_FAILED");
  const result = cleanupCommandResult(body.result);
  if (operation === "APPLY" || operation === "RESTORE")
    publishProjectArtifactChange(projectId);
  return result;
}
function failure(body: unknown, fallback: string) {
  const value =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const code =
    typeof value.code === "string" && /^[A-Z0-9_]{1,100}$/.test(value.code)
      ? value.code
      : fallback;
  const trace =
    typeof value.traceId === "string" &&
    /^[a-zA-Z0-9-]{1,80}$/.test(value.traceId)
      ? ` · Trace ${value.traceId}`
      : "";
  return new Error(code + trace);
}

async function responseBody(
  response: Response,
): Promise<Record<string, unknown>> {
  const contentType = response.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  const isJson =
    contentType === "application/json" || contentType?.endsWith("+json");
  if (!isJson) {
    if (response.redirected || isSignInUrl(response.url))
      throw new Error("AUTHENTICATION_REQUIRED");
    if (response.status === 404)
      throw new Error("CLEANUP_ROUTE_NOT_FOUND (404)");
    throw new Error(`CLEANUP_RESPONSE_INVALID (${response.status})`);
  }
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && !Array.isArray(body))
      return body as Record<string, unknown>;
  } catch {
    // Replace parser details: a proxy or server page may contain private data.
  }
  throw new Error(`CLEANUP_RESPONSE_INVALID (${response.status})`);
}

function isSignInUrl(value: string): boolean {
  if (!value) return false;
  try {
    return /^\/(?:sign-in|login)(?:\/|$)/.test(new URL(value).pathname);
  } catch {
    return false;
  }
}
