import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "191_cleanup_latest_background.sql";
const migration = "20261213130000_cleanup_latest_background.sql";
const read = () => readFile(`supabase/schemas/${source}`, "utf8");

test("latest-cleanup migration is exactly generated from schema", async () => {
  assert.equal(
    await readFile(`supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("workspace exposes cleanup session status on signs and photos", async () => {
  const sql = await read();
  assert.equal((sql.match(/'cleanupSessionStatus'/g) ?? []).length, 2);
  assert.match(
    sql,
    /baseline_photo_version_id = \(sign\.value->'photos'->0->>'id'\)::bigint/,
  );
  assert.match(
    sql,
    /baseline_photo_version_id = \(photo\.value->>'id'\)::bigint/,
  );
  assert.match(sql, /jsonb_set\(v_workspace, '\{signs\}', v_signs\)/);
});

test("projection change stays forward-only", async () => {
  const sql = await read();
  assert.doesNotMatch(sql, /\b(drop|truncate|delete\s+from)\b/i);
  assert.match(
    sql,
    /create or replace function private\.project_mockup_workspace_with_photo_scoped_artwork/,
  );
});


test("photo-owned background projection is generated and preserves durable Original status", async () => {
  const source = "194_cleanup_photo_background_ownership.sql";
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.equal(await readFile("supabase/migrations/20261213170000_cleanup_photo_background_ownership.sql", "utf8"),
    await composeSchemaMigration(process.cwd(), [source]));
  assert.match(sql, /'photo_version_id', version.photo_version_id::text/);
  for (const scope of ["organization_id = v_organization_id", "project_id = p_project_id", "sign_id = (sign.value->>'id')::bigint"])
    assert.ok(sql.includes(`version.${scope}`));
  assert.equal((sql.match(/'cleanupSessionStatus'/g) ?? []).length, 2);
  assert.doesNotMatch(sql, /\b(drop|truncate|delete\s+from|update\s+signage)\b/i);
});
