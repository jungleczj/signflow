import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { validateMigrationSql } from "./validate-migrations.mjs";

const SCHEMA = "supabase/schemas/139_signature_ceremonies.sql";
const MIGRATION = "supabase/migrations/20261201040000_signature_ceremonies.sql";
const WORKFLOW_SCHEMA = "supabase/schemas/34_project_workflow_commands.sql";
const WORKFLOW_PATCH =
  "supabase/migrations/20261201050000_execute_agreement_workflow.sql";
const AGREEMENT_STATUS_SCHEMA =
  "supabase/schemas/142_signature_agreement_status.sql";
const AGREEMENT_STATUS_MIGRATION =
  "supabase/migrations/20261201080000_signature_agreement_status.sql";
const PROJECT_REALTIME_SCHEMA =
  "supabase/schemas/143_project_status_realtime.sql";
const PROJECT_REALTIME_MIGRATION =
  "supabase/migrations/20261202000000_project_status_realtime.sql";

const schemaBuffer = readFileSync(SCHEMA);
const migrationBuffer = readFileSync(MIGRATION);
const schema = schemaBuffer.toString("utf8");
const workflow = readFileSync(WORKFLOW_SCHEMA, "utf8");
const workflowPatch = readFileSync(WORKFLOW_PATCH, "utf8");

const FUNCTIONS = {
  create:
    "api.create_signature_ceremony(uuid, bigint, uuid, bigint, integer, text, jsonb, text, text, text, text, text, uuid, text, timestamptz, text)",
  publicRead: "api.get_signature_ceremony(text)",
  privateRead: "api.get_signature_ceremony_private(text)",
  submit:
    "api.submit_client_signature(text, text, text, text, text, text, boolean, text)",
  storeDocument: "api.store_signature_document(uuid, text, text, text)",
  revokeToken: "api.revoke_signature_token(uuid, uuid, bigint, uuid, text)",
  execute: "api.execute_signature_ceremony(uuid, integer)",
};

function functionBody(name) {
  const start = schema.indexOf(`create function ${name}(`);
  assert.notEqual(start, -1, `schema 缺少函数 ${name}`);
  const end = schema.indexOf("\n$$;", start);
  assert.notEqual(end, -1, `函数 ${name} 没有结束标记`);
  return schema.slice(start, end + 4);
}

function tableBody(name) {
  const match = schema.match(
    new RegExp(
      `create table ${name.replace(".", "\\.")} \\(([\\s\\S]*?)\\n\\);`,
    ),
  );
  assert.ok(match, `schema 缺少建表语句 ${name}`);
  return match[1];
}

test("migration 由 schema 机械生成：source 头 + 去掉首行逐字节一致", () => {
  const newline = migrationBuffer.indexOf(0x0a);
  assert.notEqual(newline, -1, "migration 缺少换行符");
  assert.equal(
    migrationBuffer.subarray(0, newline).toString("utf8"),
    `-- source: ${SCHEMA}`,
  );
  assert.deepEqual(migrationBuffer.subarray(newline + 1), schemaBuffer);
  assert.equal(schema.startsWith("-- source:"), false);
});

