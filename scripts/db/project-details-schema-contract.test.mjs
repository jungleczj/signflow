import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const migrationSources = [
  "43_organization_surveyor_roster.sql",
  "44_project_details_commands.sql",
  "45_project_details_workspace_projection.sql",
  "46_project_details_grants.sql",
  "47_project_create_roster_upgrade.sql",
];

const workspacePermissionFixSources = [
  "48_project_workspace_permission_fix.sql",
];

async function schema(name) {
  return readFile(
    new URL(`../../supabase/schemas/${name}`, import.meta.url),
    "utf8",
  ).catch((error) => {
    if (error?.code === "ENOENT") throw new Error(`${name} is required`);
    throw error;
  });
}

test("organization Surveyors are tenant-owned, audited, idempotent, and admin-managed", async () => {
  const sql = await schema("43_organization_surveyor_roster.sql");

  assert.match(
    sql,
    /create table signage\.organization_surveyors\s*\([\s\S]*?organization_id bigint not null/i,
  );
  assert.match(sql, /unique\s*\(organization_id, normalized_email\)/i);
  assert.match(sql, /status in \('active', 'disabled'\)/i);
  assert.match(sql, /\(status = 'active'[\s\S]*?disabled_at is null[\s\S]*?disabled_by_user_id is null\)[\s\S]*?or[\s\S]*?\(status = 'disabled'[\s\S]*?disabled_at is not null[\s\S]*?disabled_by_user_id is not null\)/i);
  assert.match(sql, /create table private\.organization_surveyor_audit_events/i);
  assert.match(sql, /create table private\.organization_surveyor_idempotency/i);
  assert.match(sql, /before update or delete on private\.organization_surveyor_audit_events/i);
  assert.match(sql, /alter table signage\.organization_surveyors enable row level security/i);
  assert.match(sql, /alter table signage\.organization_surveyors force row level security/i);
  assert.match(
    sql,
    /create policy organization_surveyors_select[\s\S]*?private\.has_active_membership\(organization_id\)/i,
  );
  assert.match(
    sql,
    /private\.has_organization_role\([\s\S]*?array\['owner', 'admin'\]/i,
  );
  assert.doesNotMatch(sql, /invite|send\s*email|auth\.admin/i);
});

test("Surveyor roster projection is actor-bound and tenant-scoped", async () => {
  const sql = await schema("43_organization_surveyor_roster.sql");

  assert.match(
    sql,
    /create function api\.organization_surveyors\(p_actor_user_id uuid\)/i,
  );
  assert.match(sql, /auth\.uid\(\) is distinct from p_actor_user_id/i);
  assert.match(sql, /from api\.active_memberships/i);
  assert.match(
    sql,
    /surveyor\.organization_id = v_organization_id/i,
  );
});

test("Surveyor roster mutations carry organization, actor, idempotency, hash, and trace", async () => {
  const sql = await schema("43_organization_surveyor_roster.sql");

  for (const command of [
    "add_organization_surveyor",
    "set_organization_surveyor_status",
  ]) {
    assert.match(sql, new RegExp(`create function api\\.${command}`, "i"));
  }
  for (const parameter of [
    "p_organization_id bigint",
    "p_actor_user_id uuid",
    "p_idempotency_key text",
    "p_command_hash text",
    "p_trace_id text",
  ]) {
    assert.match(sql, new RegExp(parameter, "i"));
  }
  assert.match(sql, /pg_catalog\.pg_advisory_xact_lock/i);
  assert.match(sql, /message = 'IDEMPOTENCY_CONFLICT'/i);
  assert.match(sql, /message = 'VERSION_CONFLICT'/i);
  assert.match(sql, /insert into private\.organization_surveyor_audit_events/i);
});

test("Project Details update is atomic, versioned, and roster-compatible", async () => {
  const commands = await schema("44_project_details_commands.sql");

  assert.match(
    commands,
    /alter table signage\.project_surveyors[\s\S]*?organization_surveyor_id bigint/i,
  );
  assert.match(
    commands,
    /num_nonnulls\(surveyor_user_id, organization_surveyor_id\) = 1/i,
  );
  assert.match(commands, /create function api\.update_project_details/i);
  assert.match(commands, /for update/i);
  assert.match(commands, /message = 'PROJECT_VERSION_CONFLICT'/i);
  assert.match(commands, /'PROJECT_DETAILS_UPDATED'/i);
  assert.match(commands, /'project\.details\.updated'/i);
  assert.match(commands, /insert into private\.idempotency_keys/i);
  assert.match(commands, /insert into private\.project_audit_events/i);
  assert.match(commands, /insert into private\.project_outbox_messages/i);
  assert.match(
    commands,
    /status = 'active'[\s\S]*?organization_surveyor_id/i,
  );
});

test("Project Workspace distinguishes roster and legacy member Surveyors", async () => {
  const projection = await schema("45_project_details_workspace_projection.sql");

  assert.match(projection, /create or replace function api\.project_workspace/i);
  assert.match(projection, /'kind'[\s\S]*?'ROSTER'[\s\S]*?'MEMBER'/i);
  assert.match(projection, /'roster_id'/i);
  assert.match(projection, /roster\.normalized_email/i);
  assert.match(
    projection,
    /roster\.organization_id = surveyor\.organization_id/i,
  );
});

test("Project Details Data API access is explicit", async () => {
  const grants = await schema("46_project_details_grants.sql");

  assert.match(grants, /revoke all on function api\.update_project_details/i);
  assert.match(grants, /from public, anon, service_role/i);
  assert.match(grants, /grant execute on function api\.update_project_details/i);
  assert.match(grants, /to authenticated/i);
  assert.doesNotMatch(grants, /grant\s+(?:insert|update|delete)[\s\S]*?to authenticated/i);
});

test("manual Project creation persists selected roster Surveyors after the forward upgrade", async () => {
  const upgrade = await schema("47_project_create_roster_upgrade.sql");

  assert.match(
    upgrade,
    /create or replace function private\.authenticated_create_project\(p_command jsonb\)/i,
  );
  assert.match(
    upgrade,
    /jsonb_typeof\(p_command -> 'verticalPayload' -> 'surveyorRosterIds'\) <> 'array'/i,
  );
  assert.match(upgrade, /from signage\.organization_surveyors as roster/i);
  assert.match(upgrade, /roster\.organization_id = v_organization_id/i);
  assert.match(upgrade, /roster\.status = 'active'/i);
  assert.match(upgrade, /organization_surveyor_id/i);
  assert.match(upgrade, /message = 'PROJECT_SURVEYOR_ACCESS_DENIED'/i);
});

test("Project Details migration is the exact generated forward composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), migrationSources);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260930110335_project_details_and_surveyor_roster.sql",
    ),
    "utf8",
  ).catch(() => "");

  let previousOffset = -1;
  for (const file of migrationSources) {
    const marker = `-- source: supabase/schemas/${file}`;
    const offset = expected.indexOf(marker);
    assert.ok(offset > previousOffset, `${file} must follow the reviewed source order`);
    previousOffset = offset;
  }
  assert.equal(actual, expected);
});

test("Project Workspace legacy helper is private but executable by the authenticated wrapper", async () => {
  const fix = await schema("48_project_workspace_permission_fix.sql");

  assert.match(
    fix,
    /alter function api\.project_workspace_without_roster\(uuid, bigint\)\s+set schema private/i,
  );
  assert.match(
    fix,
    /private\.project_workspace_without_roster\(\s*p_actor_user_id,\s*p_project_id\s*\)/i,
  );
  assert.match(
    fix,
    /revoke all on function private\.project_workspace_without_roster\(uuid, bigint\)\s+from public, anon, service_role/i,
  );
  assert.match(
    fix,
    /grant execute on function private\.project_workspace_without_roster\(uuid, bigint\)\s+to authenticated/i,
  );
  assert.doesNotMatch(
    fix,
    /grant execute on function api\.project_workspace_without_roster/i,
  );
});

test("Project Workspace permission fix is an exact standalone forward migration", async () => {
  const expected = await composeSchemaMigration(
    process.cwd(),
    workspacePermissionFixSources,
  );
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260930195500_project_workspace_permission_fix.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
