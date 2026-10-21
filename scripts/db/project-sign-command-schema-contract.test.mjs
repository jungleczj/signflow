import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL(
  "../../supabase/schemas/42_project_sign_commands.sql",
  import.meta.url,
);

async function schema() {
  return readFile(schemaUrl, "utf8");
}

test("ADD_PROJECT_SIGN derives tenant and actor from the authenticated session", async () => {
  const sql = await schema();
  assert.match(sql, /v_actor_user_id uuid := auth\.uid\(\)/i);
  assert.match(sql, /from api\.active_memberships/i);
  assert.match(sql, /project\.organization_id = v_organization_id/i);
  assert.doesNotMatch(sql, /p_organization_id|p_actor_user_id/i);
});

test("ADD_PROJECT_SIGN is versioned, idempotent and audited", async () => {
  const sql = await schema();
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /command_scope = 'ADD_PROJECT_SIGN'/i);
  assert.match(sql, /v_current_version <> p_expected_version/i);
  assert.match(sql, /insert into signage\.signs/i);
  assert.match(sql, /action[\s\S]*?'SIGN_ADDED'/i);
  assert.match(sql, /insert into private\.idempotency_keys/i);
});

test("ADD_PROJECT_SIGN exposes only the authenticated API wrapper", async () => {
  const sql = await schema();
  assert.match(sql, /create function api\.add_project_sign/i);
  assert.match(sql, /grant execute on function api\.add_project_sign[\s\S]*?to authenticated/i);
  assert.match(sql, /revoke all on function api\.add_project_sign[\s\S]*?from public, anon, service_role/i);
});
