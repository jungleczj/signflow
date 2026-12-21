import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaName = "70_cleanup_http400_nocharge.sql";
const schemaPath = `supabase/schemas/${schemaName}`;

function eligibilityBody(sql) {
  const start = sql.indexOf(
    "create or replace function private.cleanup_evaluation_allowed(",
  );
  assert.notEqual(start, -1, "eligibility replacement is required");
  const end = sql.indexOf("\n$$;", start);
  assert.notEqual(end, -1, "eligibility replacement must terminate");
  return sql.slice(start, end);
}

test("HTTP 400 no-charge rule is a new generated, append-only migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261016\d{6}_cleanup_http400_nocharge\.sql$/.test(name),
  );
  assert.equal(names.length, 1);
  const sql = await readFile(schemaPath, "utf8");
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [schemaName]),
  );
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
  assert.doesNotMatch(sql, /update\s+signage\.cleanup_session_jobs/i);
});

test("only completed failed DETECT jobs with exact provider HTTP 400 codes release reservation", async () => {
  const sql = eligibilityBody(await readFile(schemaPath, "utf8"));
  assert.match(
    sql,
    /when\s+job\.operation\s*=\s*'DETECT'\s+and\s+job\.status\s*=\s*'FAILED'\s+and\s+job\.completed_at\s+is\s+not\s+null\s+and\s+job\.error_code\s+in\s*\(/i,
  );
  for (const code of [
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_INVALID_ARGUMENT",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_RESPONSE_FORMAT",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_OUTPUT_SCHEMA",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_GENERATION_CONFIG",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_REQUEST_CONTENT",
  ]) {
    assert.ok(sql.includes(`'${code}'`), `${code} must be explicitly listed`);
  }
  assert.match(sql, /\)\s+then\s+0\s+when\s+job\.status\s+in\s*\('DETECTED','SUCCEEDED'\)/i);
  assert.doesNotMatch(sql, /job\.error_code\s+(?:like|~|similar\s+to)/i);
  assert.match(sql, /else\s+case\s+job\.operation\s+when\s+'DETECT'\s+then\s+900000\s+else\s+500000\s+end/i);
});

test("Gemini generation and refinement use a conservative US$0.50 route ceiling", async () => {
  const sql = eligibilityBody(await readFile(schemaPath, "utf8"));
  assert.match(sql, /when 'image\.cleanup\.generate' then 500000 when 'image\.cleanup\.refine' then 500000/);
  assert.match(sql, /v_registry\.provider <> 'GOOGLE' or v_registry\.model_id <> 'gemini-nano-banana-2\.1'/);
  assert.match(sql, /https:\/\/generativelanguage\.googleapis\.com\/v1\/models\/gemini-nano-banana-2\.1:generateContent/);
  assert.match(sql, /input_price_micros_per_million/);
  assert.match(sql, /output_price_micros_per_million/);
  assert.match(sql, /case job\.operation when 'DETECT' then 900000 else 500000 end/);
});

test("tenant, actor, period, profile, membership, lock and six-dollar cap remain intact", async () => {
  const current = eligibilityBody(await readFile(schemaPath, "utf8"));
  const prior = eligibilityBody(
    await readFile(
      "supabase/schemas/69_cleanup_evaluation_six_dollar_budget.sql",
      "utf8",
    ),
  );
  for (const guard of [
    /organizationId.*p_organization_id::text/s,
    /actorUserId.*p_actor_user_id::text/s,
    /job\.organization_id\s*=\s*p_organization_id/,
    /job\.actor_user_id\s*=\s*p_actor_user_id/,
    /job\.started_at\s*>=\s*v_budget_start/,
    /member\.status\s*=\s*'active'/,
    /organization\.status\s*=\s*'active'/,
    /if\s+p_recovery\s+then\s+return\s+true/,
  ]) {
    assert.match(prior, guard);
    assert.match(current, guard);
  }
  assert.match(current, /return\s+v_spent\s*\+\s*v_route_cost\s*<=\s*6000000/);
  assert.match(current, /job\.organization_id\s*=\s*p_organization_id/);
  assert.match(current, /job\.actor_user_id\s*=\s*p_actor_user_id/);
  assert.match(current, /job\.started_at\s*>=\s*v_budget_start/);
  assert.match(current, /if\s+p_recovery\s+then\s+return\s+true/);
  assert.doesNotMatch(
    await readFile(schemaPath, "utf8"),
    /create or replace function private\.claim_cleanup_evaluation_job\(/,
  );
});

test("forward migration switches only existing pending generation profiles and is idempotent", async () => {
  const schema = await readFile(schemaPath, "utf8");
  assert.match(schema, /where route_key in \('image\.cleanup\.detect','image\.cleanup\.generate','image\.cleanup\.refine'\).*for update/s);
  assert.match(schema, /if v_seen <> 3/);
  assert.match(schema, /where route_key in \('image\.cleanup\.generate','image\.cleanup\.refine'\)/);
  assert.match(schema, /provider\s*=\s*'GOOGLE'/);
  assert.match(schema, /model_id\s*=\s*'gemini-nano-banana-2\.1'/);
  assert.match(schema, /unit_cost_micros\s*=\s*500000/);
  assert.match(schema, /prompt_template\s*=\s*case\s+route_key/);
  assert.match(schema, /first image is the source photo/i);
  assert.match(schema, /second is a binary repair mask/i);
  assert.match(schema, /white pixels mark only/i);
  assert.match(schema, /black pixels must remain unchanged/i);
  assert.match(schema, /\{\{correctionGoal\}\}/);
  assert.match(schema, /v_registry\.provider = 'BLACK_FOREST_LABS'/);
  assert.match(schema, /v_registry\.status <> 'PENDING_EVALUATION'/);
  assert.match(schema, /v_registry\.request_limits->'evaluation'\s+is\s+distinct\s+from\s+v_scope/);
  assert.doesNotMatch(schema, /update\s+private\.ai_model_registry[\s\S]*where route_key\s*=\s*'image\.cleanup\.detect'/i);
});
