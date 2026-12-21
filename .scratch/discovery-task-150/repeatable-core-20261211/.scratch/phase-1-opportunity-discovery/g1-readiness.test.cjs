const assert = require("node:assert/strict");
const test = require("node:test");

const { assessG1 } = require("./g1-readiness.cjs");

function allGreenEvidence() {
  return {
    projectRef: "cqgahycxekkmjgowwldo",
    wbs: Object.fromEntries(
      Array.from({ length: 10 }, (_, index) => [`1.${index + 1}`, "DONE"]),
    ),
    repository: {
      dockerRuntimeReferences: 0,
      resetCommands: 0,
      migrationDrift: 0,
      secretLeaks: 0,
    },
    data: {
      sourceAdaptersPassed: 4,
      sourceFixtureRecords: 80,
      provenanceCoverage: 1,
      pageOverlap: 0,
      unapprovedSourceRequests: 0,
      schemaDriftSilentlyAccepted: 0,
      retryLimit: 3,
      opportunities: 749,
      linkedEvidence: 749,
      rawOverwrites: 0,
      duplicateSignals: 0,
      qualificationFixturePassed: 80,
      qualificationFixtureRequired: 80,
      uiUnqualifiedOpportunities: 0,
      coOnlyOpportunities: 0,
      irrelevantConstructionOnlyOpportunities: 0,
      nonTargetSalesTaxOnlyOpportunities: 0,
      fourSourceFixtureOpportunities: 2,
      fourSourceFixtureEvidence: 4,
      lostFixtureEvidence: 0,
      exactDuplicateRate: 0.01,
      highConfidenceMergePrecision: 0.99,
      qualificationSampleSize: 100,
      qualificationSampleRequired: 100,
      qualifiedPrecision: 0.75,
      falsePositiveRate: 0.25,
      readableEvidenceSampleSize: 80,
      brokenReadableEvidenceLinks: 0,
    },
    domain: {
      illegalTransitionSuccesses: 0,
      scoringReplayConsistency: 1,
      llmScoringCalls: 0,
      automaticMerges: 0,
      unauthorizedAutomationSuccesses: 0,
      sourceReplayBusinessEffects: 1,
    },
    security: {
      crossTenantCrudSuccesses: 0,
      rlsFailures: 0,
      openP0P1: 0,
    },
    operations: {
      performanceIterations: 100,
      apiP95Ms: 240,
      traceCoverage: 1,
    },
    ui: {
      e2ePassed: 12,
      e2eRequired: 12,
      viewportCount: 5,
      horizontalOverflow: 0,
      consoleErrors: 0,
      reducedMotion: true,
      keyboard: true,
      wcagCriticalBlockers: 0,
      visualBaselineApproved: true,
    },
    approvals: {
      productOwnerUi: true,
      productOwnerRuntime: true,
    },
    phase2Starts: 0,
    evidenceRefs: Object.fromEntries(
      Array.from({ length: 10 }, (_, index) => [
        `1.${index + 1}`,
        `evidence/wbs-1.${index + 1}.json`,
      ]),
    ),
  };
}

test("missing G1 evidence fails closed", () => {
  const result = assessG1({});

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("PROJECT_REF_MISMATCH"));
  assert.ok(result.failures.includes("WBS_NOT_DONE:1.1"));
  assert.ok(result.failures.includes("PRODUCT_OWNER_UI_APPROVAL_REQUIRED"));
});

test("all quantified G1 conditions produce GO", () => {
  const result = assessG1(allGreenEvidence());

  assert.equal(result.decision, "GO");
  assert.deepEqual(result.failures, []);
  assert.equal(result.metrics.wbsDone, 10);
  assert.equal(result.metrics.e2e, "12/12");
});

test("a P0 tenant-isolation failure cannot be averaged away", () => {
  const result = assessG1({
    ...allGreenEvidence(),
    security: {
      ...allGreenEvidence().security,
      crossTenantCrudSuccesses: 1,
    },
  });

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("CROSS_TENANT_CRUD_ZERO_REQUIRED"));
});

test("the 800ms boundary and missing evidence references are NO_GO", () => {
  const evidence = allGreenEvidence();
  evidence.operations.apiP95Ms = 800;
  delete evidence.evidenceRefs["1.9"];

  const result = assessG1(evidence);

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("API_P95_BELOW_800MS_REQUIRED"));
  assert.ok(result.failures.includes("EVIDENCE_REF_REQUIRED:1.9"));
});

test("missing signage qualification evidence fails closed", () => {
  const evidence = allGreenEvidence();
  delete evidence.data.qualificationFixturePassed;
  delete evidence.data.qualifiedPrecision;

  const result = assessG1(evidence);

  assert.equal(result.decision, "NO_GO");
  assert.ok(
    result.failures.includes("QUALIFICATION_FIXTURE_80_OF_80_REQUIRED"),
  );
  assert.ok(
    result.failures.includes("QUALIFIED_PRECISION_70_PERCENT_REQUIRED"),
  );
});

test("CO-only, duplicates, imprecise merges, or broken evidence links cannot pass G1", () => {
  const evidence = allGreenEvidence();
  evidence.data.coOnlyOpportunities = 1;
  evidence.data.exactDuplicateRate = 0.02;
  evidence.data.highConfidenceMergePrecision = 0.979;
  evidence.data.brokenReadableEvidenceLinks = 1;

  const result = assessG1(evidence);

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("CO_ONLY_OPPORTUNITY_PRESENT"));
  assert.ok(
    result.failures.includes("EXACT_DUPLICATE_RATE_BELOW_2_PERCENT_REQUIRED"),
  );
  assert.ok(
    result.failures.includes(
      "HIGH_CONFIDENCE_MERGE_PRECISION_98_PERCENT_REQUIRED",
    ),
  );
  assert.ok(result.failures.includes("READABLE_EVIDENCE_LINK_FAILURE_PRESENT"));
});

test("four source evidence must remain in two strong intent groups instead of one address-only collapse", () => {
  const evidence = allGreenEvidence();
  evidence.data.fourSourceFixtureOpportunities = 1;

  const result = assessG1(evidence);

  assert.equal(result.decision, "NO_GO");
  assert.ok(
    result.failures.includes(
      "FOUR_SOURCE_FIXTURE_MUST_PRESERVE_TWO_STRONG_INTENTS_FOUR_EVIDENCE",
    ),
  );
});
