import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {composeSchemaMigration} from './generate-schema-migration.mjs';
const repairs=[
 ['198_mockup_preview_authenticated_access.sql','20261214153000_mockup_preview_authenticated_access.sql'],
 ['199_mockup_available_project_projection.sql','20261214153100_mockup_available_project_projection.sql'],
 ['200_mockup_three_automatic_refinements.sql','20261214153200_mockup_three_automatic_refinements.sql'],
 ['201_project_flow_read_projection_repair.sql','20261214162000_project_flow_read_projection_repair.sql'],
 ['202_mockup_refinement_claim_contract.sql','20261214162100_mockup_refinement_claim_contract.sql'],
 ['203_mockup_automatic_chain_cancellation.sql','20261214162200_mockup_automatic_chain_cancellation.sql'],
 ['204_mockup_automatic_best_available.sql','20261214162300_mockup_automatic_best_available.sql'],
];
for(const [schema,migration] of repairs) test(`repair migration is mechanically composed from ${schema}`,async()=>{
 assert.equal(await readFile('supabase/migrations/'+migration,'utf8'),await composeSchemaMigration(process.cwd(),[schema]));
});
test('available images do not write an accepted pointer or mutate proposal snapshots',async()=>{
 const sql=await readFile('supabase/schemas/199_mockup_available_project_projection.sql','utf8');
 assert.match(sql,/'available', case when available.id is null/);
 assert.match(sql,/saved\.status in \('SUCCEEDED','MANUAL_REVIEW'\)/);
 assert.match(sql,/current_job.status = 'SUCCEEDED'/);
 assert.match(sql,/saved\.organization_id=v_org and saved\.project_id=p_project_id/);
 assert.match(sql,/saved\.cleanup_version_id is not distinct from session\.active_cleanup_version_id/);
 assert.match(sql,/private\.mockup_artwork_is_active_for_photo/);
 assert.match(sql,/private\.project_mockup_workspace_before_generated_mockups/);
 assert.doesNotMatch(sql.replace(/--[^\n]*/g,''),/\b(insert|update|delete|alter|drop|truncate)\b/i);
});
test('automatic refinement count uses server parent links with bounded scope and never continues manual chains',async()=>{
 const sql=await readFile('supabase/schemas/200_mockup_three_automatic_refinements.sql','utf8');
 assert.match(sql,/refinements>=3 then return false/);
 assert.match(sql,/refinements<3/);
 assert.match(sql,/trigger\}' is distinct from 'AUTOMATIC'/);
 for(const field of ['organization_id','project_id','sign_id','photo_version_id','actor_user_id']) assert.match(sql,new RegExp(`${field}=j\\.${field}`));
 assert.match(sql,/id<cursor_job\.id/);
 assert.match(sql,/cleanup_version_id is not distinct from j.cleanup_version_id/);
 assert.match(sql,/private\.mockup_refinement_required/);
 assert.match(sql,/newer.id>j.id/);
 assert.doesNotMatch(sql,/consume_mockup_refinement_credit|insert into|update signage/i);
});
test('204 ends automatic edits on seven PASS checks and program QA, with confidence gain only for manual replacement',async()=>{
 const sql=await readFile('supabase/schemas/204_mockup_automatic_best_available.sql','utf8');
 const contract=await readFile('supabase/schemas/195_mockup_browser_loaded_refinement.sql','utf8');
 const start=contract.indexOf('if a.state=\'REVIEWED\' and private.mockup_review_shape(a.review)');
 const condition=contract.slice(start,contract.indexOf(' then\n  better:=',start));
 assert.match(condition,/a.review->>'verdict'='PASS'/);
 assert.match(condition,/candidate_qa->>'DAY'/);
 assert.match(condition,/candidate_qa->>'NIGHT'/);
 assert.match(sql,/trigger}''=''AUTOMATIC'' or \(a.review->>''confidence''\)::numeric > \(current_review->>''confidence''\)::numeric/);
 assert.doesNotMatch(sql,/confidence[^\n]*>=\s*0\.95/, 'A seven-check PASS cannot require 0.95 again in the rank or publisher');
});
