export type LicenseDecision = "PUBLIC_DOMAIN" | "APPROVED" | "DISABLED";

export type SourceFactInput = {
  organizationId: string;
  sourceKey: string;
  sourceRecordId: string;
  sourceUrl: string;
  observedAt: string;
  rawHash: string;
  licenseDecision: LicenseDecision;
};

export type SourceFact = Readonly<SourceFactInput>;

export type OpportunityStage =
  | "NEW"
  | "REVIEW"
  | "CONFIRMED"
  | "REJECTED"
  | "MERGED"
  | "SUPPRESSED";

export type Opportunity = Readonly<{
  id: string;
  organizationId: string;
  stage: OpportunityStage;
  version: number;
}>;

export type ReviewAction =
  | "START_REVIEW"
  | "CONFIRM"
  | "REJECT"
  | "MERGE"
  | "SUPPRESS";

export type ReviewCommand = Readonly<{
  organizationId: string;
  opportunityId: string;
  actorUserId: string;
  action: ReviewAction;
  expectedVersion: number;
  idempotencyKey: string;
  traceId: string;
  mergeTargetOpportunityId?: string;
  reason?: string;
}>;

export type ReviewAudit = Readonly<{
  organizationId: string;
  opportunityId: string;
  actorUserId: string;
  traceId: string;
  idempotencyKey: string;
  action: ReviewAction;
  fromStage: OpportunityStage;
  toStage: OpportunityStage;
  expectedVersion: number;
  resultingVersion: number;
  occurredAt: string;
}>;

export type AppliedReviewResult = Readonly<{
  status: "APPLIED";
  replayed: boolean;
  opportunity: Opportunity;
  audit: ReviewAudit;
}>;

export type RejectedReviewResult = Readonly<{
  status: "REJECTED";
  replayed: false;
  reason:
    | "NOT_FOUND"
    | "VERSION_CONFLICT"
    | "IDEMPOTENCY_CONFLICT"
    | "SUPPRESSED"
    | "ILLEGAL_TRANSITION";
}>;

export type ReviewResult = AppliedReviewResult | RejectedReviewResult;

export type CommitReviewInput = Readonly<{
  command: ReviewCommand;
  commandFingerprint: string;
  previousOpportunity: Opportunity;
  nextOpportunity: Opportunity;
  audit: ReviewAudit;
}>;

export type StoredReviewResult = Readonly<{
  commandFingerprint: string;
  result: AppliedReviewResult;
}>;

export type AtomicCommitReviewResult =
  | Readonly<{ status: "COMMITTED"; result: AppliedReviewResult }>
  | Readonly<{ status: "IDEMPOTENCY_REPLAY"; stored: StoredReviewResult }>
  | Readonly<{ status: "IDEMPOTENCY_CONFLICT" }>
  | Readonly<{ status: "VERSION_CONFLICT" }>;

export interface ReviewPorts {
  loadOpportunity(
    organizationId: string,
    opportunityId: string,
  ): Promise<Opportunity | null>;
  findStoredReviewResult(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReviewResult | null>;
  isSuppressed(organizationId: string, opportunityId: string): Promise<boolean>;
  commitReviewAtomically(
    input: CommitReviewInput,
  ): Promise<AtomicCommitReviewResult>;
}
