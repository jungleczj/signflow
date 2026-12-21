# SignFlow MVP Phase Delivery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 24 周内交付供 3–5 家美国中小型招牌公司试点的 SignFlow MVP，并用可重复测量的质量、业务、成本和合规证据完成每个阶段门。

**Architecture:** 以 Supabase Auth/PostgreSQL/PostGIS/Storage/Queues 为应用后台事实源，以 Paddle 为 SaaS 商业订阅与交易事实源，以 Next.js Web/PWA 为交互层，以独立 Python worker 处理图像与 PDF 长任务。场景无关的 Workflow Core 通过公开契约被 `vertical-signage` 注册，并以匹克球场 fixture 做可移植性契约测试。研发交付按 Phase 0–8 管理；产品内的 Sign Project 仍按独立业务状态机运行，二者不共享状态、表或完成率。

**Tech Stack:** Next.js App Router、TypeScript、React、Tailwind、shadcn/ui、Supabase、PostgreSQL 17/PostGIS、Python 3.13、OpenCV/libvips、HTML/CSS/Chromium PDF、OpenTelemetry、Paddle Billing、后台 Model Registry。

**Spec:** `docs/project-management/product-delivery-master-plan.md`（进度事实源）；`docs/vuely-benchmark-mvp-prd.md`（产品范围）；`docs/superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md`（领域与线索设计）；`docs/technical/complete-technical-specification.md`（技术基线）。

**Change control:** 原文未给精确数值的容量倍数、RPO/RTO、试点相对提速、North Star 最低样本和 G8 计分规则均标记为 `OUR DESIGN`，已登记在 `docs/project-management/change-requests/CR-001-quantified-stage-gates.md`；Product Owner 与 Tech Lead 批准后才成为研发主台账的正式阶段门。机会优先的阶段顺序由 Product Owner 在 `docs/project-management/change-requests/CR-003-opportunity-first-delivery-sequence.md` 批准，Baseline 更新为 1.2。

## Global Constraints

- 产品必须支持 `MANUAL`、`OPPORTUNITY_CONVERSION`、`CRM_IMPORT` 三种项目来源；所有入口调用统一 `createProject(command)`。
- `origin_opportunity_id` 可空，Opportunity 不是强制前置条件；转换必须幂等。
- 所有租户业务表必须包含 `organization_id`，跨租户 CRUD 拒绝测试为 P0。
- 金额使用整数 cents；尺寸、几何、税费、评分求和、权限和状态机使用确定性代码。
- 未经人工确认的公开信号不得自动建项目、自动群发、自动短信或自动拨号。
- 无参考尺寸和参考线的 Mockup 必须为 `VISUAL_ONLY`；发送后的 Quote、Proposal、Signature Ceremony、Executed Agreement 和 Handoff 使用不可变版本。
- SaaS 支付只使用 Paddle；webhook 必须使用原始 body 验证 `Paddle-Signature`，按 provider event ID 幂等，并对乱序事件做主动对账。
- `Shop Location` 只指订阅招牌公司自身的营业分店/网点；客户门店、Project Site 与 Sign Location 必须使用不同实体和字段。
- Proposal 采用顺序双方签署：先由 `SELLER` 授权人签署后发送，再由 `CLIENT` 签署后进入 `EXECUTED`；任何冻结内容变化都必须重建版本并重签。
- Workflow Core 不得 import `vertical-signage`。招牌的类型、检查表、场景参数、渲染、计价与 Proposal 片段必须位于垂直包；每个阶段都要同时通过招牌与匹克球场 fixture 的通用契约。
- 模型由后台按固定评测、区域、健康和成本路由；用户不得选择模型或供应商。
- 所有 AI attempt 保存输入 hash、模型、prompt/schema 版本、usage、费用、延迟、状态和人工覆盖结果。
- 每个研发任务遵循 failing test → minimal implementation → passing test → refactor；无当前验证证据不得设为 `DONE`。
- MVP 只支持 Austin/Texas 首发和 front-lit channel letters + optional raceway；扩城和其他招牌类型需要 Change Request。
- 每个阶段涉及的 UI 必须建立 `UI Evidence Map`：逐页面关联 Vuely 对应视频、关键帧、路由或登录态观察，并区分 `OBSERVED/INFERRED/OUR DESIGN`；证据不清时先回看视频，不凭记忆或通用模板补全。
- UI 以 Vuely 的布局层级、密度、交互顺序、状态反馈和动效节奏为第一对标；SignFlow 只在 Opportunity、双入口、双方签署、可解释性和可移植性等明确差异点扩展。不得复制 Vuely 品牌资产、专有插画或源代码。
- 涉及 UI 的 WBS 只有在 UI Evidence Map、目标视口 visual regression、console error 0、键盘/Reduced Motion/WCAG 关键路径和 Product Owner 视觉验收全部有证据时才可 `DONE`。

---

## 1. 统一进度与验收规则

### 1.1 阶段口径

本计划以研发主台账的 Phase 0–8 为唯一排期口径。PRD 中的 Phase 1 同时包含 Foundation 与 Project 双入口，在本计划中拆为 Phase 1 和 Phase 2；PRD 的 Handoff/Learning 与 Pilot 分别映射为 Phase 7 和 Phase 8。

