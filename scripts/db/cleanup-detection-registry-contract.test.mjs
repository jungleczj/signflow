import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

test("the detection model correction is a new forward composition, not an edit of deployed schema 62", async () => {
  const root = process.cwd();
  assert.equal(
    await readFile(
      `${root}/supabase/migrations/20261011133000_cleanup_detection_model.sql`,
      "utf8",
    ),
    await composeSchemaMigration(root, ["63_cleanup_detection_model.sql"]),
  );
});
test("only the incompatible pending detection profile changes; no model is approved or evaluated by the migration", async () => {
  const sql = await readFile(
    `${process.cwd()}/supabase/schemas/63_cleanup_detection_model.sql`,
    "utf8",
  );
  assert.match(sql, /route_key = 'image\.cleanup\.detect'/);
  assert.match(sql, /model_id = 'gemini-3\.1-flash-image'/);
  assert.match(sql, /status = 'PENDING_EVALUATION'/);
  assert.match(sql, /model_id = 'gemini-3\.8-flash'/);
  assert.match(sql, /unit_cost_micros = null/);
  assert.match(sql, /evaluated_at = null/);
  assert.doesNotMatch(sql, /set\s+status\s*=\s*'APPROVED'/i);
  assert.match(sql, /CLEANUP_DETECTION_PROFILE_REVIEW_REQUIRED/);
});
