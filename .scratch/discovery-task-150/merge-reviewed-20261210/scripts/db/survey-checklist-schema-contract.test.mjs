import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSchemaMigration } from './generate-schema-migration.mjs';
const files = ['53_survey_checklist_domain.sql', '54_survey_checklist_commands.sql', '55_signage_pm_template.sql'];
const root = process.cwd();
test('tenant checklist schema, immutable versions and exact RPC grants', async () => {
  const [domain, commands, registry] = await Promise.all(files.map(file => readFile(`${root}/supabase/schemas/${file}`, 'utf8')));
  for (const table of ['survey_templates', 'survey_template_versions', 'survey_template_items', 'surveys', 'survey_responses']) {
    assert.match(domain, new RegExp(`create table app\\.${table} \\(`));
    assert.match(domain, new RegExp(`alter table app\\.${table} force row level security`));
  }
  assert.match(domain, /unique \(organization_id, project_id, template_id\)/);
  assert.match(domain, /unique \(organization_id, survey_id, item_id\)/);
  assert.match(domain, /check \(response_version > 0\)/);
  assert.match(domain, /checked boolean not null/);
  assert.match(domain, /references app\.survey_template_items \(organization_id, template_version_id, id\)/);
  assert.match(domain, /references app\.surveys \(organization_id, id, template_version_id\)/);
  assert.match(domain, /before update or delete on app\.survey_template_versions/);
  assert.match(domain, /before update or delete on app\.survey_template_items/);
  const read = commands.split('create function private.authenticated_save_project_survey_check')[0];
  assert.doesNotMatch(read, /\b(insert into|update app\.|delete from)\b/i);
  for (const name of ['api.read_project_survey_checklist', 'private.authenticated_read_project_survey_checklist', 'api.save_project_survey_check', 'private.authenticated_save_project_survey_check']) {
    assert.ok(commands.includes(`revoke all on function ${name}`));
    assert.ok(commands.includes(`grant execute on function ${name}`));
  }
  assert.match(commands, /on conflict on constraint surveys_project_template_unique/);
  assert.match(commands, /'owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor'/);
  assert.match(commands, /active\.organization_id = project\.organization_id/);
  assert.doesNotMatch(commands, /signage\./);
  assert.match(registry, /signage\.pm\.default/);
  const ts = await readFile(`${root}/packages/vertical-signage/src/default-pm-checklist.ts`, 'utf8');
  for (const value of ['signage.pm.default', 'facade_type', 'Check facade type', 'power_source', 'Power Source', 'width', 'Width', 'CHECK']) {
    assert.ok(registry.includes(value), `SQL registry missing ${value}`);
    assert.ok(ts.includes(value), `TypeScript registry missing ${value}`);
  }
  const sqlItems = JSON.parse(registry.match(/'(\[[\s\S]*\])'::jsonb/)[1]);
  const tsItems = [...ts.matchAll(/key:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*answerType:\s*"([^"]+)"/g)]
    .map(([, key, label, answerType]) => ({ key, label, answerType }));
  assert.deepEqual(sqlItems, tsItems, 'item key/label/type/order must match the actual vertical definition');
  assert.match(ts, /version:\s*1/);
  assert.match(registry, /'signage\.pm\.default', 1,/);
  assert.match(domain, /add column vertical_key text not null default 'SIGNAGE'/);
  assert.match(commands, /config\.vertical_key = v_vertical/);
  const create = await readFile(`${root}/supabase/schemas/47_project_create_roster_upgrade.sql`, 'utf8');
  assert.match(create, /p_command ->> 'verticalKey' <> 'SIGNAGE'/);
  assert.doesNotMatch(commands, /update app\.projects|order by active\.organization_id/);
  assert.ok(commands.indexOf('if found then\n    if v_stored.command_hash') < commands.indexOf('VERSION_CONFLICT'),
    'idempotent replay must precede expected-version conflict');
  assert.match(read, /item\.template_version_id = v_survey\.template_version_id/);
  assert.match(commands, /for share of member, organization/);
});
test('generated migration equals schema composition byte for byte', async () => {
  const names = (await readdir(`${root}/supabase/migrations`)).filter(name => /^\d{14}_survey_checklist\.sql$/.test(name));
  assert.equal(names.length, 1);
  assert.equal(await readFile(`${root}/supabase/migrations/${names[0]}`, 'utf8'), await composeSchemaMigration(root, files));
});

test('read and save select the registered template identity without replacing its bound version', async () => {
  const commands = await readFile(`${root}/supabase/schemas/54_survey_checklist_commands.sql`, 'utf8');
  const runtimes = commands.split('create function api.read_project_survey_checklist')[0]
    .split('create function private.authenticated_save_project_survey_check');
  for (const runtime of runtimes) {
    const lookup = runtime.match(/select survey\.\* into v_survey[\s\S]*?;/)?.[0];
    assert.ok(lookup, 'each runtime must resolve its project instance');
    assert.match(lookup, /join app\.survey_templates as template/,
      'do not select an unrelated checklist just because it was created first');
    assert.match(lookup, /template\.organization_id = survey\.organization_id/);
    assert.match(lookup, /template\.id = survey\.template_id/);
    assert.match(lookup, /template\.template_key = v_config\.template_key/);
    assert.doesNotMatch(lookup, /order by survey\.id|limit 1|v_config\.version/,
      'select by template identity; a newer registry version must not replace the existing binding');
    assert.ok(runtime.indexOf('config.vertical_key = v_vertical') < runtime.indexOf(lookup),
      'resolve the trusted vertical registration before choosing a project instance');
  }
  assert.match(runtimes[0], /version\.id = v_survey\.template_version_id/);
  assert.match(runtimes[1], /item\.template_version_id = v_survey\.template_version_id/);
});