| Phase                                  |    周期 | 权重 | 里程碑  | Accountable   | 当前状态    |
| -------------------------------------- | ------: | ---: | ------- | ------------- | ----------- |
| 0 证据/范围/可行性                     |   W1–W2 |   8% | M0 / G0 | Product Owner | IN_PROGRESS |
| 1 机会发现 Alpha 与必要基础            |   W3–W6 |  20% | M1 / G1 | Product Owner | NOT_STARTED |
| 2 项目双入口与工作台                   |   W7–W8 |  10% | M2 / G2 | Product Owner | NOT_STARTED |
| 3 线索质量、商业与平台加固             |  W9–W10 |   7% | M3 / G3 | Tech Lead     | NOT_STARTED |
| 4 Site Survey                          | W11–W13 |  10% | M4 / G4 | Product Owner | NOT_STARTED |
| 5 Artwork/Cleanup/Mockup               | W14–W17 |  18% | M5 / G5 | Tech Lead     | NOT_STARTED |
| 6 Pricing/Proposal/Bilateral Signature | W18–W20 |  15% | M6 / G6 | Product Owner | NOT_STARTED |
| 7 Handoff/Hardening/RC                 | W21–W22 |   7% | M7 / G7 | Tech Lead     | NOT_STARTED |
| 8 Pilot/Go-No-Go                       | W23–W24 |   5% | M8 / G8 | Product Owner | NOT_STARTED |

### 1.2 `DONE` 与阶段门

单个 WBS 只有同时满足以下条件才可为 `DONE/100%`：

1. 交付物已存在且由指定 Owner 维护。
2. 对应 unit、integration、contract、E2E、security 或 visual test 在当前变更上通过。
3. 验收指标包含分子、分母、样本量、采样时间和版本，不能只写“通过”。
4. EvidenceLinks、TestCommand、ActualStart、ActualFinish、ActualCost 和 NextAction 已回写台账。
5. Accountable 明确接受；阶段门采用 `GO / CONDITIONAL / NO-GO` 并留下签署记录。

阶段 `GO` 要求：本阶段所有 P0 条件通过、无开放 P0/P1 缺陷、关键 WBS 全部 `DONE`、依赖阶段门已通过。`CONDITIONAL` 必须有风险接受人、解除条件和不超过 10 个工作日的截止日期；否则按 `NO-GO` 处理。

### 1.3 全局量化指标定义

| 指标                           | 计算方式                                               |                                         MVP 门槛 |
| ------------------------------ | ------------------------------------------------------ | -----------------------------------------------: |
| Duplicate rate                 | 被判为重复的逻辑信号 / 全部标准化信号                  |                                            `<2%` |
| Entity auto-merge precision    | 自动合并且人工确认正确 / 人工抽检自动合并              |                       `>=98%`，标注集 `>=300` 对 |
| Hot/Review precision           | 抽检后确认为可行动机会 / 抽检 Hot+Review               |                            `>=70%`，样本 `>=200` |
| Top-10 recall                  | 已知正例中进入 Top 10 的数量 / 已知正例数              |                                          `>=80%` |
| Geometry error                 | `abs(rendered size - reference size) / reference size` |   `FIELD_CALIBRATED <=2%`；`>5%` 禁止 firm quote |
| Core workflow success          | 无人工技术干预完成关键路径的尝试 / 全部有效尝试        |                                     试点 `>=95%` |
| Cost per accepted image        | 所有生成尝试成本 / 通过系统 QA 且保存的图片数          | `<= $0.22` 路由目标；套餐压力模型按 `$0.24` 预留 |
| Full-quota contribution margin | `(plan revenue - full-quota COGS) / revenue`           |                                   每套餐 `>=60%` |
| Proposal cycle time            | Survey 达到门槛至 Proposal 成功发布                    |                                中位数 `<15 分钟` |
| Tenant isolation               | 跨组织拒绝场景通过数 / P0 场景总数                     |                             `100%`，已知越权 `0` |
| AI cost capture                | 有完整 cost/status ledger 的 attempt / 全部 attempt    |                                           `100%` |

---

## Phase 0：证据、范围与可行性基线（W1–W2）

**目标：** 冻结可开发、可销售且不依赖 Vuely 私有实现的 Opportunity-first MVP 基线；先排除不可用数据源、不可追溯信号和不可持续单位经济。图像、弱网、报价和 Proposal 技术验证移至其所属阶段，不再阻塞机会发现。

**阶段任务：**

- [x] WBS 0.1：完成 Vuely 19/19 视频、模块、字幕与关键帧证据矩阵。
- [x] WBS 0.2：完成路由、模板、字段、价格默认值和页面布局规格。
- [x] WBS 0.3：由 Product Owner、Product 和 Tech 三角色签署 MVP/out-of-scope 与差异化定位。
- [x] WBS 0.4：验证至少 4 个 P0 数据源的访问、schema、分页、cursor、许可和条款。
- [x] WBS 0.5：建立线索文本任务与实体匹配的候选评测集、供应商价格快照和 accepted-result 成本模型；人工标注和生产模型比较在 G3 前完成。
- [x] WBS 0.6：冻结技术风险路由：图像→G4/G5、弱网→G4、历史报价/Proposal/双方签署→G6，并验证合成同门店资产的一致性合同。
- [x] WBS 0.7：启用研发 RAID、ADR、Change Request 和台账维护流程。
- [x] WBS 0.8：冻结 Supabase、模型路由、套餐额度与单位经济基线。
- [x] WBS 0.9：完成落地页/UI Design System 的 Product Owner 视觉签核。
- [x] WBS 0.10：冻结 Workflow Core/Vertical Pack 边界、Paddle 计费边界、双方签署状态机和匹克球场可移植 fixture 契约。

### G0 量化验收（两个复合门）

