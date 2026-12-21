import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "74_cleanup_seven_dollar_budget.sql";
const previous = "73_cleanup_interactions_detection.sql";

function eligibility(sql) {
  const start = sql.indexOf(
    "create or replace function private.cleanup_evaluation_allowed(",
  );
  const end = sql.indexOf("\n$$;", start);
  assert.ok(start >= 0 && end > start);
  return sql.slice(start, end + 4);
}

function claim(sql) {
  const start = sql.indexOf(
    "create or replace function private.claim_cleanup_evaluation_job(",
  );
  const end = sql.indexOf("\n$$;", start);
  assert.ok(start >= 0 && end > start);
  return sql.slice(start, end + 4);
}

test("seven-dollar cap retains the existing cost ledger and Interactions route", async () => {
  const oldSql = await readFile(`supabase/schemas/${previous}`, "utf8");
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.equal(
    eligibility(sql),
    eligibility(oldSql).replaceAll("6000000", "7000000"),
  );
  assert.match(sql, /v_scope->'budgetMicros' = '7000000'::jsonb/);
  assert.match(sql, /v_seen <> 3/);
  assert.match(sql, /for update loop/);
  assert.match(
    sql,
    /https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions/,
  );
  assert.doesNotMatch(sql, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
  assert.doesNotMatch(
    sql.slice(
      0,
      sql.indexOf(
        "create or replace function private.cleanup_evaluation_allowed(",
      ),
    ),
    /update\s+signage\.cleanup_session_jobs/i,
  );
});

test("seven-dollar cap has exactly one mechanically generated forward migration", async () => {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    /^20261018\d{6}_cleanup_seven_dollar_budget\.sql$/.test(name),
  );
  assert.equal(names.length, 1);
  assert.equal(
    await readFile(`supabase/migrations/${names[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("concurrent routes acquire the same Registry locks before the paid budget recheck", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  const prior = await readFile(
    "supabase/schemas/65_cleanup_evaluation_claim.sql",
    "utf8",
  );
  const expected = prior
    .replace(
      "create function private.claim_cleanup_evaluation_job(",
      "create or replace function private.claim_cleanup_evaluation_job(",
    )
    .replace(
      "perform 1 from private.ai_model_registry where route_key = v_route for update;",
      "perform 1 from private.ai_model_registry where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine') order by route_key for update;",
    );
  assert.equal(claim(sql), claim(expected));
  assert.match(
    claim(sql),
    /order by route_key for update;[\s\S]+private\.cleanup_evaluation_allowed\(v_route/,
  );
});
