# SignFlow 产品与线索情报技术设计

**状态：** Approved design baseline  
**版本：** 1.3
**日期：** 2026-08-31  
**适用范围：** 美国中小型招牌公司 SaaS MVP

## 1. 设计目标

建立一套多租户 Lead-to-Install SaaS：既允许销售从公开商业信号发现机会并转成招牌项目，也允许用户绕过线索直接创建招牌项目。线索发现是差异化入口，不是项目创建的强制前置条件。

## 2. 不可破坏的产品不变量

1. `Project` 必须支持 `MANUAL`、`OPPORTUNITY_CONVERSION`、`CRM_IMPORT` 三种来源。
2. Projects 页面始终提供 `New Project`；MVP Opportunity 详情仅提供一个 `Create project` 主操作。点击即为人工确认，不显示 modal 或创建前字段；成功后同一位置显示 `Open project`。
3. 三种入口必须调用同一个应用服务 `createProject(command)`，创建后拥有相同能力。
4. `origin_opportunity_id` 可空；来源只影响归因，不影响权限、状态或功能。
5. 手工项目以后可以关联 Opportunity；关联操作只增加 link/event，不重建项目。
6. Opportunity 转换必须幂等。真实调用使用 `OPPORTUNITY_CONVERSION`、`originOpportunityId` 和稳定 idempotency key；同组织内同一 Opportunity 的 20 次重放只返回 1 个 Project 和 1 条 link，显式复制需单独权限和审计原因。
7. Phase 1 只批准上述单按钮 UI 预览，不接真实 Project 写命令；Product Owner 对该 UI 的书面验收是接入 `createProject(command)` 的前置门。Assign/Next action 属于 Project 域；Reject/Merge/Suppress 不在 MVP Opportunity UI 中展示，但保留后台治理/合规能力。
8. 软件研发进度与产品内部招牌项目状态是两个不同领域，不共用枚举、表或仪表盘。
9. SaaS 商业计费事实源为 Paddle；本地 entitlement 只由已验签事件与对账派生。
10. Proposal 必须 Seller 先签、Client 后签，两方都签署后才能 `EXECUTED`。
11. Workflow Core 不得依赖招牌语义；招牌专用字段/测量/场景/渲染/计价/文档都属于 `vertical-signage`。

## 3. 产品边界

### 3.1 MVP 包含

- 组织、成员、角色、多租户隔离和审计。
- Project 双入口、客户、地点、联系人和活动时间线。
- Austin/Texas 线索 Source Registry、采集、标准化、实体匹配、评分、人工审核。
- Site Survey、Artwork、一个主招牌类型的可量尺 Mockup。
- 可解释报价、Proposal Web/PDF、客户查看/批注、Seller/Client 双方签署。
- 生产交接包和来源到赢单的归因。
- AI 模型路由、质量评测、成本账本和降级。

### 3.2 MVP 不包含

- 自动群发邮件、自动短信、自动拨号或无人监督外联。
- 全美所有城市连接器；首发只验证 Austin/Texas 可复用连接器框架。
- 自动提交许可、完整 ERP、排产、库存和会计总账。
- 用生成模型重绘整张建筑照片后宣称尺寸准确。
- 所有招牌制造类型；首发支持 front-lit channel letters，可选 raceway。

## 4. 核心领域模型

```text
Organization
  ├─ SourceDefinition ─ SourceRun ─ RawSignal
  │                                  └─ NormalizedSignal
  ├─ BusinessEntity ─ Location ─ Opportunity ─ OpportunityEvidence
  │                                  └─ ProjectOpportunityLink
  └─ Project ─ Survey ─ ConceptVersion ─ QuoteVersion ─ ProposalVersion
                                                   └─ SignatureCeremony
                                                        ├─ SellerSignature
                                                        └─ ClientSignature ─ ExecutedAgreement
```

Project/Survey/Concept/Quote/Proposal/Signature/Handoff 的通用编排属于 Workflow Core。`SignConcept`、sign type、channel-letter measurement、sign renderer 和 sign pricing components 由 `vertical-signage` adapter 注册。匹克球场 adapter 只是 CI fixture，不是 MVP 功能或用户可选垂直类型。

### 4.1 Project 创建合同

```ts
type ProjectOrigin = "MANUAL" | "OPPORTUNITY_CONVERSION" | "CRM_IMPORT";

type CreateProjectCommand = {
  organizationId: string;
  actorId: string;
  origin: ProjectOrigin;
  originOpportunityId?: string;
  clientName: string;
  projectName: string;
  location: {
    addressLine1: string;
    city: string;
    state: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
    placeId?: string;
  };
  primaryContact?: { name: string; email?: string; phone?: string };
  notes?: string;
  idempotencyKey: string;
};
```

服务端验证：

