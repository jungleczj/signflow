import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const sourceFile = "105_mockup_keep_current_artwork_append.sql";
const migrationFile = "20261114111920_mockup_keep_current_artwork_append.sql";
const source = () => readFile(`supabase/schemas/${sourceFile}`, "utf8");
const uploadFunction = (sql) => {
  const upload = sql.match(
    /create or replace function api\.upload_artwork_to_photo\([\s\S]*?\n\$\$;/i,
  )?.[0];
  assert.ok(upload, "Expected the existing upload RPC to be replaced in place");
  return upload;
};

test("keep-current upload appends an assignment and skips the current-pointer archive and audit together", async () => {
  const upload = uploadFunction(await source());
  assert.match(
    upload,
    /v_mode not in \('REPLACE','APPEND','REPLACE_ASSIGNMENT','KEEP_CURRENT_APPEND'\)/,
  );
  assert.match(
    upload,
    /v_mode <> 'REPLACE_ASSIGNMENT' and p_payload \? 'replaceArtworkVersionId'/,
  );
  assert.match(
    upload,
    /if v_mode in \('REPLACE', 'REPLACE_ASSIGNMENT'\) then\s+update signage\.photo_artwork_assignments[\s\S]*?end if;\s+insert into signage\.photo_artwork_assignments/,
  );
  assert.equal(
    upload.match(/delete from signage\.mockup_generation_current/g)?.length,
    1,
  );
  assert.match(
    upload,
    /if v_archived_job_id is not null and v_mode <> 'KEEP_CURRENT_APPEND' then\s+delete from signage\.mockup_generation_current[\s\S]*?'ARTWORK_REPLACED_MOCKUP_ARCHIVED'[\s\S]*?end if;/,
  );
});

test("keep-current upload rejects assigning a deduplicated legacy Artwork for the first time", async () => {
  const upload = uploadFunction(await source());
  assert.match(
    upload,
    /if v_mode = 'KEEP_CURRENT_APPEND' and v_command_replayed and not exists \(\s+select 1 from signage\.photo_artwork_assignments as assignment\s+where assignment\.organization_id = v_organization_id\s+and assignment\.project_id = p_project_id\s+and assignment\.sign_id = p_sign_id\s+and assignment\.artwork_version_id = v_artwork_id\s+\) then\s+raise exception using errcode = '40001', message = 'MOCKUP_LEGACY_ARTWORK_SCOPE_CONFLICT';/,
  );
  assert.ok(
    upload.indexOf("MOCKUP_LEGACY_ARTWORK_SCOPE_CONFLICT") <
      upload.indexOf("insert into signage.photo_artwork_assignments"),
    "Reject before the first photo-specific assignment changes legacy scope",
  );
});

test("existing authorization, photo lock, replay and concurrency guards apply before recording a keep-current upload", async () => {
  const previous = uploadFunction(
    await readFile(
      "supabase/schemas/90_mockup_artwork_replacement.sql",
      "utf8",
    ),
  );
  const updated = uploadFunction(await source());
  const start = "  v_expected_job_id :=";
  const end = "  select result.artifact_id";
  const guards = (sql) => sql.slice(sql.indexOf(start), sql.indexOf(end));
  assert.equal(guards(updated), guards(previous));
  assert.match(updated, /v_actor uuid := auth\.uid\(\)/);
  assert.match(updated, /if v_actor is null then/);
  assert.match(updated, /not \(p_payload \? 'expectedCurrentGenerationId'\)/);
  assert.match(
    updated,
    /'mode', v_mode,\s+'expectedCurrentGenerationId', v_expected_job_id::text/,
  );
});

test("forward migration reproduces the schema source and retains authenticated-only RPC execution", async () => {
  const sql = await source();
  assert.equal(
    await readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [sourceFile]),
  );
  assert.match(
    sql,
    /revoke all on function api\.upload_artwork_to_photo\(\s*bigint, bigint, bigint, jsonb, text, text, text\s*\) from public, anon, service_role;/,
  );
  assert.match(
    sql,
    /grant execute on function api\.upload_artwork_to_photo\(\s*bigint, bigint, bigint, jsonb, text, text, text\s*\) to authenticated;/,
  );
});
