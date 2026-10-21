# Phase 2 UI Evidence Map — Project 双入口与核心工作台

状态：`EVIDENCE_COMPLETE — OPTION_B_SELECTED; NEW_PROJECT_UI_CONTRACT_ACCEPTED; WORKSPACE_DETAILED_CONTRACT_ACCEPTED`
产品负责人验收：`总体结构与页面架构 ACCEPTED；2026-09-17 Product Owner 在 A/B/C 对比后选择方案 B，接受全页 New Project、结构化地址、地图左上 Sign 浮层/行内编辑、普通页面底部 actions、多地图独立 placement，以及顶部横向 workflow + details/map 双列 Workspace；随后接受 CR-008 的 4+1 动态导航：Details → Survey → Mockups → Proposal，ExecutedAgreement 后出现 Handoff，八个检查点仅保留为内部 milestone；并明确采用“共享 Project 上下文 + 产物驱动 + 结果页直接衔接”，不增加通用 Next/Confirm。所有阶段必须严格复用同一 Logo、top bar、sidebar、导航密度、色彩、圆角、焦点样式与移动端等价导航，只有主工作区内容可随阶段变化。方案 B 取代此前三栏/八项顶栏设想；manual、Opportunity conversion 与未来 CRM import 仍汇入同一工作台。2026-09-18 Product Owner 接受渲染后的方案 B 工作台详细合同：可见导航为 Details → Survey → Mockups → Proposal → Handoff；执行后的页面标题为 Production handoff；内部事件为 handoff_released。同日 Product Owner 书面通过铺满主画布后的方案 B，并新增全局应用壳层硬约束：desktop/tablet 左侧菜单固定于视口，只滚动主内容；mobile 使用固定底部导航。该验收授权本地 Tasks 1–9 实现，不授权云端 Supabase mutation。`
证据复核日期：`2026-09-18`

## 阶段边界

### 2026-10-03 Continue Survey HTML 转换补充（IN_REVIEW）

- OBSERVED：Product Owner 指定 `Downloads/stitch_ui_interface_replication (3)/code.html` 为 Continue Survey 钻取页面，要求转 React、不重新设计；同目录 `screen.png` 是图片获取失败的文本占位。HTML 含 PM checklist、Photos、三项统计、general photos 和逐 Sign 采集卡。
- OUR DESIGN / 合同必要差异：保留已经验收的 SignFlow 应用壳层；示例客户/Sign/数字替换为授权 Project 数据；未存在的 checklist/exception 数据标记未知，不伪造完成状态。新字段命令不在本轮 HTML 转换中臆造。
- 当前实现、失败复现、功能/视觉证据、待接业务范围与 owner 见 `.scratch/project-survey-reference/README.md`。页面经五视口实测；等待 Product Owner 视觉验收，不改变既有 G2/G4 云端阶段门结论。

- 本文件覆盖 `/projects`、`/projects/new`、Opportunity 单按钮转换后的 Project 去向，以及 `/projects/:projectId` 工作台。
- 本轮 2026-09-18 UI 验收授权本地 Tasks 1–9 的真实实现；云端 Supabase DDL、DML、migration、数据修正与 Auth 写入仍只可由负责人手动执行，研发代理不得执行。
- 本阶段继续使用 canonical `apps/web/public/brand/signflow-mark.svg`、现有 Vuely-first 应用壳层与 Phase 1 semantic tokens；不得复制 Vuely 品牌、文案、客户素材、模板或源码。
- 阶段切换不得替换应用壳层：Logo、top bar、sidebar 的栏目/顺序/尺寸、页面背景、导航密度、按钮与表单 token、focus ring 及移动端底部导航必须一致。阶段只替换主工作区及其产物状态；禁止为 Survey、Mockups、Proposal 或 Handoff 单独设计另一套壳层。
- `OUR DESIGN — HARD REQUIREMENT`：所有 Phase 2 页面和函数必须从已完成的 Phase 1 Opportunities 与共享应用壳层扩展并提供可用链接；不得作为孤立 demo 路由、独立导航或替代壳层实现。
- `Shop Location` 只表示订阅招牌公司的营业分店/网点；本阶段客户地址统一显示为 `Project location`，具体招牌位置显示为 `Sign location`。

## 本轮直接回看证据

### 视频 #3 — How to Navigate and Edit Projects

