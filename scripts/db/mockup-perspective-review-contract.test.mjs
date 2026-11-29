import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const source = "122_mockup_visual_review_wall_perspective.sql";
const migration = "20261127120000_mockup_visual_review_wall_perspective.sql";

test("reviewer checks oblique-wall perspective within scene consistency", async () => {
  const sql = await readFile(join(root, "supabase", "schemas", source), "utf8");
  assert.match(sql, /sceneConsistency/);
  assert.match(sql, /oblique wall/);
  assert.match(sql, /vanishing directions/);
  assert.match(sql, /foreshortening/);
  assert.match(sql, /wall contact/);
  assert.match(sql, /status = 'PENDING_EVALUATION'/);
  assert.match(sql, /evaluated_at = null/);
});

test("perspective reviewer migration is generated from its source", async () => {
  const actual = await readFile(
    join(root, "supabase", "migrations", migration),
    "utf8",
  );
  assert.equal(actual, await composeSchemaMigration(root, [source]));
});
