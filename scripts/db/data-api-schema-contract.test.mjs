import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const api = await readFile("supabase/schemas/23_data_api.sql", "utf8").catch(
  () => "",
);
const grants = await readFile(
  "supabase/schemas/93_data_api_grants.sql",
  "utf8",
).catch(() => "");

test("Data API exposes only security-invoker read models", () => {
  assert.match(api, /create schema if not exists api/);
  for (const view of [
    "active_memberships",
    "opportunities",
    "opportunity_evidence",
    "opportunity_scores",
    "entity_match_candidates",
    "source_health",
  ]) {
    assert.match(api, new RegExp(`create view api\\.${view}`));
  }
  assert.equal(
    (api.match(/with \(security_invoker = true\)/g) ?? []).length,
    6,
  );
});

test("authenticated command bridges bind actor to auth.uid", () => {
  for (const command of [
    "authenticated_apply_opportunity_review",
    "authenticated_apply_opportunity_operation",
    "authenticated_suppress_opportunity",
  ]) {
    assert.match(api, new RegExp(`create function private\\.${command}`));
  }
  assert.match(api, /security definer/);
  assert.match(api, /set search_path = ''/);
  assert.ok(
    (api.match(/auth\.uid\(\) is distinct from p_actor_user_id/g) ?? [])
      .length >= 3,
  );
  assert.match(api, /message = 'ACTOR_MISMATCH'/);
});

test("anonymous clients have no schema, view, or command privileges", () => {
  assert.match(grants, /revoke all on schema api from public, anon/);
  assert.match(grants, /grant usage on schema api to authenticated/);
  assert.doesNotMatch(grants, /grant .* to anon/i);
  assert.match(
    grants,
    /grant select on table[\s\S]*api\.active_memberships[\s\S]*to authenticated/,
  );
  assert.match(grants, /grant execute on function api\.review_opportunity/);
  assert.match(grants, /to authenticated/);
});
