import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";
const source = "205_ai_image_request_prompt_records.sql";
const sql = await readFile("supabase/schemas/" + source, "utf8");
test("final prompt records are private, tenant-owned and writable only through the worker contract", () => {
  assert.match(sql, /create table private\.ai_image_request_prompts/);
  for (const name of [
    "organization_id",
    "project_id",
    "actor_user_id",
    "job_kind",
    "job_id",
    "prompt_text",
    "text_parts",
    "image_inputs",
    "request_hash",
    "prompt_hash",
    "captured_at",
  ])
    assert.ok(sql.includes(name), name);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /force row level security/);
  assert.match(
    sql,
    /revoke all on private\.ai_image_request_prompts from public,anon,authenticated,service_role/,
  );
  assert.match(sql, /auth\.jwt\(\)->>'role'[\s\S]*AI_PROMPT_WORKER_DENIED/);
  assert.match(sql, /j\.lease_token=p_lease_token/);
  assert.match(sql, /member\.status='active' and org\.status='active'/);
  assert.match(sql, /r\.claim_token=p_lease_token and r\.state='CALL_STARTED'/);
  assert.match(sql, /c\.lease_token is distinct from p_lease_token/);
  assert.doesNotMatch(sql, /grant\s+(?:select|insert|update|delete)\b/i);
});
test("prompt text and part order must match and conflicting replay cannot overwrite evidence", () => {
  assert.match(sql, /string_agg\(part->>'text',E'\\n\\n' order by ordinal\)/);
  assert.match(sql, /full_prompt is distinct from p_request->>'promptText'/);
  assert.match(sql, /AI_PROMPT_IDEMPOTENCY_CONFLICT/);
  assert.match(sql, /previous\.record_hash<>v_record_hash/);
  assert.doesNotMatch(
    sql.replace(/--[^\n]*/g, ""),
    /\b(?:update\s+\S+\s+set|delete\s+from|truncate|drop\s+(?:table|schema|database))\b/i,
  );
  assert.match(
    sql,
    /image-array\['index','role','label','mimeType','hash','byteLength'\]/,
  );
  assert.match(
    sql,
    /p_request-array\['requestId','routeKey','provider','modelId','requestHash','promptText','textParts','imageInputs','requestOptions'\]/,
  );
});
test("prompt-record migration is mechanically generated", async () => {
  assert.equal(
    await readFile(
      "supabase/migrations/20261214162400_ai_image_request_prompt_records.sql",
      "utf8",
    ),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});
test("a single service-only Refine RPC ships with the prompt recorder and cannot charge independently", () => {
  const name = "api.start_mockup_refinement_with_prompt_log";
  const rpc = sql.slice(sql.indexOf("create function " + name));
  assert.ok(
    sql.indexOf("create function " + name) >
      sql.indexOf("create function api.record_ai_image_request_prompt"),
  );
  assert.match(rpc, /security invoker set search_path=''/);
  assert.match(rpc, /if p_automatic is null then/);
  assert.match(
    rpc,
    /if p_automatic then\s+return api\.start_mockup_automatic_refinement\(/,
  );
  assert.match(rpc, /end if;\s+return api\.start_mockup_refinement\(/);
  assert.match(
    rpc,
    /revoke all on function [^;]+ from public,anon,authenticated;/,
  );
  assert.match(rpc, /grant execute on function [^;]+ to service_role;/);
  assert.doesNotMatch(
    rpc,
    /consume_mockup_refinement_credit|insert into|billing_usage_events/,
  );
});
