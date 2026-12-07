import type { OpportunityRecord } from "./read-model";

export type OpportunityProjectReviewAction = "START_REVIEW" | "CONFIRM";

export type OpportunityProjectReviewClient = (
  opportunity: OpportunityRecord,
  action: OpportunityProjectReviewAction,
) => Promise<OpportunityRecord>;

type FetchOpportunityReview = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const REVIEW_REASON: Readonly<
  Record<OpportunityProjectReviewAction, string>
> = {
  START_REVIEW: "Started by the actor during Project conversion.",
  CONFIRM: "Confirmed by the actor during Project conversion.",
};

export async function confirmOpportunityForProject(
  opportunity: OpportunityRecord,
  review: OpportunityProjectReviewClient = submitOpportunityProjectReview,
): Promise<OpportunityRecord> {
  if (isReadOnlyArchiveOpportunity(opportunity)) {
    // A research-archive projection has no durable app.opportunities row, so
    // the review RPC cannot confirm it. Fail before the request instead of
    // surfacing the downstream OPPORTUNITY_NOT_FOUND as a generic error.
    throw new OpportunityProjectReviewError("ARCHIVE_READ_ONLY", null, 409);
  }
  let current = opportunity;
  if (current.stage === "NEW") {
    current = await review(current, "START_REVIEW");
  }
  if (current.stage === "REVIEW") {
    current = await review(current, "CONFIRM");
  }
  return current;
}

export function isReadOnlyArchiveOpportunity(
  opportunity: OpportunityRecord,
): boolean {
  if (!("discovery" in opportunity)) return false;
  const discovery = (opportunity as { discovery?: unknown }).discovery;
  return (
    typeof discovery === "object" &&
    discovery !== null &&
    (discovery as { readOnly?: unknown }).readOnly === true
  );
}

export async function submitOpportunityProjectReview(
  opportunity: OpportunityRecord,
  action: OpportunityProjectReviewAction,
  fetcher: FetchOpportunityReview = fetch,
): Promise<OpportunityRecord> {
  const response = await fetcher(
    `/api/opportunities/${encodeURIComponent(opportunity.id)}/review`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": opportunityProjectReviewKey(opportunity, action),
      },
      body: JSON.stringify({
        action,
        expectedVersion: opportunity.version,
        reason: REVIEW_REASON[action],
      }),
    },
  );
  const body = (await response.json()) as {
    result?: {
      resultingStage?: unknown;
      resultingVersion?: unknown;
    };
    traceId?: unknown;
    code?: unknown;
  };
  const traceId =
    response.headers.get("x-trace-id") ??
    (typeof body.traceId === "string" ? body.traceId : null);
  if (
    !response.ok ||
    typeof body.result?.resultingStage !== "string" ||
    !Number.isSafeInteger(body.result.resultingVersion) ||
    Number(body.result.resultingVersion) <= opportunity.version
  ) {
    throw new OpportunityProjectReviewError(
      typeof body.code === "string" ? body.code : "OPPORTUNITY_REVIEW_FAILED",
      traceId,
      response.status,
    );
  }
  return Object.freeze({
    ...opportunity,
    stage: body.result.resultingStage,
    version: Number(body.result.resultingVersion),
  });
}

export function opportunityProjectReviewKey(
  opportunity: Pick<OpportunityRecord, "id" | "version">,
  action: OpportunityProjectReviewAction,
): string {
  return [
    "opportunity-review",
    "v1",
    encodeURIComponent(opportunity.id),
    opportunity.version,
    action,
  ].join(":");
}

export class OpportunityProjectReviewError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(code);
  }
}
