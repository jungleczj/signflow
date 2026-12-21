import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaName = "68_cleanup_evaluation_budget_cutover.sql";
const cutover = "2026-10-13T07:00:00.000Z";

test("cutover is an append-only mechanically generated migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261014\d{6}_cleanup_evaluation_budget_cutover\.sql$/.test(name),
  );
  assert.equal(names.length, 1);
  const schema = await readFile(`supabase/schemas/${schemaName}`, "utf8");
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [schemaName]),
  );
  assert.doesNotMatch(schema, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
});

test("eligibility excludes prior authorization attempts and keeps the same $5 cap", async () => {
  const schema = await readFile(`supabase/schemas/${schemaName}`, "utf8");
  assert.match(
    schema,
    /create or replace function private\.cleanup_evaluation_allowed\(/,
  );
  assert.match(schema, /v_spent\s*\+\s*v_route_cost\s*<=\s*5000000/);
  assert.match(schema, /job\.started_at\s*>=\s*v_budget_start/);
  assert.match(schema, /job\.organization_id\s*=\s*p_organization_id/);
  assert.match(schema, /job\.actor_user_id\s*=\s*p_actor_user_id/);
  assert.ok(schema.includes(cutover));
  assert.match(
    schema,
    /\(v_scope->>'startsAt'\)::timestamptz\s+is\s+distinct\s+from\s+timestamptz\s+'2026-10-12T10:27:29\.588Z'/,
  );
  assert.match(
    schema,
    /v_scope->>'mode'\s+is\s+distinct\s+from\s+'COST_CAPPED'/,
  );
  assert.match(
    schema,
    /v_scope->'budgetMicros'\)\s+is\s+distinct\s+from\s+'5000000'::jsonb/,
  );
  assert.match(schema, /v_updated\s*<>\s*3/);
});
