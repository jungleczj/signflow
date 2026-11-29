import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "131_mockup_temporary_candidate_preview.sql";
const migrationFile = "20261128170000_mockup_temporary_candidate_preview.sql";

test("temporary candidate stays within authenticated same-project job read", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(sql, /auth\.uid\(\) is null/);
  assert.match(sql, /private\.has_active_membership\(organization_id\)/);
  assert.match(sql, /organization_id = v_org and project_id = p_project_id/);
  assert.match(sql, /id = p_job_id and status in \('QUEUED','RUNNING'\)/);
  assert.match(sql, /private\.mockup_generation_source_is_current\(/);
  assert.match(sql, /private\.mockup_artwork_is_active_for_photo\(/);
  assert.match(sql, /job_id = p_job_id and state = 'REVIEWED'/);
  assert.doesNotMatch(sql, /insert into signage\.mockup_generation_current|update signage\.mockup_generation_current/);
  assert.match(sql, /grant execute on function api\.read_mockup_generation_preview\(bigint,bigint\)\s+to authenticated/);
});

test("temporary image changes only for a stronger reviewed candidate", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(sql, /attempt\.review->>'verdict' = 'PASS'/);
  assert.match(sql, /attempt\.review->'checks' = jsonb_build_object\(/);
  assert.match(sql, /attempt\.review->>'confidence'\)::numeric end desc nulls last/);
  assert.match(sql, /attempt\.attempt_no asc limit 1/);
  assert.doesNotMatch(sql, /order by attempt_no desc/);
});

test("preview migration matches reviewed source", async () => {
  const [migration, generated] = await Promise.all([
    readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    composeSchemaMigration(process.cwd(), [schemaFile]),
  ]);
  assert.equal(migration, generated);
});
