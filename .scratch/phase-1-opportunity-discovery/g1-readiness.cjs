const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const PROJECT_REF = "cqgahycxekkmjgowwldo";
const REQUIRED_WBS = Array.from({ length: 10 }, (_, index) => `1.${index + 1}`);

function assessG1(evidence) {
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

  const repository = evidence?.repository;
  add(
    repository?.dockerRuntimeReferences === 0,
    "DOCKER_RUNTIME_REFERENCE_PRESENT",
  );
  add(repository?.resetCommands === 0, "RESET_COMMAND_PRESENT");
  add(repository?.migrationDrift === 0, "MIGRATION_DRIFT_PRESENT");
  add(repository?.secretLeaks === 0, "SECRET_LEAK_PRESENT");

  const data = evidence?.data;
  add(data?.sourceAdaptersPassed === 4, "FOUR_SOURCE_ADAPTERS_REQUIRED");
  add(data?.sourceFixtureRecords >= 80, "SOURCE_FIXTURE_4X20_REQUIRED");
  add(data?.provenanceCoverage === 1, "PROVENANCE_COVERAGE_REQUIRED");
  add(data?.pageOverlap === 0, "SOURCE_PAGE_OVERLAP_PRESENT");
  add(
    data?.unapprovedSourceRequests === 0,
    "UNAPPROVED_SOURCE_REQUEST_PRESENT",
  );
  add(
    data?.schemaDriftSilentlyAccepted === 0,
    "SCHEMA_DRIFT_SILENTLY_ACCEPTED",
  );
  add(
    Number.isInteger(data?.retryLimit) && data.retryLimit <= 3,
    "RETRY_LIMIT_EXCEEDED",
  );
  add(data?.opportunities >= 500, "REAL_OPPORTUNITY_COUNT_BELOW_500");
  add(data?.linkedEvidence >= 500, "LINKED_EVIDENCE_COUNT_BELOW_500");
  add(data?.rawOverwrites === 0, "RAW_SNAPSHOT_OVERWRITE_PRESENT");
  add(data?.duplicateSignals === 0, "DUPLICATE_SIGNAL_PRESENT");
  add(
    data?.qualificationFixtureRequired === 80 &&
      data?.qualificationFixturePassed === 80,
    "QUALIFICATION_FIXTURE_80_OF_80_REQUIRED",
  );
  add(
    data?.uiUnqualifiedOpportunities === 0,
    "UI_UNQUALIFIED_OPPORTUNITY_PRESENT",
  );
  add(data?.coOnlyOpportunities === 0, "CO_ONLY_OPPORTUNITY_PRESENT");
  add(
    data?.irrelevantConstructionOnlyOpportunities === 0,
    "IRRELEVANT_CONSTRUCTION_OPPORTUNITY_PRESENT",
  );
  add(
    data?.nonTargetSalesTaxOnlyOpportunities === 0,
    "NON_TARGET_SALES_TAX_OPPORTUNITY_PRESENT",
  );
  add(
    data?.fourSourceFixtureOpportunities === 2 &&
      data?.fourSourceFixtureEvidence === 4 &&
      data?.lostFixtureEvidence === 0,
    "FOUR_SOURCE_FIXTURE_MUST_PRESERVE_TWO_STRONG_INTENTS_FOUR_EVIDENCE",
  );
  add(
    typeof data?.exactDuplicateRate === "number" &&
      data.exactDuplicateRate < 0.02,
    "EXACT_DUPLICATE_RATE_BELOW_2_PERCENT_REQUIRED",
  );
  add(
    typeof data?.highConfidenceMergePrecision === "number" &&
      data.highConfidenceMergePrecision >= 0.98,
    "HIGH_CONFIDENCE_MERGE_PRECISION_98_PERCENT_REQUIRED",
  );
  add(
    Number.isInteger(data?.qualificationSampleRequired) &&
      data.qualificationSampleRequired > 0 &&
      data?.qualificationSampleSize === data.qualificationSampleRequired,
    "QUALIFICATION_SAMPLE_COMPLETE_REQUIRED",
  );
  add(
    typeof data?.qualifiedPrecision === "number" &&
      data.qualifiedPrecision >= 0.7,
    "QUALIFIED_PRECISION_70_PERCENT_REQUIRED",
  );
  add(
    typeof data?.falsePositiveRate === "number" &&
      data.falsePositiveRate <= 0.3,
    "FALSE_POSITIVE_RATE_MAX_30_PERCENT_REQUIRED",
  );
  add(
    data?.readableEvidenceSampleSize >= 80,
    "READABLE_EVIDENCE_4X20_REQUIRED",
  );
  add(
    data?.brokenReadableEvidenceLinks === 0,
    "READABLE_EVIDENCE_LINK_FAILURE_PRESENT",
  );

  const domain = evidence?.domain;
  add(
    domain?.illegalTransitionSuccesses === 0,
    "ILLEGAL_TRANSITION_SUCCESS_PRESENT",
  );
  add(
    domain?.scoringReplayConsistency === 1,
    "SCORING_REPLAY_CONSISTENCY_REQUIRED",
  );
  add(domain?.llmScoringCalls === 0, "LLM_SCORING_CALL_PRESENT");
  add(domain?.automaticMerges === 0, "AUTOMATIC_MERGE_PRESENT");
  add(
    domain?.unauthorizedAutomationSuccesses === 0,
    "UNAUTHORIZED_AUTOMATION_SUCCESS_PRESENT",
  );
  add(
    domain?.sourceReplayBusinessEffects === 1,
    "SOURCE_IDEMPOTENT_REPLAY_REQUIRED",
  );

  const security = evidence?.security;
  add(
    security?.crossTenantCrudSuccesses === 0,
    "CROSS_TENANT_CRUD_ZERO_REQUIRED",
  );
  add(security?.rlsFailures === 0, "RLS_FAILURE_PRESENT");
  add(security?.openP0P1 === 0, "OPEN_P0_P1_PRESENT");

  const operations = evidence?.operations;
  add(operations?.performanceIterations === 100, "API_100_ITERATIONS_REQUIRED");
  add(
    typeof operations?.apiP95Ms === "number" && operations.apiP95Ms < 800,
    "API_P95_BELOW_800MS_REQUIRED",
  );
  add(operations?.traceCoverage === 1, "TRACE_COVERAGE_REQUIRED");

  const ui = evidence?.ui;
  add(ui?.e2ePassed === 12 && ui?.e2eRequired === 12, "E2E_12_OF_12_REQUIRED");
  add(ui?.viewportCount === 5, "FIVE_VIEWPORTS_REQUIRED");
  add(ui?.horizontalOverflow === 0, "HORIZONTAL_OVERFLOW_PRESENT");
  add(ui?.consoleErrors === 0, "CONSOLE_ERROR_PRESENT");
  add(ui?.reducedMotion === true, "REDUCED_MOTION_EVIDENCE_REQUIRED");
  add(ui?.keyboard === true, "KEYBOARD_EVIDENCE_REQUIRED");
  add(ui?.wcagCriticalBlockers === 0, "WCAG_CRITICAL_BLOCKER_PRESENT");
  add(ui?.visualBaselineApproved === true, "VISUAL_BASELINE_APPROVAL_REQUIRED");

  add(
    evidence?.approvals?.productOwnerUi === true,
    "PRODUCT_OWNER_UI_APPROVAL_REQUIRED",
  );
  add(
    evidence?.approvals?.productOwnerRuntime === true,
    "PRODUCT_OWNER_RUNTIME_APPROVAL_REQUIRED",
  );
  add(evidence?.phase2Starts === 0, "PHASE_2_STARTED_BEFORE_G1");

  return Object.freeze({
    decision: failures.length === 0 ? "GO" : "NO_GO",
    failures: Object.freeze(failures),
    metrics: Object.freeze({
      wbsDone: REQUIRED_WBS.filter((wbs) => evidence?.wbs?.[wbs] === "DONE")
        .length,
      sources: data?.sourceAdaptersPassed ?? null,
      opportunities: data?.opportunities ?? null,
      linkedEvidence: data?.linkedEvidence ?? null,
      qualificationFixture: `${data?.qualificationFixturePassed ?? 0}/${data?.qualificationFixtureRequired ?? 80}`,
      qualifiedPrecision: data?.qualifiedPrecision ?? null,
      falsePositiveRate: data?.falsePositiveRate ?? null,
      e2e: `${ui?.e2ePassed ?? 0}/${ui?.e2eRequired ?? 12}`,
      apiP95Ms: operations?.apiP95Ms ?? null,
    }),
  });
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

if (require.main === module) {
  const evidencePath = resolve(
    process.env.G1_EVIDENCE_PATH ??
      ".scratch/phase-1-opportunity-discovery/g1-evidence.candidate.json",
  );
  const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
  const result = assessG1(evidence);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.decision !== "GO") process.exitCode = 1;
}

module.exports = { assessG1 };
