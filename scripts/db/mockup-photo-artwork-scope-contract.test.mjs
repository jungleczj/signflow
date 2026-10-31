import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const assignmentPath = "supabase/schemas/39a_mockup_photo_artwork_assignments.sql";
const projectionPath = "supabase/schemas/41_mockup_workspace_cleanup_projection.sql";
const enforcementPath = "supabase/schemas/83_mockup_photo_scoped_artwork.sql";
const migrationPath =
  "supabase/migrations/20261031150000_mockup_photo_scoped_artwork.sql";

test("photo artwork assignment is immutable, tenant scoped, and not directly writable", async () => {
  const sql = await readFile(assignmentPath, "utf8");
  assert.match(sql, /create table signage\.photo_artwork_assignments/i);
  assert.match(sql, /foreign key \(\s*organization_id, project_id, sign_id, photo_version_id\s*\)\s*references signage\.photo_versions/i);
  assert.match(sql, /foreign key \(\s*organization_id, project_id, sign_id, artwork_version_id\s*\)\s*references signage\.artwork_versions/i);
  assert.match(sql, /foreign key \(\s*organization_id, actor_user_id\s*\)\s*references app\.organization_members/i);
  assert.match(sql, /alter table signage\.photo_artwork_assignments force row level security/i);
  assert.match(sql, /private\.has_active_membership\(organization_id\)/i);
  assert.match(sql, /revoke all on signage\.photo_artwork_assignments\s+from public, anon, authenticated, service_role/i);
});

test("artwork upload atomically binds the immutable artwork to the selected photo", async () => {
  const sql = await readFile(assignmentPath, "utf8");
  assert.match(sql, /create function api\.upload_artwork_to_photo\([\s\S]*?p_photo_version_id bigint/i);
  assert.match(sql, /security definer\s+set search_path = ''/i);
  assert.match(sql, /auth\.uid\(\)/i);
  assert.match(sql, /photo\.id = p_photo_version_id/i);
  assert.match(sql, /private\.authenticated_apply_mockup_command\([\s\S]*?'UPLOAD_ARTWORK'/i);
  assert.match(sql, /insert into signage\.photo_artwork_assignments[\s\S]*?p_photo_version_id/i);
  assert.match(sql, /on conflict do nothing/i);
  assert.match(sql, /revoke all on function api\.upload_artwork_to_photo[\s\S]*?from public, anon, service_role/i);
  assert.match(sql, /grant execute on function api\.upload_artwork_to_photo[\s\S]*?to authenticated/i);
});

test("workspace returns photo ownership and generation rejects cross-photo artwork reuse", async () => {
  const [projection, enforcement] = await Promise.all([
    readFile(projectionPath, "utf8"),
    readFile(enforcementPath, "utf8"),
  ]);
  assert.match(projection, /'photo_version_id', assignment\.photo_version_id::text/i);
  assert.match(projection, /left join signage\.photo_artwork_assignments as assignment/i);
  assert.match(enforcement, /MOCKUP_ARTWORK_PHOTO_MISMATCH/);
  assert.match(enforcement, /before insert on signage\.mockup_generation_jobs/i);
  assert.match(enforcement, /before insert on signage\.sign_concept_versions/i);
  assert.match(enforcement, /assignment\.photo_version_id = new\.photo_version_id/i);
});

test("the forward migration is a byte-for-byte composition of schema sources", async () => {
  const [migration, composed] = await Promise.all([
    readFile(migrationPath, "utf8"),
    composeSchemaMigration(process.cwd(), [
      "39a_mockup_photo_artwork_assignments.sql",
      "41_mockup_workspace_cleanup_projection.sql",
      "83_mockup_photo_scoped_artwork.sql",
    ]),
  ]);
  assert.equal(migration, composed);
  assert.doesNotMatch(migration, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
});
