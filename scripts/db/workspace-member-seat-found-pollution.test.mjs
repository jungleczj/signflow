import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = process.cwd();
const migrationPath = `${root}/supabase/migrations/20261211110000_fix_add_workspace_member_found_pollution.sql`;
const schemaPath = `${root}/supabase/schemas/174_workspace_member_seat_limit.sql`;

test("add_workspace_member captures existence explicitly instead of the mutable FOUND flag", async () => {
  const sql = await readFile(migrationPath, "utf8");

  // The bug: `if found then` after the quota/COUNT lookups always saw FOUND=true.
  assert.doesNotMatch(sql, /if\s+found\s+then/i);
  assert.doesNotMatch(sql, /if\s+found\s+and/i);

  // The fix: existence captured immediately after the membership SELECT, then
  // used for both the idempotent-reuse and reactivate decisions.
  assert.match(sql, /v_existing_status\s+text/);
  assert.match(sql, /v_has_existing\s+boolean/);
  const captureAt = sql.indexOf("v_has_existing := v_existing_status is not null");
  const reuseAt = sql.indexOf("if v_has_existing and v_existing_status = 'active' then");
  const reactivateAt = sql.indexOf("if v_has_existing then");
  assert.ok(captureAt > 0 && reuseAt > captureAt && reactivateAt > reuseAt);

  // INSERT must be reachable: it comes after the reactivate branch and inserts
  // a real row, so a brand-new invitee is actually added.
  const insertAt = sql.indexOf("insert into app.organization_members");
  assert.ok(insertAt > reactivateAt);
  assert.match(sql, /values \(v_organization_id, p_user_id, p_role, 'active'\)/);

  // ACL re-asserted so owner invites keep working after CREATE OR REPLACE.
  assert.match(sql, /grant execute on function api\.add_workspace_member\(uuid, text\) to authenticated/);
});

test("schema source and migration share the same corrected function body", async () => {
  const migration = await readFile(migrationPath, "utf8");
  const schema = await readFile(schemaPath, "utf8");

  for (const source of [migration, schema]) {
    assert.doesNotMatch(source, /if\s+found\s+then/i);
    assert.match(source, /v_has_existing := v_existing_status is not null/);
    assert.match(source, /if v_has_existing and v_existing_status = 'active' then/);
    assert.match(source, /if v_has_existing then/);
  }
});
