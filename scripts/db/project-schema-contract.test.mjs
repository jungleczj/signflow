import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const requiredFiles = [
  "31_project_domain.sql",
  "32_project_commands.sql",
  "33_project_workspace_api.sql",
  "99_project_grants.sql",
];

async function schema(name) {
  return readFile(
    new URL(`../../supabase/schemas/${name}`, import.meta.url),
    "utf8",
  ).catch((error) => {
    if (error?.code === "ENOENT") {
      throw new Error(`${name} is required`);
    }
    throw error;
  });
}

test("PROJECT schema fact-source files are all present", async () => {
  await Promise.all(requiredFiles.map(schema));
});

test("PROJECT_ORGANIZATION_REQUIRED: every Project aggregate table is tenant-owned", async () => {
  const domain = await schema("31_project_domain.sql");
  for (const table of [
    "app.clients",
    "app.contacts",
    "app.client_locations",
    "app.projects",
    "app.project_sites",
    "app.project_contacts",
    "app.project_opportunity_links",
    "app.project_stage_events",
    "app.project_maps",
    "signage.project_surveyors",
    "signage.signs",
    "signage.sign_map_pins",
  ]) {
    assert.match(
      domain,
      new RegExp(
        `create table ${table.replace(".", "\\.")} \\([\\s\\S]*?organization_id bigint not null[\\s\\S]*?\\n\\);`,
        "i",
      ),
      `${table} must carry organization_id`,
    );
  }
  assert.doesNotMatch(domain, /shop_location_id/i);
});

test("PROJECT tenant relationships use organization-scoped foreign keys", async () => {
  const domain = await schema("31_project_domain.sql");
  for (const target of [
    "clients",
    "contacts",
    "client_locations",
    "projects",
    "opportunities",
    "project_maps",
    "signs",
  ]) {
    assert.match(
      domain,
      new RegExp(
        `foreign key \\([\\s\\S]*?organization_id,[\\s\\S]*?\\)[\\s\\S]*?references (?:app|signage)\\.${target} \\(organization_id,`,
        "i",
      ),
      `${target} links must include organization_id`,
    );
  }
});

test("PROJECT_ORIGIN_LINK_UNIQUE and PROJECT_PRIMARY_CONTACT_UNIQUE are active-row invariants", async () => {
  const domain = await schema("31_project_domain.sql");
  assert.match(
    domain,
    /create unique index project_origin_opportunity_active_unique[\s\S]*?\(organization_id, opportunity_id\)[\s\S]*?where link_role = 'ORIGIN' and unlinked_at is null/i,
  );
  assert.match(
    domain,
    /create unique index project_primary_contact_active_unique[\s\S]*?\(organization_id, project_id\)[\s\S]*?where role = 'PRIMARY' and removed_at is null/i,
  );
  assert.doesNotMatch(
    domain,
    /references app\.opportunities[\s\S]{0,120}on delete cascade/i,
  );
});

test("PROJECT_SIGN_MAP_PIN_UNIQUE constrains one normalized placement per Sign and Map", async () => {
  const domain = await schema("31_project_domain.sql");
  assert.match(
    domain,
    /constraint sign_map_pins_sign_map_unique unique \(organization_id, sign_id, map_id\)/i,
  );
  assert.match(domain, /x >= 0 and x <= 1 and y >= 0 and y <= 1/i);
});

test("PROJECT_STAGE_EVENT_APPEND_ONLY rejects update and delete", async () => {
  const domain = await schema("31_project_domain.sql");
  assert.match(domain, /function private\.reject_project_event_mutation/i);
  assert.match(
    domain,
    /before update or delete on app\.project_stage_events[\s\S]*?reject_project_event_mutation/i,
  );
});

