import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "100_mockup_generation_active_artwork_guard.sql";
const migrationFile = "20261105110000_mockup_generation_active_artwork_guard.sql";

function functionBody(sql, name) {
  return sql.match(
    new RegExp(
      `create or replace function ${name.replaceAll(".", "\\.")}\\([\\s\\S]*?\\n\\$\\$;`,
      "i",
    ),
  )?.[0];
}

test("start refuses superseded photo artwork before creating a paid job", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  const start = functionBody(sql, "private.start_mockup_generation");

  assert.ok(start);
  assert.match(start, /private\.mockup_artwork_is_active_for_photo\(/);
  assert.ok(
    start.indexOf("MOCKUP_ARTWORK_ASSIGNMENT_STALE") <
      start.indexOf("insert into signage.mockup_generation_jobs"),
  );
});

test("claim locks photo before job and refuses superseded artwork before RUNNING", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  const claim = functionBody(sql, "private.claim_mockup_generation");

  assert.ok(claim);
  assert.ok(
    claim.indexOf("pg_advisory_xact_lock") < claim.indexOf("for update"),
  );
  assert.match(claim, /private\.mockup_artwork_is_active_for_photo\(/);
  assert.ok(
    claim.indexOf("MOCKUP_ARTWORK_ASSIGNMENT_STALE") <
      claim.indexOf("set status = 'RUNNING'"),
  );
  assert.match(claim, /set status = 'FAILED'[\s\S]*?MOCKUP_ARTWORK_ASSIGNMENT_STALE/);
});

test("guard migration is an exact generated, append-only forward migration", async () => {
  const [migration, generated] = await Promise.all([
    readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    composeSchemaMigration(process.cwd(), [schemaFile]),
  ]);

  assert.equal(migration, generated);
  assert.doesNotMatch(migration, /\b(?:drop|truncate)\s+(?:table|schema|database)\b/i);
});
