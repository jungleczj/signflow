import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const projectionFile = "86_projects_page_mockup_activity.sql";
const migrationFile = "20261101100000_mockup_project_upstream_sync.sql";

test("upstream mockup migration is composed from the declarative source", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migrationFile}`, "utf8"),
    await composeSchemaMigration(root, [
      "85_mockup_generation_project_projection.sql",
      projectionFile,
    ]),
  );
});

test("Projects list derives recency through the authorized batched mockup helper", async () => {
  const [generation, projection] = await Promise.all([
    readFile(
      `${root}/supabase/schemas/85_mockup_generation_project_projection.sql`,
      "utf8",
    ),
    readFile(`${root}/supabase/schemas/${projectionFile}`, "utf8"),
  ]);
  const helper = generation.match(
    /create function private\.current_mockup_activity_by_project\(p_organization_id bigint\)[\s\S]*?\n\$\$;/i,
  )?.[0];
  const projectsPage = projection.match(
    /create or replace function api\.projects_page\([\s\S]*?\n\$\$;/i,
  )?.[0];
  assert.ok(helper, "narrow helper exists");
  assert.ok(projectsPage, "Projects list keeps its existing API signature");

  assert.match(
    helper,
    /returns table \(project_id bigint, last_mockup_at timestamptz\)/i,
  );
  assert.match(helper, /security definer/i);
  assert.match(helper, /set search_path = ''/i);
  assert.match(helper, /auth\.uid\(\) is null/i);
  assert.match(helper, /private\.has_active_membership\(p_organization_id\)/i);
  assert.match(helper, /group by current_pointer\.project_id/i);
  assert.match(helper, /job\.status = 'SUCCEEDED'/i);
  assert.match(
    helper,
    /session\.active_cleanup_version_id = job\.cleanup_version_id/i,
  );
  assert.match(helper, /private\.cleanup_photo_is_current/i);
  assert.match(
    generation,
    /revoke all on function private\.current_mockup_activity_by_project\(bigint\)[\s\S]*?from public, anon, service_role/i,
  );
  assert.match(
    generation,
    /grant execute on function private\.current_mockup_activity_by_project\(bigint\)[\s\S]*?to authenticated/i,
  );

  assert.match(projectsPage, /auth\.uid\(\) is distinct from p_actor_user_id/i);
  assert.match(projectsPage, /project\.organization_id = v_organization_id/i);
  assert.match(
    projectsPage,
    /private\.current_mockup_activity_by_project\(v_organization_id\)/i,
  );
  assert.match(
    projectsPage,
    /greatest\(project\.updated_at,[\s\S]*?mockup\.last_mockup_at/i,
  );
  assert.match(
    projectsPage,
    /project_activity\.activity_updated_at, project_activity\.id/i,
  );
  assert.match(
    projectsPage,
    /order by project_activity\.activity_updated_at desc, project_activity\.id desc/i,
  );
  assert.match(projectsPage, /'updated_at', project\.activity_updated_at/i);
  assert.match(projectsPage, /'updatedAt', project\.activity_updated_at/i);
  assert.doesNotMatch(
    projectsPage,
    /latest_current_mockup_activity\(project\.id\)/i,
  );
  assert.doesNotMatch(
    projectsPage,
    /security definer|insert into app\.projects|update app\.projects/i,
  );
  assert.doesNotMatch(projectsPage, /current_milestone\s*=/i);
});
