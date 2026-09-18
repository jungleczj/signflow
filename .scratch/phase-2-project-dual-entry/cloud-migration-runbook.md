# Phase 2 Project Dual Entry — 人工云迁移清单

状态：`READY_FOR_HUMAN_EXECUTION — NOT RUN`

固定 Supabase Project Ref：`cqgahycxekkmjgowwldo`
唯一候选 migration：`supabase/migrations/20260918123807_project_dual_entry.sql`

本清单只能由 Product Owner / Tech Lead 在自己的已认证终端执行。研发代理不得运行远端 dry-run、push、DDL、DML、Auth 写入或清理。

## 0. 硬禁止

- 禁止 `db reset`、rollback、drop、truncate、无条件批量 delete/update。
- 禁止编辑 `supabase_migrations.schema_migrations`、伪造或 repair 本 migration 的 history。
- 禁止修改已部署 migration；失败后只允许修正 `supabase/schemas/` 事实源并生成一个时间戳更晚的 forward migration。
- 禁止创建 dev/staging/test tenant，禁止在唯一生产项目中插入虚构联系人或 PII。
- 禁止复制 access token、数据库密码、session、联系人或原始数据到聊天、日志或验收附件。

## 1. 本地审查门

在仓库根目录运行：

```bash
node scripts/db/assert-project-ref.mjs
node --test scripts/db/project-migration-composition.test.mjs scripts/db/project-schema-contract.test.mjs
node scripts/db/validate-migrations.mjs
git diff --check -- supabase/schemas supabase/migrations/20260918123807_project_dual_entry.sql
```

运行第一条命令前，仅在当前 shell 临时设置：

```bash
export SUPABASE_PROJECT_REF=cqgahycxekkmjgowwldo
```

检查点：

1. Project migration 与 `31 → 32 → 33 → 99` schema composition 字节完全一致。
2. migration 中没有 `drop`、`truncate`、`reset`、破坏性 rollback 或网络请求。
3. 所有 Project 聚合表均含 `organization_id`；RLS 为 enable + force；authenticated 只读表并仅执行批准 RPC。
4. `create_project`、link/unlink、workspace/page RPC 均存在，写命令有 actor、idempotency、trace 与 optimistic version。
5. Opportunity conversion 必须要求 `CONFIRMED`；不同 request key 的并发转换仍只产生一个 active ORIGIN Project link。

## 2. 远端 dry-run（只列计划，不应用）

在当前 shell 临时设置数据库密码；不要把值写入 history、日志或附件。然后使用仓库锁定的命令：

```bash
export SUPABASE_DB_PASSWORD='由负责人在本机安全输入'
pnpm db:plan:remote
```

必须保存去敏后的完整输出。预期待执行项只包含 `20260918123807_project_dual_entry.sql`；若包含旧 migration、删除对象、history mismatch 或其他未知 SQL，立即停止，不得 push。

## 3. 人工 forward push

只有 dry-run 审查通过后，由同一负责人运行：

```bash
pnpm exec supabase db push --project-ref cqgahycxekkmjgowwldo --password "$SUPABASE_DB_PASSWORD"
unset SUPABASE_DB_PASSWORD
```

保存退出码、开始/结束时间和去敏输出。失败时不得 rollback 或修改该 migration；记录错误，回到 schema 事实源修正，生成新的 forward migration，再重新执行本清单。

## 4. 迁移后只读结构核验

在 Supabase SQL Editor 中运行：

```text
.scratch/phase-2-project-dual-entry/post-migration-verification.sql
```

期望：`missing_tables = {}`、`bad_rls_tables = {}`、`missing_functions = {}`、`bad_grants = {}`、`migration_present = true`。该 SQL 只读取 catalog，不输出业务行或 PII。

## 5. 经批准的行为核验

使用现有真实 active member 和 Product Owner 明确指定的已确认 Opportunity；不得自动创建测试租户。所有写入必须记录精确主键，且只允许通过公开 RPC：

1. `MANUAL`、`OPPORTUNITY_CONVERSION`、`CRM_IMPORT` 都通过 `api.create_project(jsonb)`。
2. 对同一 confirmed Opportunity 并发执行 20 个相同转换请求：返回 Project ID 唯一数为 `1`、active ORIGIN link 数为 `1`。
3. 同 idempotency key 改变 command hash：必须冲突，成功数为 `0`。
4. manual Project link → unlink：两次返回的 Project ID 均与原 ID 相同，并含 actor/time/before/after/version 审计结果。
5. 非成员与跨租户 SELECT/INSERT/UPDATE/DELETE/RPC 成功数均为 `0`。
6. 错误响应均带 trace ID；不得打印 session 或联系人字段。

按 `g2-cloud-evidence-return-template.md` 回传去敏结果。收到结果前，云 schema、真实并发、跨租户和 p95 均保持 `UNVERIFIED / NO_GO`。
