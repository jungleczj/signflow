import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schema = "56_project_sign_business_deletion.sql";
const migration = "20261004144000_project_sign_business_deletion.sql";

test("business deletion retains immutable evidence and removes the active Sign and its pins", async () => {
  const sql = await readFile(
    join(process.cwd(), "supabase/schemas", schema),
    "utf8",
  );
  assert.match(
    sql,
    /alter table signage\.signs add column deleted_at timestamptz/i,
  );
  assert.match(
    sql,
    /delete from signage\.sign_map_pins[\s\S]*?pin\.sign_id = p_sign_id/i,
  );
  assert.match(
    sql,
    /update signage\.render_jobs as render\s+set status = 'CANCELLED'[\s\S]*?render\.sign_id = p_sign_id[\s\S]*?render\.status in \('QUEUED', 'RUNNING', 'QA_PENDING'\)/i,
  );
  assert.match(
    sql,
    /update signage\.signs as sign\s+set deleted_at = now\(\)/i,
  );
  assert.doesNotMatch(
    sql,
    /delete from signage\.(?:photo_versions|measurement_versions|artwork_versions|sign_concept_versions)/i,
  );
  assert.match(sql, /proposal_published/);
  assert.match(sql, /PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN/);
  assert.match(sql, /sign\.deleted_at is null/);
  assert.match(sql, /create trigger signs_business_delete_guard/i);
  assert.match(sql, /create trigger photo_versions_active_sign_guard/i);
  assert.match(sql, /latest\.metadata ->> 'signId'/i);
  assert.match(sql, /nullif\(latest\.metadata ->> 'signId', ''\) is null/i);
  assert.match(
    sql,
    /current_milestone = case when v_invalidate_concept then 'survey_complete'/i,
  );
  assert.doesNotMatch(sql, /drop\s+constraint/i);
});

test("business deletion migration exactly composes its reviewed schema source", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [schema]);
  const actual = await readFile(
    join(process.cwd(), "supabase/migrations", migration),
    "utf8",
  );
  assert.equal(actual, expected);
});
