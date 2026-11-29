import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "130_mockup_approved_result_reuse.sql";

test("only the current six-check-approved exact input may be reused", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /status='SUCCEEDED'/);
  assert.match(sql, /selected_attempt_no is not null/);
  assert.match(sql, /attempt\.state='REVIEWED'/);
  assert.match(sql, /attempt\.review->>'verdict'='PASS'/);
  assert.match(sql, /attempt\.review->'checks'=jsonb_build_object\(/);
  assert.match(sql, /job\.manifest=p_manifest/);
  assert.match(sql, /job\.day_prompt=p_day_prompt/);
  assert.match(sql, /job\.night_prompt is not distinct from p_night_prompt/);
  assert.match(sql, /job\.cleanup_version_id is not distinct from p_cleanup_version_id/);
  assert.match(sql, /job\.artwork_version_id=p_artwork_version_id/);
  assert.match(sql, /job\.prompt_version=p_prompt_version/);
  assert.match(sql, /'replayed',true/);
  assert.doesNotMatch(sql, /\b(?:drop|truncate|delete)\b/i);
});

test("reuse patch is mechanically generated and rejects an unknown source function", async () => {
  const actual = await readFile(`supabase/migrations/20261128160000_mockup_approved_result_reuse.sql`, "utf8");
  assert.equal(actual, await composeSchemaMigration(process.cwd(), [source]));
  assert.match(actual, /ee79cc25aadf157f83938d73bd43eb3d/);
  assert.match(actual, /MOCKUP_REUSE_BASELINE_MISMATCH/);
});