test("四张签名仪式表包含契约字段与唯一约束", () => {
  const ceremony = tableBody("app.signature_ceremonies");
  for (const fragment of [
    "id uuid primary key",
    "organization_id bigint not null",
    "project_id bigint not null",
    "proposal_version integer not null check (proposal_version > 0)",
    "content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$')",
    "snapshot jsonb not null",
    "status text not null default 'CREATED' check (",
    "'CREATED', 'SELLER_SIGNED', 'COMPLETED', 'REVOKED'",
    "created_by uuid not null",
    "created_at timestamptz not null default now()",
    "updated_at timestamptz not null default now()",
    "completed_at timestamptz",
    "idempotency_key text not null unique",
    "references app.projects (organization_id, id)",
    "references app.organization_members (organization_id, user_id)",
  ]) {
    assert.ok(ceremony.includes(fragment), `ceremony 表缺少: ${fragment}`);
  }

  const parties = tableBody("app.signature_parties");
  for (const fragment of [
    "ceremony_id uuid not null references app.signature_ceremonies (id)",
    "role text not null check (role in ('SELLER', 'CLIENT'))",
    "signer_name text not null",
    "signature_object_path text not null",
    "signature_sha256 text not null check (signature_sha256 ~ '^[0-9a-f]{64}$')",
    "consent boolean not null default false",
    "signed_at timestamptz not null default now()",
    "ip_hash text",
    "user_agent_hash text",
    "constraint signature_parties_ceremony_role_unique unique (ceremony_id, role)",
  ]) {
    assert.ok(parties.includes(fragment), `parties 表缺少: ${fragment}`);
  }

  const tokens = tableBody("app.signature_share_tokens");
  for (const fragment of [
    "id uuid primary key",
    "ceremony_id uuid not null references app.signature_ceremonies (id)",
    "token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$')",
    "expires_at timestamptz not null",
    "revoked_at timestamptz",
    "created_at timestamptz not null default now()",
  ]) {
    assert.ok(tokens.includes(fragment), `tokens 表缺少: ${fragment}`);
  }

  const documents = tableBody("app.signature_documents");
  for (const fragment of [
    "ceremony_id uuid not null references app.signature_ceremonies (id)",
    "kind text not null check (kind in ('ORIGINAL', 'SIGNED'))",
    "object_path text not null unique",
    "sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$')",
    "created_at timestamptz not null default now()",
    "unique (ceremony_id, kind)",
  ]) {
    assert.ok(documents.includes(fragment), `documents 表缺少: ${fragment}`);
  }
});

test("原始 token 不入库、不外泄；只存固定长度哈希", () => {
  assert.doesNotMatch(schema, /^\s*token\s+text\b/m, "不得出现明文 token 列");
  assert.match(schema, /token_hash text not null unique/);

  const publicBody = functionBody("api.get_signature_ceremony");
  const publicPayload = publicBody.slice(
    publicBody.indexOf("return jsonb_build_object"),
  );
  for (const leaked of [
    "objectPath",
    "tokenHash",
    "token_hash",
    "ipHash",
    "userAgentHash",
    "ip_hash",
    "user_agent_hash",
    "signature_object_path",
  ]) {
    assert.equal(
      publicPayload.includes(leaked),
      false,
      `公开视图返回体不得包含 ${leaked}`,
    );
  }
  for (const field of [
    "ceremonyId",
    "status",
    "snapshot",
    "expiresAt",
    "hasSignedPdf",
    "'role'",
    "'signerName'",
    "'signedAt'",
  ]) {
    assert.ok(publicBody.includes(field), `公开视图缺少字段 ${field}`);
  }
});

test("私有读视图仅供服务端生成签字版 PDF 使用", () => {
  const privateBody = functionBody("api.get_signature_ceremony_private");
  for (const field of [
    "organizationId",
    "projectId",
    "contentHash",
    "createdBy",
    "objectPath",
  ]) {
    assert.ok(privateBody.includes(field), `私有视图缺少 ${field}`);
  }
  for (const leaked of ["tokenHash", "ipHash", "userAgentHash"]) {
    assert.equal(privateBody.includes(leaked), false);
  }
});

test("表启用 RLS 并撤销所有直接角色权限，只走 RPC", () => {
  for (const table of [
    "app.signature_ceremonies",
    "app.signature_parties",
    "app.signature_share_tokens",
    "app.signature_documents",
  ]) {
    assert.match(
      schema,
      new RegExp(
        `alter table ${table.replace(".", "\\.")} enable row level security;`,
      ),
    );
    assert.ok(
      schema.includes(
        `revoke all on ${table} from public, anon, authenticated, service_role;`,
      ),
      `${table} 未完全撤销直接权限`,
    );
  }
  assert.doesNotMatch(schema, /create policy/i);
  assert.match(
    schema,
    /'signature-evidence',\s*'signature-evidence',\s*false,\s*2097152/,
    "签名证据桶必须是私有桶",
  );
});