| 复合门                       | P0 子检查（全部通过，禁止平均）                                                                                                                                                                                                                                                                                       | 证据                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `OPPORTUNITY_BASELINE_READY` | Vuely 视频 `19/19`；Opportunity 路由/字段/UI 证据标签完整率 `100%`；`>=4` 个批准来源且每源 `>=20` 条真实样本；endpoint/schema hash/license/observed time 完整率 `100%`；两个线索文本候选集各 `>=100` 条、实体审阅候选 `300` 对且人工标签冒充数 `0`；Austin + 人工审核 + 禁止自动外联范围由 Product Owner 接受         | Evidence Matrix、Source Health、candidate manifest/hash、signed scope、UI Evidence Map |
| `DELIVERY_BASELINE_READY`    | Supabase/Paddle/双方签署/Workflow Core ADR 无未决 P0；Signage/Pickleball 参考契约通过率 `100%` 且 Core→vertical edge `0`；五视口 overflow `0`、console error `0`、键盘和 Reduced Motion 通过；Starter/Growth/Scale 压力毛利不低于 `76.3%/70.9%/64.8%` 且均 `>=60%`；图像/弱网/报价/Proposal 实验均已明确归属 G4/G5/G6 | ADR、contract tests、browser tests、cost sheet、CR-003、risk-routing record            |

**退出条件：** 两个复合门的全部 P0 子检查通过，Accountable 签署 `GO`，未解决项均有所属阶段、owner 和量化解除条件。真实现场图片、历史报价和弱网设备不再是 G0 条件，但必须在 G4/G5/G6 对应门前完成。

---

## Phase 1：Opportunity Discovery Alpha 与必要基础（W3–W6）

**目标：** 首先交付可使用、可追溯、需人工确认的机会发现纵向切片；仅建设该切片必需的工程基础，不交付平台空壳。

**阶段任务：**

- [ ] WBS 1.1：初始化 pnpm/Turborepo、Next.js、Supabase local、CI 和可重复开发环境。
- [ ] WBS 1.2：实现 Auth、Organization/Membership/Role、Postgres/PostGIS、显式 grant 与 RLS。
- [ ] WBS 1.3：实现 Source Registry 和四个已批准 Public Domain Austin/Texas 连接器；缺 license 的来源保持隔离。
- [ ] WBS 1.4：实现 immutable raw snapshot、source provenance/hash、cursor、normalize、地址字段和地理坐标。
- [ ] WBS 1.5：实现 manual-first 实体候选队列；G3 精度门通过前自动 merge 永久关闭。
- [ ] WBS 1.6：实现确定性 Opportunity score、版本、breakdown、signal timeline 和重算。
- [ ] WBS 1.7：实现 Vuely 对标的 Signal Inbox、Map/List、Opportunity Detail、原始证据和来源 attribution。
- [ ] WBS 1.8：实现人工 confirm/reject/merge、assignee、next action、suppression；未经确认不得建项目或外联。
- [ ] WBS 1.9：实现 audit/idempotency/outbox、最小队列、OpenTelemetry 和 source/job trace；不包含图像 worker 与付费模型路由。
- [ ] WBS 1.10：完成 Opportunity Discovery UI Evidence Map、五视口 visual regression、跨租户与关键路径 E2E。

### G1 量化验收

| 检查项     | 量化标准                                                                                                                                           | 证据                             |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 可重复搭建 | 全新环境一次执行 README 成功；lint、format、typecheck、unit、build、`supabase db reset` 六类检查 `100%` 通过                                       | CI run + setup log               |
| 租户隔离   | 暴露租户表 `100%` 含 `organization_id`、显式 grant 和 RLS；跨租户 SELECT/INSERT/UPDATE/DELETE 成功数 `0`                                           | DB/security tests                |
| 来源与证据 | 四个批准来源各成功采集 `>=20` 条；raw hash/source record/url/observed time/license 完整率 `100%`；同版本重采重复逻辑信号 `0`                       | Connector/integration report     |
| 人工优先   | 自动 merge 数 `0`；未确认信号自动建项目、自动导出、短信或拨号数均为 `0`；suppression 绕过成功数 `0`                                                | Policy/E2E tests                 |
| 可解释评分 | Opportunity score 的 rule version、分项、penalty、证据显示率 `100%`；同输入重算一致率 `100%`；LLM 最终求和数 `0`                                   | Domain/UI tests                  |
| 核心体验   | reviewer 在 Map/List/Detail 完成 confirm/reject/merge/assign/next-action 的 12 条关键 E2E 通过率 `100%`；系统错误均含 trace ID                     | E2E + observability report       |
| UI 对标    | Phase 1 页面 UI Evidence Map 覆盖 `100%`；五视口 overflow `0`、console error `0`；键盘、Reduced Motion、WCAG 关键路径和 Product Owner 视觉验收通过 | Evidence Map + visual/a11y tests |
| 性能       | 500 条本地 fixture 下 Map/List 首屏 API p95 `<800ms`，页面 p75 LCP `<2.5s`；P0/P1 缺陷 `0`                                                         | Load/Lighthouse report           |

**退出条件：** WBS 1.1–1.10 全部 `DONE`；用户能从真实批准来源发现、理解并人工处理 Opportunity；所有 G1 指标通过后停止并通知 Product Owner 验收。

---

## Phase 2：招牌项目双入口与核心工作台（W7–W8）

**目标：** 让用户可以直接创建招牌项目，也可以将人工确认的 Opportunity 转换为同能力项目，并保证两条路径不分叉。

**阶段任务：**

