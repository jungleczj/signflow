import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {composeSchemaMigration} from './generate-schema-migration.mjs';
const source='183_mockup_candidate_delivery.sql';
const read=()=>readFile('supabase/schemas/'+source,'utf8');

test('manual refinement migration is generated from credit and refinement schema sources in dependency order',async()=>{
 const generated=await composeSchemaMigration(process.cwd(),['185_mockup_refinement_credit.sql','184_mockup_paid_refinement.sql']);
 assert.equal(await readFile('supabase/migrations/20261213040000_mockup_paid_refinement.sql','utf8'),generated);
});

test('candidate capture is confined to a current job, stored object and one immutable mode per lease',async()=>{
 const sql=await read();
 assert.match(sql,/add column candidate_day jsonb,[\s\S]*add column candidate_night jsonb/);
 for(const field of ['organization_id','project_id','sign_id','photo_version_id'])
  assert.ok(sql.includes('a.'+field+'=v_job.'+field));
 for(const rule of ['service_role',"v_job.status<>'RUNNING'",'v_job.lease_token is distinct from p_lease_token',
   "m.status='active' and o.status='active'",'private.mockup_generation_source_is_current',
   'private.mockup_artwork_is_active_for_photo',"a.state='CALL_STARTED'",'MOCKUP_CANDIDATE_IDEMPOTENCY_CONFLICT'])
  assert.ok(sql.includes(rule),rule);
 assert.match(sql,/storage.objects[\s\S]*o.bucket_id='project-assets'[\s\S]*o.name=p_result->>'path'/);
 assert.match(sql,/if v_previous<>p_result then/);
 assert.match(sql,/coalesce\(\(candidate_qa->>p_mode\)::boolean,false\) or coalesce\(p_qa_passed,false\)/);
 assert.match(sql,/revoke all on function api.record_mockup_generation_candidate[\s\S]*from public, anon, authenticated/);
 assert.match(sql,/grant execute on function api.record_mockup_generation_candidate[\s\S]*to service_role/);
 const capture=sql.split('-- Known output-QA')[0];
 assert.doesNotMatch(capture,/mockup_generation_current|set status|billing_usage_events/i);
});

test('fallback chooses a stored complete pair by visible checks without promoting rejected output',async()=>{
 const sql=await read();
 assert.match(sql,/a.state in \('REVIEWED','QA_FAILED'\)[\s\S]*a.attempt_no between 1 and 3/);
 assert.match(sql,/coalesce\(a.day_result,a.candidate_day\)[\s\S]*coalesce\(a.night_result,a.candidate_night\)/);
 assert.match(sql,/c.value='PASS'\) desc,[\s\S]*c.value='FAIL'\) asc/);
 assert.match(sql,/a.attempt_no asc limit 1/);
 assert.match(sql,/'MANUAL_REVIEW',[\s\S]*'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED'/);
 assert.match(sql,/'selection','BEST_AVAILABLE'/);
 assert.match(sql,/'retainCandidates',true/);
 assert.doesNotMatch(sql,/mockup_generation_current|billing_usage_events/);
 assert.doesNotMatch(sql,/review->>'confidence'\)[:]*numeric desc/);
});

test('new capture and display migration is generated, uniquely guarded and non-destructive',async()=>{
 const sql=await read();
 assert.equal(await readFile('supabase/migrations/20261213020000_mockup_candidate_delivery.sql','utf8'),
  await composeSchemaMigration(process.cwd(),[source]));
 assert.match(sql,/<>1 then\s+raise exception 'MOCKUP_CANDIDATE_BASELINE_MISMATCH'/);
 assert.doesNotMatch(sql,/\b(drop|truncate)\s+(table|schema|database)\b/i);
});

test('paid refinement keeps a parent, charges atomically after eligibility and never opens a second automatic round',async()=>{
 const sql=await readFile('supabase/schemas/184_mockup_paid_refinement.sql','utf8');
 assert.ok(sql.indexOf("message='MOCKUP_ALREADY_QUALIFIED'") < sql.indexOf('perform api.consume_mockup_refinement_credit'));
 assert.match(sql,/replay.command_hash<>v_hash/);
 assert.match(sql,/refinement' and v_primary_count>=1/);
 assert.match(sql,/refinement' then[\s\S]*return private.publish_mockup_refinement/);
 assert.match(sql,/refinement_comparison->>'verdict'='BETTER'/);
 assert.match(sql,/case a.review->'checks'->>old.key when 'PASS' then 2 when 'UNCERTAIN' then 1 else 0 end/);
 assert.match(sql,/'MOCKUP_REFINEMENT_UNCHANGED'/);
 assert.match(sql,/a.day_result is not distinct from nullif\(j.manifest#>'\{refinement,currentDay\}'/);
 assert.match(sql,/a.night_result is not distinct from nullif\(j.manifest#>'\{refinement,currentNight\}'/);
});

test('single-click credit is organization scoped, idempotent and checked under a shared quota lock',async()=>{
 const sql=await readFile('supabase/schemas/185_mockup_refinement_credit.sql','utf8');
 assert.match(sql,/coalesce\(auth.jwt\(\)->>'role',''\)<>'service_role'/);
 assert.match(sql,/v_job.actor_user_id[\s\S]*m.status='active' and o.status='active'/);
 assert.match(sql,/v_period:=to_char\(v_job.created_at at time zone 'UTC','YYYY-MM'\)/);
 assert.match(sql,/pg_advisory_xact_lock\(hashtextextended/);
 assert.match(sql,/p_gate_mode='enforce' and not v_subscribed/);
 assert.match(sql,/greatest\(v_balance,0\)\+1>v_quota/);
 assert.match(sql,/event_kind when 'RESERVE' then quantity when 'RELEASE' then -quantity else 0 end/);
 assert.match(sql,/'RESERVE',1,'reserve:'\|\|v_key[\s\S]*'SETTLE',1,'settle:'\|\|v_key/);
 assert.doesNotMatch(sql,/on conflict[\s\S]*do nothing|provider_subscription_id=/i);
});
