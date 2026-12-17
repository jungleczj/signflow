import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schema = "206_mockup_interrupted_refinement.sql";
const source = () => readFile("supabase/schemas/" + schema, "utf8");

test("206 is a separate forward migration after the five reviewed definitions", async () => {
  assert.equal(
    await readFile(
      "supabase/migrations/20261217063000_mockup_interrupted_refinement.sql",
      "utf8",
    ),
    await composeSchemaMigration(process.cwd(), [schema]),
  );
});

test("only the service preparing the final automatic child can freeze a fallback", async () => {
  const sql = await source();
  const selector = await readFile(
    "supabase/schemas/204_mockup_automatic_best_available.sql",
    "utf8",
  );
  assert.match(
    selector,
    /if depth=3 and cursor_job\.manifest->>'deliveryPolicy'='BROWSER_REFINE_V1'/,
  );
  assert.match(selector, /attempt\.state in \('REVIEWED','QA_FAILED'\)/);
  assert.match(sql, /old\.ready_at is null and new\.ready_at is not null/);
  assert.match(sql, /auth\.jwt\(\)->>'role'.*'service_role'/);
  assert.match(
    sql,
    /private\.best_mockup_automatic_chain_candidate\(old\.id\)/,
  );
  assert.match(sql, /\{refinement,trigger\}.*'AUTOMATIC'/);
  assert.match(sql, /security invoker set search_path\s*=\s*''/i);
  assert.match(
    sql,
    /revoke all on function private\..* from public,anon,authenticated,service_role/i,
  );
  assert.doesNotMatch(
    sql,
    /\bgrant\b|consume_mockup|mockup_generation_current|set_config/i,
  );
  // The single UPDATE is an anchor in the existing, job-scoped completion.
  assert.equal(sql.match(/update signage\./gi)?.length, 1);
  assert.match(
    sql,
    /\$anchor\$  update signage\.mockup_generation_jobs set status = p_status/,
  );
});

test("fallback keeps a single saved pair and review without changing a cancellation or a normal selection", async () => {
  const sql = await source();
  for (const token of [
    "new.cancellation_request is not null",
    "new.manifest ? 'automaticSelection'",
    "private.mockup_generation_source_is_current",
    "private.mockup_artwork_is_active_for_photo",
    "newer.id>old.id",
    "m.user_id=old.actor_user_id",
    "m.status='active'",
    "o.status='active'",
    "MOCKUP_REFINEMENT_UNCHANGED",
    "MOCKUP_PAID_SUBMISSION_AMBIGUOUS",
    "MOCKUP_QUEUE_EXPIRED",
    "new.status:='MANUAL_REVIEW'",
    "winner:=old.manifest->'automaticFallback'",
    "new.selected_attempt_no:=old.selected_attempt_no",
    "new.day_result:=winner->'day'",
    "new.night_result:=nullif(winner->'night'",
    "jsonb_build_object('automaticSelection',winner)",
    "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
  ]) {
    assert.ok(
      sql.includes(token),
      "Missing final automatic selection guard: " + token,
    );
  }
  assert.doesNotMatch(
    sql,
    /new\.status\s*:=\s*'SUCCEEDED'|insert into|delete from/i,
  );
  assert.equal(sql.match(/new\.selected_attempt_no\s*:=/gi)?.length, 1);
});

test("only an exact duplicate completion can be replayed after its result was replaced", async () => {
  const sql = await source();
  const base = await readFile(
    "supabase/schemas/106_mockup_card_generation.sql",
    "utf8",
  );
  assert.match(sql, /v_job\.lease_token = p_lease_token/);
  assert.match(
    sql,
    /p_lease_token is null or v_job\.lease_token is distinct from p_lease_token/,
  );
  assert.match(sql, /v_job\.trace_id = p_trace_id/);
  assert.match(sql, /jsonb_build_array\(p_day,p_night,p_error_code\)/);
  const anchors = [...sql.matchAll(/\$anchor\$([\s\S]*?)\$anchor\$/g)];
  assert.equal(anchors.length, 3);
  const [review, prior] = await Promise.all(
    [
      "195_mockup_browser_loaded_refinement.sql",
      "204_mockup_automatic_best_available.sql",
    ].map((name) => readFile("supabase/schemas/" + name, "utf8")),
  );
  // 195 inserts the refinement branch into 106. 204 changes the interior.
  const original = base
    .split("create or replace function private.complete_mockup_generation(")[1]
    .split("create or replace function")[0];
  const branch = review
    .split("$new$  if v_job.manifest ? 'refinement'")[1]
    .split("$new$")[0];
  const body = original.replace(
    anchors[2][1],
    "  if v_job.manifest ? 'refinement'" + branch,
  );
  assert.ok(prior.includes("refinement,currentDay"));
  for (const [, anchor] of anchors) assert.equal(body.split(anchor).length, 2);
  assert.match(sql, /automaticSelection,completionHash/);
  assert.match(sql, /automaticFallback,completionHash/);
});

test("an orphan is not a reviewed candidate or visual QA feedback for the next paid edit", async () => {
  const sql = await source();
  const [review, prior] = await Promise.all(
    [
      "195_mockup_browser_loaded_refinement.sql",
      "204_mockup_automatic_best_available.sql",
    ].map((name) => readFile("supabase/schemas/" + name, "utf8")),
  );
  const anchors = [...sql.matchAll(/\$input\$([\s\S]*?)\$input\$/g)];
  assert.equal(anchors.length, 2);
  assert.equal(prior.split(anchors[0][1]).length, 2);
  assert.equal(review.split(anchors[1][1]).length, 2);
  assert.match(
    sql,
    /attempt\.error_code is distinct from 'MOCKUP_ATTEMPT_ORPHANED'/,
  );
  assert.match(sql, /if j\.manifest \? 'automaticSelection' then/);
  assert.match(
    sql,
    /'previousQaFailure',j\.manifest#>>'\{automaticSelection,qaFailure\}'/,
  );
  assert.match(
    sql,
    /'previousReview',j\.manifest#>'\{automaticSelection,review\}'/,
  );
  assert.match(
    sql,
    /'currentReview',j\.manifest#>'\{automaticSelection,review\}'/,
  );
  assert.match(
    sql,
    /elsif v_manifest#>>'\{refinement,previousQaFailure\}'='MOCKUP_ATTEMPT_ORPHANED'/,
  );
});
