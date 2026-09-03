export { reviewCommandFingerprint, reviewOpportunity } from "./review-command";
export { assignOpportunity, setNextAction } from "./assignment-service";
export { buildEntityCandidates } from "./entity-candidate";
export { calculateOpportunityScore } from "./score-breakdown";
export { phase1ScorePolicy } from "./score-policy";
export { suppressEntity } from "./suppression-service";
export { sha256, stableJson } from "./hash";
export { ingestionCommandHash } from "./idempotency";
export { prepareIngestion } from "./ingest-service";
export { createSignalObserved } from "./outbox";
export {
  assertCoordinatePair,
  normalizeEffectiveAt,
  normalizeWhitespace,
} from "./normalization";
export type {
  IngestPageCommand,
  PreparedIngestRecord,
  PreparedIngestion,
  PreparedQuarantineRecord,
} from "./ingest-service";
export type {
  NormalizedSignal,
  QuarantinedEvidenceRecord,
  RawEvidenceRecord,
  SignalMapper,
} from "./normalization";
export type { SignalObserved } from "./outbox";
export type {
  AssignOpportunityCommand,
  OpportunityOperationCommand,
  OpportunityOperationResult,
  OpportunityOperationsPorts,
  SetNextActionCommand,
} from "./assignment-service";
export type { EntityCandidate, EntityCandidateInput } from "./entity-candidate";
export type {
  OpportunityScoreBreakdown,
  OpportunityScoreInput,
  ScoreSignal,
} from "./score-breakdown";
export type { OpportunityScorePolicy, ScoreBucket } from "./score-policy";
export type {
  OpportunityListItem,
  OpportunityListQuery,
  OpportunityQueries,
} from "./queries";
export type {
  SuppressEntityCommand,
  SuppressionPorts,
} from "./suppression-service";
export { createSourceFact, sourceFactIdentity } from "./signal";
export { transition } from "./state-machine";
export type {
  AtomicCommitReviewResult,
  CommitReviewInput,
  LicenseDecision,
  Opportunity,
  OpportunityStage,
  ReviewAction,
  ReviewAudit,
  ReviewCommand,
  ReviewPorts,
  ReviewResult,
  SourceFact,
  SourceFactInput,
  StoredReviewResult,
} from "./types";
