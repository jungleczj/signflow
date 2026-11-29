import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "128_mockup_previous_review_feedback.sql";
const migration = "20261128150000_mockup_previous_review_feedback.sql";
const expectedBaselineMd5 = "f1e9440f436b0ad4ec1e36e8a20fc00d";

test("retry feedback patches only the owner-approved prepare function baseline", async () => {
  const [baseSql, patchSql] = await Promise.all([
    readFile("supabase/schemas/124_mockup_reviewed_attempts.sql", "utf8"),
    readFile(`supabase/schemas/${source}`, "utf8"),
  ]);
  const start = baseSql.indexOf("create function api.prepare_mockup_generation_attempt(");
  assert.ok(start >= 0);
  const opening = baseSql.indexOf("$$", start);
  const closing = baseSql.indexOf("$$;", opening + 2);
  const originalBody = baseSql.slice(opening + 2, closing);
  const ownerPredicate =
    "or (v_review_model.evaluated_at is null and v_review_model.request_limits->>'approval_basis' is distinct from 'PRODUCT_OWNER_DIRECT_USE_2026_11_28') or (v_review_model.evaluated_at is not null and v_review_model.evaluated_at > now())";
  const originalPredicate =
    /or\s+v_review_model\.evaluated_at\s+is\s+null\s+or\s+v_review_model\.evaluated_at\s*>\s*now\(\)/gi;
  assert.equal([...originalBody.matchAll(originalPredicate)].length, 1);
  const deployedBaseline = originalBody.replace(originalPredicate, ownerPredicate);
  assert.equal(
    createHash("md5").update(deployedBaseline).digest("hex"),
    expectedBaselineMd5,
  );
  assert.match(patchSql, new RegExp(`md5\\(v_source\\) <> '${expectedBaselineMd5}'`));
  assert.match(patchSql, /api\.prepare_mockup_generation_attempt\(bigint,uuid,text\)/);
  assert.match(patchSql, /MOCKUP_PREVIOUS_REVIEW_BASELINE_MISMATCH/);
  assert.match(patchSql, /v_matches <> 1/);
  assert.doesNotMatch(patchSql, /\b(?:drop|truncate|delete)\b/i);
});

test("READY carries only the newest reviewed checks and confidence for this job", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /'previousReview',\s*\(\s*select jsonb_build_object\(/);
  assert.match(sql, /'checks',attempt\.review->'checks'/);
  assert.match(sql, /'confidence',attempt\.review->'confidence'/);
  assert.match(sql, /attempt\.organization_id=v_job\.organization_id/);
  assert.match(sql, /attempt\.job_id=p_job_id/);
  assert.match(sql, /attempt\.attempt_no<v_attempt_no/);
  assert.match(sql, /attempt\.state='REVIEWED'/);
  assert.match(sql, /order by attempt\.attempt_no desc limit 1/);
  assert.doesNotMatch(sql, /attempt\.day_result|attempt\.night_result/);
  assert.match(sql, /'previousQaFailure',\s*\(\s*select attempt\.error_code/);
  assert.match(sql, /attempt\.attempt_no=v_attempt_no-1/);
  assert.match(sql, /attempt\.state='QA_FAILED'/);
});

test("retry feedback migration is generated from its schema source", async () => {
  const actual = await readFile(`supabase/migrations/${migration}`, "utf8");
  assert.equal(actual, await composeSchemaMigration(process.cwd(), [source]));
});
