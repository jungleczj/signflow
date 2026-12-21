import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const sourceFile = "87_mockup_generation_lifecycle.sql";
const migrationFile = "20261101130000_mockup_generation_lifecycle.sql";

async function source() {
  return readFile(`${root}/supabase/schemas/${sourceFile}`, "utf8");
}

test("mockup generation lifecycle migration is composed from schema source", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migrationFile}`, "utf8"),
    await composeSchemaMigration(root, [sourceFile]),
  );
});

test("archive is a persistent reversible pointer change, not content deletion", async () => {
  const sql = await source();
  const archive = sql.match(
    /create function private\.archive_mockup_generation\([\s\S]*?\n\$\$;/i,
  )?.[0];
  assert.ok(archive, "archive command exists");
  assert.match(archive, /auth\.uid\(\)/i);
  assert.match(
    archive,
    /private\.survey_photo_write_organization\(p_project_id\)/i,
  );
  assert.match(archive, /private\.cleanup_photo_is_current/i);
  assert.match(
    archive,
    /active_cleanup_version_id\s*=\s*v_job\.cleanup_version_id/i,
  );
  assert.match(archive, /v_job\.status\s*<>\s*'SUCCEEDED'/i);
  assert.match(archive, /delete from signage\.mockup_generation_current/i);
  assert.match(archive, /current_pointer\.job_id\s*=\s*p_job_id/i);
  assert.match(archive, /private\.project_audit_events/i);
  assert.match(archive, /private\.idempotency_keys/i);
  assert.match(archive, /pg_advisory_xact_lock/i);
  assert.doesNotMatch(archive, /delete from signage\.mockup_generation_jobs/i);
  assert.doesNotMatch(
    archive,
    /storage\.objects|storage\.from|delete from storage/i,
  );
});

test("restore requires the original authorized current source and an empty current slot", async () => {
  const sql = await source();
  const restore = sql.match(
    /create function private\.restore_mockup_generation\([\s\S]*?\n\$\$;/i,
  )?.[0];
  assert.ok(restore, "restore command exists");
  assert.match(restore, /auth\.uid\(\)/i);
  assert.match(
    restore,
    /private\.survey_photo_write_organization\(p_project_id\)/i,
  );
  assert.match(restore, /private\.cleanup_photo_is_current/i);
  assert.match(
    restore,
    /active_cleanup_version_id\s*=\s*v_job\.cleanup_version_id/i,
  );
  assert.match(restore, /v_job\.status\s*<>\s*'SUCCEEDED'/i);
  assert.match(restore, /MOCKUP_GENERATION_CURRENT_CONFLICT/i);
  assert.match(restore, /insert into signage\.mockup_generation_current/i);
  assert.match(restore, /private\.project_audit_events/i);
  assert.match(restore, /private\.idempotency_keys/i);
  assert.match(restore, /pg_advisory_xact_lock/i);
  assert.doesNotMatch(
    restore,
    /update signage\.mockup_generation_jobs|delete from signage\.mockup_generation_jobs/i,
  );
  assert.doesNotMatch(
    restore,
    /storage\.objects|storage\.from|delete from storage/i,
  );
});

test("only authenticated callers can invoke the guarded lifecycle API", async () => {
  const sql = await source();
  for (const [name, args] of [
    ["archive_mockup_generation", "bigint,bigint,bigint,bigint,text,text"],
    ["restore_mockup_generation", "bigint,bigint,bigint,bigint,text,text"],
  ]) {
    const api = new RegExp(
      `create function api\\.${name}\\([\\s\\S]*?\\$\\$;[\\s\\S]*?revoke all on function api\\.${name}\\(${args}\\)[\\s\\S]*?from public, anon, service_role;[\\s\\S]*?grant execute on function api\\.${name}\\(${args}\\)[\\s\\S]*?to authenticated;`,
      "i",
    );
    assert.match(sql, api, `${name} wrapper is authenticated only`);
    assert.match(
      sql,
      new RegExp(
        `revoke all on function private\\.${name}\\(${args}\\)[\\s\\S]*?from public, anon, authenticated, service_role;[\\s\\S]*?grant execute on function private\\.${name}\\(${args}\\)[\\s\\S]*?to authenticated;`,
        "i",
      ),
      `${name} definer function has explicit authenticated grant`,
    );
  }
  assert.match(sql, /security definer\s+set search_path = ''/i);
});

test("server routes execute lifecycle commands with the signed-in Supabase client", async () => {
  const [server, route] = await Promise.all([
    readFile(
      `${root}/apps/web/src/lib/projects/mockup-generation-lifecycle-server.ts`,
      "utf8",
    ),
    readFile(
      `${root}/apps/web/app/api/projects/[projectId]/mockup/generation/route.ts`,
      "utf8",
    ),
  ]);
  assert.match(server, /createServerSupabaseClient/);
  assert.match(server, /supabase\.rpc\(name/);
  assert.match(
    server,
    /"archive_mockup_generation"[\s\S]*?"restore_mockup_generation_with_artwork"/,
  );
  assert.match(server, /p_expected_current_job_id/);
  assert.match(server, /p_expected_current_artwork_version_ids/);
  assert.doesNotMatch(
    server,
    /createServerSecretSupabaseClient|createMockupGenerationWorkerDependencies|generateContent/i,
  );
  assert.match(route, /export async function DELETE/);
  assert.match(route, /handleMockupGenerationArchive/);
  assert.match(route, /export async function PUT/);
  assert.match(route, /handleMockupGenerationRestore/);
});

test("matched restore reactivates the exact artwork before restoring the photo pointer without deleting immutable history", async () => {
  const sql = await readFile(
    `${root}/supabase/schemas/101_mockup_generation_artwork_pair_restore.sql`,
    "utf8",
  );
  const restore = sql.match(
    /create function private\.restore_mockup_generation_with_artwork\([\s\S]*?\n\$\$;/i,
  )?.[0];
  assert.ok(restore);
  assert.match(
    restore,
    /private\.survey_photo_write_organization\(p_project_id\)/,
  );
  assert.match(restore, /pg_advisory_xact_lock\([\s\S]*?'mockup-photo:'/);
  assert.match(restore, /MOCKUP_GENERATION_CURRENT_CONFLICT/);
  assert.match(restore, /MOCKUP_ARTWORK_ASSIGNMENT_CONFLICT/);
  assert.match(restore, /active_job\.status in \('QUEUED', 'RUNNING'\)/);
  assert.match(restore, /private\.mockup_generation_source_is_current\(/);
  assert.match(
    restore,
    /update signage\.photo_artwork_assignments as assignment\s+set superseded_at = null\s+where assignment\.organization_id = v_org\s+and assignment\.project_id = p_project_id\s+and assignment\.sign_id = p_sign_id\s+and assignment\.photo_version_id = p_photo_version_id\s+and assignment\.artwork_version_id = v_job\.artwork_version_id/,
  );
  assert.ok(
    restore.indexOf("set superseded_at = null") <
      restore.indexOf("insert into signage.mockup_generation_current"),
  );
  assert.doesNotMatch(
    restore,
    /(?:delete from|update) signage\.mockup_generation_jobs|delete from signage\.artwork_versions|delete from storage\./i,
  );
  assert.match(restore, /'MOCKUP_GENERATION_ARTWORK_PAIR_RESTORED'/);
  assert.match(restore, /private\.idempotency_keys/);
  assert.match(
    sql,
    /revoke all on function api\.restore_mockup_generation_with_artwork\([\s\S]*?from public, anon, service_role/,
  );
  assert.match(
    sql,
    /grant execute on function api\.restore_mockup_generation_with_artwork\([\s\S]*?to authenticated/,
  );
});
