import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "134_mockup_composition_reviewed_attempts.sql";
const migration = "20261129030000_mockup_composition_reviewed_attempts.sql";

test("multi-element attempts remove only the frozen unsupported gate", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /md5\(v_source\) <> 'c9829cd816344add528efc7e6f1808dc'/);
  assert.match(sql, /v_matches <> 1/);
  assert.match(sql, /MOCKUP_ATTEMPT_UNSUPPORTED/);
  assert.match(sql, /perform private\.require_mockup_card_parent\(/);
  assert.match(sql, /v_job\.manifest->'cardUpdate',v_job\.night_prompt is not null/);
  assert.match(sql, /artwork\.organization_id=v_job\.organization_id/);
  assert.match(sql, /artwork\.project_id=v_job\.project_id/);
  assert.match(sql, /artwork\.sign_id=v_job\.sign_id/);
  assert.match(sql, /artwork\.content_hash=v_job\.manifest#>>'\{spec,composition,artworkHash\}'/);
  assert.match(sql, /md5\(v_source\) <> 'b8c58029c6705f55c286f680b5fb1cc0'/);
  assert.match(sql, /private\.publish_best_mockup_generation_attempt\(bigint,uuid,text\)/);
  assert.match(sql, /private\.require_mockup_composition_result_layers\(\s*v_job\.manifest,v_job\.artwork_version_id,v_best\.day_result\)/);
  assert.match(sql, /private\.require_mockup_composition_result_layers\(\s*v_job\.manifest,v_job\.artwork_version_id,v_best\.night_result\)/);
  assert.match(sql, /jsonb_array_length\(v_layers\) <> v_expected_count/);
  assert.match(sql, /v_composition is null or p_manifest \? 'cardUpdate' then return/);
  assert.match(sql, /v_layer#>>'\{region,left\}'/);
  assert.match(sql, /v_layer#>>'\{region,height\}'/);
  assert.match(sql, /v_matches <> 1/);
  assert.doesNotMatch(sql, /\b(?:drop|truncate|delete)\b/i);
  assert.doesNotMatch(sql, /\bupdate\s+signage\.mockup_generation_jobs\b/i);
});

test("multi-element review migration is a mechanical schema copy", async () => {
  const actual = await readFile(`supabase/migrations/${migration}`, "utf8");
  assert.equal(actual, await composeSchemaMigration(process.cwd(), [source]));
});

test("publish patch is pinned to the exact existing selection function", async () => {
  const base = await readFile("supabase/schemas/124_mockup_reviewed_attempts.sql", "utf8");
  const start = base.indexOf("create function private.publish_best_mockup_generation_attempt(");
  assert.ok(start >= 0);
  const open = base.indexOf("$$", start);
  const close = base.indexOf("$$;", open + 2);
  const body = base.slice(open + 2, close);
  assert.equal(createHash("md5").update(body).digest("hex"), "b8c58029c6705f55c286f680b5fb1cc0");
  assert.equal(
    body.split("perform private.complete_mockup_generation(\n    p_job_id,p_lease_token,'SUCCEEDED',v_best.day_result,v_best.night_result,").length - 1,
    1,
  );
});
