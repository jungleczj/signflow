import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { composeSchemaMigration } from './generate-schema-migration.mjs';

const root = process.cwd();
const file = '58_survey_photo_measurement_projection.sql';

test('new forward migration is the exact schema 58 composition', async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/20261004190000_survey_photo_measurement_projection.sql`, 'utf8'),
    await composeSchemaMigration(root, [file]),
  );
});

test('Mockup measurement projection retains only current legacy calibration and current Survey events', async () => {
  const sql = await readFile(`${root}/supabase/schemas/${file}`, 'utf8');
  assert.match(sql, /create or replace function api\.project_mockup_workspace/);
  assert.match(sql, /legacy_measurement\.value->>'photo_version_id'/);
  assert.match(sql, /current_photo\.value->>'id' = legacy_measurement\.value->>'photo_version_id'/);
  assert.match(sql, /current_photo\.value->>'originalPhotoVersionId' = legacy_measurement\.value->>'photo_version_id'/);
  assert.match(sql, /survey_sign\.value->'photos'/);
  assert.match(sql, /event\.value \|\| jsonb_build_object/);
  assert.match(sql, /'9223372036854775808' \|\| \(event\.value->>'id'\)/);
  assert.match(sql, /grant execute on function api\.project_mockup_workspace\(uuid,bigint\)/);
  const oldMigration = await readFile(`${root}/supabase/migrations/20261004173000_survey_photo_state.sql`, 'utf8');
  assert.equal(oldMigration, await composeSchemaMigration(root, ['57_survey_photo_state.sql']));
});

test('pgTAP contract covers legacy, merged, reassigned and processed states', async () => {
  const sql = await readFile(`${root}/supabase/tests/survey_photo_state.contract.sql`, 'utf8');
  assert.match(sql, /extensions\.plan\(59\)/);
  for (const name of [
    'UNCHANGED_ORIGINAL_RETAINS_LEGACY_CALIBRATION',
    'NEW_SURVEY_EVENT_REQUIRES_REVIEW',
    'CURRENT_LEGACY_AND_NEW_EVENTS_ARE_MERGED',
    'REASSIGNMENT_HIDES_STALE_LEGACY_AND_NEW_MEASUREMENTS',
    'PROCESSING_HIDES_STALE_MEASUREMENT_EVENTS',
  ]) assert.ok(sql.includes(name), name);
  assert.equal([...sql.matchAll(/select extensions\.(?:has_table|has_function|is|throws_ok)\(/g)].length, 59);
});
