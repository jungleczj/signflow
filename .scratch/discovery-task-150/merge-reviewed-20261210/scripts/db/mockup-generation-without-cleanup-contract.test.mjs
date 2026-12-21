import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaPath = "supabase/schemas/89_mockup_generation_without_cleanup.sql";
const migrationPath =
  "supabase/migrations/20261102110000_mockup_generation_without_cleanup.sql";

test("a no-Cleanup generation uses only its selected current photo as source", async () => {
  const sql = await readFile(schemaPath, "utf8");

  assert.match(sql, /alter table signage\.mockup_generation_jobs\s+alter column cleanup_version_id drop not null/i);
  assert.match(sql, /create function private\.mockup_generation_source_is_current\([\s\S]*?when p_cleanup_version_id is null then not exists \([\s\S]*?session\.active_cleanup_version_id is not null/i);
  assert.match(sql, /cleanup\.id = session\.active_cleanup_version_id[\s\S]*?cleanup\.status = 'SUCCEEDED'[\s\S]*?cleanup\.clean_plate_hash is not null/i);
  assert.match(sql, /private\.cleanup_photo_is_current\([\s\S]*?p_photo_version_id/i);
  assert.match(sql, /create or replace function private\.start_mockup_generation\([\s\S]*?sign_id = p_sign_id and id = p_artwork_version_id/i);
  assert.match(sql, /create or replace function private\.claim_mockup_generation\([\s\S]*?'cleanPlate',case when v_job\.cleanup_version_id is null then\s+jsonb_build_object\('path',v_photo\.storage_object_name,\s+'hash',v_photo\.content_hash,'mimeType',v_photo\.mime_type\)/i);
});

test("saved raw-photo jobs can complete and be read back only while their source remains current", async () => {
  const sql = await readFile(schemaPath, "utf8");

  for (const functionName of [
    "complete_mockup_generation",
    "read_mockup_generation",
    "project_mockup_workspace_with_generated_mockups",
    "current_mockup_activity_by_project",
    "archive_mockup_generation",
    "restore_mockup_generation",
  ]) {
    assert.match(sql, new RegExp(`create or replace function private\\.${functionName}\\(`, "i"));
  }
  assert.match(sql, /create or replace function private\.complete_mockup_generation\([\s\S]*?private\.mockup_generation_source_is_current\(/i);
  assert.match(sql, /create or replace function private\.read_mockup_generation\([\s\S]*?private\.mockup_generation_source_is_current\(/i);
  assert.match(sql, /job\.cleanup_version_id is not distinct from session\.active_cleanup_version_id/i);
  assert.match(sql, /current_job\.cleanup_version_id is not distinct from session\.active_cleanup_version_id/i);
  assert.match(sql, /where signage\.mockup_generation_current\.job_id < excluded\.job_id/i);
  assert.doesNotMatch(sql, /\b(?:drop|truncate)\s+(?:table|schema|database)\b/i);
});

test("project read projection includes direct generations with no Cleanup session", async () => {
  const sql = await readFile(schemaPath, "utf8");
  const projection = sql.match(
    /create or replace function private\.project_mockup_workspace_with_generated_mockups\([\s\S]*?\n\$\$;/i,
  )?.[0];

  assert.ok(projection, "generated mockup workspace projection exists");
  assert.match(projection, /left join signage\.cleanup_sessions as session/i);
  assert.match(
    projection,
    /job\.cleanup_version_id is not distinct from session\.active_cleanup_version_id/i,
  );
  assert.match(
    projection,
    /current_job\.cleanup_version_id is not distinct from session\.active_cleanup_version_id/i,
  );
  assert.match(
    projection,
    /where private\.mockup_generation_source_is_current\(\s*v_org,\s*p_project_id,\s*\(sign\.value->>'id'\)::bigint,\s*\(photo\.value->>'id'\)::bigint,\s*latest\.cleanup_version_id\s*\)/i,
  );
});

test("Upload Artwork replaces or appends only within the selected photo and replays safely", async () => {
  const sql = await readFile(schemaPath, "utf8");
  const upload = sql.split("create or replace function api.upload_artwork_to_photo(")[1]
    ?.split("revoke all on function api.upload_artwork_to_photo(")[0];
  assert.ok(upload);

  assert.match(sql, /alter table signage\.photo_artwork_assignments\s+add column superseded_at timestamptz/i);
  assert.match(upload, /v_mode text := coalesce\(p_payload->>'uploadMode', 'REPLACE'\)/i);
  assert.match(upload, /v_mode not in \('REPLACE','APPEND'\)/i);
  assert.match(upload, /v_asset_payload jsonb := p_payload - 'uploadMode'/i);
  assert.match(upload, /pg_catalog\.pg_advisory_xact_lock\([\s\S]*?'mockup-photo:'/i);
  assert.match(upload, /receipt\.command_scope = 'UPLOAD_ARTWORK_TO_PHOTO'[\s\S]*?return query select \(v_receipt\.result_payload->>'artworkVersionId'\)::bigint, true;[\s\S]*?if v_mode = 'REPLACE' then/i);
  assert.match(upload, /if v_mode = 'REPLACE' then\s+update signage\.photo_artwork_assignments as assignment\s+set superseded_at = now\(\)\s+where assignment\.organization_id = v_organization_id\s+and assignment\.project_id = p_project_id\s+and assignment\.sign_id = p_sign_id\s+and assignment\.photo_version_id = p_photo_version_id/i);
  assert.match(upload, /on conflict on constraint photo_artwork_assignments_pk\s+do update set superseded_at = null/i);
  assert.match(upload, /insert into private\.idempotency_keys \([\s\S]*?'UPLOAD_ARTWORK_TO_PHOTO'/i);
  assert.match(sql, /create or replace function private\.enforce_mockup_artwork_photo_scope\([\s\S]*?assignment\.superseded_at is null/i);
  assert.match(sql, /create or replace function private\.project_mockup_workspace_with_photo_scoped_artwork\([\s\S]*?where assignment\.superseded_at is null/i);
});

test("forward migration exactly matches the declarative source", async () => {
  const [migration, generated] = await Promise.all([
    readFile(migrationPath, "utf8"),
    composeSchemaMigration(process.cwd(), [
      "89_mockup_generation_without_cleanup.sql",
    ]),
  ]);
  assert.equal(migration, generated);
});
