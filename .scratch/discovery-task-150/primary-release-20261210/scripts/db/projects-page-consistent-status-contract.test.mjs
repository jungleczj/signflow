import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "111_projects_page_current_mockup_status.sql";
const migrationFile = "20261128180000_projects_page_consistent_status.sql";

test("project status forward migration is generated from its schema source", async () => {
  const [migration, generated] = await Promise.all([
    readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    composeSchemaMigration(process.cwd(), [schemaFile]),
  ]);
  assert.equal(migration, generated);
});

test("project list returns live Survey and current Mockup status without writes", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(sql, /create or replace function api\.projects_page\(/);
  assert.match(sql, /auth\.uid\(\) is distinct from p_actor_user_id/);
  assert.match(sql, /private\.current_mockup_activity_by_project\(v_organization_id\)/);
  assert.match(sql, /'has_current_mockup', project\.has_current_mockup/);
  assert.match(sql, /'survey_status', \(/);
  assert.doesNotMatch(sql, /security definer|insert into|update app\.|delete from/i);
});
