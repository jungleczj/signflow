import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const sql = await readFile("supabase/schemas/198_mockup_preview_authenticated_access.sql", "utf8");
const contract = await readFile("scripts/db/mockup-preview-authenticated-access.contract.sql", "utf8");
const deployed = await readFile("supabase/schemas/195_mockup_browser_loaded_refinement.sql", "utf8");

test("preview forward fix grants only the authenticated invoker implementation", () => {
  const statements = sql.replace(/--[^\n]*/g, "").split(";").map((s) => s.trim()).filter(Boolean);
  assert.deepEqual(statements, [
    "revoke all on function private.read_mockup_generation_preview(bigint,bigint) from public,anon",
    "grant execute on function private.read_mockup_generation_preview(bigint,bigint) to authenticated",
  ]);
  assert.doesNotMatch(sql, /create\s+(?:or\s+replace\s+)?function|\b(?:insert|update|delete|alter)\b/i);
});

test("the existing implementation retains authentication and tenant/source guards", () => {
  const body = deployed.slice(deployed.indexOf("create or replace function private.read_mockup_generation_preview("), deployed.indexOf("create or replace function private.publish_best_mockup_generation_attempt("));
  assert.match(body, /security definer set search_path=''/);
  assert.match(body, /if auth\.uid\(\) is null then raise exception/);
  assert.match(body, /private\.has_active_membership\(organization_id\)/);
  assert.match(body, /organization_id=v_org and project_id=p_project_id/);
  assert.match(body, /private\.mockup_generation_source_is_current/);
  assert.match(body, /private\.mockup_artwork_is_active_for_photo/);
});

test("runtime contract changes the real role and traverses the API wrapper", () => {
  assert.match(contract, /set local role authenticated;/);
  assert.match(contract, /current_user<>'authenticated'/);
  assert.match(contract, /through_api:=api\.read_mockup_generation_preview\(19,111\)/);
  assert.match(contract, /direct_result:=private\.read_mockup_generation_preview\(19,111\)/);
  assert.match(contract, /set local role anon;/);
  assert.match(contract, /PROJECT_ACCESS_DENIED/);
  assert.match(contract, /AUTHENTICATION_REQUIRED/);
  assert.match(contract, /acl\.grantee=0/);
  assert.match(contract, /PREVIEW_SELECTOR_MUST_REMAIN_PRIVATE/);
  assert.doesNotMatch(contract.replace(/--[^\n]*/g, ""), /\b(?:insert|update|delete|create|alter|grant|revoke)\b/i);
});
