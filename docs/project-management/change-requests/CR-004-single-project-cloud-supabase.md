# CR-004：单项目云端 Supabase，生产即测试

- 状态：`APPROVED / DESIGN_IN_REVIEW`
- 请求/批准日期：2026-08-31
- 请求人/批准人：Product Owner / Tech Lead
- 基线：Phase 1 WBS 1.1–1.2
- Supabase Project Ref：`cqgahycxekkmjgowwldo`
- GitHub：`https://github.com/jungleczj/signflow.git`

## 请求变更

1. Demo MVP 不使用本地 Supabase Docker。
2. 不新增 dev/staging 项目，不使用 Supabase Branching。
3. 唯一云端项目同时承担当前开发、测试、演示和未来生产。
4. 禁止 `db reset`；所有 schema 变更必须 forward-only、可审查、可前滚。
5. 将 Task 1 与后续阶段的数据库验收从本地 reset 改为远程 dry-run、受控 push、云端租户隔离测试和 smoke/E2E。

## 原因与价值

- Demo MVP 优先降低环境搭建和运维复杂度。
- 直接使用最终 Supabase 项目可更早验证 Auth、RLS、Data API、Storage 和云端行为。
- 避免本地 Docker 镜像与主机环境继续阻塞 Phase 1。

## 影响范围

- 更新 AGENTS.md 的 Supabase 开发/测试约束。
- 更新 ADR-0001 验证门，由 ADR-0005 补充取代本地 reset 部分。
- 重写 README、package scripts、GitHub Actions、Task 1 报告和 Phase 1 实施计划。
- WBS 1.1 从 Docker 阻塞恢复为架构变更实施；完成率不得因变更自动提升。
- 后续所有数据库阶段使用同一生产项目，但测试数据只允许进入系统 E2E 租户。

## 量化验收变化

- Docker/Supabase local 依赖数量：`0`。
- 对生产执行 `db reset`、`truncate`、无条件批量删除次数：`0`。
- 未经 dry-run 和人工部署门进入生产的 migration：`0`。
- 远程 migration history 与仓库不一致数量：`0`。
- E2E 测试产生的非测试租户污染记录：`0`。
- 跨租户 CRUD 成功数：`0`。
- E2E 测试运行登记和精确清理覆盖率：`100%`。

## 风险与控制

- **风险：** migration 直接影响唯一环境。**控制：** dry-run、串行人工门、前滚 migration、部署前 schema/migration evidence。
- **风险：** 测试数据污染未来真实数据。**控制：** 固定 E2E 组织、保留域名、运行登记、精确主键清理、客户流程硬排除。
- **风险：** 自动测试触发外部成本或联系客户。**控制：** E2E 组织禁用通知、Paddle、采集、Places、模型和所有外部副作用。
- **风险：** 没有从零 reset 证据。**控制：** 声明式 schema 静态合同、远程 migration dry-run/history、首次 forward deploy 和云端行为测试；不得声称具备未验证的灾难恢复能力。

## 被拒绝方案

1. 继续本地 Docker：用户明确拒绝。
2. 独立 dev/staging：用户明确认为 Demo MVP 无需区分。
3. 同项目 Branching：用户当前拒绝额外复杂度。
4. 允许 reset 简化测试：拒绝，和未来真实数据目标冲突。

## 受影响文件

`AGENTS.md`、ADR-0001/0005、Phase 1 实施计划、研发主台账、README、package scripts、CI、数据库验证脚本、Task 1 证据与报告。