- `OPPORTUNITY_CONVERSION` 必须提供属于同一组织的 `originOpportunityId`。
- `MANUAL` 不得伪造来源 Opportunity；以后通过 `linkOpportunityToProject()` 关联。
- 地址、名称和联系方式由 Opportunity 预填；MVP Opportunity 的单按钮转换不在创建前显示编辑表单或要求字段。后续 Project 域可按自己的编辑合同修改项目。
- 创建事务同时写 `ProjectCreated` 审计事件和来源快照。

## 5. 线索数据架构

### 5.1 管道

```mermaid
flowchart LR
  A["Source Registry"] --> B["Fetch / Cursor"]
  B --> C["Immutable Raw Snapshot"]
  C --> D["Schema Normalize"]
  D --> E["Address Parse + Geocode"]
  E --> F["Entity Resolution"]
  F --> G["Signal Timeline"]
  G --> H["Explainable Score"]
  H --> I["Human Review"]
  I --> J["Opportunity"]
  J --> K["Optional Project Conversion"]
```

### 5.2 连接器接口

```ts
type SourceCursor = { value: string; observedAt: string };

interface LeadSourceAdapter {
  sourceKey: string;
  validate(): Promise<SourceHealthReport>;
  fetchPage(cursor?: SourceCursor): Promise<{
    records: RawSourceRecord[];
    nextCursor?: SourceCursor;
  }>;
  normalize(record: RawSourceRecord): NormalizedSignalResult;
}
```

首批平台适配器：Socrata、ArcGIS FeatureServer、CKAN、Accela、OData/CSV/JSON/RSS、Google Places，以及用户 CSV。城市数据集配置不得写死在连接器代码内，必须由 `SourceDefinition` 提供 endpoint、dataset id、field map、cursor、license 和刷新策略。

### 5.3 数据分层

- Bronze：原始响应、headers、抓取时间、内容 hash、许可证快照，不可变。
- Silver：标准字段、解析地址、时间、金额、许可类型和来源字段映射结果。
- Gold：BusinessEntity、Location、SignalTimeline、Opportunity、score breakdown。
- 每个 Gold 字段必须可以追溯至一个或多个 Bronze 证据；人工修改保存操作者和原值。

### 5.4 实体匹配

按以下顺序生成候选并评分：

1. 完全相同 Place ID 或来源稳定 ID：强匹配。
2. USPS/Census 风格标准化地址 + suite/unit：主要键。
3. 归一化名称、电话域名、网站域名和经纬度距离：辅助特征。
4. 品牌/DBA 与法定实体分开建模，禁止仅因连锁品牌相同合并不同门店。

建议初始阈值：`>=0.92` 自动合并，`0.72–0.9199` 人工审核，`<0.72` 保持分离。阈值上线前必须用至少 300 对人工标注样本校准，并分别报告 precision/recall。

### 5.5 机会评分

`score = intent + timing + fit + reachability + corroboration - penalties`

- 评分为确定性规则，不由 LLM 直接给最终分。
- LLM 可把非结构化描述映射到受控枚举，并返回证据 span 与置信度。
- 每次重算保存 `score_version`、各分项、输入信号和规则版本。
- 75–100 Hot、55–74 Review、35–54 Nurture、0–34 Archive；阈值必须通过试点数据复核。

## 6. 技术架构

### 6.1 推荐栈

- Web/PWA：Next.js App Router、TypeScript、React、Tailwind、shadcn/ui。
- API：Next.js Route Handlers + 独立 worker；边界以应用服务和领域模块组织。
- 后台：Supabase Auth、PostgreSQL 17 + PostGIS、private Storage、Realtime、Cron 和 Queues/`pgmq`。
- 数据库：声明式 `supabase/schemas` 为事实源；所有租户表含 `organization_id`，暴露表显式 grant + RLS。
- 长任务：durable queue + 独立 Python worker，支持有限重试、幂等、超时、死信和可观测性；重型图像/PDF 不进入 Edge Functions。
- 搜索：MVP 先用 PostgreSQL FTS/trigram；规模验证后再评估专用搜索。
- AI：服务端 provider adapters + Model Registry；结构化输出经 JSON Schema 校验，用户不选择模型或供应商。
- 图像：OpenCV/libvips + segmentation/inpainting provider + SVG/Canvas/WebGL 确定性渲染。
- PDF：HTML/CSS print renderer；ProposalVersion 和 QuoteVersion 不可变。
- 可观测：OpenTelemetry、结构化日志、trace id、source run 和 AI request cost ledger。

### 6.2 模块边界

