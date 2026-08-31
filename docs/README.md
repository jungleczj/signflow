# Vuely 对标研究与 SignFlow MVP 文档索引

## 建议阅读顺序

1. [最终 MVP PRD](./vuely-benchmark-mvp-prd.md) — 问题、美国 SMB 定位、差异化、范围、数据模型、架构、阶段和指标。
2. [产品与线索情报技术设计](./superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md) — Project 双入口、线索管道、模块边界、AI、安全和验收合同。
3. [美国线索数据源目录](./research/us-sign-lead-source-catalog.md) — Austin/Texas P0 来源、连接器、许可、质量门和扩城方案。
4. [完整技术规范书](./technical/complete-technical-specification.md) — Supabase 架构、模块/API、队列、图像、AI、计费、安全、SLO、测试与发布。
5. [Supabase 数据库表设计](./technical/supabase-database-schema-spec.md) 与 [项目脚手架](./technical/supabase-repository-scaffold-spec.md) — schema/RLS/Storage 和 monorepo/CI 基线。
6. [模型 API 性价比与路由](./research/model-api-cost-routing.md) — 中外生图/文本官方价格、后台自动路由、成本、评测和降级。
7. [SaaS 定价与单位经济](./business/saas-pricing-and-unit-economics.md) — Vuely 对比、席位/location/额度定义、套餐和满额毛利。
8. [当前 SaaS 研发总计划与台账](./project-management/product-delivery-master-plan.md) — 24 周 WBS、状态、里程碑、RAID 和周报的唯一事实源。
9. [MVP 阶段目标与量化验收计划](./superpowers/plans/2026-08-30-signflow-mvp-phase-delivery-plan.md) — Phase 0–8 的目标、任务、统一指标、量化阶段门和证据要求。
10. [19/19 视频证据矩阵](./research/vuely-video-evidence-matrix.md) — 每条视频的观察、可复制细节和未知边界。
11. [模块/路径/菜单清单](./research/vuely-module-route-inventory.md) — 全局 IA、页面、子流程和只读研究边界。
12. [Pricing Settings 精确参考](./research/vuely-pricing-settings-reference.md) — 登录态全部默认值、sign-type 规则和 calculation trace。
13. [报价与 Proposal 字段规格](./templates/quote-and-proposal-spec.md) — Quote Editor 字段、布局、API、guardrails、Seller/Client 双方签署记录。
14. [Proposal PDF 页级模板](./templates/proposal-pdf-page-spec.md) — 10 页结构、Letter 栅格、tokens、条件分页、schema、render/QA。
15. [Mockup Pipeline](./templates/mockup-pipeline-spec.md) — 透视、尺度、cleanup、scene graph、day/night、drawings、Refine lock、QA。
16. [未公开环节的行业补全](./research/gap-resolution-industry-design.md) — 标准/论文依据、替代设计、失败回退和 Phase 0 实验。
17. [分阶段代码实施计划](./superpowers/plans/2026-08-28-signflow-mvp.md) — 文件结构、接口、测试、任务步骤、rollout gates。
18. [完成度审计](./completion-audit.md) — 用户每项要求与当前证据的映射。
19. [Paddle 计费 ADR](./adr/0003-adopt-paddle-billing.md)、[可移植 Workflow Core ADR](./adr/0004-portable-workflow-core-and-vertical-packs.md) 与 [CR-002](./project-management/change-requests/CR-002-paddle-bilateral-signature-portable-core.md) — Paddle、Seller/Client 双签、Shop Location 语义与匹克球场 fixture 硬约束。

仓库根目录 [AGENTS.md](../AGENTS.md) 约束所有研发代理；[CONTEXT.md](../CONTEXT.md) 定义领域语言。研发进度只管理本 SaaS 的建设，不与产品中的招牌 Project 状态混用。

## 证据标签

- `OBSERVED / 已观察`：登录态 UI、视频字幕或关键帧直接证明。
- `INFERRED / 实现推断`：由多条产品行为反推，不声称是 Vuely 源码。
- `OUR DESIGN / 我们的设计`：用成熟原理补齐的可执行方案。

## 关键结论

Vuely 的核心不是“AI 出一张招牌图”，而是把 Project、Survey、可量尺 Concept、Pricing 和 Proposal 连成销售生产线。我们的差异化应把工作流向前延伸到美国本地商业信号/线索发现，向后延伸到 Seller/Client 双方签署、Production Handoff 与 Actual Cost/Win-Loss 学习。
