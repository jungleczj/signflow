import { expect, it } from "vitest";
import {
  cleanupEvaluationScope,
  cleanupEvaluationApplies,
  cleanupPendingProfileAllowed,
} from "./cleanup-evaluation";

const now = Date.parse("2026-10-11T06:00:00Z");
const scope = {
  organizationId: "7",
  actorUserId: "00000000-0000-4000-8000-000000000001",
  startsAt: "2026-10-11T05:00:00Z",
  expiresAt: "2026-10-12T05:00:00Z",
};
const environment = {
  CLEANUP_EVALUATION_ENABLED: "1",
  CLEANUP_EVALUATION_ORGANIZATION_ID: scope.organizationId,
  CLEANUP_EVALUATION_ACTOR_USER_ID: scope.actorUserId,
  CLEANUP_EVALUATION_STARTS_AT: scope.startsAt,
  CLEANUP_EVALUATION_EXPIRES_AT: scope.expiresAt,
};
it("requires an explicit complete bounded scope rather than key presence or global enablement", () => {
  expect(cleanupEvaluationScope({}, now)).toBeNull();
  expect(
    cleanupEvaluationScope(
      { ...environment, CLEANUP_EVALUATION_ACTOR_USER_ID: "" },
      now,
    ),
  ).toBeNull();
  expect(
    cleanupEvaluationScope(
      { ...environment, CLEANUP_EVALUATION_EXPIRES_AT: "2026-11-11T06:00:00Z" },
      now,
    ),
  ).toBeNull();
  expect(cleanupEvaluationScope(environment, now)).toEqual(scope);
});
it("rejects other actors, other tenants, expired authorization and historical jobs", () => {
  expect(
    cleanupEvaluationApplies(scope, scope, "2026-10-11T05:01:00Z", now),
  ).toBe(true);
  expect(
    cleanupEvaluationApplies(
      scope,
      { ...scope, organizationId: "8" },
      scope.startsAt,
      now,
    ),
  ).toBe(false);
  expect(
    cleanupEvaluationApplies(
      scope,
      { ...scope, actorUserId: "00000000-0000-4000-8000-000000000002" },
      scope.startsAt,
      now,
    ),
  ).toBe(false);
  expect(
    cleanupEvaluationApplies(scope, scope, "2026-10-10T05:00:00Z", now),
  ).toBe(false);
  expect(
    cleanupEvaluationApplies(
      scope,
      scope,
      scope.startsAt,
      Date.parse(scope.expiresAt),
    ),
  ).toBe(false);
});
it("accepts pending profiles only with matching Registry authorization and never fabricates approval", () => {
  const profile = {
    status: "PENDING_EVALUATION",
    evaluatedAt: null,
    requestLimits: { evaluation: scope },
  };
  const claim = { ...scope, createdAt: "2026-10-11T05:01:00Z" };
  expect(cleanupPendingProfileAllowed(profile, claim, scope, now)).toBe(true);
  expect(profile.status).toBe("PENDING_EVALUATION");
  expect(profile.evaluatedAt).toBeNull();
  expect(cleanupPendingProfileAllowed(profile, claim, null, now)).toBe(false);
  expect(
    cleanupPendingProfileAllowed(
      { ...profile, status: "DISABLED" },
      claim,
      scope,
      now,
    ),
  ).toBe(false);
  expect(
    cleanupPendingProfileAllowed(
      { ...profile, requestLimits: {} },
      claim,
      scope,
      now,
    ),
  ).toBe(false);
  expect(
    cleanupPendingProfileAllowed(
      {
        ...profile,
        requestLimits: {
          evaluation: { ...scope, startsAt: "2026-10-11T04:00:00Z" },
        },
      },
      claim,
      scope,
      now,
    ),
  ).toBe(false);
});

