import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const sources = [
  "34_project_workflow_commands.sql",
  "35_project_workflow_grants.sql",
];

test("Project workflow migration is the exact reviewed forward composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), sources);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260919111000_project_workflow_actions.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
