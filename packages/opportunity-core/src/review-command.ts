import { transition } from "./state-machine";
import type {
  OpportunityStage,
  ReviewAction,
  ReviewAudit,
  ReviewCommand,
  ReviewPorts,
  ReviewResult,
} from "./types";

const actionStages: Readonly<Record<ReviewAction, OpportunityStage>> = {
  START_REVIEW: "REVIEW",
  CONFIRM: "CONFIRMED",
  REJECT: "REJECTED",
  MERGE: "MERGED",
  SUPPRESS: "SUPPRESSED",
};

export async function reviewOpportunity(
  command: ReviewCommand,
  ports: ReviewPorts,
): Promise<ReviewResult> {
  validateReviewCommand(command);

  const previousResult = await ports.findReviewResult(
    command.organizationId,
    command.idempotencyKey,
  );
  if (previousResult) {
    return previousResult.status === "APPLIED"
      ? { ...previousResult, replayed: true }
      : previousResult;
  }

  const current = await ports.loadOpportunity(
    command.organizationId,
    command.opportunityId,
  );
  if (!current) {
    return rejected("NOT_FOUND");
  }

  if (current.version !== command.expectedVersion) {
    return rejected("VERSION_CONFLICT");
  }

  if (
    command.action !== "SUPPRESS" &&
    (await ports.isSuppressed(command.organizationId, command.opportunityId))
  ) {
    return rejected("SUPPRESSED");
  }

  const nextStage = actionStages[command.action];
  const transitionResult = transition(current.stage, nextStage);
  if (!transitionResult.ok) {
    return rejected(transitionResult.reason);
  }

  const nextOpportunity = Object.freeze({
    ...current,
    stage: transitionResult.stage,
    version: current.version + 1,
  });
  const audit: ReviewAudit = Object.freeze({
    organizationId: command.organizationId,
    opportunityId: command.opportunityId,
    actorUserId: command.actorUserId,
    traceId: command.traceId,
    idempotencyKey: command.idempotencyKey,
    fromStage: current.stage,
    toStage: transitionResult.stage,
    occurredAt: new Date().toISOString(),
  });

  return ports.commitReview({
    command,
    previousOpportunity: current,
    nextOpportunity,
    audit,
  });
}

function validateReviewCommand(command: ReviewCommand): void {
  const required = [
    [command.organizationId, "ORGANIZATION_ID_REQUIRED"],
    [command.opportunityId, "OPPORTUNITY_ID_REQUIRED"],
    [command.actorUserId, "ACTOR_USER_ID_REQUIRED"],
    [command.idempotencyKey, "IDEMPOTENCY_KEY_REQUIRED"],
    [command.traceId, "TRACE_ID_REQUIRED"],
  ] as const;

  for (const [value, error] of required) {
    if (value.trim().length === 0) {
      throw new Error(error);
    }
  }

  if (
    !Number.isSafeInteger(command.expectedVersion) ||
    command.expectedVersion < 0
  ) {
    throw new Error("EXPECTED_VERSION_INVALID");
  }

  if (command.action === "MERGE" && !command.mergeTargetOpportunityId?.trim()) {
    throw new Error("MERGE_TARGET_REQUIRED");
  }
}

function rejected(
  reason: Extract<ReviewResult, { status: "REJECTED" }>["reason"],
): ReviewResult {
  return { status: "REJECTED", replayed: false, reason };
}
