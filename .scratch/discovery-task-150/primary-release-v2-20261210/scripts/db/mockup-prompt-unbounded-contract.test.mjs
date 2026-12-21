import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaPath = "supabase/schemas/91_mockup_prompt_limit_removal.sql";
const migrationPath =
  "supabase/migrations/20261103090001_mockup_prompt_limit_removal.sql";

test("prompt storage removes only the maximum while retaining non-empty prompts", async () => {
  const sql = await readFile(schemaPath, "utf8");
  const start = sql.match(
    /create or replace function private\.start_mockup_generation\([\s\S]*?\n\$\$;/i,
  )?.[0];

  assert.ok(start, "the start function replacement exists");
  assert.match(
    sql,
    /alter table signage\.mockup_generation_jobs\s+drop constraint mockup_gen_prompt_check/i,
  );
  assert.match(
    sql,
    /add constraint mockup_gen_prompt_nonempty_check\s+check\s*\(\s*char_length\(day_prompt\) >= 1\s+and\s+\(night_prompt is null or char_length\(night_prompt\) >= 1\)/i,
  );
  assert.match(start, /char_length\(coalesce\(p_day_prompt,''\)\) < 1/i);
  assert.match(
    start,
    /p_night_prompt is not null and char_length\(p_night_prompt\) < 1/i,
  );
  assert.doesNotMatch(sql, /12000|12_000/);
  assert.match(
    start,
    /coalesce\(auth\.jwt\(\)->>'role',''\) <> 'service_role'/i,
  );
  assert.match(
    start,
    /p_project_id is null or p_sign_id is null or p_photo_version_id is null/i,
  );
  assert.match(
    start,
    /p_manifest is null or jsonb_typeof\(p_manifest\) <> 'object'/i,
  );
  assert.match(start, /p_command_hash !~ '\^\[0-9a-f\]\{64\}\$'/i);
  assert.match(start, /MOCKUP_COMMAND_INVALID/);
});

test("forward migration exactly matches the declarative schema source", async () => {
  const [migration, generated] = await Promise.all([
    readFile(migrationPath, "utf8"),
    composeSchemaMigration(process.cwd(), [
      "91_mockup_prompt_limit_removal.sql",
    ]),
  ]);

  assert.equal(migration, generated);
});
