import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const schema = "77_cleanup_auto_apply.sql";
const migration = "20261025073200_cleanup_auto_apply.sql";

test("successful cleanup saves and activates the version in one completion transaction", async () => {
  const sql = await readFile(`${root}/supabase/schemas/${schema}`, "utf8");
  const saved = sql.indexOf("insert into signage.cleanup_versions");
  const activated = sql.indexOf("active_cleanup_version_id = case when v_status = 'SUCCEEDED' then v_version_id");
  assert.ok(saved > 0 && activated > saved);
  assert.match(sql, /when 'SUCCEEDED' then 'APPLIED'/);
  assert.match(sql, /where id = v_session\.id/);
  assert.match(sql, /v_session\.revision <> v_job\.session_revision/);
  assert.match(sql, /v_session\.baseline_photo_version_id/);
  assert.match(sql, /if v_job\.status in \('DETECTED','SUCCEEDED','FAILED','REJECTED'\) then/);
});

test("auto-apply migration is generated from the schema source", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(root, [schema]),
  );
});