- [ ] WBS 2.1–2.2：实现 Client、Contact、ClientLocation、ProjectSite、Project、ProjectOpportunityLink 与统一 `createProject(command)`；命令含后台固定的 `verticalKey=SIGNAGE`，UI 不向 MVP 用户暴露场景选择。
- [ ] WBS 2.3–2.4：实现 Projects 列表、`New Project`、地址/地图/联系人表单。
- [ ] WBS 2.5–2.6：实现 Opportunity 转换幂等和手工项目事后关联/解除。
- [ ] WBS 2.7：由垂直包注册八个内部 milestone/event；用户可见 Workspace 按 [CR-008](../../project-management/change-requests/CR-008-four-plus-one-project-navigation.md) 映射为 `Details → Survey → Mockups → Proposal` 四个常驻阶段，并在 `agreement_executed` 后动态加入 `Handoff`。
- [ ] WBS 2.8：完成 manual、conversion、import、duplicate 和 unauthorized E2E。

### G2 量化验收

| 检查项     | 量化标准                                                                                                                 | 证据                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| 来源合同   | `MANUAL/OPPORTUNITY_CONVERSION/CRM_IMPORT` 三种 origin contract test `100%` 通过；`origin_opportunity_id` 对 Manual 可空 | Domain/API tests                      |
| 独立创建   | 没有 Opportunity 的账号从 Projects 到工作台完成率 `100%`；创建后 Survey/Mockup/Quote/Proposal 权限与转换项目一致         | E2E                                   |
| 转换幂等   | 同一 Opportunity 连点、重试和 webhook 重放后 Project 数恒为 `1`；返回相同 Project ID                                     | Concurrency/idempotency test          |
| 事后关联   | 关联/解除后 Project ID 变化 `0`；每次操作都有 actor、time、before/after 审计                                             | Integration test                      |
| 性能       | `POST /api/projects` p95 `<500ms`，不含第三方地图；错误响应均含 trace ID                                                 | Load/API report                       |
| 可用性     | desktop/mobile、键盘、校验、loading/empty/error/permission 状态关键路径 `100%` 通过；WCAG 2.2 AA 无阻断                  | E2E + accessibility audit             |
| 事件一致性 | 状态变化只覆盖 status 而无事件的情况 `0`；ProjectCreated 与事务不一致 `0`                                                | DB integration tests                  |
| 场景注册   | MVP 新建 Project 的 `verticalKey=SIGNAGE` 正确率 `100%`；UI 暴露垂直选择器数 `0`；替换测试 pack 时 Core 源码改动数 `0`   | Project + architecture contract tests |

**退出条件：** 两条入口功能等价、转换幂等、无来源不降级、五类 E2E 全绿、跨租户越权 `0`。

---

## Phase 3：Opportunity Quality、商业与平台加固（W9–W10）

**目标：** 在 Phase 1 可用 Alpha 与 Phase 2 统一 Project 服务之上，证明线索质量、生产可靠性、商业计费和跨场景架构，而不改变人工确认优先原则。

**阶段任务：**

- [ ] WBS 3.1：将 Phase 1 连接器扩展为 7 天连续采集、schema drift、rate limit、dead letter 和恢复运行。
- [ ] WBS 3.2：在批准凭据与条款后实现 Places field mask、attribution、缓存和删除策略；未批准则保持 disabled。
- [ ] WBS 3.3：冻结 `>=300` 对人工实体标注和 `>=200` 条 Hot/Review 评测集，记录 hash、rubric 和一致率。
- [ ] WBS 3.4：完成实体候选召回与精度验收；只有阈值通过后才允许高置信自动 merge。
- [ ] WBS 3.5：完成 Hot/Review precision、Top-10 recall、重复率和 per-source cost 验收。
- [ ] WBS 3.6：实现 private Storage、pgmq worker 恢复、重试/dead letter 和全链路 trace 加固。
- [ ] WBS 3.7：实现 Model Registry、结构化输出、评测 fallback 和 AI cost ledger；用户不能选择模型。
- [ ] WBS 3.8：实现 Paddle checkout/portal、验签 webhook、对账、entitlement 和 usage ledger。
- [ ] WBS 3.9：实现 Workflow Core/Vertical Pack registry、依赖 CI 和 Signage/Pickleball 契约回放。
- [ ] WBS 3.10：完成安全、成本、性能、数据质量和 Opportunity→统一 `createProject` 回归。

### G3 量化验收

| 检查项     | 量化标准                                                                                                          | 证据                                    |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 稳定采集   | P0 来源连续运行 `7天`；原始快照 provenance/hash/license 完整率 `100%`；cursor 可恢复                              | Source run dashboard                    |
| 幂等与重复 | 同 source record/version 重采不产生第二逻辑信号；全管道 duplicate rate `<2%`                                      | Contract/property tests                 |
| 实体匹配   | `>=300` 对人工标注集；`>=0.92` 自动合并 precision `>=98%`；`0.72–0.9199` 全部进入人工审核                         | Eval report                             |
| 机会质量   | Hot/Review 人工抽样 `>=200` 条，precision `>=70%`；已知正例 Top-10 recall `>=80%`                                 | Frozen eval report                      |
| 可解释性   | Opportunity `100%` 显示 score version、分项、penalty 和来源证据；LLM 直接写最终分数量为 `0`                       | Domain/UI tests                         |
| 合规       | Google Places 请求 `100%` 使用批准 field mask 并展示 attribution；缺 license/terms 的源不得启用                   | Connector audit                         |
| 人工门     | 未确认信号自动建 Project、群发、短信、拨号数量均为 `0`；suppressed contact 导出成功数为 `0`                       | Policy/E2E tests                        |
| 成本       | 每个来源报告 cost/ingested signal、cost/reviewed opportunity；实际值不超过 G0 批准预算                            | Cost dashboard                          |
| 领域边界   | Core 中 lead source/signal/sign type 专用类型数 `0`；Opportunity 转换调用统一 `createProject` 的比例 `100%`       | Dependency graph + conversion contracts |
| Billing    | Paddle 非法签名接受 `0`；同一 event 重放 `100` 次业务结果 `1`；乱序对账一致率 `100%`；失败/QA 拒绝误扣 credit `0` | Paddle sandbox E2E                      |
| 平台恢复   | worker 终止后恢复率 `100%`；最多 `3` 次失败进入 dead letter；重复业务结果和重复费用扣减均为 `0`                   | Failure injection report                |

