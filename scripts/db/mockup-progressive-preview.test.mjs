import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "180_mockup_progressive_preview.sql";
const migration = "20261212042146_mockup_progressive_preview.sql";
const readSchema = (name) => readFile(`supabase/schemas/${name}`, "utf8");

// Replay the migration's literal patches against the original function bodies.
// Later amendments to these functions remain outside the guarded anchors.
async function patched(name) {
  const sql = await readSchema(source);
  const base = await readSchema(
    name === "read_mockup_generation_preview"
      ? "131_mockup_temporary_candidate_preview.sql"
      : name.endsWith("_attempt")
        ? "124_mockup_reviewed_attempts.sql"
        : "116_mockup_queued_recovery.sql",
  );
  const start = base.search(
    new RegExp(`create (?:or replace )?function (api|private)\\.${name}\\(`),
  );
  assert.ok(start >= 0, `missing baseline ${name}`);
  let body = base.slice(start, base.indexOf("\n$$;", start));
  const patches = sql.matchAll(
    /'((?:api|private)\.\w+)\([^']+\)',\s*\$old\$([\s\S]*?)\$old\$,\s*\$new\$([\s\S]*?)\$new\$/g,
  );
  for (const [, target, before, after] of patches) {
    if (!target.endsWith(`.${name}`)) continue;
    assert.equal(body.split(before).length, 2, `non-unique anchor in ${name}`);
    body = body.replace(before, () => after);
  }
  return body;
}

test("only the active worker lease can record its own stored DAY hash once", async () => {
  const sql = await readSchema(source);
  const rpc = sql.split("do $progressive_preview$")[0];
  assert.match(
    rpc,
    /add column day_preview_hash text[\s\S]*\^\[0-9a-f\]\{64\}\$/,
  );
  assert.match(rpc, /auth\.jwt\(\)->>'role'[\s\S]*<> 'service_role'/);
  assert.match(
    rpc,
    /revoke all on function api\.record_mockup_day_preview\(bigint,uuid,integer,text\)\s+from public, anon, authenticated/,
  );
  assert.match(
    rpc,
    /grant execute on function api\.record_mockup_day_preview\(bigint,uuid,integer,text\)\s+to service_role/,
  );
  assert.match(
    rpc,
    /job\.status = 'RUNNING' and job\.lease_token = p_lease_token/,
  );
  assert.match(rpc, /member\.user_id = job\.actor_user_id/);
  assert.match(
    rpc,
    /member\.status = 'active' and organization\.status = 'active'/,
  );
  assert.match(rpc, /private\.mockup_generation_source_is_current/);
  assert.match(rpc, /private\.mockup_artwork_is_active_for_photo/);
  assert.match(
    rpc,
    /storage\.objects[\s\S]*bucket_id = 'project-assets'[\s\S]*name = v_job\.organization_id::text \|\| '\/project-assets\/' \|\| p_day_hash/,
  );
  for (const field of [
    "organization_id",
    "project_id",
    "sign_id",
    "photo_version_id",
  ])
    assert.ok(rpc.includes(`attempt.${field} = v_job.${field}`), field);
  assert.match(
    rpc,
    /attempt\.job_id = p_job_id and attempt\.attempt_no = p_attempt_no/,
  );
  assert.match(
    rpc,
    /attempt\.lease_token = p_lease_token and attempt\.state = 'CALL_STARTED'/,
  );
  assert.match(rpc, /if v_hash = p_day_hash then return true/);
  assert.match(rpc, /MOCKUP_ATTEMPT_IDEMPOTENCY_CONFLICT/);
  assert.match(rpc, /day_preview_hash is null/);
  assert.doesNotMatch(
    rpc,
    /mockup_generation_current|publish_best|set (?:status|day_result)|update signage\.mockup_generation_jobs/i,
  );
});

