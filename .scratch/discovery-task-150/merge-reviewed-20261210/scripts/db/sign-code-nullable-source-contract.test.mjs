import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "112_sign_code_nullable_reviewed_source.sql";
const migrationFile = "20261123130000_sign_code_nullable_reviewed_source.sql";

test("nullable-source publication is generated from the new forward schema", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [schemaFile]);
  const actual = await readFile(`supabase/migrations/${migrationFile}`, "utf8");
  assert.equal(actual, expected);
});

test("missing source-byte baseline is explicit while publication stays authorized and append-only", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(
    sql,
    /if \(p_source_sha256 is not null and p_source_sha256 !~ '\^\[0-9a-f\]\{64\}\$'\)/,
  );
  assert.equal(
    (
      sql.match(
        /create or replace function api\.publish_reviewed_sign_code_reference\(/g,
      ) ?? []
    ).length,
    1,
  );
  assert.equal(
    (
      sql.match(
        /revoke all on function api\.publish_reviewed_sign_code_reference\(/g,
      ) ?? []
    ).length,
    1,
  );
  assert.match(sql, /membership\.user_id = p_actor_user_id/);
  assert.match(sql, /membership\.status = 'active'/);
  assert.match(sql, /insert into app\.sign_code_reference_snapshots/);
  assert.match(sql, /on conflict \(idempotency_key\) do nothing/);
  assert.match(sql, /to service_role/);
  assert.doesNotMatch(
    sql,
    /\b(?:update|delete|truncate)\s+app\.sign_code_reference_snapshots\b/i,
  );
});
