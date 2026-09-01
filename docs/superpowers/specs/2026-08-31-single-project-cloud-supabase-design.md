# SignFlow 单项目云端 Supabase 设计规范

- 状态：`APPROVED`
- 日期：2026-09-01
- 决策人：Product Owner / Tech Lead
- Supabase Project Ref：`cqgahycxekkmjgowwldo`
- GitHub：`https://github.com/jungleczj/signflow.git`
- 关联：ADR-0005、CR-004、Phase 1 WBS 1.1–1.2

## 1. 决策

SignFlow 只使用一个普通 Supabase 云端项目。这个项目同时用于开发验证、演示和真实生产数据；不再区分测试租户、演示租户和生产租户，也不建设 E2E 运行登记、测试资源清理注册表、外部副作用开关或第二套环境。

它按正常应用数据库使用：真实用户、通知、采集、Paddle 和付费 AI 都可以接入。测试数据由具体测试用例自行创建和按主键删除，不进入产品数据模型。

## 2. 最小技术基线

- 后台使用 Supabase Auth、PostgreSQL/PostGIS、private Storage、Realtime、Cron 与 Queues。
- `supabase/schemas/` 是目标 schema 事实源，`supabase/migrations/` 是只追加的部署历史。
- 不使用本地 Supabase Docker、dev/staging 项目、Branching 或数据库 reset。
- 数据库变更先审查 migration，再对固定 Project Ref dry-run，最后前向部署。
- 业务表保留正常 SaaS 必需的 `organization_id`、显式 GRANT、RLS、外键、索引和跨租户测试。
- 浏览器只接收 Supabase URL 与 publishable/anon key；服务端 secret 不进入客户端或仓库。
- 失败通过新的前向 migration 修复，不改写已经部署的 migration。

## 3. 简化后的开发路径

1. 在 `supabase/schemas/` 修改目标表、函数、索引、GRANT 与 RLS。
2. 生成一个可审查的前向 migration；由于用户明确禁止 Docker，本项目允许首个 bootstrap migration 按固定文件顺序从 schema 事实源机械生成，不要求本地 shadow database。
3. `pnpm db:validate` 检查明显破坏性 SQL、托管 schema 修改和 Data API 暴露范围。
4. `supabase db push --dry-run --project-ref cqgahycxekkmjgowwldo` 检查待部署清单。
5. 保存部署前 schema evidence 后执行 `db push`，再运行 schema/RLS smoke。

## 4. 正常数据库约束

- 允许真实业务数据、真实用户和真实外部调用。
- 不创建 `is_system_test`、`system_test_code`、`private.test_runs` 或 `private.test_run_resources`。
- 不要求测试邮件只能使用保留域名，也不对通知、计费、采集或付费 AI 增加测试环境硬拦截。
- 自动化测试仍应使用唯一标识，清理自己创建的记录，不删除未知记录。
- `db reset`、`truncate`、无条件批量删除和修改 Supabase 托管内部 schema 仍不使用。

## 5. Phase 1 验收

- 本地/CI Docker 调用 `0`；reset 命令 `0`。
- 固定 Project Ref 校验通过，migration dry-run 与远程 history 无漂移。
- Auth、Organization、Membership、Role、GRANT、RLS 和 PostGIS 正常工作。
- A→B、B→A 跨租户 SELECT/INSERT/UPDATE/DELETE 成功数 `0`。
- 四个来源、Opportunity 评分与 Vuely 同构 Map/List/Detail UI 按 G1 指标验收。

## 6. 依据

- [Supabase Database Migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase Production Checklist](https://supabase.com/docs/guides/deployment/going-into-prod)
- [Supabase CLI](https://supabase.com/docs/reference/cli/getting-started)
