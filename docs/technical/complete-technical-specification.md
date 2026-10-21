# SignFlow MVP 完整技术规范书

**版本：** 1.1  
**日期：** 2026-08-31  
**状态：** Approved documentation baseline；工程实现 0%

## 1. 目标与范围

构建面向美国中小型招牌公司的多租户 Lead-to-Install SaaS：从合规公开信号形成可审核 Opportunity，也允许直接创建 Sign Project；随后完成 Survey、Artwork、可量尺 Mockup、确定性报价、Web/PDF Proposal、Seller + Client 双方电子签署和 Production Handoff。

MVP 只支持 Austin/Texas 首批数据源和 front-lit channel letters + optional raceway。禁止自动冷邮件、自动短信、自动拨号、自动建项目，以及无校准时宣称精确尺寸/firm quote。

## 2. 权威文档

- 产品范围与 Vuely 证据：[MVP PRD](../vuely-benchmark-mvp-prd.md)
- 项目/线索合同：[产品与线索情报设计](../superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md)
- Supabase 表级设计：[数据库规范](./supabase-database-schema-spec.md)
- 仓库结构与 CI：[脚手架规范](./supabase-repository-scaffold-spec.md)
- 图像算法：[Mockup Pipeline](../templates/mockup-pipeline-spec.md)
- 报价/Proposal：[Quote Spec](../templates/quote-and-proposal-spec.md) 与 [PDF Spec](../templates/proposal-pdf-page-spec.md)
- 模型路由：[模型 API 成本方案](../research/model-api-cost-routing.md)
- 商业定价：[SaaS 定价与单位经济](../business/saas-pricing-and-unit-economics.md)

冲突优先级：`AGENTS.md` 产品不变量 > 本规范 > 子规范 > 实施计划。

## 3. 系统架构

```mermaid
flowchart LR
  U["Owner / Sales / Estimator / Designer"] --> W["Next.js Web/PWA"]
  C["Client / External Surveyor"] --> W
  W --> A["Supabase Auth"]
  W --> D["Supabase Postgres + PostGIS + RLS"]
  W --> S["Supabase Private Storage"]
  W --> Q["Supabase Queues / pgmq"]
  D --> R["Realtime status"]
  K["Cron + Source adapters"] --> Q
  Q --> P["Lead worker"]
  Q --> I["External Image/PDF worker"]
  I --> M["Server-managed AI provider adapters"]
  P --> D
  I --> D
  I --> S
  X["Paddle webhook"] --> E["Verified Route Handler"] --> D
```

Next.js 拥有 UI、应用服务和同步命令；Supabase 是身份、应用数据、文件、队列和应用状态事实源；Paddle 是 SaaS 订阅/交易事实源；独立 worker 处理采集和重计算。数据库事务不等待第三方 HTTP。

Workflow Core 拥有项目、证据、版本、报价、Proposal、双签、审计和 Handoff 合同；`vertical-signage` 注册招牌测量、scene node、渲染、计价和文档片段。Core 不得反向依赖 vertical，并用匹克球场 fixture 做 CI 契约验收。

## 4. 核心领域与状态

### 4.1 Project 创建

唯一入口 `createProject(command)` 支持 `MANUAL | OPPORTUNITY_CONVERSION | CRM_IMPORT`。`origin_opportunity_id` 可空，来源只做归因。转换使用 database unique constraint + idempotency key，重复请求返回同一 Project ID。

### 4.2 Sign Project 状态

`QUALIFIED → SURVEY_PENDING → DESIGNING → PRICING → PROPOSAL_DRAFT → SELLER_SIGNED → PROPOSAL_SENT → CLIENT_REVISION | AGREEMENT_EXECUTED → PRODUCTION_HANDOFF → WON | LOST`

当前状态可缓存，但权威历史是 append-only `project_stage_events`。状态迁移必须验证 readiness、actor role 和 expected aggregate version。

### 4.3 研发任务状态

