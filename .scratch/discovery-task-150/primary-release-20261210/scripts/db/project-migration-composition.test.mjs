import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const sources = [
  "31_project_domain.sql",
  "32_project_commands.sql",
  "33_project_workspace_api.sql",
  "99_project_grants.sql",
];

test("Project schema fact sources compose in the reviewed dependency order", async () => {
  const composed = await composeSchemaMigration(process.cwd(), sources);

  let previousOffset = -1;
  for (const file of sources) {
    const marker = `-- source: supabase/schemas/${file}`;
    const offset = composed.indexOf(marker);
    assert.ok(offset > previousOffset, `${file} must follow the reviewed source order`);
    previousOffset = offset;
  }
  assert.match(composed, /create table app\.projects/i);
  assert.match(composed, /create function api\.create_project/i);
  assert.match(composed, /create function api\.project_workspace/i);
  assert.match(composed, /grant execute on function api\.create_project/i);
});

test("committed Project dual-entry migration is the exact reviewed composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), sources);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260918123807_project_dual_entry.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
