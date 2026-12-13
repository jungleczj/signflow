import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import test from 'node:test';
const read = () => readFile('.scratch/mockup-editor/cleanup-background-authority-2026-12-13.sql','utf8');
async function targets() {
  return [...(await read()).matchAll(/\('(image\.cleanup\.(?:generate|refine))','([a-f0-9]{32})','([a-f0-9]{32})',\$prompt\$([\s\S]*?)\$prompt\$\)/g)];
}
test('both exact prompts have verified hashes and preserve complete sign removal and hidden-scene reconstruction',async()=>{
  const rows = await targets(); assert.equal(rows.length,2);
  for(const row of rows) assert.equal(createHash('md5').update(row[4]).digest('hex'),row[3]);
  const initial = rows.find(r=>r[1]==='image.cleanup.generate')[4];
  assert.ok(initial.includes('remove the complete sign assembly in one edit.'));
  assert.ok(initial.includes('Infer the scene hidden behind the sign from the whole photograph and reconstruct whatever actually continues through that area.'));
});
test('both prompts require same-surface evidence rather than invented structure or mixed foreground colors',async()=>{
  for(const row of await targets()) for(const rule of [
    'never average colors across the sign\'s bounding rectangle',
    'original hue, saturation and brightness',
    'on the same physical surface on both sides establish its position and direction',
    'Never extend posts, beams, joints or edges from below, above or another plane',
    'no new vertical or horizontal strips, frame dividers, panel seams',
    'Do not infer hidden components from symmetry, repetition or typical construction',
    'without adding geometric features',
  ]) assert.ok(row[4].includes(rule),`${row[1]} missing ${rule}`);
});
test('refinement edits the latest image while using the original as the background authority, never restoring its sign',async()=>{
  const refine = (await targets()).find(r=>r[1]==='image.cleanup.refine')[4];
  assert.ok(refine.includes('edit the first image (the latest Cleanup)'));
  assert.ok(refine.includes('original reference as the authority for background color'));
  assert.ok(refine.includes('never restore its removed sign'));
  assert.ok(refine.includes('remove structures introduced by an earlier Cleanup'));
});
test('the data correction changes only scoped Registry prompts and updated timestamps',async()=>{
  const sql = await read();
  assert.match(sql,/update private.ai_model_registry set prompt_template=p.prompt,updated_at=now\(\)/);
  assert.match(sql,/where route_key=r.route_key and model_id=r.model_id and prompt_template=r.prompt_template/);
  assert.match(sql,/md5\(r.prompt_template\)<>p.old_hash/);
  assert.match(sql,/if seen<>2 then/);
  assert.doesNotMatch(sql,/\b(?:alter|drop|truncate|delete)\s+(?:table|schema|database|from)|set\s+(?:status|model_id|request_limits|unit_cost_micros)/i);
});
