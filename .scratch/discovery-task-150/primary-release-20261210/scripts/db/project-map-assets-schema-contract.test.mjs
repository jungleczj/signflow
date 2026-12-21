import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL(
  "../../supabase/schemas/36_project_map_assets.sql",
  import.meta.url,
);

async function schema() {
  return readFile(schemaUrl, "utf8");
}

test("PROJECT_MAP_ASSET_HASH requires lowercase SHA-256 for imported maps", async () => {
  const sql = await schema();
  assert.match(sql, /asset_hash ~ '\^\[0-9a-f\]\{64\}\$'/i);
  assert.match(sql, /map_type = 'SATELLITE' and asset_hash is null/i);
  assert.match(
    sql,
    /map_type in \('FLOOR_PLAN', 'INTERIOR'\)[\s\S]*?and asset_hash/i,
  );
});

test("PROJECT_MAP_ASSET_STORAGE keeps the bucket private and paths tenant scoped", async () => {
  const sql = await schema();
  assert.match(sql, /bucket_id = 'project-maps'/i);
  assert.match(sql, /private\.has_active_membership/i);
  assert.match(sql, /for select\s+to authenticated/i);
  assert.match(sql, /for insert\s+to authenticated/i);
  assert.doesNotMatch(
    sql,
    /create policy[\s\S]*?on storage\.objects[\s\S]*?for (?:update|delete)/i,
  );
  assert.doesNotMatch(
    sql,
    /insert into storage\.buckets|update storage\.buckets/i,
  );
});

test("PROJECT_MAP_ASSET_EXISTS rejects an imported map without its stored object", async () => {
  const sql = await schema();
  assert.match(sql, /from storage\.objects/i);
  assert.match(sql, /PROJECT_MAP_ASSET_NOT_FOUND/i);
  assert.match(
    sql,
    /before insert or update of organization_id, map_type, asset_hash/i,
  );
  assert.match(
    sql,
    /revoke all on function private\.enforce_project_map_asset\(\) from public/i,
  );
});
