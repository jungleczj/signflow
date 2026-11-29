import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "132_mockup_previous_review_verdict.sql";
const migration = "20261129010000_mockup_previous_review_verdict.sql";
const expectedBaselineMd5 = "f82aa9434d11ece8753b44bbbb84b4a2";

test("verdict feedback patches only the installed previous-review function", async () => {
  const [baseSql, priorPatch, patchSql] = await Promise.all([
    readFile("supabase/schemas/124_mockup_reviewed_attempts.sql", "utf8"),
    readFile("supabase/schemas/128_mockup_previous_review_feedback.sql", "utf8"),
    readFile(`supabase/schemas/${source}`, "utf8"),
  ]);
  const start = baseSql.indexOf("create function api.prepare_mockup_generation_attempt(");
  assert.ok(start >= 0);
  const opening = baseSql.indexOf("$$", start);
  const closing = baseSql.indexOf("$$;", opening + 2);
  let body = baseSql.slice(opening + 2, closing);
  const ownerPredicate =
    "or (v_review_model.evaluated_at is null and v_review_model.request_limits->>'approval_basis' is distinct from 'PRODUCT_OWNER_DIRECT_USE_2026_11_28') or (v_review_model.evaluated_at is not null and v_review_model.evaluated_at > now())";
  const originalPredicate =
    /or\s+v_review_model\.evaluated_at\s+is\s+null\s+or\s+v_review_model\.evaluated_at\s*>\s*now\(\)/gi;
  assert.equal([...body.matchAll(originalPredicate)].length, 1);
  body = body.replace(originalPredicate, ownerPredicate);
  const readyAnchor = "return jsonb_build_object('state','READY','jobId',p_job_id::text,";
  const feedbackBlock = priorPatch.split("v_replacement := v_anchor || $feedback$")[1]?.split("$feedback$;")[0];
  assert.ok(feedbackBlock);
  assert.equal(body.split(readyAnchor).length - 1, 1);
  const installedFeedbackBlock = feedbackBlock.replace(
    /    'previousQaFailure',\([\s\S]*?\n    \),\n/,
    "",
  );
  assert.notEqual(installedFeedbackBlock, feedbackBlock);
  body = body.replace(readyAnchor, readyAnchor + installedFeedbackBlock);
  assert.equal(createHash("md5").update(body).digest("hex"), expectedBaselineMd5);
  assert.match(patchSql, new RegExp(`md5\\(v_source\\) <> '${expectedBaselineMd5}'`));
  assert.match(patchSql, /api\.prepare_mockup_generation_attempt\(bigint,uuid,text\)/);
  assert.match(patchSql, /v_matches <> 1/);
  assert.doesNotMatch(patchSql, /\b(?:drop|truncate|delete)\b/i);
});

test("READY retains prior checks and confidence and adds verdict and trace hashes", async () => {
  const [priorPatch, sql] = await Promise.all([
    readFile("supabase/schemas/128_mockup_previous_review_feedback.sql", "utf8"),
    readFile(`supabase/schemas/${source}`, "utf8"),
  ]);
  assert.match(priorPatch, /'checks',attempt\.review->'checks'/);
  assert.match(priorPatch, /'confidence',attempt\.review->'confidence'/);
  for (const field of ["verdict", "inputHash", "outputHash", "modelId"]) {
    assert.match(sql, new RegExp(`'''${field}'',attempt\\.review->''${field}''`));
  }
  assert.match(sql, /'''attemptNo'',attempt\.attempt_no,/);
  assert.match(sql, /v_anchor := '''checks'',attempt\.review->''checks'','/);
  assert.match(sql, /v_anchor := 'and attempt\.attempt_no<v_attempt_no'/);
  assert.match(sql, /'and attempt\.attempt_no=v_attempt_no-1'/);
  assert.match(sql, /'previousQaFailure',\(/);
  assert.match(sql, /attempt\.attempt_no=v_attempt_no-1/);
  assert.match(sql, /attempt\.state='QA_FAILED'/);
  assert.doesNotMatch(sql, /signage\.mockup_generation_attempts\s+set|signage\.mockup_generation_jobs\s+set/i);
});

test("verdict feedback migration is generated from its schema source", async () => {
  const actual = await readFile(`supabase/migrations/${migration}`, "utf8");
  assert.equal(actual, await composeSchemaMigration(process.cwd(), [source]));
});
