import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const schema = "75_cleanup_conversation_instruction.sql";
const migration = "20261024120000_cleanup_conversation_instruction.sql";
const modelSchema = "76_cleanup_normal_model_execution.sql";
const modelMigration = "20261025014829_cleanup_normal_model_execution.sql";

test("Cleanup conversation migration is mechanically generated from its schema", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(root, [schema]),
  );
});

test("normal model execution migration is mechanically generated from its schema", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${modelMigration}`, "utf8"),
    await composeSchemaMigration(root, [modelSchema]),
  );
});

test("correction text is read only from the command matching the live job lease", async () => {
  const sql = await readFile(`${root}/supabase/schemas/${schema}`, "utf8");
  assert.match(sql, /auth\.jwt\(\)->>'role'.*service_role/);
  assert.match(sql, /job\.status = 'RUNNING'/);
  assert.match(sql, /job\.lease_token = p_lease_token/);
  assert.match(sql, /job\.lease_expires_at > now\(\)/);
  assert.match(sql, /command\.organization_id = v_job\.organization_id/);
  assert.match(sql, /command\.session_id = v_job\.session_id/);
  assert.match(sql, /command\.idempotency_key = v_job\.idempotency_key/);
  assert.match(sql, /command_payload #>> '\{payload,correctionText\}'/);
  assert.match(sql, /char_length\(coalesce\(v_text,''\)\) > 500/);
  assert.match(
    sql,
    /revoke all on function api\.cleanup_job_correction_text\(bigint,uuid\) from public, anon, authenticated/,
  );
  assert.match(
    sql,
    /grant execute on function api\.cleanup_job_correction_text\(bigint,uuid\) to service_role/,
  );
});

test("normal Cleanup routes allow pending models after a user command, without evaluation or spend gates", async () => {
  const sql = await readFile(`${root}/supabase/schemas/${modelSchema}`, "utf8");
  const workspace = functionDefinition(
    sql,
    "private.project_cleanup_workspace",
  );
  const claim = functionDefinition(sql, "private.claim_cleanup_job");

  assert.match(workspace, /project_cleanup_workspace_before_evaluation/);
  assert.match(workspace, /registry\.status = 'PENDING_EVALUATION'/);
  assert.match(workspace, /registry\.evaluated_at is null/);
  assert.match(workspace, /'available',true/);
  assert.match(
    claim,
    /registry\.status = 'APPROVED'.*registry\.evaluated_at is not null/s,
  );
  assert.match(
    claim,
    /registry\.status = 'PENDING_EVALUATION'.*registry\.evaluated_at is null/s,
  );
  assert.doesNotMatch(
    claim,
    /cleanup_evaluation_allowed|request_limits.*max_cost_micros/,
  );
  assert.match(claim, /member\.status = 'active'/);
  assert.match(claim, /cleanup_photo_is_current/);
  assert.match(claim, /lease_expires_at/);
});

function functionDefinition(sql, name) {
  const start = sql.indexOf(`create or replace function ${name}(`);
  assert.notEqual(start, -1, `${name} override should be present`);
  const end = sql.indexOf("$$;", start);
  assert.notEqual(end, -1, `${name} override should terminate`);
  return sql.slice(start, end + 3);
}
