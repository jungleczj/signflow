import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "33_project_workspace_api.sql";
const migration = "20261213150000_project_workspace_hide_deleted_signs.sql";

test("hide-deleted-signs migration is exactly generated from schema", async () => {
  assert.equal(
    await readFile(`supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("workspace signs aggregation filters soft-deleted signs", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(
    sql,
    /from signage\.signs as sign[\s\S]*?sign\.deleted_at is null[\s\S]*?'\[\]'::jsonb\)[\s\S]*?'opportunity_links'/,
  );
});

test("sign_count also excludes soft-deleted signs", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(
    sql,
    /'sign_count', \([\s\S]*?from signage\.signs as sign[\s\S]*?sign\.deleted_at is null[\s\S]*?\),/,
  );
});

test("hide-deleted-signs change stays forward-only", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.doesNotMatch(sql, /\b(drop|truncate)\b/i);
  assert.doesNotMatch(sql, /delete\s+from/i);
});
