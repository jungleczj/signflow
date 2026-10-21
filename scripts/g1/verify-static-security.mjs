import { readFile } from "node:fs/promises";

const OPPORTUNITY_TABLES = [
  ["supabase/schemas/10_source_registry.sql", "source_definitions"],
  ["supabase/schemas/11_signal_evidence.sql", "signals"],
  ["supabase/schemas/12_opportunity.sql", "opportunities"],
  ["supabase/schemas/12_opportunity.sql", "opportunity_signals"],
  ["supabase/schemas/13_review.sql", "opportunity_review_events"],
  ["supabase/schemas/21_source_health.sql", "source_health"],
  ["supabase/schemas/22_review_scoring.sql", "opportunity_score_versions"],
  ["supabase/schemas/22_review_scoring.sql", "opportunity_operation_events"],
];

const REQUIRED_CLOUD_CONTRACTS = [
  "supabase/tests/identity.contract.sql",
  "supabase/tests/opportunity_invariants.contract.sql",
  "supabase/tests/ingestion_idempotency.contract.sql",
  "supabase/tests/review_audit.contract.sql",
];

function tablePattern(table) {
  return new RegExp(
    `create table app\\.${table}\\s*\\(([\\s\\S]*?)\\n\\);`,
    "i",
  );
}

export async function checkStaticOpportunitySecurity(read = readFile) {
  const findings = [];
  const cache = new Map();
  async function source(path) {
    if (!cache.has(path)) cache.set(path, await read(path, "utf8"));
    return cache.get(path);
  }

  for (const [path, table] of OPPORTUNITY_TABLES) {
    const sql = await source(path);
    const definition = sql.match(tablePattern(table))?.[1] ?? "";
    if (!/organization_id\s+bigint\s+not null/i.test(definition)) {
      findings.push(`ORGANIZATION_ID_REQUIRED:${table}`);
    }
    if (
      !new RegExp(
        `alter table app\\.${table} enable row level security`,
        "i",
      ).test(sql)
    ) {
      findings.push(`RLS_ENABLED_REQUIRED:${table}`);
    }
    if (
      !new RegExp(
        `alter table app\\.${table} force row level security`,
        "i",
      ).test(sql)
    ) {
      findings.push(`RLS_FORCED_REQUIRED:${table}`);
    }
    const policy = new RegExp(
      `create policy [\\w_]+\\s+on app\\.${table}[\\s\\S]*?to authenticated[\\s\\S]*?has_active_membership`,
      "i",
    );
    if (!policy.test(sql)) findings.push(`MEMBERSHIP_POLICY_REQUIRED:${table}`);
  }

  for (const contract of REQUIRED_CLOUD_CONTRACTS) {
    try {
      const sql = await source(contract);
      if (!/extensions\.plan\(/.test(sql))
        findings.push(`PGTAP_PLAN_REQUIRED:${contract}`);
    } catch {
      findings.push(`CLOUD_CONTRACT_MISSING:${contract}`);
    }
  }
  return findings;
}

export function verifyCloudEvidence(evidence) {
  const failures = [];
  if (evidence?.projectRef !== "cqgahycxekkmjgowwldo")
    failures.push("PROJECT_REF_MISMATCH");
  if (evidence?.migrationDrift !== 0) failures.push("MIGRATION_DRIFT");
  if (evidence?.crossTenantCrudSuccesses !== 0)
    failures.push("CROSS_TENANT_CRUD");
  if (evidence?.rlsFailures !== 0) failures.push("RLS_FAILURE");
  if (evidence?.openP0P1 !== 0) failures.push("OPEN_P0_P1");
  if (evidence?.traceCoverage !== 1) failures.push("TRACE_COVERAGE");
  if (
    !Array.isArray(evidence?.contracts) ||
    evidence.contracts.length !== REQUIRED_CLOUD_CONTRACTS.length
  ) {
    failures.push("CLOUD_CONTRACT_EVIDENCE_REQUIRED");
  }
  if (
    Array.isArray(evidence?.contracts) &&
    evidence.contracts.some(
      (contract) =>
        typeof contract?.output !== "string" ||
        /\bnot ok\b|Looks like you failed/i.test(contract.output),
    )
  )
    failures.push("CLOUD_CONTRACT_FAILED");
  return failures;
}

if (import.meta.main) {
  const staticFindings = await checkStaticOpportunitySecurity();
  if (staticFindings.length) throw new Error(staticFindings.join("\n"));
  if (!process.env.G1_CLOUD_EVIDENCE_PATH) {
    throw new Error("G1_CLOUD_EVIDENCE_PATH_REQUIRED");
  }
  const evidence = JSON.parse(
    await readFile(process.env.G1_CLOUD_EVIDENCE_PATH, "utf8"),
  );
  const cloudFailures = verifyCloudEvidence(evidence);
  if (cloudFailures.length) throw new Error(cloudFailures.join("\n"));
  console.log("G1 static and cloud security gates passed.");
}