test("only an active, current project can see the earliest DAY while no reviewed pair exists", async () => {
  const sql = await patched("read_mockup_generation_preview");
  assert.match(
    sql,
    /auth\.uid\(\) is null[\s\S]*private\.has_active_membership/,
  );
  assert.match(
    sql,
    /status in \('QUEUED','RUNNING'\)[\s\S]*mockup_generation_source_is_current[\s\S]*mockup_artwork_is_active_for_photo/,
  );
  assert.match(
    sql,
    /state = 'REVIEWED'[\s\S]*'verdict' = 'PASS'[\s\S]*numeric end desc nulls last[\s\S]*if found then[\s\S]*else\s+select attempt\.day_preview_hash/,
  );
  assert.match(
    sql,
    /attempt\.job_id = p_job_id[\s\S]*attempt\.state in \('CALL_STARTED','QA_FAILED'\)[\s\S]*order by attempt\.attempt_no asc limit 1/,
  );
  assert.match(
    sql,
    /if not found then return null; end if;\s+v_night_hash := null/,
  );
  assert.match(sql, /'dayHash', v_day_hash,\s+'nightHash', v_night_hash/);
  assert.doesNotMatch(
    sql,
    /storage_object_name|leaseToken|mockup_generation_current/,
  );
});

test("three finished attempts select the best or go to manual review without an extra model call", async () => {
  const prepare = await patched("prepare_mockup_generation_attempt");
  assert.match(
    prepare,
    /MOCKUP_ATTEMPT_PREVIOUS_RESULT_UNCONFIRMED[\s\S]*if v_primary_count < 3 then[\s\S]*else\s+v_result := private\.publish_best_mockup_generation_attempt[\s\S]*'state','TERMINAL'[\s\S]*insert into signage\.mockup_generation_attempts/,
  );
  assert.doesNotMatch(prepare, /v_attempt_no := 4/);
  const complete = await patched("complete_mockup_generation_attempt");
  const fail = await patched("fail_mockup_generation_attempt");
  for (const fn of [complete, fail]) {
    assert.match(
      fn,
      /if v_attempt\.phase='FALLBACK' or v_primary_count>=3 then\s+v_result:=private\.publish_best_mockup_generation_attempt[\s\S]*return v_result[\s\S]*status='QUEUED'/,
    );
    assert.doesNotMatch(fn, /TRY_EVALUATED_FALLBACK/);
  }
  assert.match(
    complete,
    /v_verdict='PASS' and \(p_review->>'confidence'\)::numeric>=0\.95/,
  );
  assert.match(fail, /'MOCKUP_NIGHT_BACKER_INVENTED'/);
  assert.doesNotMatch(
    fail,
    /MOCKUP_PROVIDER_TIMEOUT|MOCKUP_PROVIDER_REQUEST_FAILED/,
  );
});

test("forward patch is guarded and mechanically generated", async () => {
  const sql = await readSchema(source);
  assert.match(sql, /pg_catalog\.pg_get_functiondef/);
  assert.match(sql, /<> 1 then\s+raise exception/);
  assert.equal(
    await readFile(`supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("all ready-queue paths expire at five minutes without timing out active renders or unready uploads", async () => {
  for (const name of [
    "start_mockup_generation",
    "read_mockup_generation",
    "claim_mockup_generation",
    "list_ready_mockup_generation",
  ]) {
    const body = await patched(name);
    assert.doesNotMatch(body, /interval '30 minutes'/, name);
    assert.match(body, /ready_at is not null and (?:stale\.|v_job\.)?ready_at <= now\(\) - interval '5 minutes'/, name);
    assert.match(body, /created_at < now\(\) - interval '2 minutes'/, name);
    assert.match(body, /MOCKUP_QUEUE_EXPIRED/, name);
    if (name === "list_ready_mockup_generation") {
      assert.match(body, /job\.ready_at > now\(\) - interval '5 minutes'/);
      assert.match(body, /job\.ready_at <= now\(\) - interval '5 seconds'/);
    } else {
      assert.match(body, /started_at < now\(\) - interval '6 minutes'/, name);
    }
  }
  assert.match(await patched("read_mockup_generation"),
    /'canResume'[\s\S]*v_job\.ready_at > now\(\) - interval '5 minutes'/);
});

test("only an active owner can wake a ready queue with no open attempt", async () => {
  const sql = await readSchema(source);
  assert.match(
    sql,
    /'canResume', v_job.status = 'QUEUED' and v_job.actor_user_id = auth.uid\(\)[\s\S]*ready_at <= now\(\) - interval '5 seconds' and v_job.lease_token is null[\s\S]*not exists[\s\S]*prior.organization_id = v_org and prior.job_id = v_job.id and prior.state = 'CALL_STARTED'/,
  );
  assert.match(
    sql,
    /private\.claim_mockup_generation\(bigint\)[\s\S]*member.user_id = v_job.actor_user_id[\s\S]*member.status = 'active' and organization.status = 'active'/,
  );
});
