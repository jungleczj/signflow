import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const sourceFile = "90_mockup_artwork_replacement.sql";
const migrationFile = "20261103090000_mockup_artwork_replacement.sql";
const source = () => readFile(`supabase/schemas/${sourceFile}`, "utf8");
const fn = (sql, name) =>
  sql.match(
    new RegExp(
      `create or replace function ${name.replaceAll(".", "\\.")}\\([\\s\\S]*?\\n\\$\\$;`,
      "i",
    ),
  )?.[0];

test("replacement is guarded by explicit expected render and active assignment scope", async () => {
  const sql = await source();
  const upload = fn(sql, "api.upload_artwork_to_photo");
  assert.ok(upload);
  assert.match(upload, /p_payload \? 'expectedCurrentGenerationId'/);
  assert.match(upload, /'REPLACE_ASSIGNMENT'/);
  assert.match(upload, /v_current_job_id is distinct from v_expected_job_id/);
  assert.match(upload, /MOCKUP_GENERATION_CURRENT_CONFLICT/);
  assert.match(
    upload,
    /assignment\.artwork_version_id = v_replace_artwork_id[\s\S]*?assignment\.superseded_at is null/,
  );
  assert.match(upload, /MOCKUP_ARTWORK_ASSIGNMENT_STALE/);
});

test("an invisible stale Cleanup pointer does not block a fresh upload", async () => {
  const upload = fn(await source(), "api.upload_artwork_to_photo");
  assert.match(
    upload,
    /job\.id = v_archived_job_id[\s\S]*?private\.mockup_generation_source_is_current\(/,
  );
  assert.match(
    upload,
    /if v_archived_job_id is not null then[\s\S]*?delete from signage\.mockup_generation_current/,
  );
});

test("queued and running jobs block replacement before creating the new artwork", async () => {
  const upload = fn(await source(), "api.upload_artwork_to_photo");
  assert.match(upload, /active_job\.status in \('QUEUED', 'RUNNING'\)/);
  assert.ok(
    upload.indexOf("MOCKUP_JOB_ALREADY_RUNNING") <
      upload.indexOf("from private.authenticated_apply_mockup_command("),
  );
  assert.ok(
    upload.indexOf("return query select (v_receipt.result_payload") <
      upload.indexOf("MOCKUP_GENERATION_CURRENT_CONFLICT"),
  );
});

test("only selected photo current pointer and selected assignment are invalidated, histories stay immutable", async () => {
  const sql = await source();
  const upload = fn(sql, "api.upload_artwork_to_photo");
  assert.match(
    upload,
    /delete from signage\.mockup_generation_current as current_pointer\s+where current_pointer\.organization_id = v_organization_id\s+and current_pointer\.project_id = p_project_id\s+and current_pointer\.sign_id = p_sign_id\s+and current_pointer\.photo_version_id = p_photo_version_id\s+and current_pointer\.job_id = v_archived_job_id/,
  );
  assert.match(
    upload,
    /v_mode = 'REPLACE_ASSIGNMENT' and assignment\.artwork_version_id = v_replace_artwork_id/,
  );
  assert.match(upload, /'ARTWORK_REPLACED_MOCKUP_ARCHIVED'/);
  assert.doesNotMatch(
    upload,
    /(?:delete from|update) signage\.mockup_generation_jobs|delete from signage\.artwork_versions|delete from storage\./i,
  );
});

test("completion serializes on the same photo before row locking and guards active artwork", async () => {
  const sql = await source();
  const complete = fn(sql, "private.complete_mockup_generation");
  const upload = fn(sql, "api.upload_artwork_to_photo");
  for (const body of [complete, upload])
    assert.match(
      body,
      /pg_catalog\.pg_advisory_xact_lock\([\s\S]*?'mockup-photo:'/,
    );
  assert.ok(
    complete.indexOf("pg_advisory_xact_lock") < complete.indexOf("for update"),
  );
  assert.match(complete, /private\.mockup_artwork_is_active_for_photo\(/);
  assert.ok(
    complete.indexOf("MOCKUP_ARTWORK_ASSIGNMENT_STALE") <
      complete.indexOf("insert into signage.mockup_generation_current"),
  );
  assert.match(
    sql,
    /create trigger mockup_generation_current_active_artwork\s+before insert or update on signage\.mockup_generation_current/,
  );
  assert.match(
    sql,
    /revoke all on function private\.mockup_artwork_is_active_for_photo\([\s\S]*?from public, anon, authenticated, service_role/,
  );
});

test("forward migration is an exact mechanical copy of schema source and retains restricted API grants", async () => {
  const sql = await source();
  assert.equal(
    await readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [sourceFile]),
  );
  assert.match(
    sql,
    /revoke all on function api\.upload_artwork_to_photo\([\s\S]*?from public, anon, service_role/,
  );
  assert.match(
    sql,
    /grant execute on function api\.upload_artwork_to_photo\([\s\S]*?to authenticated/,
  );
  assert.doesNotMatch(
    sql,
    /\b(?:drop|truncate)\s+(?:table|schema|database)\b/i,
  );
});
