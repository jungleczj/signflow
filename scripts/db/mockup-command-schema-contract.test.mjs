import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL(
  "../../supabase/schemas/38_mockup_commands.sql",
  import.meta.url,
);

async function schema() {
  return readFile(schemaUrl, "utf8");
}

async function projectionFix() {
  return readFile(
    new URL(
      "../../supabase/schemas/39_mockup_workspace_projection_fix.sql",
      import.meta.url,
    ),
    "utf8",
  );
}

async function cleanupFinalizer() {
  return readFile(
    new URL(
      "../../supabase/schemas/40_mockup_cleanup_finalizer.sql",
      import.meta.url,
    ),
    "utf8",
  );
}

async function cleanupProjection() {
  return readFile(
    new URL(
      "../../supabase/schemas/41_mockup_workspace_cleanup_projection.sql",
      import.meta.url,
    ),
    "utf8",
  );
}

test("Mockup command derives actor and organization instead of trusting payload fields", async () => {
  const sql = await schema();
  assert.match(sql, /v_actor_user_id uuid := auth\.uid\(\)/i);
  assert.match(sql, /private\.has_active_membership/i);
  assert.match(sql, /from app\.projects[\s\S]*organization_id/i);
  assert.match(sql, /from signage\.signs/i);
  const commandFunction = sql.split(
    "create function api.project_mockup_workspace",
  )[0];
  assert.doesNotMatch(commandFunction, /p_organization_id|p_actor_user_id/i);
});

test("Mockup command supports the real artifact lifecycle", async () => {
  const sql = await schema();
  for (const command of [
    "UPLOAD_PHOTO",
    "UPLOAD_ARTWORK",
    "CALIBRATE_PHOTO",
    "REQUEST_CLEANUP",
    "CREATE_CONCEPT",
    "REFINE_CONCEPT",
    "RECORD_RENDER_ASSET",
    "ACCEPT_CONCEPT",
    "REVISE_CONCEPT",
  ]) {
    assert.match(sql, new RegExp(`p_command = '${command}'`, "i"));
  }
  assert.match(sql, /CALIBRATION_BLOCKED/i);
  assert.match(sql, /FIELD_CALIBRATED/i);
  assert.match(sql, /VISUAL_ONLY/i);
  assert.match(sql, /endY'[\s\S]*imageHeightPixels/i);
  assert.match(sql, /photo\.content_hash = p_payload->>'assetHash'/i);
  assert.match(sql, /artwork\.content_hash = p_payload->>'assetHash'/i);
  assert.match(sql, /RENDER_ASSET_CONFLICT/i);
  assert.match(sql, /PHYSICAL_DIMENSION_REQUIRES_CALIBRATION/i);
  assert.match(sql, /CALIBRATED_CONCEPT_REQUIRES_DIMENSION/i);
  assert.match(
    sql,
    /from signage\.cleanup_versions[\s\S]*photo_version_id = v_photo_id[\s\S]*status = 'SUCCEEDED'[\s\S]*CLEANUP_VERSION_NOT_READY/i,
  );
  assert.equal(
    (sql.match(/'RUNNING',[\s\S]{0,180}?now\(\)/gi) ?? []).length,
    2,
    "CREATE and REFINE render jobs must record started_at when entering RUNNING",
  );
});

test("Mockup API exposes only authenticated wrappers and an active-member projection", async () => {
  const sql = await schema();
  assert.match(sql, /create function api\.apply_mockup_command/i);
  assert.match(sql, /create function api\.project_mockup_workspace/i);
  assert.match(sql, /create function api\.project_mockup_workspace[\s\S]*security definer[\s\S]*set search_path = ''/i);
  assert.match(sql, /revoke all on function api\.apply_mockup_command[\s\S]*from public, anon, service_role/i);
  assert.match(sql, /grant execute on function api\.apply_mockup_command[\s\S]*to authenticated/i);
  assert.match(sql, /private\.has_active_membership/i);
  const projection = sql.split("create function api.project_mockup_workspace")[1];
  assert.doesNotMatch(projection, /to_jsonb\((?:photo|measurement|artwork|cleanup|concept|render|asset|decision)\)/i);
  assert.doesNotMatch(projection, /idempotency_key|command_hash/i);
  // The invoker wrapper runs as authenticated, so its guarded private callee
  // must be executable by that role. Revoking PUBLIC alone blocks real uploads.
  const permissionFix = await readFile(new URL(
    "../../supabase/schemas/52_mockup_command_execution_grant.sql", import.meta.url,
  ), "utf8").catch(() => "");
  assert.match(permissionFix, /grant execute on function private\.authenticated_apply_mockup_command\(\s*bigint, bigint, text, jsonb, text, text, text\s*\) to authenticated;/i);
  assert.match(permissionFix, /revoke all on function private\.authenticated_apply_mockup_command\([\s\S]*?\) from public, anon, service_role;/i);
  assert.doesNotMatch(permissionFix, /grant[\s\S]*?to\s+(?:public|anon|service_role)\s*;/i);
  assert.doesNotMatch(permissionFix, /create(?: or replace)? function|grant .*on (?:all|table)/i);
});

test("Mockup workspace projection uses the persisted concept decision timestamp", async () => {
  const sql = await projectionFix();
  assert.match(sql, /create or replace function api\.project_mockup_workspace/i);
  assert.match(sql, /'created_at', decision\.decided_at/i);
  assert.doesNotMatch(sql, /decision\.created_at/i);
});

test("cleanup completion is server-only and enforces output state consistency", async () => {
  const sql = await cleanupFinalizer();
  assert.match(sql, /create function api\.complete_mockup_cleanup/i);
  assert.match(sql, /auth\.jwt\(\)\s*->>\s*'role'.*service_role/is);
  assert.match(sql, /status = 'SUCCEEDED'/i);
  assert.match(sql, /clean_plate_hash/i);
  assert.match(sql, /revoke all on function api\.complete_mockup_cleanup[\s\S]*public, anon, authenticated/i);
  assert.match(sql, /grant execute on function api\.complete_mockup_cleanup[\s\S]*service_role/i);
});

test("Mockup workspace preserves the cleanup version selected by each concept", async () => {
  const sql = await cleanupProjection();
  assert.match(sql, /'cleanup_version_id', concept\.cleanup_version_id::text/i);
  assert.match(sql, /'created_at', decision\.decided_at/i);
  assert.doesNotMatch(sql, /decision\.created_at/i);
});
