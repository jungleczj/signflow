# Execution Plans Index

当前研发状态只以 [`product-delivery-master-plan.md`](../project-management/product-delivery-master-plan.md) 为准。本目录提供计划导航，不把旧计划自动判定为已完成。

## 当前执行入口

- [Survey 照片沉浸式编辑与增强还原](../superpowers/plans/2026-10-05-survey-photo-immersive-editor.md) — 本地实现与定向验证已进入 IN_REVIEW；迁移待负责人手动执行，生产持久化与真实照片视觉验收未完成。

- [Site survey status 清单实施计划](../superpowers/plans/2026-10-03-survey-status-checklist-implementation.md) — 2026-10-04 本地实现、正式 GET/PATCH 路由与迁移文件已生成；本地定向测试及构建通过，状态 IN_REVIEW。负责人报告迁移执行无报错；目录核验、真实持久化与 UI 验收仍未验证，按[手工核验说明](../../.scratch/survey-status-checklist/cloud-runbook.md)返回证据。

- [`研发主台账`](../project-management/product-delivery-master-plan.md) — 当前状态、完成率、证据和下一步的唯一事实源。
- [`Phase 1 Opportunity Discovery 实施计划`](../superpowers/plans/2026-08-31-phase-1-opportunity-discovery-implementation.md) — 当前阶段纵向切片。
- [`Phase 2 core-slice overlap handoff`](./active/phase-2-core-overlap-handoff.md) — 核心切片当前证据、未闭合 G2 人工门与下一阶段重叠启动约束。
- [`PLANS.md`](../PLANS.md) — 计划、并行、变更控制和台账规则。

## 基线计划

- [`MVP Phase 0–8 交付计划`](../superpowers/plans/2026-08-30-signflow-mvp-phase-delivery-plan.md)
- [`MVP 文件级实施计划`](../superpowers/plans/2026-08-28-signflow-mvp.md)

## 规划提案（未进入真实接入）

- [机会发现与回复驱动外联分期计划](../superpowers/plans/2026-12-02-opportunity-outreach-phased-plan.md) — 独立 UI 原型收尾后的阶段范围与验收提案；邮箱、自动排程、AI 和真实发送尚未实施，自动冷外联仍须明确范围决定。该提案不改变主台账或已有阶段状态。

## 生命周期

- `active/`：只有主台账明确标为正在执行的计划才可登记。
- `completed/`：只有全部验收与证据已完成的计划才可登记；归档不改变原文。
- [`tech-debt-tracker.md`](./tech-debt-tracker.md)：跨任务、可验证、已有 owner 的技术债索引。

执行计划必须带目标、spec、全局约束、文件范围、验收命令、进度与决策日志。阶段或范围变化仍须先走 Change Request/ADR。

- [商机发现＋联系人第一阶段实现合同](./active/2026-12-03-discovery-contacts-rollout.md) — 2026-12-03 用户授权启动并批准本会话例外；Follow-ups 留第二阶段，免费公开联系人缺失真实呈现。状态 IN_REVIEW，实际 Discover/Contacts 可审阅，仅免费公开来源，Apollo 已延后，阶段验收未完成。
