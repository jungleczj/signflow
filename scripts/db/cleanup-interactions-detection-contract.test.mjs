import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "73_cleanup_interactions_detection.sql";
const previous = "71_cleanup_nano_banana_endpoint.sql";
const oldEndpoint =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";
const newEndpoint =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

function eligibility(sql) {
  const start = sql.indexOf(
    "create or replace function private.cleanup_evaluation_allowed(",
  );
  const end = sql.indexOf("\n$$;", start);
  assert.ok(start >= 0 && end > start);
  return sql.slice(start, end + 4);
}

test("new Interactions route keeps the exact six-dollar budget and owner guards", async () => {
  const oldSql = await readFile(`supabase/schemas/${previous}`, "utf8");
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.equal(
    eligibility(sql),
    eligibility(oldSql).replace(oldEndpoint, newEndpoint),
  );
  assert.match(sql, /where route_key = 'image\.cleanup\.detect' for update/);
  assert.match(sql, /PENDING_EVALUATION/);
  assert.match(sql, /output_schema/);
  assert.match(sql, /0-1000/);
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
  assert.doesNotMatch(sql, /update\s+signage\.cleanup_session_jobs/i);
});

test("Interactions route has exactly one mechanically generated forward migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261018\d{6}_cleanup_interactions_detection\.sql$/.test(name),
  );
  assert.equal(names.length, 1);
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});
