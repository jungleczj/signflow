import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function schema(name) {
  return readFile(
    new URL(`../../supabase/schemas/${name}`, import.meta.url),
    "utf8",
  );
}

test("defines ordinary identity tables without environment-specific fields", async () => {
  const sql = await schema("01_identity.sql");
  for (const table of ["profiles", "organizations", "organization_members"]) {
    assert.match(sql, new RegExp(`create table app\\.${table}`, "i"));
  }
  assert.doesNotMatch(sql, /is_system_test|system_test_code|test_run/i);
});

test("forces RLS on every exposed identity table", async () => {
  const sql = await schema("01_identity.sql");
  for (const table of ["profiles", "organizations", "organization_members"]) {
    assert.match(
      sql,
      new RegExp(`alter table app\\.${table} enable row level security`, "i"),
    );
    assert.match(
      sql,
      new RegExp(`alter table app\\.${table} force row level security`, "i"),
    );
  }
});

test("authorizes through active membership and separate CRUD policies", async () => {
  const sql = await schema("02_authorization.sql");
  assert.match(sql, /private\.has_active_membership/);
  assert.match(sql, /status = 'active'/);
  for (const action of ["select", "insert", "update", "delete"]) {
    assert.match(
      sql,
      new RegExp(
        `create policy organization_members_${action}[^;]*for ${action}`,
        "is",
      ),
    );
  }
  assert.match(
    sql,
    /create policy organization_members_update[\s\S]*using[\s\S]*with check/i,
  );
});