test("七个 RPC 均为 security definer、空 search_path、精确 revoke/grant", () => {
  assert.equal(
    (schema.match(/\bcreate function api\./g) ?? []).length,
    Object.keys(FUNCTIONS).length,
    "RPC 数量与契约不一致",
  );

  const grants = {
    [FUNCTIONS.create]: "to service_role;",
    [FUNCTIONS.publicRead]: "to anon, service_role;",
    [FUNCTIONS.privateRead]: "to service_role;",
    [FUNCTIONS.submit]: "to anon, service_role;",
    [FUNCTIONS.storeDocument]: "to service_role;",
    [FUNCTIONS.revokeToken]: "to service_role;",
    [FUNCTIONS.execute]: "to service_role;",
  };

  for (const [signature, expectedGrant] of Object.entries(grants)) {
    const name = signature.slice(0, signature.indexOf("("));
    const body = functionBody(name);
    assert.match(
      body,
      /security definer set search_path = ''/,
      `${name} 缺少安全定义者/空 search_path`,
    );
    assert.ok(
      schema.includes(
        `revoke all on function ${signature} from public, anon, authenticated, service_role;`,
      ),
      `${signature} 未按契约撤销权限`,
    );
    assert.ok(
      schema.includes(
        `grant execute on function ${signature} ${expectedGrant}`,
      ),
      `${signature} 授权不符合契约: ${expectedGrant}`,
    );
  }
  assert.doesNotMatch(
    schema,
    /grant execute on function api\.(create_signature_ceremony|get_signature_ceremony_private|store_signature_document|revoke_signature_token|execute_signature_ceremony)[^\n]*to (anon|authenticated|public)/,
  );
});

test("写操作携带组织/actor/幂等，幂等回放有事务锁与冲突检测", () => {
  for (const fragment of [
    "ACTIVE_MEMBERSHIP_REQUIRED",
    "SIGNATURE_CEREMONY_IDEMPOTENCY_CONFLICT",
    "SIGNATURE_SUBMIT_INPUT_INVALID",
    "p_consent is distinct from true",
    "SIGNATURE_CLIENT_ALREADY_SIGNED",
    "SIGNATURE_DOCUMENT_CONFLICT",
    "SIGNATURE_REVOKE_INVALID",
    "SIGNATURE_VERSION_CONFLICT",
    "pg_catalog.pg_advisory_xact_lock",
    "signature-ceremony:CREATE:",
    "signature-ceremony:SUBMIT:",
    "signature-ceremony:REVOKE:",
    "signature-document:",
  ]) {
    assert.ok(schema.includes(fragment), `SQL 校验缺少: ${fragment}`);
  }
  assert.match(schema, /create trigger signature_ceremonies_active_creator/);
});

test("执行 RPC 校验双签、hash 一致并以 ceremony.created_by 作为 workflow actor", () => {
  const execute = functionBody("api.execute_signature_ceremony");
  for (const fragment of [
    "v_ceremony.status <> 'COMPLETED'",
    "v_ceremony.content_hash !~ '^[0-9a-f]{64}$'",
    "SIGNATURE_BOTH_PARTIES_REQUIRED",
    "pg_catalog.set_config('request.jwt.claim.sub', v_ceremony.created_by::text, true)",
    "private.authenticated_advance_project_workflow(",
    "'EXECUTE_AGREEMENT'",
    "'ceremonyId', v_ceremony.id::text",
    "'contentHash', v_ceremony.content_hash",
    "resultingVersion",
  ]) {
    assert.ok(execute.includes(fragment), `execute RPC 缺少: ${fragment}`);
  }
  assert.match(
    execute,
    /v_ceremony\.proposal_version <> p_expected_version/,
    "必须校验期望版本与冻结快照版本一致",
  );
});

