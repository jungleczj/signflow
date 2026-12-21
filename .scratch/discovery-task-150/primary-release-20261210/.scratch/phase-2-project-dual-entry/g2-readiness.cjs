const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const PROJECT_REF = "cqgahycxekkmjgowwldo";
const REQUIRED_WBS = Array.from({ length: 8 }, (_, index) => `2.${index + 1}`);

function assessG2(evidence) {
  const failures = [];
  const add = (condition, code) => {
    if (!condition) failures.push(code);
  };

  add(evidence?.projectRef === PROJECT_REF, "PROJECT_REF_MISMATCH");
  for (const wbs of REQUIRED_WBS) {
    add(evidence?.wbs?.[wbs] === "DONE", `WBS_NOT_DONE:${wbs}`);
    add(
      nonEmpty(evidence?.evidenceRefs?.[wbs]),
      `EVIDENCE_REF_REQUIRED:${wbs}`,
    );
  }

  const contracts = evidence?.contracts;
  add(contracts?.originsPassed === 3, "THREE_ORIGIN_CONTRACTS_REQUIRED");
  add(
    contracts?.manualWithoutOpportunity === true,
    "MANUAL_PROJECT_MUST_NOT_REQUIRE_OPPORTUNITY",
  );
  add(
    contracts?.workflowCoreVerticalImports === 0,
    "WORKFLOW_CORE_VERTICAL_EDGE_PRESENT",
  );
  add(contracts?.signageRegistration === true, "SIGNAGE_REGISTRATION_REQUIRED");
  add(
    contracts?.stageEventConsistency === 1,
    "STAGE_EVENT_CONSISTENCY_REQUIRED",
  );

  const database = evidence?.database;
  add(
    database?.migrationComposition === true,
    "MIGRATION_COMPOSITION_REQUIRED",
  );
  add(database?.remoteMigrationApplied === true, "REMOTE_MIGRATION_UNVERIFIED");
  add(
    database?.projectMigrationApplied === true,
    "PROJECT_MIGRATION_UNVERIFIED",
  );
  add(
    database?.workflowMigrationApplied === true,
    "WORKFLOW_MIGRATION_UNVERIFIED",
  );
  add(
    database?.mapAssetMigrationApplied === true,
    "MAP_ASSET_MIGRATION_UNVERIFIED",
  );
  add(
    database?.privateMapBucketConfigured === true,
    "PRIVATE_MAP_BUCKET_UNVERIFIED",
  );
  add(database?.catalogVerification === true, "REMOTE_CATALOG_UNVERIFIED");

  const behavior = evidence?.behavior;
  add(
    behavior?.conversionAttempts === 20 &&
      behavior?.conversionProjectIds === 1 &&
      behavior?.activeOriginLinks === 1,
    "REAL_CONVERSION_20_TO_1_REQUIRED",
  );
  add(behavior?.provenanceCoverage === 1, "PROVENANCE_100_PERCENT_REQUIRED");
  add(behavior?.linkProjectIdChanges === 0, "LINK_MUST_PRESERVE_PROJECT_ID");
  add(behavior?.linkAuditCoverage === 1, "LINK_AUDIT_COVERAGE_REQUIRED");
  add(
    behavior?.crossTenantSuccesses === 0,
    "CROSS_TENANT_SUCCESS_ZERO_REQUIRED",
  );
  add(
    behavior?.unauthenticatedWriteSuccesses === 0,
    "UNAUTHENTICATED_WRITE_SUCCESS_PRESENT",
  );
  add(
    behavior?.surveyEvents === 1 &&
      behavior?.conceptEvents === 1 &&
      behavior?.pricingFrozenEvents === 1 &&
      behavior?.proposalPublishedEvents === 1,
    "WORKFLOW_EVENT_EVIDENCE_REQUIRED",
  );
  add(
    behavior?.reopenArtifactsRecovered === 3,
    "WORKFLOW_REOPEN_EVIDENCE_REQUIRED",
  );
  add(
    behavior?.prematureHandoffSuccesses === 0,
    "PREMATURE_HANDOFF_SUCCESS_PRESENT",
  );
  add(behavior?.mapAssetUploads === 1, "REAL_MAP_ASSET_UPLOAD_REQUIRED");
  add(
    behavior?.mapAssetReopenRecovered === 1,
    "MAP_ASSET_REOPEN_EVIDENCE_REQUIRED",
  );
  add(
    behavior?.crossTenantAssetReadSuccesses === 0,
    "CROSS_TENANT_ASSET_READ_SUCCESS_PRESENT",
  );

  const operations = evidence?.operations;
  add(
    operations?.performanceIterations === 100,
    "CREATE_PERFORMANCE_100_REQUIRED",
  );
  add(
    typeof operations?.createP95Ms === "number" && operations.createP95Ms < 500,
    "CREATE_P95_BELOW_500MS_REQUIRED",
  );
  add(operations?.successRate === 1, "CREATE_SUCCESS_100_PERCENT_REQUIRED");
  add(operations?.traceCoverage === 1, "TRACE_COVERAGE_REQUIRED");

  const ui = evidence?.ui;
  add(
    ui?.localE2ePassed === 11 && ui?.localE2eRequired === 11,
    "LOCAL_E2E_11_OF_11_REQUIRED",
  );
  add(ui?.viewportCount === 5, "FIVE_VIEWPORTS_REQUIRED");
  add(ui?.horizontalOverflow === 0, "HORIZONTAL_OVERFLOW_PRESENT");
  add(ui?.navigationOffsetFailures === 0, "FIXED_NAVIGATION_FAILURE_PRESENT");
  add(ui?.consoleErrors === 0, "CONSOLE_ERROR_PRESENT");
  add(ui?.keyboard === true, "KEYBOARD_EVIDENCE_REQUIRED");
  add(ui?.reducedMotion === true, "REDUCED_MOTION_EVIDENCE_REQUIRED");
  add(ui?.wcagCriticalBlockers === 0, "WCAG_CRITICAL_BLOCKER_PRESENT");
  add(ui?.fourBeforeFiveAfter === true, "FOUR_PLUS_ONE_NAVIGATION_REQUIRED");
  add(ui?.productOwnerApproved === true, "PRODUCT_OWNER_UI_APPROVAL_REQUIRED");

  add(
    evidence?.approvals?.runtime === true,
    "PRODUCT_OWNER_RUNTIME_APPROVAL_REQUIRED",
  );
  add(evidence?.phase3Starts === 0, "PHASE_3_STARTED_BEFORE_G2");

  return Object.freeze({
    decision: failures.length === 0 ? "GO" : "NO_GO",
    failures: Object.freeze(failures),
    metrics: Object.freeze({
      wbsDone: REQUIRED_WBS.filter((wbs) => evidence?.wbs?.[wbs] === "DONE")
        .length,
      origins: contracts?.originsPassed ?? null,
      localE2e: `${ui?.localE2ePassed ?? 0}/${ui?.localE2eRequired ?? 11}`,
      conversion: `${behavior?.conversionAttempts ?? 0}→${behavior?.conversionProjectIds ?? "?"}`,
      createP95Ms: operations?.createP95Ms ?? null,
      viewports: ui?.viewportCount ?? null,
    }),
  });
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

if (require.main === module) {
  const evidencePath = resolve(
    process.env.G2_EVIDENCE_PATH ??
      ".scratch/phase-2-project-dual-entry/g2-evidence.candidate.json",
  );
  const result = assessG2(JSON.parse(readFileSync(evidencePath, "utf8")));
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.decision !== "GO") process.exitCode = 1;
}

module.exports = { assessG2 };
