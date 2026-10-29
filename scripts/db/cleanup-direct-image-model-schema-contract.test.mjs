import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const schema = "79_cleanup_direct_image_model.sql";
const migration = "20261026121500_cleanup_direct_image_model.sql";

test("Cleanup sends the current image directly to the image model and persists the result", async () => {
  const sql = await readFile(`${root}/supabase/schemas/${schema}`, "utf8");

  assert.match(
    sql,
    /create function private\.apply_direct_cleanup_session_command/i,
  );
  assert.match(sql, /p_operation not in \('GENERATE','REFINE'\)/);
  assert.match(sql, /'\[\]'::jsonb,'\[\]'::jsonb/);
  assert.match(sql, /create function private\.complete_direct_cleanup_job/i);
  assert.match(sql, /FULL_FRAME_MODEL_EDIT/);
  assert.match(sql, /active_cleanup_version_id = v_version_id/);
  assert.match(sql, /jsonb_typeof\(p_payload->'sessionId'\).*'string'/s);
  assert.match(sql, /jsonb_typeof\(p_payload->'cleanupVersionId'\).*'string'/s);
  assert.match(
    sql,
    /route_key = 'image\.cleanup\.generate'.*purpose = 'SIGN_REMOVAL'/s,
  );
  assert.match(
    sql,
    /route_key = 'image\.cleanup\.refine'.*purpose = 'SIGN_REMOVAL_REFINEMENT'/s,
  );
  assert.match(
    sql,
    /status = case when status = 'APPROVED' then 'PENDING_EVALUATION'/,
  );
  assert.match(sql, /Identify the primary business sign/i);
  assert.match(sql, /remove the complete sign assembly/i);
  assert.match(sql, /latest saved Cleanup image/i);
  assert.match(
    sql,
    /create or replace function api\.project_asset_readable[\s\S]*signage\.cleanup_versions[\s\S]*cleanup\.status = 'SUCCEEDED'[\s\S]*cleanup\.clean_plate_hash = p_asset_hash/i,
  );
  assert.match(
    sql,
    /create index cleanup_versions_readable_asset_idx[\s\S]*where status = 'SUCCEEDED'/i,
  );
  assert.doesNotMatch(sql, /binary repair mask/i);
  assert.doesNotMatch(sql, /white pixels/i);
});

test("direct image-model migration is generated from schema 79", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(root, [schema]),
  );
});
