import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

test("Project Sign placement migration is the exact reviewed forward composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [
    "49_project_sign_placement_commands.sql",
  ]);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20261001101500_project_sign_placement_persistence.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("Project Sign placement runtime fix is the exact reviewed forward composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [
    "50_project_sign_placement_runtime_fix.sql",
  ]);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20261001152000_project_sign_placement_runtime_fix.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("Project Sign placement runtime reapply keeps the reviewed schema 50 definition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [
    "50_project_sign_placement_runtime_fix.sql",
  ]);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20261002161321_project_sign_placement_runtime_reapply.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
