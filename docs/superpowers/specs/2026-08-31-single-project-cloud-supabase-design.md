# SignFlow 单项目云端 Supabase 设计规范

- 状态：`APPROVED`
- 日期：2026-08-31
- 决策人：Product Owner / Tech Lead
- Supabase Project Ref：`cqgahycxekkmjgowwldo`
- GitHub：`https://github.com/jungleczj/signflow.git`
- 关联：ADR-0001、ADR-0005、CR-004、Phase 1 WBS 1.1–1.2
- 批准记录：2026-09-01，Product Owner / Tech Lead 明确确认“单项目、生产即测试、禁止 reset”。

## 1. 决策摘要

SignFlow Demo MVP 只使用一个 Supabase 云端项目。该项目现在同时承载开发、测试和演示，未来可继续承载真实客户数据。不创建独立 dev/staging 项目，不使用 Supabase Branching，不启动本地 Supabase Docker 栈。

单项目不等于允许破坏性操作。生产数据库永远禁止 `supabase db reset`、`truncate`、无条件批量删除、手工改 migration history、覆盖原始证据或依赖回滚恢复。所有数据库变更必须是可审查、可前滚的 Git migration。

## 2. 目标与非目标

### 2.1 目标

- 删除 Phase 1 对 Docker、`supabase start` 和本地 `db:reset` 的依赖。
- 使用固定项目 `cqgahycxekkmjgowwldo` 完成 schema、RLS、连接器和端到端验收。
- 在不引入第二环境的前提下保留租户隔离、迁移可追溯、测试可清理和未来真实数据安全。
- 让 GitHub Actions 可以对 migration 做静态门、远程 dry-run、受控部署和部署后 smoke/E2E。

### 2.2 非目标

- 不在 MVP 阶段引入 Supabase Branching、staging 项目或本地数据库容器。
- 不用 Dashboard SQL Editor/Table Editor 作为正式 schema 变更路径。
- 不为测试复制或下载未来真实客户数据。
- 不把 service role、数据库密码或个人访问令牌提交到仓库。

## 3. 环境与信任边界

```text
Git feature branch
  └─ 静态检查、单元测试、migration 安全扫描（无云端写入）

main / 手工批准的部署工作流
  ├─ supabase db push --dry-run --project-ref cqgahycxekkmjgowwldo
  ├─ schema dump + migration history 证据
  ├─ supabase db push --project-ref cqgahycxekkmjgowwldo
  ├─ 云端 smoke / RLS / E2E（仅 E2E 租户）
  └─ 精确清理本次测试记录

Supabase cqgahycxekkmjgowwldo
  ├─ 真实/演示业务租户
  ├─ 保留的 E2E_ORG_A / E2E_ORG_B 测试租户
  └─ private.test_runs 测试运行登记
```

只有受保护的 `main` 部署工作流可以执行 migration。普通 pull request 不连接数据库、不读取生产 secret，也不写入云端项目。

## 4. Schema 与 migration 合同

### 4.1 事实源

- `supabase/schemas/` 继续作为声明式数据库事实源。
- `supabase/migrations/` 是部署历史，任何远程 schema 改动必须可追溯到其中一个已审查文件。
- 已部署 migration 不得修改或重排；修复通过新 migration 前滚。
- 远程 migration history 只由 Supabase CLI 维护。`migration repair` 需要独立事故记录和 Tech Lead 明确批准。

### 4.2 允许的变更

- 新 schema/table/column/index/policy/function。
- nullable column → backfill → constraint 的分阶段 expand/contract。
- `create index concurrently` 等降低锁风险的操作；无法放入事务的 migration 必须单独标注。
- 显式 `GRANT`、RLS、`security_invoker` view 和受控 private function。

### 4.3 默认禁止的变更

自动门必须拦截：

- `drop database`、`drop schema`、`drop table`、`truncate`。
- 没有限定条件的 `delete` 或 `update`。
- 直接 rename/drop 正在使用的 column。
- 未完成 backfill 就新增 `not null`。
- `disable row level security`、向 `PUBLIC` 授予高权限、暴露 private schema。
- 修改 Supabase 管理的 `auth`、`storage`、`realtime` 内部 schema。

确有必要时必须提交新的 ADR/Change Request，提供数据影响、备份证据和前滚步骤；Demo MVP 默认不批准。

### 4.4 远程部署顺序

1. 校验 GitHub variable `SUPABASE_PROJECT_REF` 必须精确等于 `cqgahycxekkmjgowwldo`；远程命令显式传入 `--project-ref`，不依赖本机残留的 linked project 状态。密码和访问令牌来自 GitHub Environment secret 或本机批准的 secret store。
2. 运行 migration SQL 安全扫描和 schema 合同测试。
3. 运行 `supabase db push --dry-run --project-ref "$SUPABASE_PROJECT_REF"`，保存待执行 migration 清单。
4. 运行 `supabase db dump --project-ref "$SUPABASE_PROJECT_REF" --schema app,private` 保存部署前 schema 证据；后续新增 private schema 时显式扩展允许列表。dump 不包含客户数据，不提交 secret。
5. 记录指定 Project Ref 的 migration history，并校验不存在远程漂移。
6. 经 `production` GitHub Environment 人工批准后执行 `supabase db push --project-ref "$SUPABASE_PROJECT_REF"`。
7. 运行部署后 schema、RLS、smoke 和 E2E。
8. 失败时禁止 reset/回滚生产；提交最小前滚修复 migration。

## 5. 生产即测试的数据合同

