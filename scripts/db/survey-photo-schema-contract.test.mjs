import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { composeSchemaMigration } from './generate-schema-migration.mjs';

const root = process.cwd();
const schemaPath = `${root}/supabase/schemas/57_survey_photo_state.sql`;
const migrationPath = `${root}/supabase/migrations/20261004173000_survey_photo_state.sql`;

test('Survey current photo is a real Mockup version with one active root', async () => {
  const sql = await readFile(schemaPath, 'utf8');
  assert.match(sql, /add column source_survey_photo_version_id bigint/);
  assert.match(sql, /current_photo_version_id bigint not null/);
  assert.match(sql, /survey_photo_state_current_photo_fk foreign key\s*\(organization_id, project_id, current_sign_id, current_photo_version_id\)/);
  assert.match(sql, /create function private\.materialize_survey_photo_version\(/);
  assert.match(sql, /insert into signage\.photo_versions \([\s\S]*?source_survey_photo_version_id/);
  assert.match(sql, /photo\.source_survey_photo_version_id is null\s+and state\.removed_at is null/);
  assert.match(sql, /'id',photo\.current_photo_version_id::text/);
  assert.match(sql, /'originalPhotoVersionId',photo\.id::text/);
  assert.match(sql, /'photo_version_id',photo\.current_photo_version_id::text/);
  assert.match(sql, /v_state\.current_photo_version_id <> new\.photo_version_id/);
  assert.match(sql, /current_photo_version_id = v_current_photo_id/g);
  assert.match(sql, /and photo\.source_survey_photo_version_id is null/);
});

test('forward migration is the exact schema composition', async () => {
  assert.equal(await readFile(migrationPath, 'utf8'),
    await composeSchemaMigration(root, ['57_survey_photo_state.sql']));
});

test('local SQL contract covers reassignment, processing, counts and history', async () => {
  const sql = await readFile(`${root}/supabase/tests/survey_photo_state.contract.sql`, 'utf8');
  assert.match(sql, /extensions\.plan\(59\)/);
  assert.match(sql, /REASSIGN_MATERIALIZES_CURRENT_PHOTO_VERSION/);
  assert.match(sql, /CURRENT_PHOTO_VERSION_BELONGS_TO_ASSIGNED_SIGN/);
  assert.match(sql, /DERIVED_VERSION_NOT_DOUBLE_COUNTED/);
  assert.match(sql, /PROCESSED_PHOTO_IS_REAL_MOCKUP_VERSION/);
  assert.match(sql, /MOCKUP_WORKSPACE_EXPOSES_CURRENT_PHOTO_VERSION/);
  assert.match(sql, /PRE_PROCESS_MEASUREMENT_NO_LONGER_CURRENT/);
  assert.match(sql, /REASSIGN_AND_PROCESS_VERSIONS_REMAIN_IN_HISTORY/);
  assert.equal([...sql.matchAll(/select extensions\.(?:has_table|has_function|is|throws_ok)\(/g)].length, 59);
});
