# CR-004：单项目云端 Supabase 简化

- 状态：`APPROVED`
- 批准日期：2026-09-01
- 请求人/批准人：Product Owner / Tech Lead
- Supabase Project Ref：`cqgahycxekkmjgowwldo`

## 变更

1. 只使用一个普通 Supabase 云端项目，不使用本地 Docker、dev/staging 或 Branching。
2. 项目可同时承载测试、演示、真实用户和真实生产数据。
3. 取消系统测试租户、测试运行登记、测试资源注册表、测试专用副作用开关和环境隔离逻辑。
4. 通知、计费、采集、Paddle、Places 和付费 AI 可以按正常产品流程接入。
5. 保留正常数据库需要的 Auth、Organization、Membership、RLS、GRANT、migration 和跨租户测试。
6. 禁止 reset；变更使用可审查的前向 migration。
7. 首个 bootstrap migration 可从声明式 schema 机械生成，不运行需要 Docker shadow database 的 `db diff`。

## 量化验收

- Docker/local Supabase/额外环境数量：`0`。
- reset 次数：`0`。
- 系统测试专用业务表和字段数量：`0`。
- 远程 migration history 漂移：`0`。
- 跨租户 CRUD 成功数：`0`。
- Phase 1 其余指标以 G1 验收表为准。

## 影响文件

ADR-0005、单项目 Supabase 规范、Phase 1 计划、AGENTS.md、研发主台账、数据库 schema、测试和 CI。
