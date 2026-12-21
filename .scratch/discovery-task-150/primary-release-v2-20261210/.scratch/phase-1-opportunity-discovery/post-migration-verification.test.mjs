import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const sqlPath = new URL(
  "./2026-09-07-phase1-post-migration-verification.sql",
  import.meta.url,
);

test("migration history check stays readable when the history table is absent", async () => {
  const sql = await readFile(sqlPath, "utf8");

  assert.doesNotMatch(
    sql,
    /from\s+supabase_migrations\.schema_migrations/i,
  );
  assert.match(
    sql,
    /to_regclass\('supabase_migrations\.schema_migrations'\)/,
  );
});