test("accepted New Project optional notes and Surveyor assignments survive creation", async () => {
  const [domain, commands, api] = await Promise.all([
    schema("31_project_domain.sql"),
    schema("32_project_commands.sql"),
    schema("33_project_workspace_api.sql"),
  ]);

  assert.match(domain, /notes text not null default ''/i);
  assert.doesNotMatch(domain, /projects_notes_not_blank/i);
  assert.match(domain, /create table signage\.project_surveyors/i);
  assert.match(
    domain,
    /foreign key\s*\(\s*organization_id,\s*surveyor_user_id\s*\)\s*references app\.organization_members\s*\(organization_id, user_id\)/i,
  );
  assert.match(
    domain,
    /create unique index project_surveyors_active_unique[\s\S]*?where removed_at is null/i,
  );
  assert.match(commands, /verticalPayload' -> 'surveyorUserIds'/i);
  assert.match(commands, /verticalPayload' -> 'surveyorRosterIds'/i);
  assert.match(commands, /insert into signage\.project_surveyors/i);
  assert.match(commands, /organization_surveyor_id/i);
  assert.match(api, /'surveyors'[\s\S]*?from signage\.project_surveyors as surveyor/i);
});

test("PROJECT_COMMAND_IDEMPOTENCY_REQUIRED and actor membership guard every Project command", async () => {
  const commands = await schema("32_project_commands.sql");
  assert.match(commands, /create table private\.idempotency_keys/i);
  assert.match(
    commands,
    /unique\s*\(\s*organization_id,\s*command_scope,\s*idempotency_key\s*\)/i,
  );
  assert.match(commands, /create function api\.create_project\(p_command jsonb\)/i);
  assert.match(commands, /auth\.uid\(\) is distinct from v_actor_user_id/i);
  assert.match(commands, /from api\.active_memberships/i);
  assert.match(commands, /for update/i);
  assert.match(commands, /IDEMPOTENCY_CONFLICT/i);
  assert.match(commands, /OPPORTUNITY_NOT_CONFIRMED/i);
  assert.match(commands, /stage = 'CONFIRMED'/i);
  assert.match(commands, /insert into app\.project_stage_events/i);
  assert.match(commands, /'details_complete'/i);
  assert.match(commands, /insert into private\.project_audit_events/i);
  assert.match(commands, /insert into private\.project_outbox_messages/i);
  assert.doesNotMatch(commands, /http|net\.|extensions\./i);
});

test("Opportunity conversion is idempotent across different request keys", async () => {
  const commands = await schema("32_project_commands.sql");

  assert.match(
    commands,
    /from app\.opportunities as opportunity[\s\S]*?for update/i,
    "the confirmed Opportunity row must serialize competing conversions",
  );
  assert.match(
    commands,
    /from app\.project_opportunity_links as origin_link[\s\S]*?link_role = 'ORIGIN'[\s\S]*?unlinked_at is null/i,
    "creation must detect an existing active ORIGIN link",
  );
  assert.match(
    commands,
    /if v_existing_project_id is not null then[\s\S]*?insert into private\.idempotency_keys[\s\S]*?return query select v_existing_project_id, true/i,
    "a repeated Opportunity conversion must persist the new request key and replay the original Project id",
  );
});

test("Project Opportunity link replay returns its original audit envelope", async () => {
  const commands = await schema("32_project_commands.sql");

  for (const scope of ["LINK_PROJECT_OPPORTUNITY", "UNLINK_PROJECT_OPPORTUNITY"]) {
    assert.match(commands, new RegExp(scope, "i"));
  }
  assert.match(
    commands,
    /result_payload\s*->>\s*'occurredAt'[\s\S]*?result_payload\s*->\s*'before'[\s\S]*?result_payload\s*->\s*'after'/i,
  );
  assert.match(
    commands,
    /returning occurred_at into v_occurred_at/i,
  );
  assert.match(
    commands,
    /jsonb_build_object\([\s\S]*?'opportunityId'[\s\S]*?'occurredAt'[\s\S]*?'before'[\s\S]*?'after'/i,
  );
});

test("PROJECT_RLS_REQUIRED and PROJECT_ACTIVE_MEMBERSHIP_REQUIRED cover every exposed table", async () => {
  const domain = await schema("31_project_domain.sql");
  for (const table of [
    "clients",
    "contacts",
    "client_locations",
    "projects",
    "project_sites",
    "project_contacts",
    "project_opportunity_links",
    "project_stage_events",
    "project_maps",
  ]) {
    assert.match(domain, new RegExp(`alter table app\\.${table} enable row level security`, "i"));
    assert.match(domain, new RegExp(`alter table app\\.${table} force row level security`, "i"));
    assert.match(
      domain,
      new RegExp(
        `create policy ${table}_select[\\s\\S]*?on app\\.${table}[\\s\\S]*?to authenticated[\\s\\S]*?private\\.has_active_membership\\(organization_id\\)`,
        "i",
      ),
    );
  }
  for (const table of ["project_surveyors", "signs", "sign_map_pins"]) {
    assert.match(domain, new RegExp(`alter table signage\\.${table} enable row level security`, "i"));
    assert.match(domain, new RegExp(`alter table signage\\.${table} force row level security`, "i"));
    assert.match(
      domain,
      new RegExp(
        `create policy ${table}_select[\\s\\S]*?on signage\\.${table}[\\s\\S]*?to authenticated[\\s\\S]*?private\\.has_active_membership\\(organization_id\\)`,
        "i",
      ),
    );
  }
});

test("Project list and workspace projections remain tenant-scoped and keyset-paginated", async () => {
  const api = await schema("33_project_workspace_api.sql");
  assert.match(api, /create function api\.projects_page/i);
  assert.match(api, /create function api\.project_workspace/i);
  assert.match(api, /auth\.uid\(\) is distinct from p_actor_user_id/i);
  assert.match(api, /from api\.active_memberships/i);
  assert.match(api, /\(project\.updated_at, project\.id\) < \(p_after_updated_at, p_after_id\)/i);
  assert.match(api, /order by project\.updated_at desc, project\.id desc/i);
  assert.match(api, /where project\.organization_id = v_organization_id/i);
});

test("PROJECT_DATA_API_GRANTS_EXPLICIT denies anon writes and exposes only approved RPCs", async () => {
  const grants = await schema("99_project_grants.sql");
  assert.match(grants, /revoke all on all tables in schema signage from public, anon, authenticated/i);
  for (const [name, argumentsList] of [
    ["api.create_project", ["jsonb"]],
    ["api.link_project_opportunity", ["bigint", "bigint", "bigint", "text", "text", "text"]],
    ["api.unlink_project_opportunity", ["bigint", "bigint", "bigint", "text", "text", "text"]],
    ["api.projects_page", ["uuid", "integer", "timestamptz", "bigint"]],
    ["api.project_workspace", ["uuid", "bigint"]],
  ]) {
    const signature = `${name.replace(".", "\\.")}\\(\\s*${argumentsList.join("\\s*,\\s*")}\\s*\\)`;
    assert.match(
      grants,
      new RegExp(`revoke all on function ${signature}[\\s\\S]*?from public, anon`, "i"),
    );
    assert.match(
      grants,
      new RegExp(`grant execute on function ${signature}[\\s\\S]*?to authenticated`, "i"),
    );
  }
  assert.doesNotMatch(grants, /grant execute[\s\S]*?to anon/i);
  assert.doesNotMatch(grants, /grant (?:insert|update|delete)[\s\S]*?to authenticated/i);
});
