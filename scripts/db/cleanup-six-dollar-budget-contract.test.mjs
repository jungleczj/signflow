import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaName = "69_cleanup_evaluation_six_dollar_budget.sql";
const schemaPath = `supabase/schemas/${schemaName}`;
const cutover = "2026-10-13T07:00:00.000Z";
const originalStart = "2026-10-12T10:27:29.588Z";

function functionBody(sql, name) {
  const start = sql.indexOf(`create or replace function private.${name}(`);
  assert.notEqual(start, -1, `missing ${name} replacement`);
  const end = sql.indexOf("\n$$;", start);
  assert.notEqual(end, -1, `missing ${name} terminator`);
  return sql.slice(start, end);
}

test("US$6 budget has one append-only schema and a matching generated forward migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261015\d{6}_cleanup_evaluation_six_dollar_budget\.sql$/.test(name),
  );
  assert.equal(names.length, 1, "expected one new forward migration");
  const schema = await readFile(schemaPath, "utf8");
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [schemaName]),
  );
  assert.doesNotMatch(schema, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
});

test("eligibility preserves scope and route guards while enforcing the shared US$6 cap", async () => {
  const allowed = functionBody(
    await readFile(schemaPath, "utf8"),
    "cleanup_evaluation_allowed",
  );
  assert.match(allowed, /language\s+plpgsql\s+volatile\s+security\s+definer/i);
  assert.match(allowed, /organizationId.*p_organization_id::text/s);
  assert.match(allowed, /actorUserId.*p_actor_user_id::text/s);
  assert.match(
    allowed,
    /v_scope->'budgetMicros'\)\s+is\s+distinct\s+from\s+'6000000'::jsonb/,
  );
  assert.match(allowed, /v_spent\s*\+\s*v_route_cost\s*<=\s*6000000/);
  assert.match(allowed, /job\.organization_id\s*=\s*p_organization_id/);
  assert.match(allowed, /job\.actor_user_id\s*=\s*p_actor_user_id/);
  assert.match(allowed, /job\.started_at\s*>=\s*v_budget_start/);
  assert.match(allowed, /job\.status\s+in\s*\('DETECTED','SUCCEEDED'\)/);
  assert.match(allowed, /if\s+p_recovery\s+then\s+return\s+true/);
  assert.match(allowed, /member\.status\s*=\s*'active'/);
  assert.match(allowed, /organization\.status\s*=\s*'active'/);
  assert.match(allowed, /v_registry\.status\s*<>\s*'PENDING_EVALUATION'/);
  assert.match(allowed, /v_registry\.evaluated_at\s+is\s+not\s+null/);
  assert.ok(allowed.includes(cutover));
  assert.doesNotMatch(allowed, /maxRequests|priceReviewAt/);
});

test("forward update accepts only the existing three-route US$5 scope or identical US$6 rerun", async () => {
  const schema = await readFile(schemaPath, "utf8");
  assert.match(schema, /\ndo \$\$/);
  assert.match(
    schema,
    /\(v_scope->'budgetMicros'\)\s+is\s+distinct\s+from\s+'5000000'::jsonb\s+and\s+\(v_scope->'budgetMicros'\)\s+is\s+distinct\s+from\s+'6000000'::jsonb/,
  );
  assert.match(
    schema,
    /v_scope->>'budgetStartsAt'\s+is\s+distinct\s+from\s+'2026-10-13T07:00:00\.000Z'/,
  );
  assert.match(
    schema,
    /v_scope->>'startsAt'\)::timestamptz\s+is\s+distinct\s+from\s+timestamptz\s+'2026-10-12T10:27:29\.588Z'/,
  );
  assert.match(
    schema,
    /v_registry\.request_limits->'evaluation'\s+is\s+distinct\s+from\s+v_scope/,
  );
  assert.match(schema, /v_seen\s*<>\s*3/);
  assert.match(schema, /v_updated\s*<>\s*3/);
  assert.match(
    schema,
    /if\s+v_scope->'budgetMicros'\s*=\s*'6000000'::jsonb\s+then\s+return/,
  );
  assert.match(
    schema,
    /jsonb_set\(request_limits,'\{evaluation,budgetMicros\}','6000000'::jsonb,false\)/,
  );
  assert.ok(schema.includes(originalStart));
  assert.ok(schema.includes(cutover));
  assert.doesNotMatch(schema, /update\s+signage\.cleanup_session_jobs/i);
});

test("claim lock remains the same shared pre-spend anchor from schema 67", async () => {
  const schema = await readFile(schemaPath, "utf8");
  assert.doesNotMatch(
    schema,
    /create or replace function private\.claim_cleanup_evaluation_job\(/,
  );
  const claim = functionBody(
    await readFile(
      "supabase/schemas/67_cleanup_evaluation_spend_cap.sql",
      "utf8",
    ),
    "claim_cleanup_evaluation_job",
  );
  const lock = claim.indexOf("route_key = 'image.cleanup.detect' for update");
  const spend = claim.lastIndexOf("private.cleanup_evaluation_allowed(");
  const lease = claim.indexOf("started_at = now(),profile_snapshot");
  assert.ok(lock >= 0 && lock < spend && spend < lease);
});
