import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "124_mockup_reviewed_attempts.sql";
const migrationFile = "20261127140000_mockup_reviewed_attempts.sql";

function body(sql, functionName) {
  const match = sql.match(
    new RegExp(
      `create function (?:private|api)\\.${functionName}\\([\\s\\S]*?\\n\\$\\$;`,
    ),
  );
  assert.ok(match, `${functionName} function exists`);
  return match[0];
}

test("candidate evidence is durable, scoped, private and linked to its canonical job", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(sql, /create table signage\.mockup_generation_attempts/);
  assert.match(sql, /primary key \(organization_id,job_id,attempt_no\)/);
  assert.match(sql, /unique \(organization_id,job_id,lease_token\)/);
  assert.match(sql, /foreign key \(organization_id,project_id,sign_id,photo_version_id,job_id\)/);
  assert.match(sql, /state in \('CALL_STARTED','REVIEWED','QA_FAILED'\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on signage\.mockup_generation_attempts from public, anon, authenticated/);
  assert.match(sql, /add constraint mockup_generation_selected_attempt_fk/);
});

test("one paid attempt is reserved before the call, bounded by a job budget", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  const prepare = body(sql, "prepare_mockup_generation_attempt");
  assert.match(prepare, /MOCKUP_ATTEMPT_SUBMISSION_AMBIGUOUS/);
  assert.match(prepare, /MOCKUP_ATTEMPT_PREVIOUS_RESULT_UNCONFIRMED/);
  assert.match(prepare, /v_selected\.unit_cost_micros is null/);
  assert.match(prepare, /v_spent \+ v_reserve > v_budget/);
  assert.ok(prepare.indexOf("v_spent + v_reserve > v_budget") < prepare.indexOf("insert into signage.mockup_generation_attempts"));
  assert.match(prepare, /v_primary_count < 3/);
  assert.match(prepare, /v_attempt_no := 4/);
  assert.match(prepare, /v_selected\.status <> 'APPROVED'/);
  assert.match(prepare, /'fallbackProfiles','\[\]'::jsonb/);
});

test("only six-check PASS candidates can publish, with early .95 and final best selection", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  const publish = body(sql, "publish_best_mockup_generation_attempt");
  const complete = body(sql, "complete_mockup_generation_attempt");
  assert.match(publish, /attempt\.review->>'verdict' = 'PASS'/);
  assert.match(publish, /attempt\.review->'checks' = jsonb_build_object\(/);
  assert.match(publish, /order by \(attempt\.review->>'confidence'\)::numeric desc, attempt\.attempt_no asc/);
  assert.match(publish, /mockup_generation_source_is_current/);
  assert.match(publish, /mockup_artwork_is_active_for_photo/);
  assert.match(publish, /v_current_job_id >= p_job_id/);
  assert.match(complete, /v_verdict='PASS' and \(p_review->>'confidence'\)::numeric>=0\.95/);
  assert.match(complete, /v_primary_count>=3/);
  assert.match(complete, /v_attempt\.state<>'CALL_STARTED'/);
  assert.match(complete, /elapsedMs'\)::integer>120000/);
  assert.match(complete, /status='QUEUED',lease_token=null/);
  assert.match(complete, /ready_at=now\(\)/);
});

test("known QA failure may retry, uncertain paid submission cannot", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  const fail = body(sql, "fail_mockup_generation_attempt");
  assert.match(fail, /MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT/);
  assert.match(fail, /MOCKUP_NIGHT_SIGN_NOT_LIT/);
  assert.doesNotMatch(fail, /MOCKUP_PROVIDER_TIMEOUT|MOCKUP_PROVIDER_REQUEST_FAILED/);
  assert.match(fail, /state='QA_FAILED'/);
  assert.match(fail, /status='QUEUED',lease_token=null/);
});

test("forward migration exactly matches source schema and is non-destructive", async () => {
  const [migration, generated] = await Promise.all([
    readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    composeSchemaMigration(process.cwd(), [schemaFile]),
  ]);
  assert.equal(migration, generated);
  assert.doesNotMatch(migration, /\b(?:drop|truncate)\s+(?:table|schema|database)\b/i);
});