**退出条件：** 数据源、质量、合规、成本四门全部通过；转换动作只对人工确认 Opportunity 开放；开放数据完整性 P0/P1 为 `0`。

---

## Phase 4：Site Survey 与现场证据（W11–W13）

**目标：** 让外部勘测员在手机和弱网环境下完整、可信地采集 Mockup 与 firm quote 所需证据，缺失时明确阻塞或降级。

**阶段任务：**

- [ ] WBS 4.1–4.2：实现版本化 Survey schema 与五类首批模板。
- [ ] WBS 4.3：实现短期、可撤销、最小权限的无账号 Survey 外链。
- [ ] WBS 4.4–4.5：实现 PWA、离线草稿、断点上传、原图/EXIF/hash 与派生图。
- [ ] WBS 4.6：实现 Square-up、参考线端点、单位和真实长度输入。
- [ ] WBS 4.7：实现完整性评分与 `VISUAL_ONLY/FIRM_READY` 门。
- [ ] WBS 4.8：完成 10 台/浏览器矩阵和真实现场试采。
- [ ] WBS 4.9：将首批招牌 Survey schema/checklist 放入 `vertical-signage`，使用匹克球场尺寸/checklist fixture 验证通用离线、证据、完整性与版本合同。

### G4 量化验收

| 检查项          | 量化标准                                                                                                              | 证据                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 完成效率        | 真实手机从打开链接到提交完整首批模板的中位时间 `<=10分钟`                                                             | Instrumented field trial             |
| 设备覆盖        | `>=10` 个设备/浏览器组合；P0 组合通过率 `100%`；200% browser zoom 无阻断                                              | Device matrix                        |
| 弱网可靠性      | 离线、刷新、断网续传、重复上传场景数据丢失 `0`；重复文件/response `0`                                                 | Failure-injection E2E                |
| 权限            | 外链只能访问指定 Survey；跨项目/过期/撤销访问成功数 `0`                                                               | Security tests                       |
| 证据完整性      | 原图保留率 `100%`；内容 hash 覆盖率 `100%`；派生图覆盖原图次数 `0`                                                    | Storage/DB audit                     |
| 尺寸门          | 缺“参考尺寸+参考线端点”的精确尺寸/firm quote 成功数 `0`；此类 Concept `VISUAL_ONLY` 标记率 `100%`                     | Domain/E2E tests                     |
| 可恢复错误      | 上传失败、权限失效、必填缺失均显示可操作恢复提示；无 trace ID 的系统错误 `0`                                          | UX/observability audit               |
| Survey 可移植性 | Signage/Pickleball fixture 共用上传、离线、完整性、schema version 契约通过率 `100%`；Core 内招牌 checklist key 数 `0` | Cross-vertical survey contract suite |

**退出条件：** 至少一次真实现场试采通过；权限、弱网、数据完整性和尺寸门全部通过；现场数据丢失事故 `0`。

---

## Phase 5：Artwork、Cleanup 与可量尺 Mockup（W14–W17）

**目标：** 为 front-lit channel letters + optional raceway 生成可编辑、可量尺、可追溯的日/夜概念图，同时保护建筑、门窗、Logo 和参考几何。

**阶段任务：**

- [ ] WBS 5.1–5.2：实现 Artwork original/SVG、tags、ownership、part tree 和人工确认。
- [ ] WBS 5.3：实现 remove/keep mask、cleanup/inpainting job、取消、重试和版本。
- [ ] WBS 5.4–5.5：实现 homography、pixels-per-inch、scene graph、SVG/text、channel letter/raceway 参数。
- [ ] WBS 5.6–5.8：实现确定性日景、夜景、before/after、measurement 和 cross-section 输出。
- [ ] WBS 5.9：实现 Edit/Refine/branch、composition lock、compare 和 rollback。
- [ ] WBS 5.10：建立 100 图视觉回归、保护线检测和人工 rubric。
- [ ] WBS 5.11：通过 `ConceptAdapter/Renderer/PricingInputMapper` 公开合同注册招牌 scene node 与渲染器；匹克球场 fixture 使用确定性 stub 通过版本/QA/资产合同。

### G5 量化验收

| 检查项             | 量化标准                                                                                                                             | 证据                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| 几何精度           | `FIELD_CALIBRATED` reference round-trip error `<=2%`；验证集 median `<=2%`、p95 `<=5%`；`>5%` firm quote 成功数 `0`                  | Property tests + field eval          |
| Scene graph 一致性 | measurement/cross-section 输出宽高与 SignSpec snapshot 误差 `<0.1%`；单位换算 property tests `100%` 通过                             | Geometry golden tests                |
| 保护线             | 100 图 accepted set 中建筑线、门窗、Logo/文字几何 P0 违规 `0`                                                                        | Visual QA report                     |
| Cleanup 效率       | 至少 `80%` 样本的人工修正时间 `<=3分钟`；mask 外结构变化 P0 `0`                                                                      | Timed rubric + diff                  |
| 日夜一致           | 日景与夜景使用同一 scene graph/placement hash 的比例 `100%`；发光越界 P0 `0`                                                         | Render manifest + golden             |
| 版本与恢复         | 每次 refine 产生新版本 `100%`；旧版本可比较/回滚；取消/失败不覆盖成功资产                                                            | Workflow integration tests           |
| AI 质量/成本       | 每个图像任务固定集 `>=100` 张；accepted image 几何/Logo违规 `0`；cost per accepted image `<= $0.22`                                  | Model eval + cost ledger             |
| 用户体验           | Canvas 目标 `60fps`；drag frame p95 `<20ms`；首个操作反馈 `<100ms`                                                                   | Performance trace                    |
| 渲染解耦           | Core 中 `SignType/ChannelLetter/Raceway/SignLocation` 类型数 `0`；注册两个 vertical renderer 时通用 job/version/QA 契约通过率 `100%` | Static scan + adapter contract suite |

