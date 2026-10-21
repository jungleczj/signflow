import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { composeSchemaMigration } from './generate-schema-migration.mjs';

const root = process.cwd();
const schemaFile = '61_projects_page_survey_status.sql';
const migrationFile = '20261009120000_projects_page_survey_status.sql';

test('Projects page Survey status migration is generated from the new schema source', async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migrationFile}`, 'utf8'),
    await composeSchemaMigration(root, [schemaFile]),
  );
});

test('Projects page keeps its existing contract and derives Survey status from live projections', async () => {
  const [previous, current] = await Promise.all([
    readFile(`${root}/supabase/schemas/56_project_sign_business_deletion.sql`, 'utf8'),
    readFile(`${root}/supabase/schemas/${schemaFile}`, 'utf8'),
  ]);
  const oldPage = previous.match(/create or replace function api\.projects_page\([\s\S]*?\n\$\$;/)?.[0];
  assert.ok(oldPage, 'deployed Projects page projection exists');
  const newPage = current.match(/create or replace function api\.projects_page\([\s\S]*?\n\$\$;/)?.[0];
  assert.ok(newPage, 'new schema replaces the existing signature');
  const keys = (sql) => [...sql.matchAll(/^\s+'([a-z_]+)', /gm)].map((match) => match[1]);
  assert.deepEqual(keys(newPage).filter((key) => key !== 'survey_status'), keys(oldPage),
    'all existing page JSON fields and order must remain intact');
  assert.match(newPage, /returns table \(projects jsonb, next_cursor jsonb\)/);
  assert.match(newPage, /auth\.uid\(\) is distinct from p_actor_user_id/);
  assert.match(newPage, /active\.status = 'active'/);
  assert.match(newPage, /project\.organization_id = v_organization_id/);
  assert.match(newPage, /api\.read_project_survey_photos\(project\.id\)/);
  assert.match(newPage, /api\.read_project_survey_checklist\(project\.id\)/);
  assert.match(newPage, /'survey_status', \(/);
  assert.match(newPage, /'SURVEY_COMPLETE'/);
  assert.match(newPage, /'SURVEY_IN_PROGRESS'/);
  assert.match(newPage, /'NEEDS_SURVEY'/);
  assert.match(newPage, /measurement\.value->>'dimensionKind' in \('WIDTH', 'HEIGHT'\)/);
  assert.match(newPage, /measurement\.value->>'coreMeasurement' = 'true'/);
  assert.match(newPage, /\(measurement\.value->>'realLengthInches'\)::numeric > 0/);
  assert.match(newPage, /ready_sign_count = sign_count/);
  assert.match(newPage, /checked_count = checklist_count/);
  assert.doesNotMatch(newPage.match(/'survey_status', \([\s\S]*?\n\s+\),\n\s+'map_count'/)?.[0] ?? '', /current_milestone|project_stage_events/);
  assert.match(newPage, /sign\.deleted_at is null/);
  assert.doesNotMatch(current, /security definer|grant execute|revoke all/i,
    'replacement must inherit existing invoker security and grants');
});

test('shared Survey projections exclude removed, stale, reassigned and superseded evidence', async () => {
  const [photos, checklist] = await Promise.all([
    readFile(`${root}/supabase/schemas/57_survey_photo_state.sql`, 'utf8'),
    readFile(`${root}/supabase/schemas/54_survey_checklist_commands.sql`, 'utf8'),
  ]);
  const projection = photos.match(/create function api\.read_project_survey_photos\([\s\S]*?\n\$\$;/)?.[0];
  assert.ok(projection);
  assert.match(projection, /photo\.source_survey_photo_version_id is null/);
  assert.match(projection, /state\.removed_at is null/);
  assert.match(projection, /active_sign\.deleted_at is null/);
  assert.match(projection, /distinct on \(event\.original_photo_version_id,event\.measurement_key\)/);
  assert.match(projection, /photo\.assigned_sign_id = event\.assigned_sign_id/);
  assert.match(projection, /photo\.current_processing_version_id is not distinct from event\.processing_version_id/);
  assert.match(projection, /event\.action = 'SAVE'/);
  const read = checklist.split('create function private.authenticated_save_project_survey_check')[0];
  assert.match(read, /coalesce\(response\.checked, false\)/);
  assert.match(read, /'checked', false, 'answered', false/);
  assert.match(read, /template\.template_key = v_config\.template_key/);
});
