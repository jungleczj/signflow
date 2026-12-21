import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaName = "71_cleanup_nano_banana_endpoint.sql";
const schemaPath = `supabase/schemas/${schemaName}`;
const oldEndpoint =
  "https://generativelanguage.googleapis.com/v1/models/gemini-nano-banana-2.1:generateContent";
const newEndpoint =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent";

function eligibilityBody(sql) {
  const start = sql.indexOf(
    "create or replace function private.cleanup_evaluation_allowed(",
  );
  assert.notEqual(start, -1);
  const end = sql.indexOf("\n$$;", start);
  assert.notEqual(end, -1);
  return sql.slice(start, end);
}

test("the Nano Banana route correction has one generated forward migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261017\d{6}_cleanup_nano_banana_endpoint\.sql$/.test(name),
  );
  assert.equal(names.length, 1);
  const schema = await readFile(schemaPath, "utf8");
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [schemaName]),
  );
  assert.doesNotMatch(schema, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
  assert.doesNotMatch(schema, /update\s+signage\.cleanup_session_jobs/i);
});

test("the eligibility gate changes only the fill URL, not the six-dollar safety rules", async () => {
  const before = eligibilityBody(
    await readFile("supabase/schemas/70_cleanup_http400_nocharge.sql", "utf8"),
  );
  const after = eligibilityBody(await readFile(schemaPath, "utf8"));
  assert.equal(after, before.replaceAll(oldEndpoint, newEndpoint));
});

test("only both pending Google fill profiles receive the supported URL", async () => {
  const sql = await readFile(schemaPath, "utf8");
  assert.match(sql, /where route_key in \('image\.cleanup\.generate','image\.cleanup\.refine'\)/);
  assert.match(sql, /provider\s*=\s*'GOOGLE'/);
  assert.match(sql, /model_id\s*=\s*'gemini-nano-banana-2\.1'/);
  assert.match(sql, /status\s*=\s*'PENDING_EVALUATION'/);
  assert.match(sql, /evaluated_at\s+is\s+null/);
  assert.match(sql, /v_updated\s+not\s+in\s*\(0,2\)/);
  assert.match(sql, /v_registry\.request_limits->'evaluation'\s+is\s+distinct\s+from\s+v_scope/);
  assert.match(sql, /update\s+private\.ai_model_registry[\s\S]*request_limits\s*=/);
  assert.doesNotMatch(sql, /update\s+private\.ai_model_registry[\s\S]*where route_key\s*=\s*'image\.cleanup\.detect'/i);
  assert.ok(sql.includes(oldEndpoint));
  assert.ok(sql.includes(newEndpoint));
});
