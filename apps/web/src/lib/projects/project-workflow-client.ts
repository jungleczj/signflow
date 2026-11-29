import type {
  ProjectWorkflowAction,
  ProjectWorkflowResult,
} from "./supabase-project-port";
import { publishProjectArtifactChange } from "./project-artifacts-events";

export async function submitProjectWorkflowAction(input: Readonly<{
  projectId: string;
  expectedVersion: number;
  action: ProjectWorkflowAction;
  payload: Readonly<Record<string, unknown>>;
}>): Promise<ProjectWorkflowResult> {
  const response = await fetch(
    `/api/projects/${encodeURIComponent(input.projectId)}/workflow`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        expectedVersion: input.expectedVersion,
        action: input.action,
        payload: input.payload,
      }),
    },
  );
  const body = (await response.json()) as {
    result?: ProjectWorkflowResult;
    code?: string;
  };
  if (!response.ok || !body.result) {
    throw new Error(body.code ?? "PROJECT_WORKFLOW_REQUEST_FAILED");
  }
  publishProjectArtifactChange(input.projectId);
  return body.result;
}
