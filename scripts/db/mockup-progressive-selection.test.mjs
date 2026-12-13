import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { composeSchemaMigration } from './generate-schema-migration.mjs';
const source = '189_mockup_progressive_selection.sql';
const read = () => readFile('supabase/schemas/' + source, 'utf8');

test('progressive selection migration is exactly generated from schema', async () => {
  assert.equal(await readFile('supabase/migrations/20261213100000_mockup_progressive_selection.sql','utf8'),
    await composeSchemaMigration(process.cwd(),[source]));
});

test('preview and publication use the same selector and strict improvement, never confidence ordering', async () => {
  const sql = await read();
  assert.equal((sql.match(/a:=private.select_mockup_generation_attempt\(j.id\)/g) ?? []).length,2);
  assert.match(sql,/order by attempt_no asc loop/);
  assert.match(sql,/p_new->>'state' is distinct from 'REVIEWED'/);
  assert.match(sql,/if n<o then return false/);
  assert.match(sql,/return improved/);
  assert.doesNotMatch(sql,/confidence.*desc/i);
  assert.match(sql,/if not found or j.manifest\?'refinement' then return null/);
});

test('cancel requires an owned, current, complete pair and only stops future attempts', async () => {
  const sql = await read();
  for (const guard of ["j.actor_user_id<>p_actor_user_id", "m.status='active' and o.status='active'",
    "m.role in ('owner','admin','sales','estimator','designer','surveyor')", 'private.mockup_generation_source_is_current',
    'private.mockup_artwork_is_active_for_photo', 'pg_advisory_xact_lock', 'for update',
    "coalesce(day_result,candidate_day) is not null", "j.night_prompt is null or coalesce(night_result,candidate_night) is not null",
    "MOCKUP_CANCEL_NOT_READY", "MOCKUP_IDEMPOTENCY_CONFLICT"])
    assert.ok(sql.includes(guard),guard);
  assert.match(sql,/v_job.cancellation_request is not null[\s\S]*'state','TERMINAL'/);
  assert.match(sql,/a.state in \('REVIEWED','QA_FAILED'\)/);
  assert.match(sql,/'status','RUNNING','replayed',replay/);
  assert.doesNotMatch(sql,/consume_mockup_refinement_credit|start_mockup_generation\(/);
});

test('cancel preserves selected feedback and direct-failure images without changing approved history', async () => {
  const sql = await read();
  assert.match(sql,/attempt_no=j.selected_attempt_no/);
  assert.match(sql,/cancellation_request->>'reviewFailure'/);
  assert.match(sql,/p_status:='MANUAL_REVIEW'; p_error_code:='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED'/);
  assert.match(sql,/MOCKUP_PROGRESSIVE_BASELINE_MISMATCH/);
  assert.doesNotMatch(sql,/drop\s+(table|schema|database)|truncate|delete\s+from|disable row level/i);
});
