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
  const body = await response.json();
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
  const body = await response.json();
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