仅存在研发 Markdown 台账，使用 `NOT_STARTED/IN_PROGRESS/BLOCKED/IN_REVIEW/DONE/DEFERRED`，绝不进入客户 Sign Project UI 或表。

## 5. 应用服务/API 合同

所有写命令带 `organizationId, actorId, idempotencyKey, traceId`；返回可操作错误与 trace ID。

| Service       | 核心命令                                         | 关键结果/错误                                                       |
| ------------- | ------------------------------------------------ | ------------------------------------------------------------------- |
| Identity      | invite/accept/changeRole/disableMember           | seat entitlement、last owner guard                                  |
| Opportunities | ingest/normalize/review/qualify/archive          | provenance、score breakdown、suppression                            |
| Projects      | create/linkOpportunity/transition                | idempotent project ID、409 version conflict                         |
| Survey        | issueToken/saveDraft/submit/calibrate            | token scope、VISUAL_ONLY/FIELD_CALIBRATED                           |
| Artwork       | upload/createVersion/approveVector               | immutable hashes、SVG security result                               |
| Mockup        | createConcept/requestCleanup/render/refine       | job ID、version、QA、credit delta                                   |
| Pricing       | calculate/createQuoteVersion                     | deterministic trace、budget/firm gate                               |
| Proposal      | publish/view/comment/createCeremony/sign/decline | immutable version、revocable token、bilateral evidence/executed PDF |
| Billing       | checkout/webhook/getEntitlements/consume         | ledger event、remaining quota、402 quota error                      |

读取列表统一 keyset cursor。公共 survey/proposal endpoint 每个 token/IP 有速率限制；token 只保存 hash，支持过期和撤销。

## 6. 线索技术方案

管道：Source Registry → cursor fetch → immutable raw snapshot → schema normalize → address/geocode → candidate recall → entity resolution → deterministic score → human review → optional Project conversion。

P0 连接器：Socrata/CSV 通用适配器；配置 Austin sign permit、TABC、Texas sales-tax/business 信号；Google Places 只用 IDs-only 召回和选择性 field mask enrichment。每条事实保存 source key、record ID、URL、observed time、raw hash、license/terms。

匹配先稳定 ID/Place ID，再标准化地址/suite，再名称、电话域名、网站和距离。`>=0.92` 才可自动合并，`0.72–0.9199` 人工审核；上线前 300 对标注集要求自动合并 precision >=98%。最终 opportunity 分数为版本化确定性规则，LLM 只抽取受控枚举和 evidence span。

## 7. Survey、几何与 Mockup

- 原始照片不可变；增强、rectification 和 cleanup 是派生 asset。
- 用户在 rectified facade 上标四边形和真实参考线；服务端重算 homography 与 pixels-per-inch。
- 没有参考尺寸/端点时，Concept 为 `VISUAL_ONLY`，不得展示精确宽高或 firm quote。
- Scene graph 保存物理尺寸、SVG paths、placement、材料、照明和保护区；它是尺寸/图纸/报价事实源。
- 生成模型只在人工/系统 mask 内 cleanup/refine；建筑线、门窗、Logo、文字路径、placement 和测量基准不可被模型修改。
- day/night、尺寸图、截面和 proposal 组合优先确定性渲染，不消耗 AI Image Credit。

异步状态：`QUEUED → RUNNING → QA_PENDING → SUCCEEDED | REJECTED | FAILED | CANCELLED`。每个 attempt 有 timeout；有限重试后只使用已评测 fallback，再失败进入人工队列。

## 8. AI 模型管理

用户界面不出现 provider/model selector。业务动作映射 `task_key`，后台依次执行：

1. capability、区域、DPA/许可和预算硬门；
2. 固定评测集质量门；
3. provider health、延迟与熔断；
4. 在剩余候选中选择预计 accepted-result 成本最低者。

万相 2.6 美国区、FLUX、GPT Image 和 Gemini 为首批评测候选；Seedream/混元/百度只有区域与合规验证完成后才可进入 production。单个成功图片 provider 成本预算上限 $0.22；模型失败、内部重试和 QA 拒绝不扣用户额度。