const noExpiryScope = { ...scope, expiresAt: null };
const later = Date.parse("2026-10-15T06:00:00Z");
const noExpiryEnvironment = {
  ...environment,
  CLEANUP_EVALUATION_NO_EXPIRY: "1",
  CLEANUP_EVALUATION_EXPIRES_AT: "",
};
const budgetGrant = {
  ...noExpiryScope,
  mode: "BUDGET_BOUNDED",
  priceReviewAt: "2027-01-01T00:00:00.000Z",
  maxRequests: 5,
};
const costCappedGrant = {
  ...noExpiryScope,
  mode: "COST_CAPPED",
  budgetStartsAt: "2026-10-13T07:00:00.000Z",
  budgetMicros: 7_000_000,
};
it("explicitly enables a no-expiry scope beyond 24 hours with the original start", () => {
  expect(cleanupEvaluationScope(noExpiryEnvironment, later)).toEqual(
    noExpiryScope,
  );
  expect(
    cleanupEvaluationScope(
      { ...noExpiryEnvironment, CLEANUP_EVALUATION_EXPIRES_AT: undefined },
      later,
    ),
  ).toEqual(noExpiryScope);
});
it("never infers no expiry from a missing or malformed end and rejects conflicting configuration", () => {
  for (const expiresAt of [undefined, "", "invalid"]) {
    expect(
      cleanupEvaluationScope(
        { ...environment, CLEANUP_EVALUATION_EXPIRES_AT: expiresAt },
        now,
      ),
    ).toBeNull();
  }
  for (const expiresAt of [scope.expiresAt, "invalid", " "]) {
    expect(
      cleanupEvaluationScope(
        { ...noExpiryEnvironment, CLEANUP_EVALUATION_EXPIRES_AT: expiresAt },
        now,
      ),
    ).toBeNull();
  }
  expect(
    cleanupEvaluationScope(
      { ...noExpiryEnvironment, CLEANUP_EVALUATION_NO_EXPIRY: "true" },
      now,
    ),
  ).toBeNull();
});
it("keeps identity, start and job creation guards for a no-expiry scope", () => {
  expect(
    cleanupEvaluationApplies(noExpiryScope, scope, scope.startsAt, later),
  ).toBe(true);
  for (const identity of [
    { ...scope, organizationId: "8" },
    { ...scope, actorUserId: "00000000-0000-4000-8000-000000000002" },
  ]) {
    expect(
      cleanupEvaluationApplies(noExpiryScope, identity, scope.startsAt, later),
    ).toBe(false);
  }
  for (const createdAt of [
    "2026-10-11T04:59:59Z",
    "2026-10-15T06:00:01Z",
    "invalid",
  ]) {
    expect(
      cleanupEvaluationApplies(noExpiryScope, scope, createdAt, later),
    ).toBe(false);
  }
  expect(
    cleanupEvaluationApplies(
      noExpiryScope,
      scope,
      undefined,
      Date.parse("2026-10-11T04:59:59Z"),
    ),
  ).toBe(false);
  expect(
    cleanupEvaluationScope(
      { ...noExpiryEnvironment, CLEANUP_EVALUATION_STARTS_AT: "invalid" },
      later,
    ),
  ).toBeNull();
});
it("authorizes a pending budget profile without changing its production approval", () => {
  const profile = {
    status: "PENDING_EVALUATION",
    evaluatedAt: null,
    requestLimits: { evaluation: budgetGrant },
  };
  const claim = { ...scope, createdAt: "2026-10-15T05:01:00Z" };
  expect(
    cleanupPendingProfileAllowed(profile, claim, noExpiryScope, later),
  ).toBe(true);
  expect(profile.status).toBe("PENDING_EVALUATION");
  expect(profile.evaluatedAt).toBeNull();
});
it("requires an explicitly null Registry end, budget mode and a future Registry price review", () => {
  const claim = { ...scope, createdAt: "2026-10-15T05:01:00Z" };
  for (const grant of [
    { ...budgetGrant, expiresAt: undefined },
    { ...budgetGrant, expiresAt: "invalid" },
    { ...budgetGrant, expiresAt: scope.expiresAt },
    { ...budgetGrant, mode: undefined },
    { ...budgetGrant, mode: "TIME_BOUNDED" },
    { ...budgetGrant, priceReviewAt: undefined },
    { ...budgetGrant, priceReviewAt: null },
    { ...budgetGrant, priceReviewAt: "invalid" },
    { ...budgetGrant, priceReviewAt: "2026-10-15T06:00:00Z" },
    { ...budgetGrant, priceReviewAt: "2026-10-14T06:00:00Z" },
    { ...budgetGrant, startsAt: "2026-10-11T04:00:00Z" },
    { ...budgetGrant, organizationId: "8" },
    { ...budgetGrant, actorUserId: "00000000-0000-4000-8000-000000000002" },
  ]) {
    expect(
      cleanupPendingProfileAllowed(
        {
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
          requestLimits: { evaluation: grant },
        },
        claim,
        noExpiryScope,
        later,
      ),
    ).toBe(false);
  }
});
it("uses the Registry price review rather than a global hardcoded deadline", () => {
  const time = Date.parse("2027-02-01T06:00:00Z");
  expect(
    cleanupPendingProfileAllowed(
      {
        status: "PENDING_EVALUATION",
        evaluatedAt: null,
        requestLimits: {
          evaluation: {
            ...budgetGrant,
            priceReviewAt: "2027-04-01T00:00:00.000Z",
          },
        },
      },
      { ...scope, createdAt: "2027-02-01T05:01:00Z" },
      noExpiryScope,
      time,
    ),
  ).toBe(true);
});
it("accepts only the explicit seven-dollar cost-capped grant without a count or calendar expiry", () => {
  const future = Date.parse("2028-01-01T06:00:00Z");
  const claim = { ...scope, createdAt: "2028-01-01T05:01:00Z" };
  const profile = (evaluation: Record<string, unknown>) => ({
    status: "PENDING_EVALUATION",
    evaluatedAt: null,
    requestLimits: { evaluation },
  });
  expect(
    cleanupPendingProfileAllowed(
      profile(costCappedGrant),
      claim,
      noExpiryScope,
      future,
    ),
  ).toBe(true);
  for (const grant of [
    { ...costCappedGrant, budgetMicros: 5_000_000 },
    { ...costCappedGrant, budgetMicros: 6_000_000 },
    { ...costCappedGrant, budgetMicros: 7_000_001 },
    { ...costCappedGrant, budgetMicros: undefined },
    { ...costCappedGrant, budgetStartsAt: undefined },
    { ...costCappedGrant, budgetStartsAt: "2026-10-13T00:00:00.000Z" },
    { ...costCappedGrant, expiresAt: "2028-01-02T00:00:00Z" },
    { ...costCappedGrant, organizationId: "8" },
    { ...costCappedGrant, actorUserId: "00000000-0000-4000-8000-000000000002" },
  ]) {
    expect(
      cleanupPendingProfileAllowed(
        profile(grant),
        claim,
        noExpiryScope,
        future,
      ),
    ).toBe(false);
  }
});
