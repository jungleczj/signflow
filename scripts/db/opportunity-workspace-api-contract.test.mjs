import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await readFile(
  "supabase/schemas/28_opportunity_workspace_api.sql",
  "utf8",
);
const grants = await readFile(
  "supabase/schemas/96_opportunity_workspace_api_grants.sql",
  "utf8",
);
const pagination = await readFile(
  "supabase/schemas/29_opportunity_workspace_pagination.sql",
  "utf8",
).catch(() => "");
const paginationGrants = await readFile(
  "supabase/schemas/97_opportunity_workspace_pagination_grants.sql",
  "utf8",
).catch(() => "");

test("workspace RPC is one bounded tenant-scoped set-based projection", () => {
  assert.match(api, /create function api\.opportunity_workspace/);
  assert.match(api, /auth\.uid\(\) is distinct from p_actor_user_id/);
  assert.match(api, /p_limit < 1 or p_limit > 500/);
  assert.match(api, /from api\.active_memberships/);
  assert.match(api, /with selected as materialized/);
  assert.match(api, /linked_evidence as materialized/);
  assert.match(api, /jsonb_agg/);
  assert.doesNotMatch(api, /security definer/i);
});

test("workspace page RPC uses a stable tenant-scoped keyset cursor", () => {
  assert.match(
    pagination,
    /create or replace function api\.opportunity_workspace_page/,
  );
  assert.match(pagination, /auth\.uid\(\) is distinct from p_actor_user_id/);
  assert.match(pagination, /p_limit < 1 or p_limit > 500/);
  assert.match(pagination, /\(opportunity\.created_at, opportunity\.id\) </);
  assert.match(
    pagination,
    /order by opportunity\.created_at desc, opportunity\.id desc/,
  );
  assert.match(pagination, /limit p_limit \+ 1/);
  assert.match(pagination, /next_cursor jsonb/);
  assert.doesNotMatch(pagination, /security definer/i);
});

test("workspace page RPC is executable only by authenticated users", () => {
  assert.match(
    paginationGrants,
    /revoke all on function api\.opportunity_workspace_page\(uuid, integer, timestamptz, bigint\)[\s\S]*from public, anon, service_role/,
  );
  assert.match(
    paginationGrants,
    /grant execute on function api\.opportunity_workspace_page\(uuid, integer, timestamptz, bigint\)[\s\S]*to authenticated/,
  );
});

test("workspace RPC is executable only by authenticated users", () => {
  assert.match(
    grants,
    /revoke all on function api\.opportunity_workspace\(uuid, integer\)[\s\S]*from public, anon, service_role/,
  );
  assert.match(
    grants,
    /grant execute on function api\.opportunity_workspace\(uuid, integer\)[\s\S]*to authenticated/,
  );
});
