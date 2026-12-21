# Vuely 视频逐帧 UI Evidence Baseline

**状态：** `IN_REVIEW — AWAITING PRODUCT OWNER WRITTEN ACCEPTANCE`  
**取证日期：** 2026-09-26  
**范围：** 仅建立登录态应用重构的视觉/交互证据合同；本阶段未修改 `apps/web`、数据库 schema、真实命令、云端权限或任何外部副作用。

## 1. 证据结果

- `OBSERVED`：19/19 段本地录屏均已逐帧解码；共处理 `81,810` 帧，按容器时长与平均帧率估算为 `81,862` 帧，总覆盖率 `99.94%`。各视频覆盖率均为 `99.75%–100%`，差异来自可变帧率与容器时长取整。
- `OBSERVED`：感知差分、锚点 dHash 与最长 15 秒强制切片得到 `1,085` 个稳定复核状态；每个状态保留开始/结束帧、时间戳和代表帧。
- `OBSERVED`：78 张批次 contact sheet 已抽查；状态涵盖 shell、列表、表单、地图、弹层、loading、生成中、结果、编辑、定价、Proposal、Feedback 与移动端/PWA。
- `INFERRED`：聚类仅用于去重和定位变化点，不把相似帧合并解释为同一业务状态；业务含义仍以画面、字幕与既有 19/19 证据矩阵交叉确认。

机器可复核产物：

- [分析摘要](../../.scratch/vuely-video-library/evidence/2026-09-26-frame-baseline/SUMMARY.md)
- [逐视频 JSON 报告](../../.scratch/vuely-video-library/evidence/2026-09-26-frame-baseline/reports)
- [批次关键帧](../../.scratch/vuely-video-library/evidence/2026-09-26-frame-baseline/contact-sheets-batched)
- [分析器与任务合同](../../.scratch/vuely-video-library/README.md)
- [既有 19/19 语义证据矩阵](../research/vuely-video-evidence-matrix.md)

## 2. 录屏伪影排除合同

以下像素只属于录制环境，不属于产品 UI，后续实现不得把它们加入 DOM、素材、尺寸、响应式断点或视觉回归基线：

| 排除项 | 证据标签 | 处理规则 |
|---|---|---|
| 圆形讲解人像/摄像头气泡 | `presenter-webcam` | 相似度计算按视频区域遮罩；原始审计帧可保留，不复制到产品 |
| 黑色录制控制条、红色录制按钮 | `recorder-controls` | 不作为 floating toolbar、导航或 spacing 参照 |
| 鼠标强调圈/点击提示 | `cursor-emphasis` | 不作为 focus、selection 或 notification 状态 |
| Loom 播放/分享层 | `loom-player` | 不进入网页 chrome 或播放器设计 |
| 浏览器与操作系统栏 | `browser-chrome` / `os-chrome` | 不画进 PWA，不计入 viewport 内产品尺寸 |

`OBSERVED`：部分叠层在录制期间被拖动，原始/审计 contact sheet 因而仍可见录制条或人像。它们被明确列入负向证据；任何被叠层遮挡的区域不得用于尺寸测量。遮罩不是修图素材，也不进入产品 bundle。

## 3. 逐视频状态矩阵

| # | `OBSERVED` 的主要页面/状态 | 后续 UI 合同 |
|---:|---|---|
| 01 | Dashboard、KPI、Quick Actions、Recent Projects、Pipeline、Activity、Needs Attention | `/dashboard` 登录态首页；不改变冻结的 `/` |
| 02 | 响应式 Web/PWA、浏览器 Add to Home Screen 路径、移动底部导航 | 只实现网页内引导；不绘制 Safari/Chrome UI |
| 03 | Projects 列表、重新打开 Project Workspace | grid/list、搜索、排序、筛选与稳定项目 URL |
| 04 | New Project、地址、地图、多 Sign pin、附加地图、联系人、Surveyor、Notes | 保留独立手工 `New Project`；所有入口最终调用同一命令 |
| 05 | Artwork Library、上传、标签、项目关联、原图/矢量、物理尺寸 | 版本与 hash 可追溯，不复用录屏客户素材 |
| 06 | 移动 Survey、照片、Square-up、旋转/网格、核心/额外尺寸、单位 | 无核心参考尺寸时强制 `VISUAL_ONLY` |
| 07 | Cleanup、自由文本、多轮处理、取消 | 生成过程可取消；建筑线、门窗、Logo 几何受保护 |
| 08 | Project → Survey → Mockup → Pricing → Proposal 往返路径 | 同一 Project 上下文的最薄纵向骨架 |
| 09 | Width/Height/Area 联动、覆盖与保存 | 确定性 scene/spec state；已发布版本不可原地改变 |
| 10 | Channel Letter、材料、照明、安装、日夜、尺寸、定价 | 当前 MVP 支持项：front-lit + optional raceway |
| 11 | 多行 Text、Logo 混排、独立 Raceway | scene graph 中的独立元素和确定性变换 |
| 12 | Cabinet body/face、颜色、day/night/refine | 仅为观察证据；是否进入 MVP 需变更审批 |
| 13 | Dimensional Letter 材料、painted、mounting、颜色覆盖 | 仅为观察证据；是否进入 MVP 需变更审批 |
| 14 | Vinyl 的 artwork/text、type、W/H/sqft | 仅为观察证据；是否进入 MVP 需变更审批 |
| 15 | Channel Shape、contour、lighting、mounting、materials | 仅为观察证据；是否进入 MVP 需变更审批 |
| 16 | Edit、Refine、版本/iteration、day/night | Edit 改确定性规格；Refine 不得改变受保护几何 |
| 17 | Pricing range/detail/override、组织价表、结果 | cents、budgetary/firm、冻结 QuoteVersion |
| 18 | Quick/Custom Proposal、内容选择、方向、预览/PDF | SignFlow 自有模板；双签与 hash 失效为 `OUR DESIGN` |
| 19 | Feedback modal、Type、Priority、Subject、Description、附件、通知 | 全局入口、focus trap、关闭后焦点返回 |

