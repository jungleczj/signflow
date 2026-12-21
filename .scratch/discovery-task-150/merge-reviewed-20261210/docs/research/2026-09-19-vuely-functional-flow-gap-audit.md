# Vuely 功能流对标与 SignFlow 核心差距审计

日期：2026-09-19（Asia/Manila）  
范围：`Opportunity / New Project / Project Workspace / Survey / Mockup / Pricing / Proposal / Signatures / Handoff`  
证据事实源：[`vuely-video-evidence-matrix.md`](./vuely-video-evidence-matrix.md)、[`vuely-module-route-inventory.md`](./vuely-module-route-inventory.md)、[`phase-2-project-dual-entry-workspace.md`](../ui-evidence/phase-2-project-dual-entry-workspace.md)

## 审计口径

- `OBSERVED`：视频、字幕或登录态界面中直接看到的 Vuely 行为。
- `INFERRED`：由交互结果反推的实现方式；不得写成 Vuely 源码事实。
- `OUR DESIGN`：SignFlow 因 Opportunity、双签、审计、不可变版本或安全约束新增的设计。
- `CORE BLOCKER`：当前就会让主纵向流程失真、无法持久化或无法继续。
- `CORE FOLLOW-UP`：当前阶段的最薄切片可运行，但达到完整 Vuely 功能深度前必须补齐。
- `PERIPHERAL`：不阻断主流程，可在纵向闭环后处理。

## Vuely 为什么能不用通用 Next / Confirm

`OBSERVED`：Vuely 以可重新打开的 Project 为共享上下文；用户完成一个可识别产物后，结果页直接提供下一项有业务意义的动作。例如 Survey 结果进入 Mockup，Mockup 结果进入 Calculate 或 Proposal，Proposal 结果进入 Share / Download / Edit。它不是靠一个全局 wizard step index 串联页面。

`INFERRED`：串接关系来自 `Project → Sign → Survey evidence → SignConceptVersion → QuoteVersion → ProposalVersion` 的产物引用和完成状态。横向导航用于重新进入工作区，不是一次性提交顺序。

`OUR DESIGN`：SignFlow 沿用“共享 Project 上下文 + 产物驱动 + 结果页直接衔接”，同时把八个完整性检查点保留在后台；前台只显示 `Details → Survey → Mockups → Proposal`，签约后动态出现 `Handoff`。任何阶段都不得重新添加通用 `Next`、`Continue` 或阶段级 `Confirm`。

## 逐能力核对