```text
identity/       organization, membership, role
lead-intel/     source, ingestion, normalization, resolution, scoring
crm/            business, contact, opportunity, activity
projects/       project creation, location, project timeline
survey/         templates, responses, evidence, measurements
artwork/        assets, SVG parts, ownership
mockup/         calibration, scene graph, rendering, iterations
pricing/        policies, rules, quote snapshots
proposal/       templates, versions, public client page, bilateral signature ceremony
handoff/        production package and immutable release
ai-platform/    task routing, schemas, evals, costs, fallback
workflow-core/  vertical-neutral project/evidence/version/quote/proposal/signature/handoff contracts
vertical-signage/ signage survey/scene/render/pricing/document adapters
```

跨模块只能通过公开应用服务/事件；禁止直接修改其他模块的表。所有写操作携带 organization、actor 和 idempotency key。

## 7. AI 使用边界

- `gpt-5.6-luna`：高频抽取、分类、摘要、草稿和低风险视觉检查。
- `gpt-5.6-terra`：模糊实体裁决、复杂 Proposal 文案、视觉 QA 升级。
- `gpt-5.6-sol`：极少数高复杂度评审，不进入默认在线路径。
- `gemini-2.5-flash-lite`：通过固定评测集后可作为大批量抽取的成本候选。
- 确定性规则负责金额、几何、评分求和、税费、状态机和权限。
- 模型输出不得直接覆盖事实；必须保存模型、prompt version、输入 hash、schema、输出、token、费用、延迟和人工覆盖结果。

## 8. 安全、合规与数据治理

- 默认最小权限；公开客户链接使用短期/可撤销 token，敏感写操作二次校验。
- 数据源必须登记许可、允许用途、缓存/归属规则、刷新频率和删除机制。
- 不绕过登录、robots、验证码、速率限制或技术访问控制。
- MVP 不自动外联；联系人建议必须保留来源，退订/禁止联系为组织级硬拦截。
- Google Places 字段使用 field mask，并遵守展示、缓存和 attribution 条款。
- Prompt 中删除非必要 PII；供应商密钥只在服务端 secret store 中。

## 9. 非功能目标

- 租户隔离测试覆盖所有资源读写；零跨租户数据泄漏。
- Project 创建 API p95 < 500 ms（不含第三方地图请求）。
- 连接器按记录幂等；同一原始记录重复采集不产生重复信号。
- SourceRun 可从最后成功 cursor 恢复；失败 3 次进入 dead letter 并告警。
- Proposal 页面 p75 LCP < 2.5 s；PDF 与网页版本内容 hash 一致。
- 所有钱使用整数 cents；时间持久化 UTC、界面按组织时区显示。
- AI 成本可按 organization、workflow、task、model 和日期聚合。

## 10. 验收场景

1. 用户在 Projects 直接创建项目，来源显示 Manual，完整进入 Survey/Mockup/Quote/Proposal。
2. 用户在 Opportunity 详情单击唯一 `Create project`；UI 不显示 modal 或创建前字段，点击即代表人工确认。Product Owner 书面验收后，该操作经 `createProject(command)` 以 `OPPORTUNITY_CONVERSION`、`originOpportunityId` 和稳定 idempotency key 创建预填项目；20 次重放得到 1 个 Project/1 条 link、provenance 继承 `100%`，随后同一位置显示 `Open project`。Phase 1 的 UI 预览不宣称完成这项真实转换。
3. 用户将已有手工项目关联到 Opportunity，项目 id 不变，归因事件可审计。
4. 同一 Austin 记录抓取两次只产生一个 RawSignal/NormalizedSignal 逻辑记录。
5. 两个来源指向同一门店时形成信号时间线；可查看匹配原因和分数分解。
6. 模型不可用时，确定性项目创建、报价和评分仍能运行；AI 任务进入重试/人工队列。
7. 任何研发任务的完成状态只存在研发台账，不混入产品 Project 状态。
8. Seller 未签时 Client 无法签署；价格/条款/Concept hash 变更会失效旧 ceremony；双签后生成可验证 executed PDF。
9. 同一 Workflow Core contract suite 分别注册 Signage 和 Pickleball fixture，两者均完成 create→survey→concept→quote→proposal→bilateral-sign→handoff，且 Core→vertical import 为 0。

## 11. 关键决策

- 采用开放数据优先、Google Places 补全、商业数据可插拔的混合方案。
- 采用人工确认后的商机转换，不进行自动外联或自动建项目。
- 采用确定性几何/定价内核，AI 作为受控辅助层。
- 采用统一 Project 创建服务保障双入口长期一致。
- 采用 Supabase 统一 Auth/Postgres/PostGIS/Storage/Realtime/Queues，重型图像任务保留独立 worker。
- 采用 Paddle 作为 SaaS 订阅/交易/退款/税务边界，Supabase 仅保存验签投影和 usage/entitlement。
- 采用 Workflow Core + Vertical Pack，以匹克球场 fixture 作为架构回归门。
- 采用后台托管模型路由和业务额度；模型选择不暴露给用户。
- 研发计划使用本地 Markdown 台账，未来可映射到 GitHub/Linear/Jira。
