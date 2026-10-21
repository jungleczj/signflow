import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const schema = "62_cleanup_sessions.sql";
const migration = "20261011120000_cleanup_sessions.sql";
const read = () => readFile(`${root}/supabase/schemas/${schema}`, "utf8");

test("cleanup forward migration mechanically equals schema 62", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(root, [schema]),
  );
});

test("cleanup sessions freeze tenant/sign/current-photo baseline and reuse immutable output versions", async () => {
  const sql = await read();
  for (const name of [
    "cleanup_sessions",
    "cleanup_session_jobs",
    "cleanup_session_commands",
  ]) {
    assert.match(sql, new RegExp(`create table signage\\.${name}`));
    assert.match(
      sql,
      new RegExp(`alter table signage\\.${name} force row level security`),
    );
    assert.match(
      sql,
      new RegExp(
        `create policy ${name}_select[\\s\\S]*?has_active_membership\\(organization_id\\)`,
      ),
    );
  }
  assert.match(sql, /CLEANUP_BASELINE_IMMUTABLE/);
  assert.match(sql, /baseline_photo_version_id/);
  assert.match(sql, /baseline_content_hash/);
  assert.match(sql, /cleanup_session_output_immutable/);
  assert.match(sql, /CLEANUP_JOB_IMMUTABLE/);
  assert.match(sql, /old\.status not in \('QUEUED','RUNNING'\)/);
  assert.match(
    sql,
    /references signage\.cleanup_versions \(organization_id, project_id, sign_id, id\)/,
  );
  assert.doesNotMatch(
    sql,
    /update signage\.(?:photo_versions|survey_photo_states|measurement_versions|sign_concept_versions)/i,
  );
});

test("guarded commands lock, check exact scope/revision and audit idempotent result", async () => {
  const sql = await read();
  assert.match(sql, /create function api\.apply_cleanup_session_command\(/);
  assert.match(
    sql,
    /'DETECT', 'GENERATE', 'REFINE', 'APPLY', 'RESTORE', 'CANCEL'/,
  );
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /IDEMPOTENCY_CONFLICT/);
  assert.match(sql, /v_receipt\.command_payload is distinct from v_command/);
  assert.match(sql, /CLEANUP_REVISION_CONFLICT/);
  assert.match(sql, /CLEANUP_PHOTO_CURRENT_VERSION_REQUIRED/);
  assert.match(sql, /CLEANUP_APPLY_CANDIDATE_INVALID/);
  assert.match(sql, /CLEANUP_CANCEL_JOB_INVALID/);
  assert.match(sql, /CLEANUP_DETECTION_REQUIRED/);
  assert.match(sql, /v_candidate->'removeMask'/);
  assert.match(sql, /v_detection\.session_revision <> v_session\.revision/);
  assert.match(sql, /v_detection\.source_cleanup_version_id is distinct from v_version_id/);
  assert.match(sql, /job\.id = \(p_payload->>'jobId'\)::bigint/);
  assert.match(sql, /job\.session_revision = v_session\.revision/);
  assert.match(sql, /active_cleanup_version_id = null/);
  const complete = sql.slice(
    sql.indexOf("create function private.complete_cleanup_job("),
  );
  assert.doesNotMatch(complete, /set active_cleanup_version_id/);
});

