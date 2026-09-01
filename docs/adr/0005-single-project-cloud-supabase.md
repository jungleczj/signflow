# ADR-0005：单项目云端 Supabase，生产即测试

- 状态：Accepted
- 日期：2026-08-31
- 决策人：Product Owner / Tech Lead
- 关联：ADR-0001、CR-004、WBS 1.1–1.2
- 批准记录：2026-09-01，Product Owner / Tech Lead 明确确认“单项目、生产即测试、禁止 reset”。

## 背景

ADR-0001 原验证门要求本地 `supabase db reset` 从零重建。Phase 1 实施时，本地 Docker 镜像拉取成为环境阻塞。Product Owner/Tech Lead 随后明确决定 Demo MVP 只使用一个云端 Supabase 项目 `cqgahycxekkmjgowwldo`，不使用本地 Docker、不新增 dev/staging、不启用 Branching，并确认“单项目、生产即测试、禁止 reset”。

## 决策

- 唯一数据库环境为 Supabase 云端项目 `cqgahycxekkmjgowwldo`。
- 该项目当前承载开发、测试和演示，未来可以承载真实客户数据。
- schema 事实源仍为 `supabase/schemas/`，部署历史仍为 `supabase/migrations/`。
- 删除本地 `supabase start`/`db reset` 验收门，替换为远程 dry-run、forward-only push、云端 RLS/smoke/E2E。
- 生产测试只使用隔离的系统 E2E 租户和精确资源登记；禁止外部副作用与模糊清理。
- 所有 production migration 通过受保护的 GitHub `main` 工作流串行部署；凭据只在 secret store。

## 安全约束

- 永久禁止对该项目执行 `db reset`、`truncate`、无条件批量删除和破坏性回滚。
- 禁止直接在 Dashboard 修改正式 schema；远程漂移必须先停止并形成 migration 证据。
- E2E 租户不得进入客户 UI、计费、通知、采集、Paddle 或付费 AI 流程。
- migration 失败通过新 migration 前滚，不修改已部署文件或伪造 migration history。
- 真实客户接入前重新评估环境隔离，但不以未来评估替代当前安全控制。

## 替代方案

1. 本地 Docker + 云端生产：用户明确拒绝。
2. 独立 dev/staging 项目：用户认为 Demo MVP 阶段复杂度过高。
3. Supabase Branching：同项目下隔离更强，但用户当前选择直接单项目。
4. 无约束直接写生产：拒绝；无法满足租户隔离、可追溯和未来数据安全。

## 结果与权衡

收益是环境最少、费用和运维简单、与 Demo MVP 节奏一致。代价是测试和部署共享同一故障域，任何 migration 错误都直接影响演示/未来生产。项目接受该风险，但必须用禁止 reset、前滚 migration、人工部署门、E2E 租户、精确清理和部署证据约束。

## 成本影响

不新增 Supabase 项目或 Branch Compute；测试消耗计入唯一项目的数据库、Auth、Storage 和 egress 配额。

## Superseding 条件

出现以下任一条件时必须重新评估并可能由新 ADR 替代：首个真实付费客户上线、多人并行数据库开发、迁移停机超过既定 SLO、测试数据污染事故、需要破坏性 schema 变更或合规要求环境隔离。

## 验证门

见 [单项目云端 Supabase 设计规范](../superpowers/specs/2026-08-31-single-project-cloud-supabase-design.md) 第 9 节。