test("workflow 事实源白名单含 EXECUTE_AGREEMENT 并写 agreement_executed", () => {
  assert.match(
    workflow,
    /p_action not in \('SAVE_SURVEY', 'SELECT_CONCEPT', 'PUBLISH_PROPOSAL', 'EXECUTE_AGREEMENT', 'RELEASE_HANDOFF'\)/,
  );
  const start = workflow.indexOf("elsif p_action = 'EXECUTE_AGREEMENT' then");
  assert.notEqual(start, -1);
  const branch = workflow.slice(start, workflow.indexOf("  else\n", start));
  for (const fragment of [
    "v_current_milestone not in ('proposal_published', 'pricing_frozen')",
    "ceremony.status = 'COMPLETED'",
    "ceremony.content_hash = p_payload ->> 'contentHash'",
    "party.role = 'SELLER'",
    "party.role = 'CLIENT'",
    "v_target_milestone := 'agreement_executed'",
    "insert into app.project_stage_events",
    "message = 'EXECUTE_AGREEMENT_INVALID'",
  ]) {
    assert.ok(branch.includes(fragment), `workflow 分支缺少: ${fragment}`);
  }
});

test("workflow 前滚 migration 与事实源函数逐字一致（仅 create or replace 差异）", () => {
  const start = workflow.indexOf(
    "create function private.authenticated_advance_project_workflow(",
  );
  const end = workflow.indexOf("\n$$;", start) + 4;
  const factSource = workflow
    .slice(start, end)
    .replace(/^create function/, "create or replace function");
  assert.ok(
    workflowPatch.includes(factSource),
    "前滚 migration 与 schema 函数体不一致",
  );
  assert.equal(
    (
      workflowPatch.match(
        /create or replace function private\.authenticated_advance_project_workflow\(/g,
      ) ?? []
    ).length,
    1,
  );
  assert.doesNotMatch(workflowPatch, /\bdrop\b|\btruncate\b/i);
});

test("completed signature ceremonies always write the agreement_executed event", () => {
  const schema = readFileSync(AGREEMENT_STATUS_SCHEMA, "utf8");
  const migration = readFileSync(AGREEMENT_STATUS_MIGRATION, "utf8");

  assert.ok(
    migration.startsWith(`-- source: ${AGREEMENT_STATUS_SCHEMA}\n`),
    "migration 缺少正确的 source 头",
  );
  assert.equal(
    migration.slice(migration.indexOf("\n") + 1),
    schema,
    "migration 与事实源不一致",
  );
  for (const fragment of [
    "create or replace function private.sync_agreement_executed_from_ceremony(",
    "after update of status on app.signature_ceremonies",
    "when (new.status = 'COMPLETED'",
    "'agreement_executed'",
  ]) {
    assert.ok(schema.includes(fragment), `status 同步逻辑缺少: ${fragment}`);
  }
  assert.match(schema, /party\.role = 'SELLER'/);
  assert.match(schema, /party\.role = 'CLIENT'/);
});

test("project milestone changes are broadcast to authorized members", () => {
  const schema = readFileSync(PROJECT_REALTIME_SCHEMA, "utf8");
  const migration = readFileSync(PROJECT_REALTIME_MIGRATION, "utf8");

  assert.ok(
    migration.startsWith(`-- source: ${PROJECT_REALTIME_SCHEMA}\n`),
    "realtime migration 缺少正确的 source 头",
  );
  assert.equal(
    migration.slice(migration.indexOf("\n") + 1),
    schema,
    "realtime migration 与事实源不一致",
  );
  for (const fragment of [
    "private.can_subscribe_project_artifact_topic(",
    "private.has_active_membership(project.organization_id)",
    "on realtime.messages for select to authenticated",
    "event => 'project-updated'",
    "topic => 'project-artifacts:' || new.id::text",
    "private => true",
    "after update of current_milestone, version on app.projects",
  ]) {
    assert.ok(schema.includes(fragment), `realtime 同步逻辑缺少: ${fragment}`);
  }
  assert.doesNotMatch(schema, /insert\s+on\s+realtime\.messages/i);
});

test("所有新增 migration 通过数据库安全规则校验", () => {
  for (const file of [
    MIGRATION,
    WORKFLOW_PATCH,
    AGREEMENT_STATUS_MIGRATION,
    PROJECT_REALTIME_MIGRATION,
  ]) {
    assert.deepEqual(
      validateMigrationSql(file, readFileSync(file, "utf8")),
      [],
      `${file} 违反数据库迁移规则`,
    );
  }
});