**退出条件：** 100 图回归、几何、保护线、版本、失败回退和 accepted-result 成本全部通过；人工 QA 未批准的生成结果不能进入 Proposal。

---

## Phase 6：Pricing、Proposal 与双方电子签署（W18–W20）

**目标：** 将已验证概念转成金额可解释、输出可复现、发送后不可变的 Web/PDF Proposal，并完成招牌公司授权签署人与客户签署人的顺序双方电子签署，形成可验证的执行版本。

**阶段任务：**

- [ ] WBS 6.1–6.4：实现 PricingPolicy、整数 cents 引擎、calculation trace、budget/firm gate、QuoteVersion 和 line visibility。
- [ ] WBS 6.5–6.6：实现 Brand Template、Client Pages、semantic fields、Proposal builder 和 immutable version。
- [ ] WBS 6.7–6.8：实现公开 Client Page、幂等行为事件、Letter PDF 和可撤销访问 token。
- [ ] WBS 6.9：实现 `SignatureCeremony`、`SELLER/CLIENT` 必签方、签署意愿/同意、身份证据、内容 hash 绑定、拒绝/过期/撤销、执行 PDF 与审计记录。默认顺序为 Seller 先签、Client 后签；Client 签署后才能 `EXECUTED`。
- [ ] WBS 6.10：完成 Survey→Mockup→Quote→Proposal→Seller Sign→Client Sign→Executed 端到端审计，并用匹克球场 fixture 重放同一通用工作流。

### G6 量化验收

| 检查项         | 量化标准                                                                                                                                                                 | 证据                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| 金额正确性     | markup、minimum、rush、tax、contingency、override、rounding golden tests `100%` 通过；浮点金额持久化 `0`                                                                 | Domain/property tests          |
| Quote 不可变   | 修改 Pricing Book 后历史 QuoteVersion 金额/hash 变化 `0`；发送后原版本被原地修改次数 `0`                                                                                 | Snapshot tests                 |
| Firm gate      | 未达到 `FIRM_READY` 的 firm quote 成功数 `0`；budget proposal 的假设/有效期展示率 `100%`                                                                                 | E2E/visual tests               |
| Proposal 效率  | 从已完成 Survey 到 Proposal 发布的中位时间 `<15分钟`                                                                                                                     | Product analytics              |
| Web/PDF 一致   | Web 与 PDF 引用相同 ProposalVersion/QuoteVersion/ConceptVersion 的比例 `100%`；内容 hash 可核对                                                                          | Render manifest                |
| PDF 质量       | Letter portrait/landscape、10 页模板、分页、字体和 overflow 回归 `100%` 通过；稳定区域 visual diff `<=0.2%`                                                              | PDF golden suite               |
| 公开链接       | revoked/expired/cross-org token 非法访问成功数 `0`；重复 client event 不重复计数                                                                                         | Security/idempotency tests     |
| 双方签署状态机 | Seller 未签时 Client 签署成功数 `0`；两方都完成前进入 `EXECUTED` 数 `0`；价格/条款/Concept/content hash 变化后旧签名仍有效数 `0`                                         | State-machine/property tests   |
| 签署证据       | 每个已执行提案的 Seller 和 Client 均有 name、email、role、UTC time、IP/UA hash、consent version、proposal/quote/concept version、price/terms/content hash，完整率 `100%` | Signature ceremony audit query |
| 执行文档       | 已执行 PDF 两个签名块、时间戳与 manifest hash 一致率 `100%`；重放签署请求不重复事件                                                                                      | PDF golden + idempotency E2E   |
| 性能/可访问性  | Client Page p75 LCP `<2.5s`；移动/键盘/WCAG 2.2 AA 关键路径阻断 `0`                                                                                                      | Lighthouse + accessibility E2E |

**退出条件：** 金额、版本、公开链接、PDF、双方签署、执行文档和场景可移植七门全绿；关键金额与签署状态机自动化测试 `100%` 通过；E2E 全链路通过。

---

## Phase 7：生产交接、运营与发布候选（W21–W22）

**目标：** 将双方签署后的执行内容冻结为可验证的生产交接包，并证明系统达到试点所需的安全、性能、成本、恢复和运维能力。

**阶段任务：**

- [ ] WBS 7.1–7.2：实现 immutable Production Handoff manifest、下载、release 和 supersede。
- [ ] WBS 7.3：实现 actual cost、工时、won/lost 和来源/版本关联。
- [ ] WBS 7.4：完成 threat model、依赖/secret 扫描和权限复测。
- [ ] WBS 7.5：完成负载、容量、AI/Places/worker 故障与成本演练。
- [ ] WBS 7.6：完成备份恢复、migration roll-forward/rollback 和灾难演练。
- [ ] WBS 7.7：完成 runbook、support、privacy、retention 和 incident 流程。
- [ ] WBS 7.8：证明 Handoff Core 只消费 executed manifest 与 vertical production adapter，用匹克球场 fixture 生成法律/商业非生产的测试交付包。

### G7 量化验收