| 能力 | Vuely 证据 | SignFlow 当前真实状态 | 分类 | Owner / 解除条件 / 下一验证 |
| --- | --- | --- | --- | --- |
| 两种 Project 入口 | `OBSERVED`：Projects 有独立 New Project；项目不是 Opportunity 的附属对象。 | `OUR DESIGN`：手工、Opportunity conversion、CRM import 共用 `createProject(command)`；本地合同通过。真实云端 `20→1` 尚无回传。 | `CORE BLOCKER`（G2 云端） | Product Owner / 应用基础 migration 后返回 20 次转换=`1` Project + `1` active link / 运行 G2 cloud template。 |
| 地址搜索与卫星图 | `OBSERVED`：可输入地址或商户名，选择结果后自动显示卫星图。 | 用户输入完整地址后会加载真实 Google satellite embed；没有伪坐标。当前“Find address”不调用 Places/Geocoding，也不会返回可确认的真实地点候选或持久化经纬度。 | `CORE FOLLOW-UP` | Phase 2/Map owner / 接入经批准的 Google Places/Geocoding，保存 provider place id + coordinates + normalized address / 地址、商户名、歧义结果 E2E。 |
| 多 Sign pin 与左上编辑器 | `OBSERVED`：地图可放多个 pin；左上浮层逐行编辑 name/color/shape/border/pin label。 | 已按合同实现；每张 map 保存独立 normalized placement；真实创建命令可持久化 satellite placements。 | 本地已覆盖；云端待证 | Phase 2 / 基础 migration catalog 与真实 reopen 证明 / 创建后重开核对 pins 与字段。 |
| Add Map 与已有 Signs | `OBSERVED`：文件选择器上传室内图/floor plan，并把已有 Signs 放到附加地图。`INFERRED`：同一 Sign identity 在每张二维 map 上有独立 placement。 | 本地实现已完成认证上传、PNG/JPEG/WebP/6 MB 校验、SHA-256 内容地址、tenant-scoped private Storage、短时签名读取，以及上传→创建→重开同一 floor plan 与 placements；`G2-01A` 通过。远端 migration、bucket 设置和真实资产/跨租户证据未回传。 | `CORE BLOCKER`（云端启用） | Product Owner / 手工应用 `20260919143000_project_map_assets.sql`、创建 private `project-maps` bucket，并运行 `G2-CLOUD-04` / 回传上传=`1`、重开=`1`、跨租户读取=`0`。 |
| Contacts / Surveyors / Notes | `OBSERVED`：Primary Contact、Additional Contacts、组织成员 Surveyor 与通知、Project Notes。 | Primary/Additional Contacts 与 Notes 进入统一创建命令；Surveyor 当前仅接收 user UUID，没有成员选择器和通知任务。 | `CORE FOLLOW-UP` | Phase 2/4 / 真实 active membership picker + assignment/outbox notification / 非成员拒绝、指派重开、通知幂等。 |
| Project Workspace 持久重开 | `OBSERVED`：Project 可从列表重开，顶部阶段导航，下方详情/地图双列；无左侧步骤栏或右侧 Activity 栏。 | 已实现统一壳层、详情/地图、内联 Recent changes、4+1 动态导航；不使用浏览器假成功。 | `CORE BLOCKER`（workflow migration） | Product Owner / 手工执行 `20260919111000_project_workflow_actions.sql` 并返回 catalog +真实 reopen 证据。 |
| Survey | `OBSERVED`：手机照片、general/sign-specific checklist、进度、增强、Square-up、core/extra measurements、单位、安全 surveyor link。 | 2026-09-21 当前 diff 已实现真实照片上传、不可变 PhotoVersion、内容 hash、site conditions、二维参考线、真实长度、校准误差与 `VISUAL_ONLY/FIELD_CALIBRATED` 门；本地测试/E2E 通过。完整 checklist、安全 surveyor link、离线/断点上传、EXIF 与完整透视 square-up 尚未实现；云端 migration/bucket 待 Product Owner 手工启用。 | `CORE FOLLOW-UP`（Phase 4） | Survey owner / 补齐 checklist、mobile/offline、safe link、homography 与现场试采；Product Owner 执行 migration/bucket / 真实上传重开、跨租户拒绝、弱网与实拍精度门。 |
| Cleanup 与 Mockup | `OBSERVED`：照片 cleanup、artwork/text、sign-type spec、placement/scale、day/night/dimensions、Edit/Refine 与 iterations。 | 2026-09-21 当前 diff 已实现真实 ArtworkVersion、front-lit channel letters + raceway、确定性 placement、DAY/NIGHT/校准 DIMENSIONS、版本化 Edit/Refine、人工 ACCEPT/REVISE 与 pricing-ready 引用；不再用 concept name 冒充产物。FLUX/Gemini 仅有 provider/policy 合同；未评测/无凭据时明确禁用，mask editor、cleanup worker、保护区漂移 QA、100 图评测尚未完成。 | `CORE FOLLOW-UP`（Phase 5） | Mockup owner / 实现 mask/editor/executor/QA 与 100 图固定评测；Product Owner 只在评测后启用 provider / 真图 cleanup→render→accept、hash 冻结、结构漂移拒绝与 fallback 证据。 |
| Pricing | `OBSERVED`：从 Mockup Calculate，组织价表、range/detail、override。 | Proposal 页面目前只接受一个 cents 总额并追加 `pricing_frozen`；没有确定性 line items、税费、margin、规则版本或 QuoteVersion。 | `CORE FOLLOW-UP`（Phase 6） | Pricing owner / deterministic PricingPolicy + QuoteVersion + fixtures / 金额、税费、版本与 override 测试。 |
| Proposal | `OBSERVED`：Quick/Custom builder，选择 signs/concepts/maps/drawings/pricing，Web/PDF，多 Proposal，可继续 Edit/Share/Download。 | 当前命令只冻结总价并记录 published event；没有 ProposalVersion、模板渲染、Web/PDF 或分享。 | `CORE FOLLOW-UP`（Phase 6） | Proposal owner / 不可变 ProposalVersion + client page/PDF + content hash / 发布后修改必须新版本。 |
| Seller + Client signatures | Vuely 视频只证明 Proposal/Client Pages，未证明完整双签内部实现。 | `OUR DESIGN`：客户可接受 Proposal 必须有 Seller 与 Client 两个授权签名；价格/条款/Concept hash 变化使原签名失效。当前没有签名 ceremony UI/API，不能生成 `agreement_executed`。 | `CORE FOLLOW-UP`（Phase 7） | Signature owner / 双方身份、intent、consent、签名 hash、不可变 executed agreement / 双签与失效 E2E。 |
| Production Handoff | Vuely 视频未展示签约后的生产交接页。 | `OUR DESIGN`：只有真实 `agreement_executed` 才出现 Handoff；release RPC 会拒绝提前释放。当前没有签名入口，因此正常 UI 尚无法解锁。 | `CORE FOLLOW-UP`（Phase 8） | Handoff owner / executed agreement 连接冻结 concept/quote/proposal 与 manifest / 错版本、缺签名、重复 release 全部拒绝。 |
| Opportunity shortlist | Vuely 无等价模块。 | `OUR DESIGN`：只取近期有限来源页，资格过滤后分页、筛选、排序、当前结果 CSV；详情直接展示发布时间、申请决定、来源状态、工作流状态、机构、编号、观测时间与原始链接。运行时不导入测试 fixture。 | 当前实现已覆盖 | Phase 1 / 真实来源质量门与云端权限仍按 G1 单独验收。 |

