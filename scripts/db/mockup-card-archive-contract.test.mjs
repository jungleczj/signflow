import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {composeSchemaMigration} from './generate-schema-migration.mjs';
for(const [schema,migration] of [
 ['196_mockup_batch_cards.sql','20261213171000_mockup_batch_cards.sql'],
 ['197_mockup_card_specification_archive.sql','20261213172000_mockup_card_specification_archive.sql']]){
 test(`${schema} is generated and preserves forward-only tenant boundaries`,async()=>{
  const sql=await readFile(`supabase/schemas/${schema}`,'utf8');
  assert.equal(await readFile(`supabase/migrations/${migration}`,'utf8'),await composeSchemaMigration(process.cwd(),[schema]));
  assert.doesNotMatch(sql,/\b(drop|truncate|delete\s+from)\b/i);
  assert.match(sql,/organization_id/);assert.match(sql,/project_id/);assert.match(sql,/photo_version_id/);
 });
}
test('card archive exposes public snapshots, not private image underlays',async()=>{
 const sql=await readFile('supabase/schemas/197_mockup_card_specification_archive.sql','utf8');
 assert.match(sql,/'autoRefine',private.mockup_auto_refinement_available/);
 assert.match(sql,/'cardElements'/);assert.match(sql,/'confirmedDimensions',layer->'confirmedDimensions'/);
 assert.doesNotMatch(sql,/underlayHash|storage_object_name/);
 assert.match(sql,/measurement_key/);assert.match(sql,/e.action='SAVE'/);
 assert.match(sql,/revoke all on function private.mockup_confirmed_scale/);
});

test('Refine inherits its frozen scale while a fresh generation uses current confirmed calibration',async()=>{
 const sql=await readFile('supabase/schemas/197_mockup_card_specification_archive.sql','utf8');
 assert.match(sql,/case when p_manifest \? ''refinement'' then coalesce\(nullif\(p_manifest->''confirmedScale''/);
 assert.match(sql,/else private\.mockup_confirmed_scale\(v_org,p_project_id,p_sign_id,p_photo_version_id\) end/);
});

test('explicit axis calibrations outrank nullable generic scales',async()=>{
 const sql=await readFile('supabase/schemas/197_mockup_card_specification_archive.sql','utf8');
 assert.match(sql,/\(dimension_kind='WIDTH'\) desc nulls last,core_measurement desc nulls last/);
 assert.match(sql,/\(dimension_kind='HEIGHT'\) desc nulls last,core_measurement desc nulls last/);
});

test('expired jobs retain saved candidates and unchanged refinements retain their parent images',async()=>{
 const sql=await readFile('supabase/schemas/197_mockup_card_specification_archive.sql','utf8');
 assert.match(sql,/v_candidate:=private\.select_mockup_generation_attempt\(v_job\.id\)/);
 assert.match(sql,/day_result=v_timeout_day,night_result=v_timeout_night/);
 assert.match(sql,/v_job\.manifest \? 'refinement' then 'MOCKUP_REFINEMENT_UNCHANGED'/);
});
