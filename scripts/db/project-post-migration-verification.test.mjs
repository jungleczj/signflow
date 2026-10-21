import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const verificationSqlUrl = new URL(
  "../../.scratch/phase-2-project-dual-entry/post-migration-verification.sql",
  import.meta.url,
);

test("the Phase 2 remote verifier remains read-only and handles missing migration history", async () => {
  const sql = await readFile(verificationSqlUrl, "utf8");

  assert.match(
    sql,
    /to_regclass\('supabase_migrations\.schema_migrations'\) is not null\s+as migration_history_table_present/,
  );
  assert.match(sql, /when to_regclass\('supabase_migrations\.schema_migrations'\) is null then false/g);
  assert.match(sql, /query_to_xml\(/);
  assert.match(sql, /20260918123807/);
  assert.match(sql, /20260919111000/);
  assert.match(sql, /20260919143000/);
  assert.doesNotMatch(
    sql.replaceAll(/'[^']*'/g, "''"),
    /\b(insert|update|delete|create|alter|drop|truncate|grant|revoke)\b/i,
  );
});