test("worker claims once and ambiguous expired lease goes to manual review", async () => {
  const sql = await read();
  assert.match(sql, /create function api\.claim_cleanup_job\(/);
  assert.match(sql, /create function api\.complete_cleanup_job\(/);
  assert.match(sql, /CLEANUP_WORKER_DENIED/);
  assert.match(
    sql,
    /status = 'MANUAL_REVIEW', error_code = 'CLEANUP_LEASE_EXPIRED_AMBIGUOUS'/,
  );
  assert.match(sql, /registry\.status = 'APPROVED'/);
  assert.match(sql, /CLEANUP_JOB_STALE/);
  assert.match(sql, /p_lease_token is distinct from v_job\.lease_token/);
  assert.match(sql, /outsideChangedPixels/);
  assert.match(sql, /CLEANUP_OUTPUT_NOT_FOUND/);
  assert.match(sql, /CLEANUP_OUTPUT_QA_INVALID/);
  assert.match(
    sql,
    /p_result->>'inputHash' is distinct from coalesce\(v_source_version\.clean_plate_hash,v_photo\.content_hash\)/,
  );
  assert.match(
    sql,
    /p_result->'qaReport'->>'baselineHash' is distinct from v_session\.baseline_content_hash/,
  );
  assert.match(
    sql,
    /revoke all on function api\.claim_cleanup_job\(bigint,text\) from public, anon, authenticated/,
  );
});

test("public bridges are invoker and expose no privileged table writes", async () => {
  const sql = await read();
  const apis = [
    ...sql.matchAll(/create function api\.([a-z_]+)\([\s\S]*?\nreturns[^;]+;/g),
  ];
  assert.equal(apis.length, 6);
  for (const [, name] of apis) {
    assert.ok(
      [
        "apply_cleanup_session_command",
        "project_cleanup_workspace",
        "claim_cleanup_job",
        "complete_cleanup_job",
        "project_mockup_workspace",
        "pending_cleanup_jobs",
      ].includes(name),
    );
  }
  for (const [definition] of apis) assert.match(definition, /security invoker/);
  assert.doesNotMatch(
    sql,
    /grant\s+(?:all|insert|update|delete).*cleanup_session/i,
  );
  assert.match(
    sql,
    /auth\.uid\(\) is null or auth\.uid\(\) is distinct from p_actor_user_id/,
  );
  assert.match(sql, /private\.survey_photo_write_organization\(p_project_id\)/);
  assert.match(
    sql,
    /revoke all on signage\.cleanup_sessions, signage\.cleanup_session_jobs, signage\.cleanup_session_commands from public, anon, authenticated, service_role/,
  );
});

test("new concepts honor Apply/Original and Refine carries cumulative masks", async () => {
  const sql = await read();
  assert.match(sql, /CLEANUP_ACTIVE_VERSION_REQUIRED/);
  assert.match(
    sql,
    /new\.cleanup_version_id is distinct from v_session\.active_cleanup_version_id/,
  );
  assert.match(sql, /new\.revision_kind <> 'CREATE'/);
  assert.match(sql, /'inheritedRemoveMask'/);
  assert.match(sql, /'inheritedKeepMask'/);
  assert.match(sql, /cumulativeRemoveMask/);
  assert.match(sql, /cumulativeKeepMask/);
  assert.match(sql, /CLEANUP_CUMULATIVE_MASK_INVALID/);
  assert.match(sql, /for no key update/);
  assert.match(
    sql,
    /perform private\.survey_photo_state_for_update\(v_org,p_project_id,/,
  );
  assert.doesNotMatch(
    sql,
    /sign\.id = (?:p_sign_id|v_job\.sign_id)[^;]+for update;/,
  );
  assert.match(
    sql,
    /alter function api\.project_mockup_workspace_before_cleanup\(uuid,bigint\) set schema private/,
  );
  assert.match(sql, /'sessionOwned'/);
  assert.match(sql, /'photos',[\s\S]*?'activeCleanupVersionId'/);
  assert.match(sql, /'cleanupSessionId'/);
  assert.match(sql, /p_operation not in \('DETECT','INIT'\)/);
  assert.match(sql, /when 'INIT' then 'READY'/);
  const jobInsert = sql.slice(
    sql.indexOf("elsif p_operation in ('DETECT','GENERATE','REFINE')"),
    sql.indexOf("v_result := jsonb_build_object"),
  );
  assert.doesNotMatch(jobInsert, /'INIT'/);
  assert.match(
    sql,
    /'sourceCleanupVersionId',job\.source_cleanup_version_id::text/,
  );
  assert.match(
    sql,
    /create function api\.pending_cleanup_jobs\(p_limit integer default 10\)/,
  );
  assert.match(sql, /p_limit not between 1 and 10/);
  assert.match(
    sql,
    /job\.status = 'QUEUED' or \(job\.status = 'RUNNING' and job\.lease_expires_at <= now\(\)\)/,
  );
  assert.match(
    sql,
    /revoke all on function api\.pending_cleanup_jobs\(integer\) from public, anon, authenticated/,
  );
});

test("read returns separate jobs, candidates and versions and registry stays pending", async () => {
  const sql = await read();
  assert.match(sql, /create function api\.project_cleanup_workspace\(/);
  for (const field of [
    "session",
    "jobs",
    "candidates",
    "versions",
    "baselineContentHash",
    "activeCleanupVersionId",
  ])
    assert.ok(sql.includes(`'${field}'`), field);
  assert.match(sql, /'image\.cleanup\.detect'/);
  assert.match(sql, /'image\.cleanup\.generate'/);
  assert.match(sql, /'image\.cleanup\.refine'/);
  assert.match(sql, /Confirmed correction goal: \{\{correctionGoal\}\}/);
  assert.match(sql, /jsonb_array_length\(p_result->'candidates'\) > 16/);
  assert.match(sql, /'PENDING_EVALUATION'/);
  assert.doesNotMatch(sql, /set status\s*=\s*'APPROVED'/i);
  assert.match(sql, /'capabilities'/);
  assert.match(sql, /CLEANUP_MODEL_NOT_APPROVED/);
  assert.match(sql, /char_length\(p_payload->>'correctionText'\) > 500/);
  const claim = sql.slice(
    sql.indexOf("create function private.claim_cleanup_job("),
    sql.indexOf("create function private.complete_cleanup_job("),
  );
  assert.doesNotMatch(claim, /correctionText/);
});