来源：[Loom 视频](https://www.loom.com/share/954dd62d4d0641e4abdd2acdf0e04d99)，2026-09-17 重新观看完整字幕与关键画面。

- `0:01–0:10`：Projects 是主导航对象；列表可在 card view 与 list view 间切换。
- `0:20–0:37`：项目显示 Survey Complete、In Design、Survey in Progress、Deal Closed 等状态；卡片/行展示地址、图片和更新时间，并支持 newest/oldest、status filter 与 search。
- `0:47–0:56`：卡片提供 View Project；overflow 中有 Open/Edit/Delete 等对象级动作。
- `0:56–1:18`：打开后进入可重新访问的 Project 聚合工作区，不是一次性 wizard；已完成项目用连续绿色完成标记表达阶段进度。
- `1:18–1:44`：Project Details 汇总 client name、address、primary contact、additional contacts、surveyors、notes、last updated、local sign codes 与 site survey images。
- `1:44–2:01`：工作区继续向下展示 Survey 结果、Mockups、Sign placements 与 Proposal 入口。
- `2:01–2:36`：阶段导航可直接进入 Project Details、Site Survey、各 Sign 的 Mockups 与 Proposal；每一步继续复用同一个 Project 上下文。

### 视频 #4 — Setting Up Your First Project in Vuely

来源：[Loom 视频](https://www.loom.com/share/76adf575f9b14d29a5892f119688b5ff)，2026-09-17 重新观看完整字幕与关键画面。

- `0:01–0:38`：New Project 可从多个入口进入；首屏先输入 Project/Client name 与地址，地址既可手工输入，也可按地点/商户名搜索。
- `0:38–1:17`：地址选中后自动展示卫星地图；用户可当场配置 Signs，也可稍后返回补充。
- `1:17–2:52`：用户可在地图任意放置多个 Sign pins；每个 Sign 可编辑 name、color、pin shape、border 与 pin label。
- `2:52–3:09`：Add Map 可加入室内图或其他平面图，并把已经配置的 Signs 放到新地图。
- `3:09–3:45`：表单继续收集 primary contact 的 name/email/phone，可 Add Contact；Add Surveyor 从组织成员中选择并用于通知/说明现场任务。
- `3:57–4:17`：末尾提供 Project Notes 与 Create Project；创建后所有信息仍可在 Project 工作区编辑，不把首次表单变成不可回看的单次流程。

#### 视频 #4 的可见实现细节（2026-09-17 二次逐帧复核）

- `0:01–0:18`：Vuely 使用登录态深色应用壳层；New Project 是独立全页，不是 modal。内容为居中的窄单列，顶部依次为 `Back to Projects`、页面标题/说明、`Project Details` 区块。
- `0:18–0:52`：首区可见 `Client Name`、`Project Name` 与 `Project Address`。地址可按地点/商户名搜索，也可直接输入；视频未证明 Vuely 把 city/state/ZIP 拆成独立可见字段。
- `0:52–1:17`：地址命中后，`Sign locations` 区块在同一表单列中展开。顶部有简短说明与收起 placement 的控制；其下是卫星图，地图工具条把 `Satellite` 与 `Add Map` 放在左上方。
- `1:17–1:38`：多枚 Sign pin 直接落在地图上；地图左上叠加紧凑 Sign 列表，列表行显示 pin 身份、名称与编辑动作。该列表是地图内 overlay，不是独立的常驻右侧 inspector。
- `1:38–2:52`：编辑某个 Sign 时，其列表行在 overlay 内展开；可见名称输入、pin shape 选项、颜色选择、border toggle 与 pin label 输入。选中结果同步回地图标记。
- `2:52–3:09`：`Add Map` 打开系统文件选择器，示例选择 floor plan 图片；上传图随后成为附加地图，顶部可在卫星图与自定义图之间切换，已经配置的 Signs 可放到附加地图上。
- `3:09–3:45`：地图后继续同一纵向表单。`Contact Information (optional)` 使用 Primary Contact 卡片，含 Contact Name、Email、Phone，并提供 `Add Contact`；`Surveyors (optional)` 以成员头像/姓名 chip 展示并提供 `Add Surveyor`。
- `3:45–4:17`：末尾是 `Project Notes (optional)` 多行文本域和普通页面底部的 Cancel / Create Project；视频未显示 sticky footer。Create 后进入同一 Project 聚合页。
- `4:17–4:25`：创建后的桌面工作区顶部是横向阶段进度条，可见 `Project Details → Site Survey → Sign Mockups → Proposal`；内容区当下为左右两列 Project Details 与地图。视频未观察到左侧 workflow stepper 或右侧 Activity rail。

#### 与当前保留草案的差异

- 当前草案使用“地图左侧 + 常驻右侧 Selected sign inspector”；Vuely 使用“地图内 Sign 列表，编辑行原位展开”。两者都覆盖相同配置项，但交互结构不同。
- 当前草案把 street/city/state/ZIP 显式拆分，以支持 SignFlow 的地址完整性；Vuely 可见层更像单一地址搜索/输入。该拆分必须标记为 `OUR DESIGN`，不能写成 Vuely parity。
- 当前草案使用 sticky Cancel/Create；Vuely 视频中操作位于普通页面底部。是否保留 sticky 行为属于待 Product Owner 选择的 SignFlow 可用性增强。
- 当前草案中的 Add Map 只做冻结示意并产生 `0` 上传请求；Vuely 实际打开文件选择器并导入 floor plan。真实上传必须等 UI 验收与后续数据/Storage 合同通过。
- 先前接受的“可持续重开 Project Workspace”仍由 Vuely 直接支持；但“三栏工作台”是 SignFlow 的 `OUR DESIGN`，不是视频已观察结构。Vuely 在该视频中显示的是顶部横向阶段导航与双列详情/地图。

#### 多地图与 Sign placement 的证据边界

- `OBSERVED`：Vuely 的主地图是二维 satellite view，不是视频中可确认的三维场景；`Add Map` 打开文件选择器，示例导入二维 floor plan，并允许把已经配置的 Signs 放到附加地图上。
- `INFERRED`：合理的数据边界是 `Sign` 保存共享身份（name/color/shape/border/label），`Map` 保存二维语境（satellite/floor plan/site plan/elevation），`SignPlacement` 保存某个 Sign 在某张 Map 上的独立归一化 `x/y`。视频未暴露 Vuely 的实际 schema 或源码，因此不能声称 Vuely 内部一定使用该表结构。
- `OUR DESIGN`：SignFlow 预览按上述边界演示同一 Sign 在 satellite 与 floor plan 上各有独立 placement；pin 只表达现场语境、Survey 规划和 Mockup 归属，不是测量、三维碰撞、CAD 定位或 firm quote 依据。

#### 本地交互对比稿

- 方案 A：保留最初草案，使用地图 + 常驻右侧 inspector、结构化地址字段与 sticky actions，作为对照，不视为 Vuely parity。
- 方案 B：综合稿。桌面使用地图左上 Sign 浮层列表，展开行编辑 name/color/shape/border/pin label；移动端把同一列表移到地图下方。保留结构化地址、普通页面底部 actions、多地图独立 placement，以及 Create 后顶部横向 workflow + details/map 双列 Workspace。2026-09-17 追加可操作的本地 `image/*` 文件输入与 `FileReader` 预览，文件不离开浏览器；同日追加 4+1 状态演示，协议执行前显示四项，执行后才显示轻量 `Handoff / Production package`。
- 方案 C：Vuely 功能与信息架构高保真对照稿。复刻可观察的窄单列表单、地址命中后展开 placement、地图内 Sign 列表/行内编辑、Add Map、本地图片选择、联系人/Surveyor/Notes、普通底部 actions，以及创建后的横向阶段导航与详情/地图双列；继续使用 SignFlow 品牌、自有文案和演示数据，不复制 Vuely 品牌、素材、模板或源码。
- B/C 都是本地无持久化预览；API、Supabase mutation、通知和远端文件上传均为 `0`。C 的文件读取只在浏览器本地生成预览，不传输文件。
- `DECISION — 2026-09-17`：Product Owner 选择方案 B 作为 Phase 2 正式 UI 基线。A/C 保留为对照证据，不进入实现基线；该选择不授权真实 Project 写命令、通知、远端文件上传或云端 Supabase 操作。
- `DECISION — 2026-09-17`：Product Owner 接受 [CR-008](../project-management/change-requests/CR-008-four-plus-one-project-navigation.md)。用户可见顶栏从八项收敛为四个常驻阶段，Handoff 在 `agreement_executed` 后动态出现；八个领域检查点继续保留在状态机与审计事件中。
- `DECISION — 2026-09-17`：Product Owner 要求按 Vuely 的核心串接逻辑实现：页面持续共享 Project 与当前 Sign 上下文；Survey、Mockup、Price、Proposal 与 Executed agreement 产物决定阶段状态和可用动作；结果卡直接提供语义明确的后续动作（例如 `Generate mockup`、`Calculate price`、`Open proposal`），不增加笼统的 `Next`、`Continue` 或阶段级 `Confirm`。
- `DECISION — 2026-09-17`：Product Owner 将跨阶段视觉一致性设为硬约束。全工作流只允许一个 canonical A-06 SignFlow Logo 和一套 Phase 1 应用壳层；桌面保持同一 256px sidebar/48px top bar，tablet 使用同一紧凑 rail，mobile 使用同一 Home/Opportunities/Projects/More 底部导航。阶段状态不得改变主导航信息架构。
- `OUR DESIGN — APPROVED FOR REVISION 2026-09-18`：Product Owner 指出方案 B 的 New Project 主工作区过窄、两侧空白过多，并确认改为占满应用壳层剩余画布的响应式内容区。桌面使用 `32px` gutter 与 `1600px` ultra-wide cap，tablet 使用 `24px` gutter，mobile 使用 `16px` gutter 并保持单列；New Project 与 Project Workspace 使用同一宽度规则。该确认授权修改并验证，修改后的视觉结果仍需 Product Owner 回看。
- `OUR DESIGN — ACCEPTED 2026-09-18`：Product Owner 书面通过铺满主画布后的方案 B；同时要求所有页面的 desktop/tablet 左侧应用菜单在主页面滚动时保持固定，mobile 使用固定底部导航。该规则属于共享应用壳层约束，不允许由单个阶段或路由覆盖。
- `OUR DESIGN — ACCEPTED 2026-09-18`：Handoff 不重复编辑 Proposal，而是核对 executed proposal/quote、双方签名 hash、选定 Concept、Survey evidence 与各地图 Sign placement，并执行一次 `Release to production`。它明确标记为 production input，不伪装成 fabrication/permit drawing；发布后只能用 superseding version 变更。可见第五项导航固定为 `Handoff`，执行后的页面标题固定为 `Production handoff`，后台事件固定为 `handoff_released`。
- `OUR DESIGN — ACCEPTED 2026-09-18`：Workspace 的四个常驻阶段均有独立内容状态，不允许点击 Survey/Mockups/Proposal 后继续显示 Details 造成假导航。Survey 展示 readiness checklist 与唯一下一动作；Mockups 展示 survey/reference measurement blocker 与解除条件；Proposal 在一个任务面内展示 Pricing、Publish、Agreement 三个子里程碑；Recent changes 只以内联卡片出现，不增加 Vuely 视频中未观察到的右侧 Activity rail。可恢复刷新错误保留最后成功数据并提供 Retry；只读权限保留浏览能力、禁用 edit/release，并明确指向组织管理员。预览顶部的 state/scenario selectors 仅为 Product Owner 审核工具，不进入正式产品信息架构。

## UI Evidence Map

| SignFlow route/state                                | User outcome                                      | Vuely evidence                                                                             | Label                                                     | Parity target                                                                                                          | SignFlow difference                                                                       | Visual/interaction test                                                                       | Product acceptance                |
| --------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------- |
| 全局应用壳层                                        | 在 Opportunities、Projects 与后续工作流之间切换   | 视频 #3 `0:01` Projects 主导航；视频 #4 全程相同 sidebar 与紧凑内容面                      | `OBSERVED`                                                | 256px 暖灰 sidebar、48px top bar、白/暖灰内容面、近黑 CTA、紧凑导航、低阴影；阶段只替换主工作区                        | 增加 Opportunities；使用 SignFlow A-06 Logo 与自有文案                                    | 跨 `/opportunities`、`/projects`、`/projects/new`、workspace 的 Logo/token/shell 合同；五视口 | `ACCEPTED — CONSISTENCY CONTRACT` |
| `/projects?view=grid`                               | 扫描项目、状态、地点、最近输出与更新时间          | 视频 #3 `0:10–0:37` card/list、status、address、images、updated、sort/filter/search        | `OBSERVED`                                                | Vuely-first card 密度；主身份、地址、阶段、更新时间、最近图片；固定 `New Project`                                      | 增加确定性的 blocker/next action 文本；不显示研发状态                                     | card 数据极值、keyboard open、URL filter、loading/empty/error；五视口                         | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects?view=list`                               | 用更紧凑行视图检索和继续历史项目                  | 视频 #3 `0:10–0:47` list view、search、status、newest/oldest                               | `OBSERVED`                                                | 与 grid 共用查询和对象动作；44–52px 紧凑行高                                                                           | 使用 stage + blocker 文本，不仅依赖 badge 颜色                                            | grid/list 状态保留、search/status/sort、200% zoom                                             | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects` — no projects                           | 没有 Opportunity 也能直接开始工作                 | Vuely 视频证明固定 New Project 入口；“无 Opportunity 仍可创建”为 SignFlow 产品不变量       | 入口形态 `OBSERVED`；独立创建为 `OUR DESIGN`              | 空态仍保留 page-level `New Project` 主操作                                                                             | 明确项目可手工创建；不引导用户先创建 Opportunity                                          | 空态主操作唯一、内部登录阻塞 `0`、Opportunity 前置字段 `0`                                    | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects` — filter empty                          | 理解是筛选无结果而不是没有项目                    | 视频 #3 `0:37` search/status；空态细节未展示                                               | `INFERRED`                                                | 保留 toolbar 与 `New Project`，提供 Clear filters                                                                      | 区分 `No projects yet` 与 `No results for filters`                                        | clear filters 后恢复、焦点可见、live region                                                   | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects/new` — manual                            | 不依赖 Opportunity 创建项目                       | 视频 #4 `0:01–0:38` project/client 与 address；`3:09–4:17` contacts/surveyor/notes/create  | `OBSERVED`；manual origin 为 `OUR DESIGN`                 | 同一全页表单内按 Project/location → Signs/maps → Contacts/surveyor → Notes/review 分区                                 | 顶部显示 `Manual project` 归因但不影响能力；MVP 不暴露 vertical selector                  | keyboard/mobile validation、field error focus、取消返回、preview mutation `0`                 | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects/new` — address selected                  | 确认 Project location 并查看地理上下文            | 视频 #4 `0:18–1:17` 地址搜索/手输后展示卫星图                                              | `OBSERVED`                                                | 地址字段与地图相邻；地图失败时保留手工地址                                                                             | 明确命名为 `Project location`；不称 Shop Location                                         | 搜索/手填/无坐标/map error；地址与地图 label                                                  | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects/new` — Sign pins                         | 在一个 Project location 上标记多个 Sign locations | 视频 #4 `1:17–2:52` 多 pin、name/color/shape/border/label                                  | `OBSERVED`                                                | 卫星图为主；地图内紧凑 Sign 列表，编辑行原位展开；新增/选择/编辑状态清楚                                               | 采用方案 B；Preview pins 只存本地状态；精确位置不伪装成测量证据                           | pointer + keyboard placement、44px touch target、selected state 非纯颜色                      | `ACCEPTED — OPTION B`             |
| `/projects/new` — Add Map                           | 为室内图/平面图补充额外 Sign locations            | 视频 #4 `2:52–3:09` 上传其他地图并复用 Signs                                               | `OBSERVED`                                                | Add Map 为次级动作，既有 Signs 可在每张地图保存独立 placement                                                          | 产品预览只在浏览器内读取本地示例文件，不远端上传；真实 Storage 接入须另行验收             | 无文件/错误文件/取消；preview upload request `0`                                              | `ACCEPTED — OPTION B CONTRACT`    |
| `/projects/new` — Contacts/surveyor                 | 保存主要联系人、其他联系人和现场负责人            | 视频 #4 `3:09–3:45` primary contact、Add Contact、Add Surveyor/notify/instructions         | 联系人/选择形态 `OBSERVED`；email-only roster 为 `OUR DESIGN` | Primary Contact 优先；additional contacts 渐进披露；Surveyor 从组织 roster 选择                                          | Owner/admin 只手工添加邮箱；不邀请、不建 Auth 用户、不通知、不授予登录                    | email/phone validation、Add/Remove contact、active/disabled roster、notification `0`           | `IN_REVIEW — REAL COMMAND`        |
| `/projects/new` — Create command                    | 验证完整表单并进入可重开的真实工作台              | 视频 #4 `3:57–4:17` notes、页面底部 Cancel/Create Project、创建后可继续编辑                | 可见结构 `OBSERVED`；真实持久化为 `OUR DESIGN`             | 普通页面底部提供 Cancel 与唯一 Create Project；复用统一 `createProject(command)`                                       | 保存失败保持输入并 fail closed；不显示假成功                                              | submit focus、稳定 idempotency、contacts/notes/roster payload、成功后真实 Project URL          | `IN_REVIEW — LOCAL E2E`           |
| Opportunity → Project preview                       | 单击唯一按钮后进入相同能力的 Project 工作台       | Phase 1 已接受单按钮合同；视频 #3 `0:56+` 证明统一 Project 去向                            | 转换按钮为 `OUR DESIGN`；workspace 为 `OBSERVED`          | 成功后同一位置显示 `Open project`，目标工作台与 manual 一致                                                            | 无 modal、创建前字段 `0`；preview provenance 只读；真实转换未接入                         | 可见转换操作 `1`、同源 mutation `0`、manual/conversion workspace parity                       | `ACCEPTED — UI + LOCAL E2E`       |
| `/projects/:projectId` — Details                    | 重新打开项目并查看/编辑聚合信息                   | 视频 #3 `0:56–1:44`；视频 #4 `4:17`                                                        | 字段/层级 `OBSERVED`；事务命令为 `OUR DESIGN`              | Project identity、address/map、contacts、surveyors、notes、updated、codes；长弹窗保存后重读 server projection         | 增加只读 origin attribution；更新不改变 workflow 或不可变 Proposal/Signature/Handoff      | direct URL、五视口长弹窗、PATCH/reopen、version conflict、Escape/focus return、Reduced Motion  | `IN_REVIEW — REAL COMMAND`        |
| `/projects/:projectId` — workflow navigation        | 理解完成、当前、可用与阻塞阶段并直接进入          | 视频 #3 `1:04–2:36` green completion markers 与 Details/Survey/Mockups/Proposal navigation | 四阶段 `OBSERVED`；Handoff/内部 milestone 为 `OUR DESIGN` | 四个常驻阶段 Details → Survey → Mockups → Proposal；ExecutedAgreement 后动态加入 Handoff；阶段内保留八个内部 milestone | Pricing/双签归入 Proposal 用户任务面但领域边界不合并；blocked 展示 checklist              | keyboard navigation、执行前 `4`/执行后 `5`、blocked reason、非纯颜色、Reduced Motion          | `ACCEPTED — CR-008`               |
| `/projects/:projectId` — artifact-driven continuity | 不靠 Next wizard 串接任务，而由已产生产物直接继续 | 视频 #3 `1:44–2:36` 同一 Project 内展示 Survey、Mockups、Sign placements 与 Proposal 入口  | 核心连续性 `OBSERVED`；具体状态推导为 `OUR DESIGN`        | 持续显示 Project/active Sign；产物决定 completed/current/blocked；结果页直接显示语义动作                               | 无通用 Next/Confirm；Phase 2 从 Phase 1 Opportunities 与共享应用壳层扩展，不得为孤立 demo | Survey→Mockup、Mockup→Price/Proposal、agreement→Handoff；错误目标 `0`                         | `ACCEPTED — 2026-09-18`           |
| `/projects/:projectId` — production handoff         | 签约后核对并释放唯一正确的生产输入版本            | Vuely #3/#4 未展示签约后生产交接页面                                                       | `OUR DESIGN`                                              | `ExecutedAgreement` 后才出现第五项 `Handoff`；页面标题为 `Production handoff`；单页核对冻结输入并执行 release          | 明确排除 fabrication/permit drawing；release 后变更必须新建 superseding 版本              | 执行前 `4`/执行后 `5`、深链阻塞、manifest lineage、release 幂等、发布后静默变化 `0`           | `ACCEPTED — 2026-09-18`           |
| loading/error/permission states                     | 区分加载、无数据、权限不足和故障                  | 视频 #3 有持久对象/状态；具体异常状态未展示                                                | `INFERRED` + `OUR DESIGN`                                 | 等形 skeleton；保留已知内容；错误提供 retry/trace ID                                                                   | 未认证可浏览冻结 demo；真实数据/命令 fail closed                                          | console/page error `0`、retry 有界、permission mutation `0`                                   | `ACCEPTED — UI + LOCAL E2E`       |

## 动效与响应式证据边界

### 2026-10-03 Project 概览与共享 Sign 标识增量

- `OBSERVED`：用户所附截图明确指定标题右侧状态/overflow 对齐、Details-only 的三个依赖备注、未完成/已完成 Survey 菜单和主按钮，以及地图 palette 中可编辑的 Sign 编号位置；不改变既有应用壳层和白天主题。
- `OUR DESIGN / 用户明确要求`：Project 统一用当前 Client Name 作为可见标题（独立 Project name 保留为 fallback）；Sign 的数量、color/shape/border/pinLabel 由同一个 editor state 驱动，Mockups 概览和流程菜单复用地图 `SignPinIcon`，不再硬编码红色圆形 S1。四种形状同场景字号相同，水滴沿用用户提供的轮廓。
- `OUR DESIGN`：未完成 Survey 显示 Continue Survey / Review Draft / Edit Survey Checklist，完成后显示 View Survey Results / Edit Survey / Edit Survey Checklist。节点备注根据已有真实产物推导，不把 UI 文案变化当作业务完成。
- `OUR DESIGN`：双击 leading pin label（键盘 F2）原位编辑，Enter 经已有 metadata command 确认并收起，Escape 取消；New/Edit 继续共用组件，创建时编号进入现有 create payload。未放置草稿可计入当前规划数量但明确标记未保存，不允许对不存在的持久 Sign 生成 Mockup；旧投影刷新不得覆盖未确认的最新 metadata 意图。
- 当前 diff 测试/截图、红绿记录、人工接受边界见 [sign-appearance-sync](../../.scratch/phase-2-project-dual-entry/sign-appearance-sync.md)。新视觉仍 `IN_REVIEW`，代理云端写入为 `0`，本轮不需要新增 migration。

### 2026-10-01 Sign placement persistence correction

- `OBSERVED`：Vuely Project 地图支持多个 Sign pin，并允许在地图中调整位置；Sign 是可重开的 Project 工作对象。
- `INFERRED`：地图 pin 刷新后仍存在需要持久化 `Sign + map placement`，而不能依赖浏览器内存状态。
- `OUR DESIGN`：地图入口原子保存 Sign 与 placement；拖动/键盘移动 upsert 同一 `(organization_id, sign_id, map_id)` 记录。没有 placement 的历史 Sign 在地图内显示为 `Unplaced`，不编造坐标，用户可显式放置。
- 有意差异：当前阶段不自动删除或覆盖其他 Sign；删除仍需单独审核的 destructive command。
- 自动验收：`map Signs survive refresh, keep every prior Sign visible, and persist moves` 覆盖刷新、多 Sign、历史未定位 Sign 和移动后的再次刷新。

### 2026-10-01 Sign palette、Add Map 与内联编辑复刻

- `OBSERVED`：用户提供的关键帧显示地图左上角默认是窄竖向 Sign palette；选中项使用红色水滴 pin 和居中的 `S1/S2`，未选中项显示紧凑编号，底部保留 `+`。悬停后横向展开 Sign 名称、编辑/删除入口与 `New Sign`；`Add Map` 使用较大的 `+` 和 `16px` 文案，悬停/聚焦后提供 `Add Sign`。
- `OBSERVED`：双击 Sign 名称或点击铅笔图标后，当前行原位展开名称输入、颜色 swatches、形状和边框选项；编辑不会跳出地图上下文。地图 pin 的默认水滴轮廓与 palette 使用同一个图形，编号固定在水滴圆头视觉中心。
- `OUR DESIGN`：New Project 与 Project Details 复用同一个 `SignMapEditor`、同一个拖动状态机和同一个 pin SVG。New Project 中名称/颜色/形状/边框写回 Project create payload；已持久化 Project 的位置变化走版本化 placement command。四种可见形状为 `WALL / MONUMENT / PYLON / DIAMOND`，分别映射为 pin / square / circle / diamond；数据库枚举通过前滚 migration 显式扩张。
- `OUR DESIGN`：Project Details 在 mutation 成功后保留 optimistic placement，直到 server projection 返回相同坐标才解除，避免紧随写入的陈旧读模型让 pin 回弹。坐标 mutation 失败时保留明确错误和 trace，不伪造保存成功。
- 有意差异：已持久化 Sign metadata update/delete 由 SignFlow 自有的版本化、tenant-scoped、幂等且可审计命令实现；有下游不可变 Survey/Mockup 产物时数据库外键继续 fail closed，不级联删除证据。
- 当前 diff 自动证据：`G2-01A/G2-01B/G2-01C/G2-01D` 浏览器回归 `4/4`，覆盖创建坐标重开、拖动坐标刷新、草稿删除和持久化删除；Project Sign 定向 Vitest `69/69`；Sign placement/management DB contract `7/7`；Web TypeScript、migration validation 与 diff whitespace check 均 exit `0`。折叠 palette、左下缩放列均为 `38px` 宽，Satellite/Add Map/全屏均为 `38px` 高，全屏为正方形；E2E 用实际 `getBoundingClientRect()` 校验，误差上限 `1px`。云端执行 `20261001171000_project_sign_management_commands.sql` 前，真实 metadata update/delete/DIAMOND 仍标记 `UNVERIFIED / IN_REVIEW`。

### 2026-10-01 地址联想与地图回跳修正

- `OBSERVED`：视频 #4 `0:18–1:17` 显示 Project Address 可按地点/商户名搜索并从候选清单选择；选中后同一表单展示地图。地图上的多个 Sign pin 位于各自的实际地图坐标，而不是页面左下角的普通列表。
- `INFERRED`：候选必须使用可取消的延迟请求与 session token；选中后需要解析结构化 US 地址和经纬度。已保存位置在刷新后的短暂陈旧投影中不得覆盖用户刚移动的新位置。
- `OUR DESIGN`：New/Edit Project 复用一个 accessible combobox，经组织成员认证的同源 server route 调用 Google Places API (New)，仅请求所需字段；输入变化立即清除旧候选，选中后保存 address components + latitude/longitude。Provider 不可用时保留手工输入，不伪造候选或坐标。
- `OUR DESIGN`：有真实 placement 的所有 Sign 直接渲染在其 `mapId/x/y` 位置。历史数据若从未保存 placement，只显示地图内 `Position required` 定位标记，用户显式放置后持久化；不在左下角堆叠，也不编造历史坐标。
- Google 合同：Google 不提供无限、免 key 的 Places Autocomplete。需要 Google Cloud API key、启用 Places API (New) 和 billing。2026-09-10 官方价格表显示 Autocomplete Requests (New) 与 Place Details Essentials 均有每月 10,000 个免费 billable events 上限，超额按 SKU 计费；实现使用 session token、field mask 和 Google Maps attribution，并只在用户实际输入后调用以保护额度。
- 本轮自动证据：地址/provider/乐观位置单测保持通过；Web Vitest `343` passed + `2` cloud-only skipped；TypeScript、定向 ESLint 与 Next production build 均 exit `0`。地图用例直接证明纯 hover 几何不变、按下松开未越过 `4px` 不写入、当前与刷新后的历史 Sign 都可拖动保存、无坐标历史 Sign 可落点并刷新恢复。真实运行页五视口横向溢出 `0/5`、console error `0`。
- 实际 provider 诊断已更新：服务端私有 `GOOGLE_PLACES_API_KEY` 已写入 git-ignored `apps/web/.env.local`；在不输出 key、候选全文或用户数据的前提下，直接调用 Places API (New) Autocomplete 返回 HTTP `200` 和 `5` 条候选。New/Edit Project 复用同一 `ProjectDetailsFields → ProjectAddressAutocomplete` 路径；公开访客仍按安全合同得到 `401` 和手工输入回退，只有已验证 active member 才可通过同源 route 使用真实候选。
- 数据库影响：本轮不新增 schema/migration；复用已经存在的 Project address/lat/lng 与 Sign placement 持久化合同。代理云端写入 `0`。

### 2026-10-01 New Project 行内 Sign locations 实现证据

- `OBSERVED`：附图与视频 #4 `0:52–1:17` 都显示地址选定后在同一表单内展开 `Sign locations`，默认从一枚 Sign 开始；标题区包含缩略图、说明与收起控制，地图工具条包含 Satellite / Add Map，地图左上是紧凑 Sign 控件。
- `INFERRED`：默认 S1 必须使用确定性 map-relative placement，且进入 Create command 前与联系人、Surveyor、Notes 保持同一草稿生命周期；修改地图或 Sign 后需要刷新 idempotency intent key，避免旧意图重放覆盖新草稿。
- `OUR DESIGN`：New Project 保持 Product Owner 指定的白天模式。输入或选择可解析地址后初始化居中 S1；用户可隐藏/展开地图、选择/编辑 Sign、点击或键盘移动 placement、增加 Sign / Map。创建请求继续复用统一 `createProject(command)`，携带 maps、signs 与每张地图的 placement；没有新增 schema、fixture 或云端副作用。
- 实现截图：`.scratch/new-project-sign-location/new-project-sign-locations-final-1440x900.png`。桌面实测默认 pin 从 `left: 50%` 经 ArrowRight 变为 `51%`；编辑菜单、Hide/Show placement 均可用。`1440×900`、`1280×720`、`768×1024`、`390×844`、`360×800` 的横向溢出均为 `0`，pin 保持可见，console error 为 `0`。

### 2026-09-30 当前实现增量

- `OBSERVED`：附图中的 Edit Project 长弹窗字段、顺序、文案、白色表面、圆角、细边框、辅助文字及底部动作已落到真实 `/projects/:projectId`。
- `INFERRED`：为保证长表单可用，字段区域独立滚动、footer 固定可见，Esc 关闭并把焦点还给 Edit；五视口横向溢出 `0/5`、console/page error `0/5`，Reduced Motion 入场时长 `<=0.01ms`。
- `OUR DESIGN`：Project Details 使用 tenant-safe、versioned、idempotent PATCH；组织 Surveyor 是 owner/admin 手工维护的 email-only roster，不发送邀请/通知且不创建 Auth 用户。
- 自动证据：Project 合并 E2E `28/28`、Web Vitest `325`、Vertical Vitest `82`、数据库静态/迁移合同 `39`、TypeScript/ESLint/workspace verification 均通过。
- 仍开放人工门：负责人审核并 forward-apply `20260930110335_project_details_and_surveyor_roster.sql`，随后运行 `supabase/tests/project_details_management.contract.sql`。代理云端写入 `0`；阶段保持 `IN_REVIEW`。

- Vuely 视频 #3/#4 的壳层和控件反馈克制，没有观察到大型页面动画或弹跳；精确 `100–150ms` 仍属于现有 SignFlow 设计 token，而不是本轮新测出的 Vuely 源码事实。
- Desktop 保留 sidebar、top bar、toolbar 和高密度 card/list；tablet 收为 icon rail；mobile 使用 Home、Opportunities、Projects、More 底部导航，并把表单分区改为单列。
- Project Workspace 在桌面显示四个常驻阶段，执行后动态显示 Handoff；mobile 改为顶部当前阶段与可展开阶段列表，不横向压缩四到五项。
- `prefers-reduced-motion: reduce` 时取消页面位移、step 状态过渡、pin scale 和 skeleton pulse；完成/阻塞仍用文本与图标表达。

## Phase 2 UI 预审门

- [x] `/projects`、`/projects/new`、Opportunity conversion destination、`/projects/:projectId` 及关键状态已映射。
- [x] 所有 Vuely 对齐声明均引用视频 #3/#4 的直接时间点；未标记推断数为 `0`。
- [x] Product Owner 于 2026-09-17 选择方案 B，接受 `Projects 列表 → 全页 New Project 表单 → 可持续重开的 Project Workspace` 作为总体结构。
- [x] Product Owner 于 2026-09-17 接受桌面/移动页面架构、Projects 路由级内存预览数据流和统一工作台；原八项顶栏批准已由 CR-008 的 4+1 动态导航取代。该批准不授权真实写入。
- [x] Product Owner 于 2026-09-17 选择方案 B：使用地图左上 Sign overlay、普通页面底部 actions，以及顶部横向 workflow + details/map 双列 Workspace；该决定取代此前三栏 Workspace 设想。
- [x] Product Owner 于 2026-09-17 接受 4+1 动态导航：Details、Survey、Mockups、Proposal 常驻，ExecutedAgreement 后出现 Handoff；八个检查点仅作为内部 milestone/blocker。
- [x] Product Owner 于 2026-09-17 接受“共享 Project 上下文 + 产物驱动 + 结果页直接衔接”，并明确不使用通用 Next/Confirm 串接阶段。
- [x] Product Owner 于 2026-09-17 将全阶段壳层一致性写为硬约束：canonical Logo、top bar、sidebar、导航密度、semantic tokens、focus 样式和移动端等价导航不得因阶段变化。
- [x] 方案 B/C 本地交互稿均使用地图左上 Sign 浮层列表与行内编辑；可见 name/color/shape/border/pin label，移动端同一列表移到地图下方。
- [x] 方案 B/C 在 `736×900` 与 `360×800` 抽查均为横向溢出 `0`、console warning/error `0`；Create 后 Workspace 可见，B 的 satellite/floor-plan 独立 placement 已验证。该抽查不替代最终五视口门。
- [x] 更新后的方案 B 在 `1440×900`、`1280×720`、`768×1024`、`390×844`、`360×800` 五视口自动检查：New Project 与执行后的 Handoff 横向溢出均为 `0/5`；默认可见阶段均为 `4/5`，执行后均为 `5/5`；Handoff 内容页均可见，console warning/error 为 `0`。Add Map 的 DOM 合同为 `accept="image/*"`，实现仅使用 `FileReader.readAsDataURL`；当前 in-app browser 自动化未能接管系统 file chooser，实际选图仍列为人工预览项，不将代码检查冒充完整交互通过。
- [x] 方案 B 键盘抽查前十个焦点依次覆盖 Back、项目字段、地址搜索/结构化字段、Satellite 与 Add Map 文件输入；每个焦点均有可见 `solid` outline。预览包含 `prefers-reduced-motion: reduce` 位移/transition 禁用合同；完整键盘任务流与 Reduced Motion 浏览器仿真仍留在最终验收门。
- [x] Survey、Mockups、Proposal 导航均验证只显示对应内容视图；Details 不再残留。Refresh failed 显示保留最后数据的 Retry alert；View only 禁用 Edit/Release 且不隐藏项目内容；两种场景 console warning/error 均为 `0`。Recent changes 位于内容区内联卡片，右侧 Activity rail 数为 `0`。
- [x] 更新后的方案 B 使用 canonical A-06 Logo 与 Phase 1 壳层；五视口检查均只有 `1` 个 canonical Logo，desktop sidebar/mobile bottom nav 按断点互斥，横向 overflow 与 runtime/console error 均为 `0/5`。Survey 结果直达 Mockups，Mockup 产物直达 Pricing/Proposal，执行协议后才显示 Handoff。
- [x] 方案 B 宽度修订已实现：`1440×900` / `1280×720` 主画布两侧 gutter 为 `32px`，`768×1024` 为 `24px`，`390×844` / `360×800` 为 `16px`；New Project 的 `formWidth / mainWidth` 五视口均为 `1.00`，Workspace 复用同一 `1600px` cap，横向 overflow、console/page/runtime error 均为 `0/5`。
- [x] 固定导航合同已在可滚动 New Project 页面验证：`1440×900`、`1280×720`、`768×1024` 的 sidebar 在滚动 `650/830/526px` 后 `top` 仍为 `0` 且 computed position 为 `fixed`；`390×844`、`360×800` 的 mobile nav 在滚动 `1534/1578px` 后 `bottom` 仍分别为 `844/800`，五视口位置偏移失败为 `0/5`。
- [x] 本地预览 canonical Logo 已从 `href="#"` 改为 `http://127.0.0.1:4173/`，并使用 `target="_top"` + `allow-top-navigation-by-user-activation` 保证受限预览 iframe 只在用户点击时执行顶层跳转；Playwright 实际点击后顶层 URL 为 `http://127.0.0.1:4173/`。真实应用继续使用共享 `NEXT_PUBLIC_SIGNFLOW_LANDING_PAGE_URL` 合同及相同本地 fallback，Task 5 必须用 Opportunities + Projects 集成测试证明两处一致。
- [x] Product Owner 接受 New Project 表单/地图 UI 合同与方案 B 的有意差异。
- [x] Product Owner 于 2026-09-18 接受渲染后的方案 B Workspace 详细状态、blocker、activity 与 error/testing 合同；可见标签为 `Handoff`、页面标题为 `Production handoff`、内部事件为 `handoff_released`。
- [x] 可操作 preview 完成，真实 Project mutation、云端写入、通知和文件上传请求均为 `0`。
- [x] 1440×900、1280×720、768×1024、390×844、360×800 五视口截图完成；横向溢出 `0/5`，console/page error `0/5`。
- [x] 真实应用 G2-06 已在本机 Chrome 验证 Sign 编辑器五类控件可见/可聚焦、缺失必填项后焦点移至首个错误字段、单一 `h1`/无重复 id/无未命名关键控件，并在 `prefers-reduced-motion: reduce` 下确认 animation/transition duration `<=0.01ms`；关键路径阻断项 `0`。
- [x] Product Owner 于 2026-09-18 书面接受铺满主画布后的方案 B 视觉结果，并将固定侧栏/移动底栏提升为所有页面的共享壳层硬约束。
- [x] Product Owner 于 2026-09-18 的书面验收授权本地 Tasks 1–9 进入真实实现；任何云端 Supabase mutation 仍须负责人手动执行。
