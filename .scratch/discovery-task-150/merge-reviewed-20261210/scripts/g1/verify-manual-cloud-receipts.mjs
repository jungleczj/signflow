import { readFile } from "node:fs/promises";

const PROJECT_REF = "cqgahycxekkmjgowwldo";
const REQUIRED_SOURCE_KEYS = [
  "austin.sign_banner_permits",
  "austin.construction_permits.commercial",
  "austin.certificates_of_occupancy",
  "texas.sales_tax_locations.austin",
];

export function verifyManualCloudReceipts(evidence) {
  const failures = [];
  const readOnly = evidence?.readOnly;
  const isolation = evidence?.isolation;

  if (readOnly?.projectRef !== PROJECT_REF)
    failures.push("READ_PROJECT_REF_MISMATCH");
  if (readOnly?.verificationMode !== "READ_ONLY_EXISTING_TENANT")
    failures.push("READ_VERIFICATION_MODE_INVALID");
  if (readOnly?.sourceDefinitions !== REQUIRED_SOURCE_KEYS.length)
    failures.push("READ_FOUR_SOURCE_DEFINITIONS_REQUIRED");
  if (!hasExactHealthySources(readOnly?.sourceHealth))
    failures.push("READ_EXACT_HEALTHY_SOURCE_SET_REQUIRED");
  if (
    !Number.isInteger(readOnly?.opportunities) ||
    readOnly.opportunities < 500
  )
    failures.push("READ_500_OPPORTUNITIES_REQUIRED");
  if (
    !Number.isInteger(readOnly?.linkedEvidence) ||
    readOnly.linkedEvidence < 500
  )
    failures.push("READ_500_LINKED_EVIDENCE_REQUIRED");
  if (readOnly?.rawSnapshotChainVerifiedBySignalForeignKey !== true)
    failures.push("READ_RAW_SNAPSHOT_CHAIN_REQUIRED");
  const candidates = Array.isArray(readOnly?.isolationCandidates)
    ? readOnly.isolationCandidates.filter(isIsolationCandidate)
    : [];
  if (candidates.length === 0)
    failures.push("READ_ISOLATION_CANDIDATE_REQUIRED");

  const performance = readOnly?.performance;
  if (
    !Number.isInteger(performance?.realOpportunityCount) ||
    performance.realOpportunityCount < 500
  )
    failures.push("READ_PERFORMANCE_500_REAL_RECORDS_REQUIRED");
  if (performance?.iterations !== 100)
    failures.push("READ_100_ITERATIONS_REQUIRED");
  if (
    typeof performance?.p95Ms !== "number" ||
    !Number.isFinite(performance.p95Ms) ||
    performance.p95Ms >= 800
  )
    failures.push("READ_P95_BELOW_800MS_REQUIRED");
  if (performance?.traceCoverage !== 1)
    failures.push("READ_TRACE_COVERAGE_REQUIRED");

  if (isolation?.verificationMode !== "READ_ONLY_CROSS_TENANT_ISOLATION")
    failures.push("ISOLATION_VERIFICATION_MODE_INVALID");
  if (
    !nonEmpty(isolation?.alphaOrganizationId) ||
    !nonEmpty(isolation?.betaOrganizationId) ||
    String(isolation.alphaOrganizationId) ===
      String(isolation.betaOrganizationId)
  )
    failures.push("ISOLATION_DISTINCT_ORGANIZATIONS_REQUIRED");
  if (!nonEmpty(isolation?.opportunityId))
    failures.push("ISOLATION_OPPORTUNITY_ID_REQUIRED");
  const selectedCandidate = candidates.find(
    ({ id }) => String(id) === String(isolation?.opportunityId),
  );
  if (nonEmpty(isolation?.opportunityId) && !selectedCandidate)
    failures.push("ISOLATION_OPPORTUNITY_NOT_IN_READ_CANDIDATES");
  if (!isOpportunityState(isolation?.alphaBefore))
    failures.push("ISOLATION_ALPHA_BEFORE_REQUIRED");
  if (
    selectedCandidate &&
    (selectedCandidate.stage !== isolation?.alphaBefore?.stage ||
      selectedCandidate.version !== isolation?.alphaBefore?.version)
  )
    failures.push("ISOLATION_CANDIDATE_STATE_MISMATCH");
  if (!isCrossTenantDenial(isolation?.betaReadDenial))
    failures.push("ISOLATION_BETA_READ_DENIAL_REQUIRED");
  if (!isCrossTenantDenial(isolation?.betaCommandDenial))
    failures.push("ISOLATION_BETA_COMMAND_DENIAL_REQUIRED");
  if (!sameOpportunityState(isolation?.alphaBefore, isolation?.alphaAfter))
    failures.push("ISOLATION_TARGET_CHANGED");
  if (isolation?.successfulStateWrites !== 0)
    failures.push("ISOLATION_SUCCESSFUL_WRITE_FORBIDDEN");

  return failures;
}

function hasExactHealthySources(rows) {
  if (!Array.isArray(rows) || rows.length !== REQUIRED_SOURCE_KEYS.length)
    return false;
  const actual = new Set(
    rows
      .filter(({ status }) => status === "HEALTHY")
      .map(({ sourceKey }) => sourceKey),
  );
  return (
    actual.size === REQUIRED_SOURCE_KEYS.length &&
    REQUIRED_SOURCE_KEYS.every((sourceKey) => actual.has(sourceKey))
  );
}

function isOpportunityState(value) {
  return (
    nonEmpty(value?.stage) &&
    Number.isInteger(value?.version) &&
    value.version >= 1
  );
}

function isIsolationCandidate(value) {
  return (
    nonEmpty(value?.id) &&
    (value?.stage === "NEW" || value?.stage === "REVIEW") &&
    isOpportunityState(value)
  );
}

function sameOpportunityState(before, after) {
  return (
    isOpportunityState(before) &&
    isOpportunityState(after) &&
    after.stage === before.stage &&
    after.version === before.version
  );
}

function isCrossTenantDenial(result) {
  return (
    (result?.status === 403 || result?.status === 404) &&
    result?.tracePresent === true
  );
}

function nonEmpty(value) {
  return (
    (typeof value === "string" || typeof value === "number") &&
    String(value).trim() !== ""
  );
}

if (import.meta.main) {
  if (!process.env.G1_MANUAL_CLOUD_EVIDENCE_PATH)
    throw new Error("G1_MANUAL_CLOUD_EVIDENCE_PATH_REQUIRED");
  const evidence = JSON.parse(
    await readFile(process.env.G1_MANUAL_CLOUD_EVIDENCE_PATH, "utf8"),
  );
  const failures = verifyManualCloudReceipts(evidence);
  if (failures.length) throw new Error(failures.join("\n"));
  console.log("G1 manual cloud receipt gate passed.");
}
