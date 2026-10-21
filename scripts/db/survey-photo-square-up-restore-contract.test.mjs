import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const schema = "60_survey_photo_square_up_restore.sql";
const migration = "20261007113000_survey_photo_square_up_restore.sql";

test("Square Up Restore forward migration exactly composes schema 60", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(root, [schema]),
  );
});

test("Square Up Restore is a tenant-scoped, audited, one-step lineage command", async () => {
  const sql = await readFile(`${root}/supabase/schemas/${schema}`, "utf8");

  assert.match(sql, /create function api\.restore_survey_photo_square_up\(/);
  assert.match(sql, /private\.survey_photo_write_organization\(p_project_id\)/);
  assert.match(sql, /private\.survey_photo_state_for_update\(/);
  assert.match(sql, /private\.survey_photo_replay\(/);
  assert.match(sql, /private\.survey_photo_record\(/);
  assert.match(sql, /processing\.kind = 'SQUARE_UP'/);
  assert.match(sql, /v_current\.source_processing_version_id/);
  assert.match(
    sql,
    /current_processing_version_id = v_current\.source_processing_version_id/,
  );
  assert.match(sql, /state_version = state\.state_version \+ 1/);
  assert.match(sql, /message = 'SURVEY_PHOTO_SQUARE_UP_NOT_RESTORABLE'/);
  assert.match(
    sql,
    /revoke all on function api\.restore_survey_photo_square_up\([\s\S]*?from public, anon, service_role;/,
  );
  assert.match(
    sql,
    /grant execute on function api\.restore_survey_photo_square_up\([\s\S]*?to authenticated;/,
  );
});
