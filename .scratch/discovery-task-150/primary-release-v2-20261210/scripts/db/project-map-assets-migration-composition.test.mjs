import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

test("Project map asset migration is the exact reviewed forward composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [
    "36_project_map_assets.sql",
  ]);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260919143000_project_map_assets.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
