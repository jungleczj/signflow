import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "125_mockup_review_confidence_separation.sql";
const migration = "20261128100000_mockup_review_confidence_separation.sql";

test("six-check visual verdict and early-publication confidence are separate", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /Report PASS when all six visible checks pass/);
  assert.match(sql, /A PASS may have confidence below 0\.95/);
  assert.match(sql, /Never turn a visible failure or uncertain check into PASS/);
  assert.match(sql, /status = 'PENDING_EVALUATION'/);
  assert.match(sql, /evaluated_at = null/);
  assert.match(sql, /MOCKUP_REVIEW_CONFIDENCE_BASELINE_MISMATCH/);
});

test("confidence correction matches the reviewer prompt after the perspective migration", async () => {
  const [baseSql, perspectiveSql, confidenceSql] = await Promise.all([
    readFile("supabase/schemas/120_mockup_visual_review_sign_lighting.sql", "utf8"),
    readFile("supabase/schemas/122_mockup_visual_review_wall_perspective.sql", "utf8"),
    readFile(`supabase/schemas/${source}`, "utf8"),
  ]);
  const basePrompt = /set prompt_template = \$prompt\$\n([\s\S]*?)\n\$prompt\$/m.exec(baseSql)?.[1];
  assert.ok(basePrompt, "reviewer base prompt exists");
  let effectivePrompt = basePrompt;
  const perspectivePatches = [
    ...perspectiveSql.matchAll(/'(- (?:sceneConsistency|returnAppearance):[^']*)'/g),
  ].map((match) => match[1]);
  assert.equal(perspectivePatches.length, 4);
  for (let index = 0; index < perspectivePatches.length; index += 2) {
    const [before, after] = perspectivePatches.slice(index, index + 2);
    assert.ok(effectivePrompt.includes(before));
    effectivePrompt = effectivePrompt.replace(before, after);
  }
  const confidencePatches = [
    ...confidenceSql.matchAll(/'(Any FAIL or UNCERTAIN prevents an overall PASS\.[^']*)'/g),
  ].map((match) => match[1]);
  assert.equal(confidencePatches.length, 2);
  assert.ok(effectivePrompt.includes(confidencePatches[0]));
  effectivePrompt = effectivePrompt.replace(
    confidencePatches[0],
    confidencePatches[1],
  );
  assert.match(effectivePrompt, /A PASS may have confidence below 0\.95/);
  assert.match(effectivePrompt, /vanishing directions and foreshortening/);
  assert.doesNotMatch(effectivePrompt, /Overall PASS requires confidence at least 0\.95/);
  assert.ok(effectivePrompt.length <= 8000, "reviewer Registry prompt length");
});

test("confidence correction migration is generated from its source", async () => {
  const actual = await readFile(`supabase/migrations/${migration}`, "utf8");
  assert.equal(actual, await composeSchemaMigration(process.cwd(), [source]));
});
