import type { ProjectOpportunityLinkResult } from "@signflow/workflow-core";

type Fetcher = typeof fetch;

export class ProjectLinkHttpError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
  ) {
    super(code);
    this.name = "ProjectLinkHttpError";
  }
}

export function projectOpportunityLinkKey(
  action: "LINK" | "UNLINK",
  projectId: string,
  opportunityId: string,
  expectedVersion: number,
): string {
  return [
    "project-opportunity",
    "v1",
    action.toLocaleLowerCase("en-US"),
    encodeURIComponent(projectId),
    encodeURIComponent(opportunityId),
    expectedVersion,
  ].join(":");
}

export function linkProjectOpportunity(
  projectId: string,
  opportunityId: string,
  expectedVersion: number,
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
): Promise<ProjectOpportunityLinkResult> {
  return mutate("POST", projectId, opportunityId, expectedVersion, idempotencyKey, fetcher);
}

export function unlinkProjectOpportunity(
  projectId: string,
  opportunityId: string,
  expectedVersion: number,
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
): Promise<ProjectOpportunityLinkResult> {
  return mutate("DELETE", projectId, opportunityId, expectedVersion, idempotencyKey, fetcher);
}

async function mutate(
  method: "POST" | "DELETE",
  projectId: string,
  opportunityId: string,
  expectedVersion: number,
  idempotencyKey: string,
  fetcher: Fetcher,
): Promise<ProjectOpportunityLinkResult> {
  const response = await fetcher(
    `/api/projects/${encodeURIComponent(projectId)}/opportunities`,
    {
      method,
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({ opportunityId, expectedVersion }),
    },
  );
  const body = (await response.json()) as {
    result?: ProjectOpportunityLinkResult;
    code?: string;
    traceId?: string;
  };
  if (!response.ok || !body.result) {
    throw new ProjectLinkHttpError(
      body.code ?? "PROJECT_LINK_UNEXPECTED",
      response.headers.get("x-trace-id") ?? body.traceId ?? null,
    );
  }
  return body.result;
}
