import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaPath =
  "supabase/schemas/84_mockup_generation_placement_readback.sql";
const migrationPath =
  "supabase/migrations/20261031195000_mockup_generation_placement_readback.sql";

test("placement readback stays tenant scoped and returns saved job geometry", async () => {
  const sql = await readFile(schemaPath, "utf8");
  assert.match(
    sql,
    /create or replace function private\.read_mockup_generation/i,
  );
  assert.match(sql, /security definer set search_path = ''/i);
  assert.match(sql, /auth\.uid\(\) is null/i);
  assert.match(sql, /private\.has_active_membership\(organization_id\)/i);
  assert.match(
    sql,
    /organization_id = v_org and project_id = p_project_id and id = p_job_id/i,
  );
  assert.match(sql, /'placement',\s*v_job\.manifest->'placement'/i);
  assert.match(
    sql,
    /revoke all on function private\.read_mockup_generation[\s\S]*?from public, anon, service_role/i,
  );
  assert.match(
    sql,
    /grant execute on function private\.read_mockup_generation[\s\S]*?to authenticated/i,
  );
});

test("the placement readback migration matches its schema source exactly", async () => {
  const [migration, composed] = await Promise.all([
    readFile(migrationPath, "utf8"),
    composeSchemaMigration(process.cwd(), [
      "84_mockup_generation_placement_readback.sql",
    ]),
  ]);
  assert.equal(migration, composed);
  assert.doesNotMatch(migration, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
});
