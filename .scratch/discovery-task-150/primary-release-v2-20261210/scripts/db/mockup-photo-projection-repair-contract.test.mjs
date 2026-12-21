import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const repairPath =
  "supabase/schemas/88_mockup_photo_scoped_workspace_projection.sql";
const migrationPath =
  "supabase/migrations/20261102100000_mockup_photo_scoped_workspace_projection.sql";

test("photo-scoped workspace repair layers on the canonical Survey and mockup projections", async () => {
  const [repair, surveyState, surveyProjection, generatedProjection] =
    await Promise.all([
      readFile(repairPath, "utf8").catch(() => ""),
      readFile("supabase/schemas/57_survey_photo_state.sql", "utf8"),
      readFile("supabase/schemas/58_survey_photo_measurement_projection.sql", "utf8"),
      readFile("supabase/schemas/85_mockup_generation_project_projection.sql", "utf8"),
    ]);

  assert.match(
    surveyState,
    /photo\.source_survey_photo_version_id is null/i,
    "the canonical Survey read model must exclude derived photo rows",
  );
  assert.match(
    surveyProjection,
    /api\.read_project_survey_photos\(p_project_id\)/i,
    "the Survey projection must be the source for current workspace photos",
  );
  assert.match(
    repair,
    /private\.project_mockup_workspace_with_generated_mockups\(/i,
    "the repair must preserve the latest DAY/NIGHT mockup projection",
  );
  assert.match(
    repair,
    /left join signage\.photo_artwork_assignments/i,
    "the repaired artwork projection must retain photo-scoped ownership",
  );
  assert.match(
    repair,
    /'photo_version_id',\s*assignment\.photo_version_id::text/i,
    "the workspace must return each artwork's assigned photo id",
  );
  assert.match(
    repair,
    /create or replace function api\.project_mockup_workspace\(\s*p_actor_user_id uuid,\s*p_project_id bigint\s*\)/i,
    "the repaired function must restore the public workspace entry point",
  );
});

test("the forward migration exactly matches the repaired schema source", async () => {
  const [migration, composed] = await Promise.all([
    readFile(migrationPath, "utf8"),
    composeSchemaMigration(process.cwd(), [
      "88_mockup_photo_scoped_workspace_projection.sql",
    ]),
  ]);
  assert.equal(migration, composed);
  assert.doesNotMatch(migration, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
});
