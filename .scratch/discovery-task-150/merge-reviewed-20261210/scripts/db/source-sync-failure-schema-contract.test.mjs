import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const schemaPath = join(
  process.cwd(),
  "supabase",
  "schemas",
  "30_source_sync_failure.sql",
);
const grantsPath = join(
  process.cwd(),
  "supabase",
  "schemas",
  "98_source_sync_failure_grants.sql",
);

test("source failure recording is authenticated, tenant-scoped and cursor-safe", async () => {
  const sql = await readFile(schemaPath, "utf8");

  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /auth\.uid\(\) is distinct from p_actor_user_id/i);
  assert.match(sql, /private\.has_organization_role/i);
  assert.match(sql, /array\['owner', 'admin'\]/i);
  assert.match(sql, /definition\.organization_id = p_organization_id/i);
  assert.match(sql, /definition\.id = p_source_definition_id/i);
  assert.match(sql, /definition\.source_key = p_source_key/i);
  assert.match(sql, /status = 'DEGRADED'/i);
  assert.match(
    sql,
    /consecutive_failures = health\.consecutive_failures \+ 1/i,
  );
  assert.doesNotMatch(sql, /last_success_at\s*=/i);
  assert.doesNotMatch(sql, /source_cursors/i);
});

test("source failure RPC is unavailable to public and anon", async () => {
  const sql = await readFile(grantsPath, "utf8");

  assert.match(sql, /revoke all[\s\S]+from public, anon/i);
  assert.match(sql, /grant execute[\s\S]+to authenticated/i);
  assert.doesNotMatch(sql, /to anon/i);
});