| 检查项           | 量化标准                                                                                                                    | 证据                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Handoff 完整性   | Handoff `100%` 引用 executed agreement、proposal/quote/concept 和双方签名 hash；发布后静默变化 `0`；superseded 版本仍可审计 | Manifest/integration tests    |
| Handoff 可移植性 | Signage/Pickleball fixture 的 executed→handoff 合同通过率 `100%`；Core handoff 内招牌专用字段数 `0`                         | Cross-vertical manifest tests |
| 安全             | 开放 P0/P1 安全项 `0`；跨租户已知越权 `0`；secret 泄漏 `0`                                                                  | Security report               |
| 可靠性           | Web/API 月度 availability 试点目标 `>=99.5%`；关键流程任务成功率预演 `>=95%`                                                | SLO dashboard                 |
| 性能             | Project create p95 `<500ms`；普通页面 p75 LCP `<2.5s`；容量测试达到 5 家试点峰值的 `3倍` 负载                               | Load report                   |
| 灾备             | 采用 Supabase 每日备份、保留 `7天`；本 MVP 试点基线 RPO `<=24小时`、RTO `<=4小时`，恢复后关键 hash 核对 `100%`              | Signed DR drill               |
| 降级             | AI、Places、worker 单点故障各演练一次；确定性 Project/权限/报价仍可用；无限重试 `0`                                         | Chaos/failure report          |
| 运维             | 随机选择 `>=3` 个告警，由非作者按 runbook 定位并执行恢复，成功率 `100%`                                                     | Tabletop exercise             |
| 成本安全         | 任何套餐满额贡献毛利 `>=60%`；日预算 70% 告警、90% 限制、100% 熔断规则均验证                                                | Cost/budget drill             |

**退出条件：** 发布候选无 P0/P1；安全、性能、成本、灾备和运维签核；所有生产变更具有 rollback 或 roll-forward 路径。

---

## Phase 8：试点、指标验证与正式决策（W23–W24）

**目标：** 用真实美国招牌公司验证机会发现、售前提速、质量和单位经济，形成继续上线、条件继续或停止的证据决策。

**阶段任务：**

- [ ] WBS 8.1：招募并签署 3–5 家试点组织的数据责任、范围和成功指标。
- [ ] WBS 8.2：完成配置、培训、基线测量；每家走通 direct project 和 lead conversion。
- [ ] WBS 8.3：连续运行 2 周，每日进行 P0/P1 triage。
- [ ] WBS 8.4：分析 activation、cycle time、lead precision、proposal/executed agreement、成本和毛利。
- [ ] WBS 8.5：完成访谈、输赢原因与主题频次复盘。
- [ ] WBS 8.6：签署 `GO / CONDITIONAL / NO-GO` 决策记录。
- [ ] WBS 8.7：运行全量 architecture regression，确认试点期间新增招牌需求未泄漏进 Workflow Core。

### G8 量化验收

| 检查项     | 量化标准                                                                                                     | 证据                          |
| ---------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| 试点规模   | `3–5` 家组织；每家 `>=5` 个真实招牌项目；总样本 `>=15` 项目                                                  | Pilot roster + project report |
| 双入口激活 | 每家至少完成 `1` 个 Manual Project 和 `1` 个 Opportunity Conversion；重复转换项目 `0`                        | E2E analytics                 |
| 运行时长   | 连续真实试点 `>=14天`；P0 未处理项 `0`；P1 数据丢失事故 `0`                                                  | Pilot/incident log            |
| 核心可靠性 | signal→qualify→project→survey→concept→quote→proposal→seller-sign→client-sign→executed 有效尝试成功率 `>=95%` | Funnel event audit            |
| 线索质量   | 试点 Hot/Review precision `>=70%`、duplicate `<2%`、证据可追溯率 `100%`                                      | KPI report                    |
| 售前效率   | 已完成 Survey→Proposal 中位数 `<15分钟`；相对各组织试点前基线的中位缩短 `>=30%`                              | Pre/post cohort report        |
| 图像/尺寸  | accepted Mockup P0 几何/Logo 违规 `0`；FIELD_CALIBRATED 误差 `<=2%`；误导性 firm quote `0`                   | QA + incident audit           |
| 商业结果   | 每家至少 `1` 个 Qualified Opportunity 到达 Published Proposal；North Star 总计 `>=3`                         | Funnel report                 |
| 单位经济   | AI attempt 记账 `100%`；p90 COGS/收入 `<35%`；每套餐满额压力毛利 `>=60%`                                     | Cost dashboard                |
| 用户证据   | 每家 `>=2` 名角色参与复盘；每个路线建议注明频次、角色、证据和反例                                            | Interview synthesis           |
| 架构回归   | Core→vertical edge `0`；两 vertical fixture 全链路通过率 `100%`；试点期临时 Core 内招牌分支数 `0`            | Release architecture report   |

G8 的 P0 项为：双入口幂等、P1 数据丢失为 0、核心可靠性、线索证据可追溯、图像/尺寸安全、双方签署完整、AI 成本完整记账与架构回归；G7 已通过的租户隔离、金额、版本和合规门在试点中持续生效。

**GO：** 所有 P0 指标通过，且至少 `8/10` 个 G8 指标达到门槛。  
**CONDITIONAL：** 所有 P0 指标通过，但只达到 `6–7/10`；每个缺口有 owner、预算和 `<=10` 个工作日解除期限。  
**NO-GO：** 任一 P0 指标失败、只达到 `<=5/10`，或出现未接受的跨租户、金额、批准版本、数据丢失或合规风险。

---

## 2. 横向验收台账

每个阶段都必须登记以下七条证据链，不能等到 Phase 7 再补：

