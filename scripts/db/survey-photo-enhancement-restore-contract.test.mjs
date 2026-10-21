import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { composeSchemaMigration } from './generate-schema-migration.mjs';

const root = process.cwd();
const schema = '59_survey_photo_enhancement_restore.sql';
const migration = '20261005103000_survey_photo_enhancement_restore.sql';

test('enhancement Restore forward migration exactly composes schema 59', async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, 'utf8'),
    await composeSchemaMigration(root, [schema]),
  );
});

test('restore uses an audited versioned command and exposes the immediate enhancement source', async () => {
  const sql = await readFile(`${root}/supabase/schemas/${schema}`, 'utf8');
  assert.match(sql, /create function api\.restore_survey_photo_enhancement\(/);
  assert.match(sql, /private\.survey_photo_replay\(/);
  assert.match(sql, /private\.survey_photo_record\(/);
  assert.match(sql, /source_processing_version_id/);
  assert.match(sql, /create function api\.read_survey_photo_enhancement_comparison\(/);
  assert.match(sql, /coalesce\(source\.content_hash, root\.content_hash\), current\.content_hash/);
  assert.match(sql, /v_current\.source_processing_version_id/);
});
