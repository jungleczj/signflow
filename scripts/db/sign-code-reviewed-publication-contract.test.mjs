import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "109_sign_code_reviewed_publication.sql";
const migrationFile = "20261123100000_sign_code_reviewed_publication.sql";

test("reviewed publication migration is generated from the schema source", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [schemaFile]);
  const actual = await readFile(`supabase/migrations/${migrationFile}`, "utf8");
  assert.equal(actual, expected);
});

test("publication is service-role only, authorized, append-only and idempotent", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(
    sql,
    /create function api\.publish_reviewed_sign_code_reference/,
  );
  assert.match(sql, /membership\.user_id = p_actor_user_id/);
  assert.match(sql, /membership\.status = 'active'/);
  assert.match(sql, /project\.organization_id = p_organization_id/);
  assert.match(sql, /p_source_sha256 is null/);
  assert.match(sql, /insert into app\.sign_code_reference_snapshots/);
  assert.match(sql, /on conflict \(idempotency_key\) do nothing/);
  assert.match(sql, /SIGN_CODE_PUBLISH_IDEMPOTENCY_CONFLICT/);
  assert.match(
    sql,
    /grant execute on function api\.publish_reviewed_sign_code_reference\([\s\S]*?\) to service_role/,
  );
  assert.match(sql, /from public, anon, authenticated/);
  assert.doesNotMatch(
    sql,
    /\b(?:update|delete|truncate)\s+app\.sign_code_reference_snapshots\b/i,
  );
});
