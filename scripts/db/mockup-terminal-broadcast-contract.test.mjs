import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const sourceFile = "115_mockup_terminal_broadcast.sql";
const migrationFile = "20261126110000_mockup_terminal_broadcast.sql";

async function source() {
  return readFile(`${root}/supabase/schemas/${sourceFile}`, "utf8");
}

test("terminal broadcast migration is generated from its schema source", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migrationFile}`, "utf8"),
    await composeSchemaMigration(root, [sourceFile]),
  );
});

test("only active organization members may subscribe to a job's private broadcast", async () => {
  const sql = await source();
  assert.match(sql, /create function private\.can_subscribe_mockup_job_topic\(p_topic text\)[\s\S]*?security definer set search_path = ''/i);
  assert.match(sql, /if \(select auth\.uid\(\)\) is null/i);
  assert.match(sql, /p_topic\s*!~\s*'\^mockup-job:\[1-9\]\[0-9\]\{0,18\}\$'/i);
  assert.match(sql, /v_id_text::numeric\s*>\s*9223372036854775807/i);
  assert.match(sql, /job\.id\s*=\s*v_id_text::bigint/i);
  assert.match(sql, /private\.has_active_membership\(job\.organization_id\)/i);
  assert.match(sql, /revoke all on function private\.can_subscribe_mockup_job_topic\(text\) from public, anon;/i);
  assert.match(sql, /grant execute on function private\.can_subscribe_mockup_job_topic\(text\) to authenticated;/i);
  assert.match(sql, /on realtime\.messages for select to authenticated[\s\S]*?extension\s*=\s*'broadcast'[\s\S]*?private\.can_subscribe_mockup_job_topic\(\(select realtime\.topic\(\)\)\)/i);
  assert.doesNotMatch(sql, /on realtime\.messages for insert|grant\s+.+\s+on\s+signage\.mockup_generation_jobs/i);
});

test("one best-effort wake-up follows each new terminal status", async () => {
  const sql = await source();
  assert.match(sql, /after update of status on signage\.mockup_generation_jobs/i);
  assert.match(sql, /old\.status is distinct from new\.status[\s\S]*?new\.status in \('SUCCEEDED', 'FAILED', 'MANUAL_REVIEW'\)/i);
  assert.match(sql, /realtime\.send\([\s\S]*?jsonb_build_object\('jobId', new\.id::text, 'status', new\.status\)[\s\S]*?event => 'terminal'[\s\S]*?topic => 'mockup-job:' \|\| new\.id::text[\s\S]*?private => true/i);
  assert.match(sql, /exception when others then\s*raise warning 'MOCKUP_TERMINAL_BROADCAST_UNAVAILABLE';[\s\S]*?return new;/i);
  assert.doesNotMatch(sql, /row_to_json|to_jsonb\(new\)|new\.manifest|new\.error_code|new\.trace_id/i);
});