## 当前主链结论

```text
Landing（已验收终稿）
  → Opportunity shortlist 或 Manual New Project
  → Project（本地实现；云端基础 migration 需 catalog 证据）
  → Survey / Concept / Proposal 事件（本地实现；workflow migration 待人工执行）
  → Signatures（未实现）
  → Handoff（命令边界已实现，但无真实 executed agreement 入口）
```

Phase 2 当前不能写成 `DONE/GO`：本地 UI、应用服务、schema 合同和非云端 E2E 已通过，但基础 migration 的 catalog 证据、workflow migration、真实 `20→1`、双租户拒绝、100 次 p95 以及 Product Owner runtime acceptance 尚未闭合。后续 Phase 4–8 的功能深度属于已识别的主链工作，不得用当前最薄事件表单冒充 Vuely 完整 Survey、Mockup、Pricing、Proposal、Signature 或 Handoff。

### 2026-10-01 Phase 2 address/map gap update

- `OBSERVED` gap closed locally: New/Edit Project share a Vuely-aligned address candidate list and selected addresses resolve to structured US site fields plus coordinates.
- `INFERRED` gap closed locally: stale autocomplete responses are cancelled/cleared, initial persisted values do not consume provider quota, and a stale post-save Project projection cannot move a Sign back to its old coordinate.
- `OUR DESIGN` gap closed locally: authenticated server proxy, session-token lifecycle, minimal field masks, attribution, manual-entry degradation, and fail-closed membership checks.
- Map state now distinguishes persisted placements from genuinely unplaced historical Signs. Persisted pins render at every saved map coordinate and survive reopen; unplaced records require explicit placement rather than being assigned a synthetic lower-left coordinate.
- External gate remains: the Product Owner must provide/restrict a valid Google Cloud key, enable Places API (New), confirm billing/free-cap budget alerts, and run one authenticated live candidate selection. No new database migration is required by this correction.

## 非阻断项

- Vuely Dashboard KPI、Recent Activity、Needs Attention 属于事件聚合消费面；在主纵向闭环可运行前不应抢占关键路径。
- Artwork Library 的 SVG parts editor、多个 sign-type 深度配置、Proposal Template library 和 Pricing Settings 全量配置重要，但分别归属后续专业阶段，不阻断 Phase 2 双入口本身。
- 视觉微调、营销文案和落地页重做不在本轮范围；已验收落地页必须冻结复用。