## 4. 共享壳层与响应式合同

### `OBSERVED`

- 桌面为浅色、低对比度边框、固定左侧导航与紧凑顶栏；内容区使用卡片、分组表单和内联动作。
- 高频对象是 Projects、Artwork、Templates、Settings；Feedback 为全局入口。
- 移动端使用底部导航，Dashboard 的 Quick Actions 保持可达；PWA 安装来自浏览器能力。
- 操作结果通常停留在同一对象上下文，可从结果回到 Edit、Refine、Pricing 或 Proposal。

### `INFERRED`

- 下一阶段以 desktop `256px` sidebar、`48px` top bar 为初始 UI 合同；精确值须由五视口预览和 Product Owner 书面验收冻结，不能写成 Vuely 已观察的源码尺寸。
- 动效以 `100–150ms` 为初始合同；`prefers-reduced-motion` 下移除非必要位移并保留等价状态变化。
- Desktop、tablet rail/sheet、mobile bottom navigation 由单一 `ApplicationSection` 配置派生，避免三套导航漂移。

### `OUR DESIGN`

- 主导航：Dashboard、Opportunities、Projects、Artwork、Templates；Settings、Help、Account 位于次级区域。
- `/` 保持已验收落地页；Logo 返回 `/`；Home 指向 `/dashboard`。
- Project Workspace URL stage：`details | survey | mockups | proposal | handoff`；agreement executed 前隐藏 Handoff。
- Opportunities、Seller/Client 双签、签名失效、Production Handoff 未被视频完整展示，必须按 SignFlow 产品合同实现并保持该标签。

## 5. 有意差异与禁止复制

- 使用 SignFlow canonical A-06 Logo、自有文案和中性测试素材；不得复制 Vuely Logo、名称、客户 Logo、门店照片、Proposal 模板或源码。
- 视频中的通用 `Next / Continue / Confirm` 不作为 SignFlow 阶段推进按钮；结果页使用 `Generate mockup`、`Calculate price`、`Open proposal` 等语义动作。
- 真实 API 已有能力继续走现有合同；评审场景适配器只能在 test/local-review 启用，生产 bundle 与运行时不得导入 fixture、伪造成功或触发云端副作用。
- 客户 survey link、proposal client page、双签 ceremony 无内部 sidebar；token 无效、过期或越权时 fail closed。

## 6. 范围冲突与解除条件

`BLOCKED FOR LATER IMPLEMENTATION`：用户计划要求六类招牌配置，但主台账 `DEC-003` 明确 MVP 只支持 `front-lit channel letters + optional raceway`，其他类型 Deferred。视频 12–15 只能作为 `OBSERVED` 证据；把 Cabinet、Dimensional、Vinyl、Channel Shape 纳入可交互 MVP 前，Product Owner / Tech Lead 必须批准 Change Request。该冲突不阻塞共享壳层和核心 front-lit 纵向切片的下一阶段预览。

## 7. 阶段验收门

本证据阶段满足：

- [x] 19/19 视频逐帧解码并报告覆盖率；
- [x] 变化点、交互前后帧、弹层、loading 与结果状态进入聚类复核集；
- [x] 录屏伪影建立显式负向清单，原始视频保持不变；
- [x] 观察、推断、我们的设计与有意差异分开记录；
- [x] 未修改应用 UI、生产数据、schema 或外部副作用；
- [ ] Product Owner 书面接受本证据合同；
- [ ] 如要在 MVP 中实现六类招牌，批准对 `DEC-003` 的 Change Request。

在上述书面门关闭前，状态保持 `IN_REVIEW`。下一 Codex 会话才可开始“共享壳层与核心纵向骨架”，且不得在本会话提前实现。

## 8. Product Owner 要求后的实际原型实现

Product Owner 随后书面要求交付实际原型页面。当前 `apps/web` 已新增并通过构建的 `/dashboard`、`/artwork`、`/proposal-templates`、`/settings`，并扩展统一 `ApplicationShell`、移动底部导航、Light/Dark/System 偏好、Feedback dialog 及 Project Workspace 稳定 `stage` URL。冻结的 `/` 未修改，现有 Projects、Opportunities、Survey/Mockup API 与安全合同未删除。

实现与验证记录见 [Vuely-first SignFlow product prototype](../../.scratch/vuely-product-prototype/README.md)。本轮仍不引入生产 fixture、云端 mutation、通知、计费或付费生成副作用；无租户会话时使用真实权限/空态。
