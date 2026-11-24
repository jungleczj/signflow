import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const SCHEMA_HEADER =
  "-- source: supabase/schemas/114_proposal_budget_estimates.sql";
const HASH_PATTERN = "'^[0-9a-f]{64}$'";

const schemaBuffer = readFileSync(
  new URL(
    "../../supabase/schemas/114_proposal_budget_estimates.sql",
    import.meta.url,
  ),
);
const migrationBuffer = readFileSync(
  new URL(
    "../../supabase/migrations/20261124110000_proposal_budget_estimates.sql",
    import.meta.url,
  ),
);
const schema = schemaBuffer.toString("utf8");

function tableBody() {
  const match = schema.match(
    /create table app\.proposal_budget_estimates \(([\s\S]*?)\n\);/,
  );
  assert.ok(match, "schema 缺少 app.proposal_budget_estimates 建表语句");
  return match[1];
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("migration 由 schema 生成：首行是 source 头且去掉首行后逐字节一致", () => {
  const firstNewline = migrationBuffer.indexOf(0x0a);
  assert.notEqual(firstNewline, -1, "migration 缺少换行符");
  assert.equal(
    migrationBuffer.subarray(0, firstNewline).toString("utf8"),
    SCHEMA_HEADER,
    "migration 首行必须是 source 注释",
  );
  assert.deepEqual(
    migrationBuffer.subarray(firstNewline + 1),
    schemaBuffer,
    "migration 去掉首行后必须与 schema 逐字节一致",
  );
  assert.equal(
    schema.startsWith("-- source:"),
    false,
    "schema 文件不应自带 source 注释头",
  );
});

test("表包含全部业务列且恰好有两个唯一约束", () => {
  const body = tableBody();
  for (const column of [
    "organization_id bigint not null references app.organizations (id) on delete restrict",
    "project_id bigint not null references app.projects (id) on delete restrict",
    "sign_id text not null check (btrim(sign_id) <> '')",
    "photo_id text not null check (btrim(photo_id) <> '')",
    "generation_id text not null check (btrim(generation_id) <> '')",
    "pricing_book_version bigint not null check (pricing_book_version > 0)",
    "estimate_json jsonb not null check (jsonb_typeof(estimate_json) = 'object')",
    "actor_user_id uuid not null",
    "idempotency_key text not null unique check (btrim(idempotency_key) <> '')",
    "created_at timestamptz not null default now()",
    "updated_at timestamptz not null default now()",
    "unique (organization_id, project_id, sign_id, photo_id, generation_id)",
  ]) {
    assert.ok(body.includes(column), `建表语句缺少列/约束定义: ${column}`);
  }
  assert.ok(
    body.includes(`input_hash text not null check (input_hash ~ ${HASH_PATTERN})`),
    "input_hash 列缺少 sha256 格式约束",
  );
  assert.equal(
    (body.match(/\bunique\b/g) ?? []).length,
    2,
    "表上应恰好有两个 unique（idempotency_key 与业务身份组合）",
  );
});

test("表与序列启用 RLS 并撤销所有角色权限", () => {
  assert.match(
    schema,
    /alter table app\.proposal_budget_estimates enable row level security;/,
  );
  assert.doesNotMatch(schema, /disable row level security/i);
  assert.match(
    schema,
    /revoke all on app\.proposal_budget_estimates from public, anon, authenticated, service_role;/,
  );
  assert.match(
    schema,
    /revoke all on app\.proposal_budget_estimates_id_seq from public, anon, authenticated, service_role;/,
  );
});

test("三个函数均被创建并按契约 revoke/grant", () => {
  const functions = [
    ["private.proposal_budget_estimate_organization_id", "()"],
    ["api.read_proposal_budget_estimate", "(bigint, text, text, text)"],
    [
      "api.save_proposal_budget_estimate",
      "(bigint, text, text, text, bigint, text, jsonb, uuid, text)",
    ],
  ];
  assert.equal(
    (schema.match(/\bcreate function\b/g) ?? []).length,
    3,
    "应恰好创建三个函数",
  );
  for (const [name, signature] of functions) {
    assert.match(
      schema,
      new RegExp(`create function ${escapeRegExp(name)}\\s*\\(`),
      `缺少函数定义: ${name}`,
    );
    assert.match(
      schema,
      new RegExp(
        `revoke all on function ${escapeRegExp(name)}\\s*${escapeRegExp(signature)} from public, anon, service_role;`,
      ),
      `${name} 未按契约撤销 public/anon/service_role 权限`,
    );
    assert.match(
      schema,
      new RegExp(
        `grant execute on function ${escapeRegExp(name)}\\s*${escapeRegExp(signature)} to authenticated;`,
      ),
      `${name} 未授予 authenticated 执行权限`,
    );
  }
});

test("入参校验包含金额一致性、sha256 正则与身份/成员校验", () => {
  assert.match(
    schema,
    /if v_materials \+ v_labor \+ v_installation \+ v_addons <> v_subtotal/,
  );
  assert.match(schema, /or v_subtotal > v_total/);
  assert.match(schema, /or v_total > 100000000000/);
  assert.match(
    schema,
    /message = 'PROPOSAL_ESTIMATE_AMOUNT_INVALID'/,
  );
  assert.equal(
    schema.split(HASH_PATTERN).length - 1,
    2,
    "hash 正则应恰好出现两次（列约束与入参校验）",
  );
  for (const message of [
    "AUTHENTICATION_REQUIRED",
    "ACTIVE_MEMBERSHIP_REQUIRED",
    "PROPOSAL_ESTIMATE_ACCESS_DENIED",
    "PROPOSAL_ESTIMATE_IDENTITY_INVALID",
    "PROPOSAL_ESTIMATE_ACTOR_MISMATCH",
    "PROPOSAL_ESTIMATE_INPUT_INVALID",
  ]) {
    assert.ok(schema.includes(`message = '${message}'`), `缺少校验错误: ${message}`);
  }
});

test("保存逻辑为幂等写入：加锁、冲突分支与 upsert 分支均存在", () => {
  assert.match(
    schema,
    /perform pg_catalog\.pg_advisory_xact_lock\(hashtext\(p_idempotency_key\)\);/,
  );
  assert.match(
    schema,
    /where estimate\.idempotency_key = p_idempotency_key;/,
  );
  assert.match(
    schema,
    /raise exception using errcode = '23505', message = 'PROPOSAL_ESTIMATE_IDEMPOTENCY_CONFLICT';/,
  );
  assert.match(
    schema,
    /return jsonb_build_object\('estimateId', v_existing\.id::text, 'saved', false\);/,
  );
  assert.match(
    schema,
    /on conflict \(organization_id, project_id, sign_id, photo_id, generation_id\) do update/,
  );
  assert.match(
    schema,
    /return jsonb_build_object\('estimateId', v_id::text, 'saved', true\);/,
  );
});
