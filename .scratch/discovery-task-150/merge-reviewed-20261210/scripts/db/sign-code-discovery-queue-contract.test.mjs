import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "118_sign_code_discovery_queue.sql";
const migrationFile = "20261127020000_sign_code_discovery_queue.sql";

test("discovery queue migration is generated from its schema source", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [schemaFile]);
  const actual = await readFile(`supabase/migrations/${migrationFile}`, "utf8");
  assert.equal(actual, expected);
});

test("source discovery is scoped, leased, bounded, and cannot publish legal rules", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(sql, /site\.organization_id=project\.organization_id/);
  assert.match(sql, /member\.user_id=v_actor and member\.status='active'/);
  assert.match(sql, /create unique index sign_code_discovery_job_active_idx/);
  assert.match(sql, /started_at=now\(\),lease_token=pg_catalog\.gen_random_uuid\(\)/);
  assert.match(sql, /v_job\.lease_token is distinct from p_lease_token/);
  assert.match(sql, /stale\.attempts<2/);
  assert.match(sql, /stale\.attempts>=2/);
  assert.match(sql, /SIGN_CODE_QUEUE_EXPIRED/);
  assert.match(sql, /grant execute on function api\.enqueue_sign_code_discovery_job\([\s\S]*?to authenticated/);
  assert.match(sql, /grant execute on function api\.complete_sign_code_discovery_job\([\s\S]*?to service_role/);
  assert.doesNotMatch(sql, /\b(?:insert into|update|delete from)\s+app\.sign_code_reference_snapshots\b/i);
});
