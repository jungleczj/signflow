const assert = require("node:assert/strict");
const test = require("node:test");

const { assessG2 } = require("./g2-readiness.cjs");

function greenEvidence() {
  return {
    projectRef: "cqgahycxekkmjgowwldo",
    wbs: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`2.${index + 1}`, "DONE"])),
    evidenceRefs: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`2.${index + 1}`, `evidence/2.${index + 1}.json`])),
    contracts: {
      originsPassed: 3,
      manualWithoutOpportunity: true,
      workflowCoreVerticalImports: 0,
      signageRegistration: true,
      stageEventConsistency: 1,
    },
    database: {
      migrationComposition: true,
      remoteMigrationApplied: true,
      catalogVerification: true,
    },
    behavior: {
      conversionAttempts: 20,
      conversionProjectIds: 1,
      activeOriginLinks: 1,
      provenanceCoverage: 1,
      linkProjectIdChanges: 0,
      linkAuditCoverage: 1,
      crossTenantSuccesses: 0,
      unauthenticatedWriteSuccesses: 0,
    },
    operations: {
      performanceIterations: 100,
      createP95Ms: 250,
      successRate: 1,
      traceCoverage: 1,
    },
    ui: {
      localE2ePassed: 8,
      localE2eRequired: 8,
      viewportCount: 5,
      horizontalOverflow: 0,
      navigationOffsetFailures: 0,
      consoleErrors: 0,
      keyboard: true,
      reducedMotion: true,
      wcagCriticalBlockers: 0,
      fourBeforeFiveAfter: true,
      productOwnerApproved: true,
    },
    approvals: { runtime: true },
    phase3Starts: 0,
  };
}

test("missing G2 evidence fails closed", () => {
  const result = assessG2({});
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("REMOTE_MIGRATION_UNVERIFIED"));
  assert.ok(result.failures.includes("REAL_CONVERSION_20_TO_1_REQUIRED"));
});

test("all quantified G2 conditions produce GO", () => {
  const result = assessG2(greenEvidence());
  assert.equal(result.decision, "GO");
  assert.deepEqual(result.failures, []);
  assert.equal(result.metrics.wbsDone, 8);
});

test("local UI success cannot replace cloud isolation or migration evidence", () => {
  const evidence = greenEvidence();
  evidence.database.remoteMigrationApplied = false;
  evidence.behavior.crossTenantSuccesses = null;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("REMOTE_MIGRATION_UNVERIFIED"));
  assert.ok(result.failures.includes("CROSS_TENANT_SUCCESS_ZERO_REQUIRED"));
});

test("20 attempts must converge to one Project and one active origin link", () => {
  const evidence = greenEvidence();
  evidence.behavior.conversionProjectIds = 2;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("REAL_CONVERSION_20_TO_1_REQUIRED"));
});

test("the 500ms boundary is exclusive", () => {
  const evidence = greenEvidence();
  evidence.operations.createP95Ms = 500;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("CREATE_P95_BELOW_500MS_REQUIRED"));
});
