import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaName = "72_cleanup_detect_timeout.sql";

test("detect timeout change has one generated forward migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261017\d{6}_cleanup_detect_timeout\.sql$/.test(name),
  );
  assert.equal(names.length, 1);
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [schemaName]),
  );
});

test("only the pending owner-scoped detect route moves from 60 to 180 seconds", async () => {
  const sql = await readFile(`supabase/schemas/${schemaName}`, "utf8");
  assert.match(sql, /where route_key = 'image\.cleanup\.detect'\s+for update/);
  assert.match(sql, /provider <> 'GOOGLE'/);
  assert.match(sql, /model_id <> 'gemini-3\.8-flash'/);
  assert.match(sql, /status <> 'PENDING_EVALUATION'/);
  assert.match(sql, /evaluated_at is not null/);
  assert.match(sql, /budgetMicros/);
  assert.match(sql, /6000000/);
  assert.match(sql, /timeout_ms'\) not in \('60000'::jsonb,'180000'::jsonb\)/);
  assert.match(
    sql,
    /jsonb_set\(request_limits,'\{timeout_ms\}','180000'::jsonb,false\)/,
  );
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
  assert.doesNotMatch(sql, /update\s+signage\.cleanup_session_jobs/i);
});
