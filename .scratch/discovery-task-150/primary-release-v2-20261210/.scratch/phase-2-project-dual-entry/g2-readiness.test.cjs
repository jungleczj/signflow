const assert = require("node:assert/strict");
const test = require("node:test");

const { assessG2 } = require("./g2-readiness.cjs");

function greenEvidence() {
  return {
    projectRef: "cqgahycxekkmjgowwldo",
    wbs: Object.fromEntries(
      Array.from({ length: 8 }, (_, index) => [`2.${index + 1}`, "DONE"]),
    ),
    evidenceRefs: Object.fromEntries(
      Array.from({ length: 8 }, (_, index) => [
        `2.${index + 1}`,
        `evidence/2.${index + 1}.json`,
      ]),
    ),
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
      projectMigrationApplied: true,
      workflowMigrationApplied: true,
      mapAssetMigrationApplied: true,
      privateMapBucketConfigured: true,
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
      surveyEvents: 1,
      conceptEvents: 1,
      pricingFrozenEvents: 1,
      proposalPublishedEvents: 1,
      reopenArtifactsRecovered: 3,
      prematureHandoffSuccesses: 0,
      mapAssetUploads: 1,
      mapAssetReopenRecovered: 1,
      crossTenantAssetReadSuccesses: 0,
    },
    operations: {
      performanceIterations: 100,
      createP95Ms: 250,
      successRate: 1,
      traceCoverage: 1,
    },
    ui: {
      localE2ePassed: 11,
      localE2eRequired: 11,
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

test("all eleven current local Project journeys are required", () => {
  const evidence = greenEvidence();
  evidence.ui.localE2ePassed = 10;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("LOCAL_E2E_11_OF_11_REQUIRED"));
});

test("both the Project base and workflow command migrations are required", () => {
  const evidence = greenEvidence();
  evidence.database.workflowMigrationApplied = false;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("WORKFLOW_MIGRATION_UNVERIFIED"));
});

test("private Project map storage migration, bucket and reopen evidence are required", () => {
  const evidence = greenEvidence();
  evidence.database.mapAssetMigrationApplied = false;
  evidence.database.privateMapBucketConfigured = false;
  evidence.behavior.mapAssetReopenRecovered = 0;
  evidence.behavior.crossTenantAssetReadSuccesses = 1;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("MAP_ASSET_MIGRATION_UNVERIFIED"));
  assert.ok(result.failures.includes("PRIVATE_MAP_BUCKET_UNVERIFIED"));
  assert.ok(result.failures.includes("MAP_ASSET_REOPEN_EVIDENCE_REQUIRED"));
  assert.ok(
    result.failures.includes("CROSS_TENANT_ASSET_READ_SUCCESS_PRESENT"),
  );
});

test("20 attempts must converge to one Project and one active origin link", () => {
  const evidence = greenEvidence();
  evidence.behavior.conversionProjectIds = 2;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("REAL_CONVERSION_20_TO_1_REQUIRED"));
});

test("persisted workflow evidence and premature Handoff rejection are required", () => {
  const evidence = greenEvidence();
  evidence.behavior.reopenArtifactsRecovered = 2;
  evidence.behavior.prematureHandoffSuccesses = 1;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("WORKFLOW_REOPEN_EVIDENCE_REQUIRED"));
  assert.ok(result.failures.includes("PREMATURE_HANDOFF_SUCCESS_PRESENT"));
});

test("the 500ms boundary is exclusive", () => {
  const evidence = greenEvidence();
  evidence.operations.createP95Ms = 500;
  const result = assessG2(evidence);
  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("CREATE_P95_BELOW_500MS_REQUIRED"));
});
