export type CleanupEvaluationScope = Readonly<{
  organizationId: string;
  actorUserId: string;
  startsAt: string;
  expiresAt: string | null;
}>;
type Identity = Readonly<{
  organizationId?: unknown;
  actorUserId?: unknown;
  createdAt?: unknown;
}>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timestamp = (value: unknown) =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)
    ? Date.parse(value)
    : NaN;
function validScope(scope: CleanupEvaluationScope, now: number): boolean {
  const start = timestamp(scope.startsAt);
  if (
    !(
      /^[1-9]\d{0,18}$/.test(scope.organizationId) &&
      uuid.test(scope.actorUserId) &&
      Number.isFinite(start) &&
      Number.isFinite(now) &&
      now >= start
    )
  )
    return false;
  if (scope.expiresAt === null) return true;
  const end = timestamp(scope.expiresAt);
  return (
    Number.isFinite(end) &&
    end > start &&
    end - start <= 24 * 60 * 60 * 1000 &&
    now < end
  );
}
export function cleanupEvaluationScope(
  environment: Readonly<Record<string, string | undefined>>,
  now = Date.now(),
): CleanupEvaluationScope | null {
  if (environment.CLEANUP_EVALUATION_ENABLED !== "1") return null;
  const noExpiry = environment.CLEANUP_EVALUATION_NO_EXPIRY === "1";
  const expiresAt = environment.CLEANUP_EVALUATION_EXPIRES_AT ?? "";
  if (noExpiry && expiresAt !== "") return null;
  const scope = {
    organizationId: environment.CLEANUP_EVALUATION_ORGANIZATION_ID ?? "",
    actorUserId: environment.CLEANUP_EVALUATION_ACTOR_USER_ID ?? "",
    startsAt: environment.CLEANUP_EVALUATION_STARTS_AT ?? "",
    expiresAt: noExpiry ? null : expiresAt,
  };
  return validScope(scope, now) ? scope : null;
}
export function cleanupEvaluationApplies(
  scope: CleanupEvaluationScope | null,
  identity: Identity,
  createdAt?: unknown,
  now = Date.now(),
): boolean {
  if (
    !scope ||
    !validScope(scope, now) ||
    identity.organizationId !== scope.organizationId ||
    identity.actorUserId !== scope.actorUserId
  )
    return false;
  if (createdAt === undefined) return true;
  const created = timestamp(createdAt);
  return (
    Number.isFinite(created) &&
    created >= timestamp(scope.startsAt) &&
    created <= now
  );
}
export function cleanupPendingProfileAllowed(
  profile: Readonly<{
    status: string;
    evaluatedAt: string | null;
    requestLimits: Readonly<Record<string, unknown>>;
  }>,
  claim: Identity,
  scope: CleanupEvaluationScope | null,
  now = Date.now(),
): boolean {
  if (
    profile.status !== "PENDING_EVALUATION" ||
    profile.evaluatedAt !== null ||
    !scope ||
    claim.createdAt === undefined ||
    !cleanupEvaluationApplies(scope, claim, claim.createdAt, now)
  )
    return false;
  const grant = profile.requestLimits.evaluation;
  if (!grant || typeof grant !== "object" || Array.isArray(grant)) return false;
  const record = grant as Record<string, unknown>;
  if (
    !(
      record.organizationId === scope.organizationId &&
      record.actorUserId === scope.actorUserId &&
      timestamp(record.startsAt) === timestamp(scope.startsAt)
    )
  )
    return false;
  if (scope.expiresAt === null) {
    if (record.mode === "COST_CAPPED") {
      return (
        record.expiresAt === null &&
        record.budgetStartsAt === "2026-10-13T07:00:00.000Z" &&
        record.budgetMicros === 7_000_000 &&
        !("maxRequests" in record) &&
        !("priceReviewAt" in record)
      );
    }
    const priceReviewAt = timestamp(record.priceReviewAt);
    return (
      record.expiresAt === null &&
      record.mode === "BUDGET_BOUNDED" &&
      Number.isFinite(priceReviewAt) &&
      now < priceReviewAt
    );
  }
  return timestamp(record.expiresAt) === timestamp(scope.expiresAt);
}
