import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const SCHEMA_HEADER =
  "-- source: supabase/schemas/136_feedback_tickets.sql";

const schemaBuffer = readFileSync(
  new URL("../../supabase/schemas/136_feedback_tickets.sql", import.meta.url),
);
const migrationBuffer = readFileSync(
  new URL(
    "../../supabase/migrations/20261201010000_feedback_tickets.sql",
    import.meta.url,
  ),
);
const schema = schemaBuffer.toString("utf8");
const CREATE_SIGNATURE =
  "api.create_feedback_ticket(uuid, uuid, text, text, text, text, text, boolean, jsonb, jsonb, text)";
const READ_SIGNATURE = "api.read_feedback_ticket(uuid)";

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

test("反馈表包含 ticket、附件字段、幂等键与状态约束", () => {
  const ticketBody = schema.match(
    /create table app\.feedback_tickets \(([\s\S]*?)\n\);/,
  )?.[1];
  assert.ok(ticketBody, "schema 缺少 app.feedback_tickets 建表语句");
  for (const fragment of [
    "id uuid primary key",
    "actor_user_id uuid",
    "contact_email text",
    "feedback_type text not null check (feedback_type in ('Bug', 'Feature', 'Improvement'))",
    "priority text not null check (priority in ('Urgent', 'High', 'Medium', 'Low'))",
    "subject text not null check (char_length(btrim(subject)) between 1 and 100)",
    "description text not null check (char_length(btrim(description)) between 1 and 2000)",
    "notify_on_ship boolean not null default false",
    "status text not null default 'OPEN' check (status in ('OPEN', 'TRIAGED', 'CLOSED'))",
    "context_json jsonb not null default '{}'::jsonb check (jsonb_typeof(context_json) = 'object')",
    "attachments_json jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments_json) = 'array')",
    "idempotency_key text not null unique",
    "created_at timestamptz not null default now()",
    "updated_at timestamptz not null default now()",
  ]) {
    assert.ok(ticketBody.includes(fragment), `ticket 表缺少定义: ${fragment}`);
  }

  const attachmentBody = schema.match(
    /create table app\.feedback_attachments \(([\s\S]*?)\n\);/,
  )?.[1];
  assert.ok(attachmentBody, "schema 缺少 app.feedback_attachments 建表语句");
  for (const fragment of [
    "feedback_id uuid not null references app.feedback_tickets (id) on delete cascade",
    "object_path text not null unique",
    "file_name text not null",
    "content_type text not null check",
    "byte_size bigint not null check (byte_size > 0 and byte_size <= 4194304)",
    "sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$')",
  ]) {
    assert.ok(
      attachmentBody.includes(fragment),
      `attachment 表缺少定义: ${fragment}`,
    );
  }
});

test("附件桶是私有桶并限制 4MB 与四种 MIME", () => {
  assert.match(
    schema,
    /insert into storage\.buckets \(id, name, public, file_size_limit, allowed_mime_types\)/,
  );
  assert.match(
    schema,
    /'feedback-attachments',\s*'feedback-attachments',\s*false,\s*4194304,\s*array\['image\/png', 'image\/jpeg', 'image\/webp', 'application\/pdf'\]/,
  );
  assert.match(schema, /on conflict \(id\) do update/);
});

test("表启用 RLS 且撤销所有直接角色权限", () => {
  for (const table of [
    "app.feedback_tickets",
    "app.feedback_attachments",
  ]) {
    assert.match(
      schema,
      new RegExp(`alter table ${table.replace(".", "\\.")} enable row level security;`),
    );
    assert.match(
      schema,
      new RegExp(
        `revoke all on ${table.replace(".", "\\.")} from public, anon, authenticated, service_role;`,
      ),
    );
  }
  assert.doesNotMatch(schema, /create policy/i);
});

test("create 与 read 函数只授予 service_role 执行权限", () => {
  assert.equal(
    (schema.match(/\bcreate function\b/g) ?? []).length,
    2,
    "应恰好创建 create/read 两个函数",
  );
  for (const signature of [CREATE_SIGNATURE, READ_SIGNATURE]) {
    const functionName = signature.slice(0, signature.indexOf("("));
    assert.ok(
      schema.includes(`create function ${functionName}(`),
      `缺少函数 ${functionName}`,
    );
    assert.ok(
      schema.includes(`revoke all on function ${signature} from public, anon, authenticated, service_role;`),
      `${signature} 未按契约撤销权限`,
    );
    assert.ok(
      schema.includes(`grant execute on function ${signature} to service_role;`),
      `${signature} 未授予 service_role`,
    );
  }
  assert.doesNotMatch(
    schema,
    /grant execute on function api\.(create|read)_feedback_ticket[\s\S]*to (anon|authenticated|public)/,
  );
});

test("SQL 侧校验字段长度、附件数量/大小、通知邮箱与幂等冲突", () => {
  for (const fragment of [
    "FEEDBACK_IDENTITY_INVALID",
    "FEEDBACK_INPUT_INVALID",
    "FEEDBACK_EMAIL_INVALID",
    "FEEDBACK_ATTACHMENT_INVALID",
    "FEEDBACK_ATTACHMENT_PATH_INVALID",
    "FEEDBACK_ATTACHMENTS_TOO_LARGE",
    "FEEDBACK_IDEMPOTENCY_CONFLICT",
    "jsonb_array_length(p_attachments) > 3",
    "v_total_bytes > 4194304",
    "char_length(btrim(p_description)) not between 1 and 2000",
  ]) {
    assert.ok(schema.includes(fragment), `SQL 校验缺少: ${fragment}`);
  }
  assert.equal(
    schema.split("hashtext(p_idempotency_key)").length - 1,
    1,
    "创建函数应使用幂等键事务锁",
  );
});
