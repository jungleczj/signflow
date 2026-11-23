import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const file = "108_sign_code_reference_archive.sql";
const migration = "20261122180000_sign_code_reference_archive.sql";

test("sign code archive has an identical schema-derived forward migration", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [file]);
  const actual = await readFile(`supabase/migrations/${migration}`, "utf8");
  assert.equal(actual, expected);
});

test("published archive is append only and not directly exposed to clients", async () => {
  const sql = await readFile(`supabase/schemas/${file}`, "utf8");
  assert.match(sql, /create table app\.sign_code_reference_snapshots/);
  assert.match(sql, /create table app\.sign_code_source_checks/);
  assert.match(sql, /create table app\.sign_code_discovery_checks/);
  assert.match(sql, /actor_user_id uuid not null/);
  assert.match(sql, /idempotency_key text not null unique/);
  assert.match(sql, /actor_key text not null/);
  assert.match(sql, /run_key text not null unique/);
  assert.match(sql, /enable row level security/g);
  assert.match(sql, /revoke all on app\.sign_code_reference_snapshots, app\.sign_code_source_checks,[\s\S]*?app\.sign_code_discovery_checks\s+from public, anon, authenticated, service_role/);
  assert.match(sql, /grant select, insert on app\.sign_code_reference_snapshots, app\.sign_code_source_checks,[\s\S]*?app\.sign_code_discovery_checks to service_role/);
  assert.doesNotMatch(sql, /grant (?:update|delete)[\s\S]*?sign_code_reference_snapshots/);
});

test("city discovery is private, retry bounded and cannot publish candidate rules", async () => {
  const sql = await readFile(`supabase/schemas/${file}`, "utf8");
  assert.match(sql, /US:\[A-Z\]\{2\}:CITY:\[A-Z\]\[A-Z_\]\{1,79\}:GENERAL/);
  assert.match(sql, /outcome in \('PENDING_REVIEW', 'NO_SOURCE_FOUND', 'SOURCE_UNAVAILABLE'\)/);
  assert.match(sql, /next_check_at > checked_at/);
  assert.match(sql, /candidate_payload jsonb/);
  assert.match(sql, /create function api\.read_sign_code_discovery_state\(p_project_id bigint, p_jurisdiction_key text\)/);
  assert.match(sql, /grant execute on function api\.record_sign_code_discovery_check\([\s\S]*?\) to service_role/);
  assert.match(sql, /SIGN_CODE_DISCOVERY_IDEMPOTENCY_CONFLICT/);
  const reader = sql.slice(sql.indexOf("create function private.read_sign_code_discovery_state"), sql.indexOf("create function api.read_sign_code_discovery_state"));
  assert.match(reader, /private\.has_active_membership\(project\.organization_id\)/);
  assert.match(reader, /checked\.organization_id = v_organization_id/);
  assert.match(reader, /checked\.project_id = p_project_id/);
  assert.doesNotMatch(reader, /'candidatePayload'|v_check\.candidate_payload/);
});

test("RPC authenticates project membership before reading the latest published key", async () => {
  const sql = await readFile(`supabase/schemas/${file}`, "utf8");
  assert.match(sql, /create function private\.read_sign_code_reference\(p_project_id bigint, p_jurisdiction_key text\)/);
  assert.match(sql, /security definer set search_path = ''/);
  assert.match(sql, /auth\.uid\(\) is null/);
  assert.match(sql, /project\.id = p_project_id[\s\S]*?private\.has_active_membership\(project\.organization_id\)/);
  assert.match(sql, /where snapshot\.jurisdiction_key = p_jurisdiction_key[\s\S]*?snapshot\.published_at <= now\(\)[\s\S]*?order by snapshot\.published_at desc, snapshot\.id desc/);
  assert.match(sql, /create function api\.read_sign_code_reference\(p_project_id bigint, p_jurisdiction_key text\)/);
  assert.match(sql, /grant execute on function api\.read_sign_code_reference\(bigint, text\) to authenticated/);
  assert.doesNotMatch(sql, /grant execute on function api\.read_sign_code_reference\(bigint, text\) to (?:public|anon|service_role)/);
});