AI 请求保存模型/版本、prompt/schema、输入/输出 hash、usage、原币/美元成本、延迟、attempt、QA、人工覆盖。金额、尺寸、评分求和、权限和状态机禁止使用 LLM。

## 9. Supabase 数据、安全与文件

- Data API 只显式暴露通用 `app` 与批准的 `signage` 表；两个 schema 的 RLS 与 grants 均必须通过。
- RLS 使用 active membership + `organization_id`，每表有读/写/角色策略；UPDATE 同时有 SELECT、USING、WITH CHECK。
- `service_role` 仅后端；授权不使用 user-editable metadata。所有 view 为 security invoker。
- Storage bucket 全私有、路径以 organization 开头；上传先校验 MIME/大小/sha256/SVG 内容。
- Client Page 使用 app-level 可撤销 token，再签发极短 asset URL；不发送长寿命不可撤销 Storage URL。
- PII 不进 prompt、fixture 或日志。外发前数据最小化；联系人 permission/suppression 是硬拦截。
- 生产 Supabase Pro 起步；每日备份 7 天，试点前演练恢复。需要更低 RPO 时购买 PITR，而非假设默认备份满足。

## 10. Billing 与防亏损

Starter/Growth/Scale 为 $249/$649/$1,499。额度详见商业定价规范。每次高成本动作先在同一数据库事务中检查 entitlement 并创建 reservation；成功后结算为 usage event，失败/QA 拒绝释放 reservation。

使用 append-only usage/credit/vendor-cost ledger；Paddle webhook 使用原始 body 验证 `Paddle-Signature`，以 provider event ID 幂等，对乱序/缺口事件主动对账。已有项目和文件永不因欠缺本月额度被删除或隐藏。100% 用尽套餐额度时预算毛利率分别为 76.3%、70.9%、64.8%，价格安全线为 60%。

Proposal 发布时创建绑定 Proposal/Quote/Concept/price/terms/content hash 的 Signature Ceremony。授权 Seller 先签后才可发送 Client；Client 签署后才进入 `EXECUTED` 并产生双签 PDF/manifest。任一冻结 hash 变化都新建 ProposalVersion/Ceremony，不复用旧签名。

## 11. 队列、调度与一致性

- durable basic queue：`source-ingest`、`normalize`、`render`、`pdf`、`outbox`；不使用 unlogged queue 承担业务任务。
- 消费者设置 visibility timeout；业务结果用 job idempotency unique constraint 保证，不能把 pgmq “visibility window exactly once”理解成端到端绝不重复。
- outbox 与领域写入同事务；dispatcher 发布成功后标记。worker crash 可重放且不重复扣额度。
- Cron 只投递 due work；按 source/org 取 transaction advisory lock，防止同一采集窗口重叠。
- dead letter 保留输入 hash、错误类别、attempt 和 trace；人工可在修复后 replay。

## 12. 可观测性与 SLO

| 指标                               | MVP 目标                        |
| ---------------------------------- | ------------------------------- |
| Web/API availability               | 99.5% 月度                      |
| Project create p95                 | <500 ms，不含第三方地图         |
| 普通页面 p75 LCP                   | <2.5 s                          |
| job status freshness               | <5 s                            |
| source run recovery                | 从最后成功 cursor 恢复          |
| tenant isolation                   | 0 已知越权，P0 matrix 100% 通过 |
| AI cost capture                    | 100% attempt 有 cost/status     |
| accepted image geometry violations | 0 P0                            |

trace 串联 request → command → outbox → queue → worker → provider → asset/usage event。日志使用结构化错误码，禁止记录 secret/完整 PII/prompt 原文。

## 13. 错误模型

错误分类：`VALIDATION`、`AUTHENTICATION`、`AUTHORIZATION`、`CONFLICT`、`QUOTA_EXCEEDED`、`DEPENDENCY_TRANSIENT`、`DEPENDENCY_PERMANENT`、`QUALITY_REJECTED`、`INTERNAL`。只有 transient 使用带 jitter 的有限重试；validation/auth/permission/quality 不盲重试。

