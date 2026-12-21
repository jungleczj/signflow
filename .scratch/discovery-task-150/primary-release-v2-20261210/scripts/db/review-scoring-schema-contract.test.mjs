import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const scoring = await readFile(
  "supabase/schemas/22_review_scoring.sql",
  "utf8",
).catch(() => "");
const grants = await readFile(
  "supabase/schemas/92_review_scoring_grants.sql",
  "utf8",
).catch(() => "");
const terminalOperations = await readFile(
  "supabase/schemas/24_opportunity_terminal_operations.sql",
  "utf8",
).catch(() => "");
const scorePolicySecurity = await readFile(
  "supabase/schemas/27_score_policy_security.sql",
  "utf8",
).catch(() => "");

test("manual entity candidates and score versions are tenant scoped and immutable", () => {
  assert.match(scoring, /create table app\.entity_match_candidates/);
  assert.match(scoring, /create table app\.opportunity_score_versions/);
  assert.match(scoring, /confidence_bps between 0 and 10000/);
  assert.match(
    scoring,
    /decision in \('PENDING', 'SAME_ENTITY', 'DIFFERENT_ENTITY'\)/,
  );
  assert.match(scoring, /opportunity_score_versions_immutable/);
});

test("assignment, next action, and suppression use atomic audited commands", () => {
  assert.match(scoring, /create table app\.opportunity_operation_events/);
  assert.match(scoring, /create table app\.entity_suppressions/);
  assert.match(scoring, /create function private\.apply_opportunity_operation/);
  assert.match(scoring, /create function private\.suppress_opportunity/);
  assert.match(scoring, /SUPPRESSION_ACTIVE/);
  assert.match(scoring, /IDEMPOTENCY_CONFLICT/);
});

test("assignment and next action reject every terminal opportunity stage", () => {
  assert.match(
    terminalOperations,
    /v_current_stage\s+not\s+in\s*\('NEW',\s*'REVIEW',\s*'CONFIRMED'\)/i,
  );
  assert.match(terminalOperations, /OPPORTUNITY_TERMINAL/i);
});

test("review and score tables are read only to authenticated clients", () => {
  assert.match(
    grants,
    /grant select on table app\.entity_match_candidates to authenticated/,
  );
  assert.match(
    grants,
    /grant select on table app\.opportunity_score_versions to authenticated/,
  );
  assert.doesNotMatch(grants, /grant (insert|update|delete).*authenticated/i);
});

test("private scoring policy table enables and forces row level security", () => {
  assert.match(
    scorePolicySecurity,
    /alter table private\.opportunity_score_policies enable row level security/i,
  );
  assert.match(
    scorePolicySecurity,
    /alter table private\.opportunity_score_policies force row level security/i,
  );
  assert.doesNotMatch(scorePolicySecurity, /drop|truncate|reset/i);
});