### 5.1 测试租户

- 固定创建两个系统测试组织：`E2E_ORG_A` 与 `E2E_ORG_B`。
- 测试组织有不可变 `is_system_test = true` 标记，客户 UI、计费、通知、采集调度和销售自动化必须排除它们。
- 测试身份只使用保留域名 `example.invalid`，不得使用真实邮箱、电话或客户 PII。
- 跨租户测试必须同时覆盖 A→B 和 B→A 的 SELECT/INSERT/UPDATE/DELETE 拒绝。

### 5.2 运行登记与精确清理

- 每次云端测试生成 UUID `test_run_id`，先写入 `private.test_runs`。
- 测试创建的业务记录必须归属 E2E 组织并携带可追踪的运行 ID 或登记在 `private.test_run_resources`。
- 清理只能使用本次已登记的主键集合；禁止前缀模糊删除、时间范围删除或全表清理。
- 清理后断言本次登记资源残留为 0；清理失败产生 P0 告警并停止后续部署。
- 测试 fixture 不触发外部邮件、短信、电话、Paddle、Google Places 写入或模型付费调用；外部副作用使用 provider sandbox/禁用 adapter。

### 5.3 未来真实客户数据

接入首个真实付费客户前必须重新执行环境风险复审。是否引入 Branching/staging 是届时的新决策，不反向阻塞当前 Demo MVP；但本规范中的禁止 reset、前滚 migration、精确清理和租户隔离继续有效。

## 6. CI/CD 合同

### 6.1 Pull Request 门

- frozen install、lint、format、typecheck、unit、build、浏览器 smoke。
- migration 禁止语句扫描、命名/时间戳/不可变性检查。
- schema 与 migration 一致性静态检查。
- 不注入生产数据库密码、service role 或 Supabase access token。
- PR 不执行 `db push`，不运行云端写测试。

### 6.2 Main 部署门

- GitHub Environment：`production`，要求人工批准。
- Secrets：`SUPABASE_ACCESS_TOKEN`、`SUPABASE_DB_PASSWORD`；GitHub variable：`SUPABASE_PROJECT_REF`，固定校验为 `cqgahycxekkmjgowwldo`。
- dry-run 与正式 push 的 migration 清单必须一致；发现远程 migration drift 时停止。
- 同一时刻只允许一个数据库部署 concurrency group。
- 部署后运行 E2E 测试租户，并上传脱敏证据。
- CI 日志屏蔽连接串、JWT、service role、密码和客户数据。

## 7. 应用运行时合同

- 浏览器只接收项目 URL 与 publishable/anon key；授权依赖 RLS，不把 service role 发送到客户端。
- 管理测试 fixture、webhook 和后台任务使用服务端 secret store。
- 所有暴露租户表包含 `organization_id`，RLS 同时检查 active membership。
- 写操作继续携带 organization、actor 和 idempotency key。
- E2E 组织的任务、通知、计费和付费 AI 必须在应用服务边界硬拦截。

## 8. 错误处理与恢复

- 远程连接、dry-run 或 dump 失败：不部署。
- migration 部分失败：保存 trace/migration 版本，停止后续步骤，使用新 migration 前滚。
- RLS/E2E 失败：部署标红，禁止继续 Phase 1 后续任务；不得通过放宽策略制造通过。
- 测试数据清理失败：保留资源登记，停止自动重试并进入人工队列；禁止无界删除重试。
- 云端不可用：等待服务恢复，不切回本地 Docker 作为通过证据。

## 9. Task 1 新验收门

WBS 1.1 从“本地 Supabase reset”改为以下全部通过：

1. Docker、本地 `supabase start` 和 `db:reset` 不再是仓库或 CI 必需项。
2. 七个根命令改为：`lint`、`format:check`、`typecheck`、`test`、`build`、`db:validate`、`test:e2e`，均退出 0。
3. `db:validate` 只执行无需 secret 的 migration 安全扫描和仓库合同，任何环境都不得跳过。
4. 独立的 `db:plan:remote` 必须具备批准的云端凭据，否则失败而不是跳过；其 `supabase db push --dry-run --project-ref cqgahycxekkmjgowwldo` 退出 0。
5. 初始 migration 受控部署到 `cqgahycxekkmjgowwldo`，migration history 与仓库一致。
6. 云端 schema/RLS smoke 通过；生产业务表中非 E2E 测试污染记录为 0。
7. README、CI、AGENTS、ADR、主台账和 Phase 1 计划全部改为单项目云端口径。

## 10. 安全与成本影响

- 节省本地 Docker 维护和第二 Supabase 环境成本。
- 风险集中在一个数据库，部署失误影响面更大；通过禁止 reset、受控 main 部署、前滚 migration、E2E 租户和精确清理降低风险。
- Demo 期间测试数据消耗同一项目的数据库、Auth、Storage 和 egress 配额，必须在测试报告中记录资源增量。

## 11. 被拒绝方案

- 本地 Docker + 云端生产：用户明确拒绝本地 Supabase。
- 独立 dev/staging 项目：用户认为 Demo MVP 阶段没有必要。
- 同项目 Supabase Branching：隔离更安全，但用户选择当前阶段不增加该复杂度。
- 生产库 reset 后重建：不可接受，会破坏未来真实数据和 migration 证据。

## 12. 依据

- [Supabase Database Migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase Production Checklist](https://supabase.com/docs/guides/deployment/going-into-prod)
- [Supabase CLI](https://supabase.com/docs/reference/cli/getting-started)