用户错误包含下一步，例如补测量、购买额度、重新上传、等待人工处理；内部详情只在受控日志，以 trace ID 关联。

## 14. 测试策略与完成门

- Unit：金额、税费、评分、尺寸、状态、额度、幂等。
- Database：migration、constraint、RLS matrix、并发 conversion、usage reservation/settlement。
- Integration：Supabase Auth/Storage/Queue、worker crash/replay、Paddle webhook 验签/重放/乱序对账。
- Contract：每个数据源、Places、每个 AI provider 的固定官方样本与错误响应。
- E2E：手工 Project；Opportunity 转换；移动 Survey；VISUAL_ONLY guard；Mockup；Quote/Proposal/Seller Sign/Client Sign/Executed；额度用尽。
- Architecture：Core→vertical import 为 0；Signage/Pickleball fixture 在同一工作流契约下通过率 100%。
- Visual：100 张 storefront golden、PDF 页级 diff、Logo/建筑 protected geometry。

`DONE` 必须具备实现、当前变更测试通过、验收证据、文档/研发台账更新。规范落盘只代表 Phase 0 文档任务完成，不代表软件模块完成。

## 15. 发布与恢复

local → preview → staging → production。数据库 migration 先 staging 完整重放与数据量演练；生产只 roll-forward。应用先兼容旧/新 schema，再迁移数据，最后清理旧列。高风险模型/连接器用 server-side flag 和 organization allowlist 灰度。

灾难恢复最低演练：恢复数据库、验证 Auth 映射、核对 Storage manifest/hash、重放 outbox/queue、验证最新 Executed Agreement/Handoff。试点前 RPO/RTO 目标和备份产品必须由 Tech Lead 签署。

## 16. 当前实施顺序

1. Phase 0：冻结 Opportunity-first 范围、批准来源、候选集、单位经济与两个 G0 复合门；图像/弱网/报价实验路由到所属阶段。
2. Phase 1：Opportunity Discovery Alpha + 必要基础，包括 Supabase/monorepo、Auth/RLS、批准来源、provenance、人工审核、确定性评分、Map/List/Detail 和 Vuely UI gate。
3. Phase 2：统一 `createProject(command)` 与 Project 双入口 vertical slice。
4. Phase 3：线索质量、Places、Storage/Queue/AI/Paddle 与可移植平台加固。
5. Phase 4–6：Survey → Mockup → Pricing/Proposal/Seller+Client 双签。
6. Phase 7–8：Handoff、hardening、3–5 家试点与正式定价复核。

具体 WBS、owner、依赖、完成标准和进度只以 [研发主台账](../project-management/product-delivery-master-plan.md) 为准。

# 运行时外部 API 配置

## Google Maps（Opportunity Discovery）

- 浏览器配置变量：`NEXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY`；为兼容现有本地配置，原型阶段可回退读取 `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`，新部署必须使用 Embed 专用变量名。
- Opportunity 地图采用 Google Maps Embed API `place` 模式：由当前选中的真实机会经纬度生成地图 URL，列表/地图切换器驱动选中项，不依赖 Maps JavaScript API。免登录 Preview 使用冻结的 Austin 真实公共数据快照；登录后使用租户经 RLS 授权的实时 Opportunity 坐标。
- 本机实际值存放在 Git 忽略的 `apps/web/.env.local`；禁止把实际 Key 写入源码、测试、日志或可提交文档。
- 可提交的配置入口与说明位于 `apps/web/.env.example`。部署时在托管平台使用同名环境变量。
- 用途仅限 Opportunity Discovery 根据真实 Opportunity 的经纬度加载 Google Maps Embed API；无有效坐标的记录不得虚构位置，地图失败时保留可操作的 List 视图。
- 上线前必须在 Google Cloud 将 Key 限制到所需 Maps API，并限制为批准的生产域名与 localhost 开发来源；保留 Google attribution，不抓取或再分发 Google 地图数据。
