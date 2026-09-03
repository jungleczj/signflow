import type { OpportunityScoreBreakdown } from "./score-breakdown";
import type { OpportunityStage } from "./types";

export type OpportunityListQuery = Readonly<{
  organizationId: string;
  view: "MAP" | "LIST";
  stages?: readonly OpportunityStage[];
  buckets?: readonly OpportunityScoreBreakdown["bucket"][];
  assigneeUserId?: string;
  sort: "SCORE_DESC" | "NEWEST" | "NEXT_ACTION";
  cursor?: string;
  limit: number;
}>;

export type OpportunityListItem = Readonly<{
  id: string;
  businessName: string;
  stage: OpportunityStage;
  version: number;
  score: OpportunityScoreBreakdown;
  latitude?: number;
  longitude?: number;
  nextAction?: string;
  nextActionDueAt?: string;
}>;

export interface OpportunityQueries {
  list(
    query: OpportunityListQuery,
  ): Promise<
    Readonly<{ items: readonly OpportunityListItem[]; nextCursor?: string }>
  >;
  detail(
    organizationId: string,
    opportunityId: string,
  ): Promise<OpportunityListItem | null>;
}
