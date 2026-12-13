import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "193_mockup_orphaned_attempt_recovery.sql";
const migration = "20261213160000_mockup_orphaned_attempt_recovery.sql";

test("orphaned-attempt recovery migration is exactly generated from schema", async () => {
  assert.equal(
    await readFile(`supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("reconcile helper only flips CALL_STARTED attempts whose job is terminal", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /function private\.reconcile_orphaned_mockup_attempts/);
  // Only CALL_STARTED attempts on jobs that are no longer QUEUED/RUNNING.
  assert.match(sql, /attempt\.state = 'CALL_STARTED'/);
  assert.match(sql, /job\.status not in \('QUEUED', 'RUNNING'\)/);
  // Satisfies mockup_attempt_review_check: QA_FAILED requires a non-null cost,
  // error_code and finished_at.
  assert.match(sql, /state = 'QA_FAILED'/);
  assert.match(sql, /generation_cost_micros = 0/);
  assert.match(sql, /error_code = 'MOCKUP_ATTEMPT_ORPHANED'/);
  assert.match(sql, /finished_at = now\(\)/);
});

test("start_mockup_generation reconciles orphans and releases ambiguous-without-result jobs", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  // Reconcile is invoked on the locked photo after the timeout flip.
  assert.match(
    sql,
    /perform private\.reconcile_orphaned_mockup_attempts\(\s*v_org, p_project_id, p_sign_id, p_photo_version_id\)/,
  );
  // Ambiguous jobs with no DAY and no NIGHT result are released to FAILED.
  assert.match(sql, /MOCKUP_PAID_SUBMISSION_LOST/);
  assert.match(sql, /day_result is null and night_result is null/);
  // The remaining MANUAL_REVIEW guard still fires for jobs that DID produce a result.
  assert.match(sql, /message = 'MOCKUP_PREVIOUS_RESULT_UNCONFIRMED'/);
});

test("claim_mockup_generation reconciles orphans after the timeout flip", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(
    sql,
    /status = 'MANUAL_REVIEW',[\s\S]*?reconcile_orphaned_mockup_attempts\(/,
  );
});

test("recovery is forward-only and never destroys paid results", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.doesNotMatch(sql, /\b(drop|truncate)\b/i);
  assert.doesNotMatch(sql, /delete\s+from/i);
  assert.doesNotMatch(sql, /alter\s+table/i);
  // The lost-submission release only touches jobs with no stored result, so a
  // job that produced a DAY/NIGHT image is never silently downgraded.
  assert.match(sql, /update signage\.mockup_generation_jobs set status = 'FAILED',\s*error_code = 'MOCKUP_PAID_SUBMISSION_LOST'[\s\S]*?day_result is null and night_result is null/);
});
