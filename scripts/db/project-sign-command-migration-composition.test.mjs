import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

test("Project Sign command migration is the exact reviewed forward composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [
    "42_project_sign_commands.sql",
  ]);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260923150000_project_sign_commands.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
