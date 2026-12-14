import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schema = "195_mockup_browser_loaded_refinement.sql";
const sql = await readFile("supabase/schemas/" + schema, "utf8");

test("browser-loaded automatic refinement is reserved once for the initiating user and current root photo", () => {
  assert.match(sql, /function private\.mockup_auto_refinement_available\(/);
  assert.match(sql, /j\.actor_user_id=p_actor_user_id/);
  assert.match(sql, /j\.cancellation_request is null/);
  assert.match(sql, /j\.manifest->>'deliveryPolicy'='BROWSER_REFINE_V1'/);
  assert.match(sql, /not \(j\.manifest\s*\?\s*'refinement'\)/);
  assert.match(sql, /private\.mockup_generation_source_is_current/);
  assert.match(sql, /private\.mockup_artwork_is_active_for_photo/);
  assert.match(sql, /newer\.photo_version_id=j\.photo_version_id/);
  assert.match(sql, /pg_advisory_xact_lock[\s\S]*'mockup-photo:'/);
  assert.match(sql, /'mockup-auto-refine-'\s*\|\|\s*p_current_job_id/);
  assert.match(sql, /replay\.command_hash<>v_hash/);
  assert.match(sql, /'replayed',true/);
  assert.match(sql, /'trigger',p_trigger/);
  assert.match(sql, /revoke all on function api\.start_mockup_automatic_refinement\([^)]*\) from public,anon,authenticated/);
  assert.match(sql, /grant execute on function api\.start_mockup_automatic_refinement\([^)]*\) to service_role/);
});

test("a manual child alone spends one credit, after qualification and idempotency", () => {
  assert.equal(sql.match(/perform api\.consume_mockup_refinement_credit\(/g)?.length, 1);
  assert.match(sql, /MOCKUP_ALREADY_QUALIFIED[\s\S]+if p_trigger='MANUAL' then\s+perform api\.consume_mockup_refinement_credit/);
  assert.doesNotMatch(sql, /refund/i);
  assert.match(sql, /where route_key='image.mockup.visual_review'/);
});

test("an attempt finishes on its own lease, preserving direct-use authority, evidence and cancellation", () => {
  assert.match(sql, /add column if not exists cancellation_request jsonb/);
  assert.match(sql, /function api\.cancel_mockup_generation/);
  assert.match(sql, /function private\.select_mockup_generation_attempt/);
  assert.match(sql, /attempt_no=\(j\.cancellation_request->>'attemptNo'\)::integer/);
  assert.match(sql, /v_primary_count=0/);
  assert.match(sql, /PRODUCT_OWNER_DIRECT_USE_2026_11_28/);
  assert.match(sql, /api\.complete_mockup_generation_attempt/);
  assert.match(sql, /api\.fail_mockup_generation_attempt/);
  assert.doesNotMatch(sql, /'RETRY_PRIMARY'|'TRY_EVALUATED_FALLBACK'/);
  assert.match(sql, /'elapsedMs','generatorFeedback'/);
  assert.match(sql, /private\.mockup_review_shape\(p_review\)/);
});

test("no rescoring the original on retries: require a full passing pair and a strictly higher stored score", () => {
  assert.match(sql, /p_new#>>'\{review,verdict\}' is distinct from 'PASS'/);
  assert.match(sql, /p_new#>>'\{review,confidence\}'\)::numeric\s*>\s*\(p_old#>>'\{review,confidence\}'\)::numeric/);
  assert.match(sql, /j\.manifest#>'\{refinement,currentReview\}'/);
  assert.doesNotMatch(sql, /and a\.refinement_comparison->>'verdict'='BETTER'/);
  assert.doesNotMatch(sql, /current_review:=a\.refinement_current_review/);
  assert.match(sql, /MOCKUP_REFINEMENT_UNCHANGED/);
  assert.match(sql, /'previousReview',coalesce\(a\.review,v_review,j\.manifest#>/);
  assert.match(sql, /current_review:=coalesce\(nullif\(j\.manifest#>'\{refinement,currentReview\}','null'::jsonb\),a\.refinement_current_review\)/);
  assert.match(sql, /frozen:=j\.manifest#>'\{refinement,required\}'/);
  assert.match(sql, /'DAY',coalesce\(jsonb_typeof\(frozen->'day'\)='boolean'/);
});

test("browser refinement migration is issued mechanically", async () => {
  const migration = await readFile("supabase/migrations/20261213170500_mockup_browser_loaded_refinement.sql", "utf8");
  assert.equal(migration, await composeSchemaMigration(process.cwd(), [schema]));
});

test("terminal jobs wake authorized project projections without publishing tenant data", () => {
  assert.match(sql, /function private\.broadcast_mockup_job_terminal\(\)/);
  assert.match(sql, /event=>'terminal',topic=>'mockup-job:'\|\|new\.id::text,private=>true/);
  assert.match(sql, /payload=>jsonb_build_object\('projectId',new\.project_id::text\)/);
  assert.match(sql, /event=>'project-updated',topic=>'project-artifacts:'\|\|new\.project_id::text,private=>true/);
});

test("a new action leaves unknown usage on old terminal attempts unchanged", async () => {
  const start = await readFile("supabase/schemas/196_mockup_batch_cards.sql", "utf8");
  assert.doesNotMatch(start, /perform private\.reconcile_orphaned_mockup_attempts/);
  assert.doesNotMatch(start, /generation_cost_micros\s*=\s*0/);
  assert.match(sql, /where organization_id=v_job\.organization_id and job_id=p_job_id\s+and state='CALL_STARTED'/);
});