| Workstream      | 每阶段量化要求                                                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product         | 每个 P0 story 至少 1 条 acceptance scenario；未分类 P0 需求 `0`                                                                                      |
| UX              | 关键路径 WCAG 2.2 AA 阻断 `0`；正文/控件对比 `>=4.5:1`，大文本/非文字 `>=3:1`                                                                        |
| Security        | 租户/权限 P0 matrix `100%`；开放 P0/P1 `0`                                                                                                           |
| Data            | migration、provenance、retention、backfill/replay 证据完整率 `100%`                                                                                  |
| AI              | 每 task 固定评测 `>=100`；attempt 记账 `100%`；只有已评测模型可 production/fallback                                                                  |
| QA              | 当前阶段要求的 unit/integration/contract/E2E/visual/security 全绿率 `100%`                                                                           |
| Docs/Ops        | ADR、runbook、release note、主台账状态与 EvidenceLinks 同步率 `100%`                                                                                 |
| Vuely UI parity | 每个阶段涉及的 UI 页面 `100%` 进入 UI Evidence Map；对应视频/关键帧/路由证据完整率 `100%`；未说明的视觉偏离 `0`；视觉/动效疑问先回看视频并记录新证据 |

## 3. 每周管理台账最小字段

每个 WBS/issue 必须维护：`Owner、Approver、Weight、PlannedStart、PlannedFinish、ActualStart、ActualFinish、DeliveryTaskStatus、Percent、Dependencies、AcceptanceCriteria、EvidenceLinks、TestCommand、RiskOrIssueIds、Budget、ActualCost、Variance、NextAction、UpdatedAt`。

每周计算并发布：

- `阶段加权进度 = Σ(任务权重 × 任务完成率) / Σ任务权重`；只有有证据的 `DONE` 可计 100%。
- `Schedule Variance = 实际完成率 - 计划完成率`；偏差 `<=10%` 为 Green、`10–20%` 为 Amber、`>20%` 为 Red。
- `Cost Variance = ActualCost - Budget`；同时按 infra、AI、Places、data、support 分类。
- `Defect escape rate = 进入下一阶段后发现的上一阶段缺陷 / 上一阶段关闭缺陷总数`。
- `Gate readiness = 已满足的阶段门检查项 / 阶段门检查项总数`，P0 项失败时不得用平均数掩盖。

## 4. 执行顺序与变更控制

1. Phase 0 未 `GO`，不得启动 Opportunity Discovery 生产实现；图像质量不再是 G0 假设。
2. Phase 1 是第一个用户可见阶段，必须交付 Opportunity Discovery Alpha。按 CR-007，核心切片已在当前 diff 上验证、未闭合项完整登记且 Product Owner 书面确认后，下一阶段可先行；这不改变上一阶段状态或原 G 门。Phase 2 的真实 `createProject` 接入仍须等待其 UI-first 门和所有会使 Project 写入依赖不可信的 G1 阻断解除；Phase 3 只能在统一 `createProject` 合同存在后启用转换与生产加固。
3. Phase 4 的 `FIRM_READY` 合同必须先于 Phase 5/6 的精确尺寸和 firm quote UI。
4. Phase 5 的 Concept/scene graph snapshot 必须先于 Phase 6 Proposal version 绑定。
5. Phase 6 `EXECUTED` Signature Ceremony 与双方签名 hash 必须先于 Phase 7 Handoff manifest。
6. 需求、架构、模型、数据源、阶段门、RPO/RTO、工期或权重变化必须写 Change Request 或 ADR 后执行。
7. 实现期间细粒度 issue 放入 `.scratch/<feature>/`；完成后只把状态和证据摘要回写研发主台账。

## 5. 当前最近行动（Phase 0）

按依赖顺序执行：

1. 完成 WBS 0.3 的三角色范围签核，并把未接受项移入 out-of-scope 或 CR。
2. 执行 WBS 0.4：至少 4 个 P0 源、每源 20 条样本、7 类健康字段和许可记录。
3. 执行 WBS 0.5：冻结两个线索候选集各 100 条与 300 对实体审阅队列；全部候选保持 `REQUIRES_HUMAN_CONFIRMATION`。
4. 执行 WBS 0.6：登记图像、弱网、报价、Proposal 与双方签署实验到 G4/G5/G6；合成同门店资产只验证结构一致性，不冒充现场证据。
5. 完成 WBS 0.9 的 Product Owner 视觉签核；签核只关闭设计任务，不改变工程实现仍为 0% 的事实。
6. 完成 WBS 0.10：审批 Paddle、双方签署、Workflow Core/Vertical Pack 两份 ADR 与匹克球场 fixture 契约。
7. 由 G0 Accountable 检查全部证据并签署 `GO / CONDITIONAL / NO-GO`。

### 2026-08-31 执行快照

- G0 自动审计需按 CR-003 的两个复合门重新计算；旧 `3/10` 结果仅保留为 Baseline 1.1 历史，不用于 Baseline 1.2 决策；Phase 1 在新 G0 签核前保持 `NOT_STARTED`。
- 已通过：19/19 竞品证据；4 个 P0 Public Domain 来源 × 20 条真实去敏样本；单位经济 `76.3%/70.9%/64.8%`。
- 自动子门通过：五视口 UI/键盘/Reduced Motion；Seller→Client 双签参考状态机；Signage/Pickleball 通用契约；Paddle 100 次重放和乱序收敛。
- G0 未决：Opportunity 范围/UI 的 Product Owner 验收、技术 ADR 签核和两个复合门审计。人工实体标注、真实图像、历史报价与弱网设备分别移动至 G3/G4/G5/G6，不再冒充 G0 阻塞。
- 权威执行证据：`.scratch/phase-0-validation/g0-gate-audit.md` 与 `evidence/g0-evidence.json`。
