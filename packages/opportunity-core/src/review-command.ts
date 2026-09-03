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
  const fingerprint = reviewCommandFingerprint(command);

  const previousResult = await ports.findStoredReviewResult(
    command.organizationId,
    command.idempotencyKey,
  );
  if (previousResult) {
    return previousResult.commandFingerprint === fingerprint
      ? { ...previousResult.result, replayed: true }
      : rejected("IDEMPOTENCY_CONFLICT");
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
    action: command.action,
    fromStage: current.stage,
    toStage: transitionResult.stage,
    expectedVersion: current.version,
    resultingVersion: nextOpportunity.version,
    occurredAt: new Date().toISOString(),
  });

  const commitResult = await ports.commitReviewAtomically({
    command,
    commandFingerprint: fingerprint,
    previousOpportunity: current,
    nextOpportunity,
    audit,
  });

  switch (commitResult.status) {
    case "COMMITTED":
      return commitResult.result;
    case "IDEMPOTENCY_REPLAY":
      return commitResult.stored.commandFingerprint === fingerprint
        ? { ...commitResult.stored.result, replayed: true }
        : rejected("IDEMPOTENCY_CONFLICT");
    case "IDEMPOTENCY_CONFLICT":
      return rejected("IDEMPOTENCY_CONFLICT");
    case "VERSION_CONFLICT":
      return rejected("VERSION_CONFLICT");
  }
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
    command.expectedVersion <= 0
  ) {
    throw new Error("EXPECTED_VERSION_INVALID");
  }

  if (command.action === "MERGE" && !command.mergeTargetOpportunityId?.trim()) {
    throw new Error("MERGE_TARGET_REQUIRED");
  }
  if (
    ["REJECT", "MERGE", "SUPPRESS"].includes(command.action) &&
    !command.reason?.trim()
  ) {
    throw new Error("REVIEW_REASON_REQUIRED");
  }
}

export function reviewCommandFingerprint(command: ReviewCommand): string {
  return JSON.stringify([
    command.organizationId,
    command.opportunityId,
    command.actorUserId,
    command.action,
    command.expectedVersion,
    command.mergeTargetOpportunityId ?? null,
    command.reason ?? null,
  ]);
}

function rejected(
  reason: Extract<ReviewResult, { status: "REJECTED" }>["reason"],
): ReviewResult {
  return { status: "REJECTED", replayed: false, reason };
}
