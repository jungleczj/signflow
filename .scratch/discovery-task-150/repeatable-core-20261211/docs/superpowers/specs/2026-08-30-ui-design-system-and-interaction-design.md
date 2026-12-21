# SignFlow UI Design System 与动效设计规范

**状态：** Landing page implementation in product review  
**版本：** 1.2  
**日期：** 2026-08-30  
**适用：** SignFlow Web/PWA、客户 Proposal Page、外部 Survey  
**方向：** Vuely 登录态产品视觉与轻动效为第一基准；Linear/Stripe 仅补充 Vuely 未覆盖的可用性细节，不形成另一套可见风格

## 1. 证据边界

- **OBSERVED / 已观察：** 2026-08-30 登录态 Vuely 当前 UI 再核验：256px 浅暖灰 sidebar、48px 顶栏、系统字体、白/暖灰内容面、黑色主 CTA、6–8px 圆角、低阴影、32–40px 控件、卡片/筛选/骨架屏、浅灰选中态和 100–150ms 过渡；与此前 19/19 视频、路由和关键帧证据一致。
- **INFERRED / 实现推断：** Vuely 的动画主要依靠 CSS transition、skeleton 与 dialog/sheet 组件；未观察到大型品牌动画、复杂页面转场或高频弹跳。
- **OUR DESIGN / 我们的设计：** 本文件的精确 token、组件状态、断点、动画曲线、Opportunity/Client Page 扩展和验收阈值。它不是 Vuely 像素级复制。

禁止复制 Vuely logo、名称、插画、缩略图、文案、专有模板和源代码。可借鉴的是工作流层级、信息密度、交互节奏和成熟 SaaS 模式。

### SignFlow 品牌标记

- 2026-09-07 产品负责人选定 `A-06`：圆角上横带、中央负空间与向右下方延伸的流线形标记。
- 唯一几何事实源为 `apps/web/public/brand/signflow-mark.svg`；落地页发布副本和 Next.js app icon 必须与其字节一致。
- 所有公开页与登录态页面继续使用小写 `signflow` wordmark；不得在单页重新描摹标记、改用近似字形或维护第二份几何。
- 标记默认单色并继承所在界面的前景色；不得添加渐变、阴影、描边、3D 或大面积品牌色填充。

### 1.1 Public marketing landing page 决策

- **OBSERVED / 已观察：** 2026-08-30 公开 Vuely 首页在 1280px 视口使用约 96/100 的超大 H1、天空蓝到暖米色首屏、黑白 pill CTA；滚动后导航从透明横栏收敛为居中毛玻璃 pill。页面依次包含客户标识、产品演示舞台、左右交替功能区、结果、案例、评价、价格、ROI、FAQ、内容和最终 CTA。
- **OUR DESIGN / 我们的设计：** SignFlow 公开落地页使用同构的布局比例与节奏，但首屏承诺定稿为 `Find and win more signage deals.`；在 Vuely 对应业务链路之前增加机会发现，完整产品链路为 `Opportunity → Project → Survey → Cleanup → Mockup → Pricing → Proposal → Seller + Client Signatures`。
- **OUR DESIGN / 我们的设计：** 营销页专用 token 为 `sky #C9DDF2`、`warm canvas #F7EFE5`、`signal orange #E8752B`、`signal tint #FFF0E5`。Signal orange 只用于机会 pin、hot score、时间轴、range fill 和少量 eyebrow，黑色仍是主 CTA；内部工作台继续使用本文件 4.1 的产品 token。
- **OUR DESIGN / 我们的设计：** 商标、图片、客户标识、评价、案例与数据全部使用 SignFlow 自有或明确的 illustrative 内容，不复用 Vuely 专有资产或源代码。
- **OUR DESIGN / 我们的设计：** Opportunity 功能图使用官方 Google Maps iframe 并保留 attribution；勘测、Mockup 和 Proposal 使用同一视觉家族的 Image 2 门店素材。Before/After 的整张图片必须是鼠标和触摸拖拽热区，使用 Pointer Capture 保证越过把手后连续响应，同时保留可聚焦的键盘 range 控制；结果指标进入视口后计数递增，`prefers-reduced-motion` 下直接显示终值。
- **OUR DESIGN / 我们的设计：** Proposal 页面结构、金额、规格、测量、版本和 CTA 由确定性 HTML/CSS 生成，再嵌入生成式门店效果图并渲染为页面图片；禁止让图像模型生成或决定报价、尺寸及版本字段。

## 2. 设计目标

1. **一眼可工作。** 首屏优先展示当前对象、下一动作、阻塞原因和关键业务数值，不用营销化装饰占空间。
2. **图像是主角，参数是护栏。** Survey/Mockup/Proposal 让照片和结果占主要面积，结构化参数持续可见但不抢焦点。
3. **专业而不冰冷。** 延续 Vuely 的暖灰、白卡、黑 CTA 和圆润控件；仅在 Vuely 证据未覆盖处采用 Linear 的精确层级与 Stripe 的表单清晰度，任何补充都不得改变 Vuely 的整体观感。
4. **运动解释状态。** 动效只表达出现、消失、层级、保存、进度和空间关系，不做装饰性漂浮或弹跳。
5. **正确性可见。** `VISUAL_ONLY`、草稿已过期、计算需重跑、额度将尽、不可变版本、权限不足必须在动作附近展示。
6. **桌面高密度，移动单任务。** 内部工作台以 1280px 桌面优先；外部 Survey 以手机单列、拇指可达和弱网恢复优先。

## 3. 视觉人格

三个关键词：`quiet / exact / capable`（安静、精确、能干）。

- 使用大面积暖中性色，减少纯冷灰造成的“通用后台模板感”。
- 主品牌色不承担大面积背景，只用于 focus、选中、关键链接和少量数据高亮。
- 主动作默认近黑色，与 Vuely 的黑色主 CTA 靠近；危险动作使用红色，不用品牌色伪装。
- 卡片靠边界、背景层级和留白区分，避免满屏阴影。
- 不使用玻璃拟态、霓虹渐变、3D 图标、持续循环动画或无意义彩色 KPI。

## 4. Design Tokens

所有 UI 只引用 semantic token。不得在页面 TSX 中散落 hex、box-shadow、duration 或 z-index。

### 4.1 Color — Light

| Token                    | Value     | 用途                                     |
| ------------------------ | --------- | ---------------------------------------- |
| `--canvas`               | `#F5F5F4` | 应用主背景，接近 Vuely 暖灰              |
| `--sidebar`              | `#EDECEB` | 桌面 sidebar                             |
| `--surface`              | `#FFFFFF` | 卡片、表单、dialog                       |
| `--surface-subtle`       | `#FAFAF9` | 次级区、table header                     |
| `--surface-selected`     | `#DFDDD9` | sidebar/list 当前项                      |
| `--surface-hover`        | `#E9E7E4` | 暖灰 hover                               |
| `--text-primary`         | `#0A0A0A` | 主文本                                   |
| `--text-secondary`       | `#6B6864` | 说明文本                                 |
| `--text-tertiary`        | `#8F8B86` | placeholder/metadata                     |
| `--border`               | `#D6D3D1` | 默认边界                                 |
| `--border-subtle`        | `#E7E5E4` | 卡片分隔                                 |
| `--action-primary`       | `#171717` | 主按钮                                   |
| `--action-primary-hover` | `#292524` | 主按钮 hover                             |
| `--focus`                | `#6D5CE7` | 自有品牌 focus/selection；不可替代黑 CTA |
| `--info`                 | `#5277E8` | 信息                                     |
| `--success`              | `#16845B` | 成功/批准                                |
| `--warning`              | `#B76A00` | 警告/预算/视觉-only                      |
| `--danger`               | `#C83C3C` | 失败/危险操作                            |
| `--ai-accent`            | `#7759E8` | AI 业务动作的小范围标识，不表示模型      |

深色模式不是简单反色：`canvas #111110`、`sidebar #181716`、`surface #1D1C1B`、`selected #2B2927`、`text-primary #FAFAF9`、`border #34312F`。客户 Proposal Page 默认使用组织模板的浅色主题；不继承内部用户 dark mode。

### 4.2 Typography

- 产品 UI：`Inter Variable, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`。
- 数字：启用 `font-variant-numeric: tabular-nums`；金额、尺寸、配额、表格列必须对齐。
- H1：30/36、600；与 Vuely 当前桌面标题靠近。
- H2：22/28、600；H3：17/24、600。
- Body：14/20、400；强正文 14/20、500。
- UI small：13/18、500；Caption：12/16、400。
- 内部 UI 不使用 16px 作为默认表格/导航字号；移动长表单正文可用 16px 避免 iOS 自动缩放。
- 英文产品文案使用 sentence case；不使用全大写标题。状态 badge 可用 11/16、600。

### 4.3 Spacing、radius、border、shadow

- 4px 基础网格：`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64`。
- 页面 horizontal padding：desktop 32；compact desktop/tablet 24；mobile 16。
- 卡片 padding：20 或 24；紧凑列表 12/16。
- Radius：control 6；card 8；panel/dialog 10；pill 999。
- Border：1px；选中/拖拽可 2px focus ring，不通过加粗文本模拟。
- `shadow-xs: 0 1px 2px rgba(15,15,15,.06)`；`shadow-sm: 0 4px 14px rgba(15,15,15,.08)`；`shadow-overlay: 0 20px 60px rgba(15,15,15,.18)`。
- 普通卡片默认无阴影或 `shadow-xs`；floating feedback、popover、dialog 才使用更高阴影。

### 4.4 Iconography 与图片

- 统一 Lucide 风格：16px 导航/表格、18px 按钮、20px 空态、24px 关键状态；stroke 1.75。
- Icon-only button 必须有 accessible name 和 tooltip，最小视觉 36×36，移动触控 44×44。
- 现场照片默认 `object-fit: cover` 用于列表缩略图，编辑/Proposal 选择必须 `contain` 或保存 crop metadata。
- 空态用线性领域图标/小型示意，不使用通用人物插画。

## 5. App Shell 与导航

### 5.1 Desktop ≥1280

```text
┌──────── Sidebar 256 ────────┬──────────── Top bar 48 ───────────────┐
│ Brand / theme               │ Collapse | Breadcrumb     Help Alerts │
│ Organization switcher 38    ├───────────────────────────────────────┤
│ Primary navigation          │ Page header / actions                 │
│                             │                                       │
│ Context / learning          │ Main content                          │
│                             │ max-width varies by workspace         │
│─────────────────────────────│                                       │
│ User / account              │                         Feedback pill │
└─────────────────────────────┴───────────────────────────────────────┘
```

- sidebar 固定 256px，背景 `sidebar`，右边界 1px；与 Vuely 当前结构靠近。
- 可折叠为 64px icon rail，100ms `emphasized` width transition；主内容同步，不叠压。
- 一级导航：Home、Opportunities、Projects、Artwork、Templates；Settings 放次级区。
- Tutorials/Video Library 归入 Help menu，不占核心业务导航；Feedback 保留右下角 floating pill。
- Top bar 高 48px、95% 不透明 surface/canvas、可 sticky；显示当前 page/breadcrumb，不重复大标题。
- 当前 nav row 高 32px、radius 6、暖灰选中面；hover 100ms，不做位移。

### 5.2 Tablet 768–1279

- sidebar 默认收为 64px；≤1023 时通过 sheet 打开完整导航。
- 页面 header 允许动作收进 overflow menu；Map/List 可 55/45 或单栏切换。
- 不把桌面三栏表单硬压缩；右侧 inspector 变为 360px sheet。

### 5.3 Mobile <768

- 内部常用路径底部导航：Home、Opportunities、Projects、More；高度含 safe area，最小 56px。
- Survey 外链不显示内部导航；顶部只显示组织/logo、保存状态和退出/帮助。
- 重要 CTA 采用底部 sticky action bar；键盘出现时不遮挡当前字段。
- Mockup 精细编辑在手机仅支持 review、轻量参数与批准，不提供复杂 SVG/多点几何编辑。

## 6. 页面通用骨架

### 6.1 Page Header

- 左侧：H1 + 一句 outcome-oriented subtitle；可选 badge。
- 右侧：最多一个 primary action、一个 secondary、其余 overflow。
- 桌面 header 与主体间 24px；移动 title/action 可分两行。
- 页面级主 CTA 一律近黑，例如 `New Project`；AI 动作不因“AI”使用渐变按钮。

### 6.2 Toolbar

- 搜索、filter、sort、view switcher 单行，控件 40px；与 Vuely Projects 的节奏靠近。
- filter 生效后在按钮显示数量；下方仅在复杂筛选时出现 removable chips。
- 查询状态进入 URL；刷新/分享可复现。搜索 250ms debounce，不在每个键触发整页 skeleton。
- 批量动作只有选择行后出现 contextual bar，避免常驻干扰。

### 6.3 Content surfaces

- Dashboard/Library 使用 12-column grid；列表页可切 Card/Table。
- 表单/Settings 使用 `page tabs → section cards → field groups`。
- Workspace 使用 `4+1 dynamic stage nav + central canvas/form + contextual panels`；八个领域检查点只作为阶段内 milestone/blocker，不平铺为一级导航。
- 客户页面去除内部 sidebar，只保留品牌 header、内容、sticky decision bar。

## 7. 核心组件规范

### 7.1 Button

| Variant     | 用途               |           高度 |
| ----------- | ------------------ | -------------: |
| Primary     | 页面唯一主动作     | 40；compact 36 |
| Secondary   | 同级低风险动作     |          40/36 |
| Ghost       | nav、toolbar、icon |          32/36 |
| Destructive | 删除/撤销/作废     |             40 |
| Link        | 低层级跳转         | line-height 20 |

- label 使用动词+对象：`Create project`、`Generate mockup`、`Publish proposal`。
- loading 保持按钮宽度，spinner 14px；禁止同时弹全页 loader。
- 不可用按钮保留 tooltip/inline reason；权限不足可隐藏危险动作，但 readiness 不足应显示 disabled + 原因。

### 7.2 Form

- label 在上、help/error 在下；required 用文本或星号并在 form intro 解释。
- input 高 40px；移动 44px，字体 16px。textarea min 96px。
- 相关字段两列，依赖顺序从左到右；金额/单位 suffix 清晰，不把单位写在 placeholder。
- Autosave 页面显示 `Saving… → Saved 10:42 AM → Save failed`，不以 toast 替代持久状态。
- server validation 将 focus 移到 summary，并给具体字段 `aria-describedby`；不得只用红框。
- destructive setting 进入独立 Danger Zone，不混入常规保存按钮。

### 7.3 Table/List/Card

- table header 36px，row 44–52px；首列对象身份，末列 kebab。
- sticky header、keyset pagination；空白不以 `—` 和 `0` 混淆，未知用 `Not available`。
- Project card 结构：thumbnail/map、name、client/address、stage、updated time、next blocker/action。
- hover 只改变 border/background；不得让卡片 scale 导致栅格晃动。

### 7.4 Status、badge、banner

- Badge 用色+图标+文字，不能只靠颜色。
- `VISUAL_ONLY` 固定 warning badge，并在尺寸/价格旁解释“Needs reference measurement”。
- `FIRM_READY/FIELD_CALIBRATED` 使用 success，但不把估算精度过度包装。
- 页面 banner 只用于影响下一动作的组织/项目级信息；一次性成功用 toast。
- `No access`、billing limit、offline、stale quote、immutable sent version 使用不同语义，不能全归为 warning。

### 7.5 Dialog、sheet、popover、toast

- Confirm dialog 只用于破坏性、不可逆或外部影响；普通选择用 sheet/popover。
- Dialog width 480/640；复杂 inspector 用右侧 sheet 400–480；移动全屏 sheet。
- 初始 focus 进入第一个安全交互，关闭后回到触发器；Esc 可关闭非破坏性 dialog。
- Toast 右上桌面/底部移动，4–6 秒；错误 toast 必须含 retry/open details。

### 7.6 File upload

- drop zone + browse；显示 MIME、尺寸、数量和隐私说明。
- 每个文件状态：queued/uploading/processing/verified/failed；progress 不倒退。
- 原图/派生图/AI 输出用明显标签；删除原图需二次确认和保留规则。

### 7.7 Map 与 canvas

- map/canvas 工具悬浮于左上，object inspector 在右侧；zoom 控件始终同一位置。
- 选中对象有 2px focus outline/handles；拖拽时只预览，mouseup/keyboard commit 后写 version。
- Canvas 有 `Undo/Redo`、fit、zoom%、before/after；关键改变显示 dirty state。
- 几何/尺寸值来自 scene graph；AI 任务运行时 canvas 仍可查看，但禁止在同一版本并发覆盖。

## 8. 页面级规范

### 8.1 Home

- 顶部问候 + subtitle + `New Project`；Opportunity 差异化通过 `Review new opportunities` 次级动作进入。
- 第一行 4 个 KPI：Projects、Proposals sent/value、Won revenue、Win rate；每卡含周期变化和清晰单位。
- 第二行 Quick Actions：New Project 为黑色主卡，Start Survey、Generate Mockup 为 outline；延续 Vuely 视觉节奏。
- 下方三列：Recent Projects、Pipeline、Recent Activity；右侧或顶部 `Needs Attention` 显示具体 reason code。
- loading 使用与最终布局等形 skeleton；超过 8s 才展示可操作错误。

### 8.2 Opportunities

- Desktop 默认 split：左 42% list，右 58% map；可切 full list/full map。
- 每条显示 business、signal type/date、score、距离、来源数、assignee；score 点击展开 breakdown。
- Detail 用右侧 inspector：Evidence、Entity match、Contact provenance、Activity、actions。
- `Qualify` 只改变 Opportunity；`Convert to Project` 打开预填 review sheet，明确仍可编辑，重复转换显示已有 Project 链接。
- 禁止在卡片提供一键自动外联；suppressed 联系人动作 disabled 并解释来源。

### 8.3 Projects

- Page header 右侧固定 `New Project`，任何筛选/空态都保留。
- toolbar：search、stage、assignee、sort、grid/list；与 Vuely Projects 形态靠近。
- skeleton 使用真实 card 轮廓；empty state 分 `No projects yet` 与 `No results for filters`。
- Project workspace 顶部显示 project identity、stage、accuracy、proposal state；下方采用 `Details → Survey → Mockups → Proposal` 四个常驻阶段，双方签署形成 `ExecutedAgreement` 后动态加入 `Handoff`。
- `Details` 内含 Codes，`Mockups` 内含 Concepts，`Proposal` 内含 Pricing/Quote/Proposal/Bilateral Signatures；领域层继续保留八个独立 milestone、版本和不可变量，见 [CR-008](../../project-management/change-requests/CR-008-four-plus-one-project-navigation.md)。
- 阶段导航每项有 `complete/current/blocked/available`，blocked 可点击查看 checklist；状态不靠圆点颜色独自表达。Tablet/Mobile 改为当前阶段 + 可展开列表，不横向压缩四到五项。

### 8.4 New Project

- 采用两步以内的单页分区，不做过长多页 wizard：Project & location → Signs/maps → Contacts/surveyor → Notes/review。
- Opportunity 转换与手工创建使用同一 form shell；只增加顶部 provenance banner。
- 地址搜索选择后展示 map preview 和可更正地址；地图加载失败不阻止手工地址创建。
- sticky footer：Cancel、Save draft（如适用）、Create project；重复提交显示原 Project 而非成功两次。

### 8.5 Survey Mobile

- 顶部：项目/Sign、离线/保存状态、完成百分比；正文按 section accordion，但一次只展开一个主要 section。
- 底部 sticky：Back / Save & continue；拍照是 48px primary touch action。
- Photo cards 显示 upload/processing/verified；弱网时本地队列和重试原因可见。
- Square-up：全屏图片，四角 handle ≥24px 视觉/44px hit target；网格、reset、undo；measurement 先选两点再输入真实长度。
- Submit 前 readiness review 列缺项；无法校准时可提交 Survey，但明确后续为 `VISUAL_ONLY`。

### 8.6 Artwork Library

- 搜索/filter + 4-column desktop card grid；卡片突出 artwork，不让元数据占主视觉。
- Detail drawer：Original/Vector、versions、tags、ownership、physical default size、SVG parts。
- Vectorizing/background removal 使用独立 job status；自动结果先 preview/compare，需人工 Accept。

### 8.7 Mockup Workspace

```text
┌──────── Steps 232 ───────┬──────── Canvas flexible ────────┬──── Inspector 360 ────┐
│ Photo / Cleanup          │ Toolbar / status                │ Selected object/spec   │
│ Artwork / Sign type      │                                 │ W/H/sqft               │
│ Placement / Generate     │          storefront             │ material/light/mount   │
│ Outputs / Versions       │                                 │ validation/blockers    │
└──────────────────────────┴─────────────────────────────────┴───────────────────────┘
```

- 左侧是工作流，不与右侧属性重复；中间 canvas 尽可能大；右侧只编辑当前选中对象。
- Generate 前显示 requested outputs 和 credit impact，不显示 provider/model。
- Job 进度使用阶段 rail：Preparing → Cleaning → Rendering → QA；不伪造线性百分比。
- 成功后 crossfade 200ms 到 candidate，仍需 Accept；失败保留旧 accepted version 和明确 retry/manual path。
- Day/Night toggle 共享同一 viewport/crop，120ms opacity crossfade；Before/After 可按住/拖 slider。
- Edit 会创建结构版本；Refine 只开放曝光、阴影、材质、light effects；UI 文案明确 composition locked。

### 8.8 Pricing / Quote

- 延续现有三栏规范：Signs 220–240、中间 inputs/lines、右侧 summary 320–360。
- 输入变化后右侧 total 变 `Needs recalculation`，保留上次数值但降低强调；不静默跳价。
- Calculation trace 用 expandable rows；客户不可见字段带 lock/eye-off。
- Budgetary/Firm 使用 badge + readiness checklist；override 需权限、reason 和 before/after。
- Publish 在右侧 summary 底部 sticky，发布后进入 immutable version banner。

### 8.9 Proposal Builder / Client Page

- Builder 左侧 Pages/Sections，中间 page preview，右侧 properties；与 Vuely page template mental model 靠近。
- asset picker 显示 accepted version、accuracy、day/night/drawing；未 accepted 不可选择。
- Preview 在 desktop 新 tab/split，移动采用全屏；Publish 前 summary 列 version、quote total、recipient/link、terms hash。
- Client Page 视觉更宽松：品牌 header、hero、section cards、sticky `Select / Comment / Sign`；价格、条款、签署意愿和 Seller 已签状态在 Client 签署前再次确认。
- 双方签署后 success state 显示 `EXECUTED` 并可下载执行 PDF；规格或价格改动只能打开新版本并重签。

### 8.10 Settings / Billing

- 顶部 segmented tabs 与 Vuely 当前设置页靠近；超过 6 项时 desktop 可横滚/分组，移动改 dropdown。
- 每 tab 用 640–760px 表单列，不让字段横跨全屏。
- Pricing 二级导航在左/顶部 sticky；未保存更改显示 persistent footer。
- Billing 只显示业务额度和套餐，不显示模型/API。`Shop locations` 辅助文字明确“Your own business branches, not customer project addresses”。

## 9. 动效系统

### 9.1 原则

- 只动画 `transform` 与 `opacity`，除 sidebar/accordion 等需要解释尺寸关系的少量例外。
- 不在数据密集页面做全页入场序列；页面切换保持 shell 稳定，内容局部 skeleton/fade。
- 用户操作反馈必须在 100ms 内出现；超过 400ms 展示 pending，超过 8s 提供后台继续/离开页面说明。

### 9.2 Tokens

| Token             | Duration | Easing                      | 用途                                         |
| ----------------- | -------: | --------------------------- | -------------------------------------------- |
| `motion-instant`  |     80ms | `linear`                    | pressed、checkbox                            |
| `motion-fast`     |    100ms | `cubic-bezier(.32,.72,0,1)` | nav hover、sidebar、tool buttons；贴近 Vuely |
| `motion-standard` |    150ms | `cubic-bezier(.4,0,.2,1)`   | controls、tabs、popover；贴近 Vuely          |
| `motion-enter`    |    180ms | `cubic-bezier(.16,1,.3,1)`  | dialog/sheet enter                           |
| `motion-exit`     |    120ms | `cubic-bezier(.4,0,1,1)`    | overlay exit                                 |
| `motion-content`  |    200ms | `cubic-bezier(.16,1,.3,1)`  | candidate crossfade、panel swap              |
| `motion-layout`   |    240ms | `cubic-bezier(.32,.72,0,1)` | inspector/step expansion，上限               |

### 9.3 组件动效

- Button：hover background 100–150ms；pressed `scale(.985)` 80ms，仅非 icon destructive。
- Card：border/background 100ms；禁止 hover translate/scale。
- Tab：selected surface/indicator 150ms；内容 120ms opacity，不横向滑动整页。
- Popover：opacity + scale(.98→1) 150ms；transform origin 对准触发器。
- Dialog：backdrop 120ms；content opacity + translateY(6px) 180ms。
- Sheet：translateX/Y 200ms；关闭 140ms；drag dismissal 仅 mobile 非危险表单。
- Toast：desktop translateY(-4→0)、mobile translateY(8→0)，180ms；倒计时不做持续进度条。
- Skeleton：`#E7E5E4 ↔ #EFEDEB` 1.4s gentle pulse；≤2 个并行大区域，避免闪烁。
- Stepper：状态 icon 150ms；完成后 check 轻 fade，不用 confetti。
- Map marker：新 marker 180ms scale；cluster expand 200ms；常驻 marker 不脉冲。
- Canvas object：selection outline 即时；drag 无惯性；snap guide 80ms；commit 后 inspector 数字即时更新。
- Job：阶段切换 150ms；未知时长用 indeterminate line，不伪造 0–100%。

### 9.4 Reduced motion

`prefers-reduced-motion: reduce` 时将所有非必要 duration 设为 0–50ms，禁用 pulse、crossfade、smooth scroll 和 scale；进度仍以文本/图标更新。动画不是完成、错误或选中状态的唯一载体。

## 10. 状态与反馈合同

每个异步模块都实现：`initial / loading / empty / ready / refreshing / partial / blocked / error / offline / permission-denied`。

- 初次 loading 用页面等形 skeleton；后台 refresh 保留旧内容 + 小型 spinner。
- Empty 提供原因和一个主动作；filter empty 提供 `Clear filters`，不建议创建重复数据。
- Partial 显示已成功内容和失败区，不把整个 Project 变成空白。
- Error 包含人类可读原因、retry、替代路径和 trace ID；不吞异常。
- Offline 允许 Survey draft，涉及发布/批准/额度扣减的动作必须等待服务端确认。
- Optimistic UI 只用于可安全回滚的 tags、排序和草稿；金额、批准、Project conversion、usage deduction 不做假成功。

## 11. Accessibility 与输入方式

- 目标 WCAG 2.2 AA；正文/控件对比 ≥4.5:1，大文本/非文字 ≥3:1。
- 完整 keyboard navigation、可见 focus ring 2px + offset 2px；skip link 保留。
- DOM 顺序与视觉顺序一致；sidebar 收起不能移除 accessible names。
- 拖拽/画布必须有键盘替代：方向键移动，Shift 大步进，表单可输入精确值。
- touch target 最小 44×44；相邻危险/主动作至少 8px 间隔。
- status/live region：保存、上传、job 阶段使用礼貌播报；错误 summary 获得 focus。
- 图像必须有业务 alt；装饰图标 `aria-hidden`；Proposal PDF 生成可访问标签结构列入 Phase 6 门。
- 不用颜色单独传递 score、stage、accuracy、permission 或 error。

## 12. 文案与命名

- 使用行业对象而非技术名：`Generate mockup`，不写 `Run GPT Image`；`AI image credits`，不写 token。
- `Seat` 在 UI 显示 `Team seat`；`Location` 显示 `Shop location`。
- 区分：`Project location`、`Sign location`、`Shop location`。
- 危险动作描述结果：`Void this quote version`，不写模糊 `Confirm`。
- 错误不责怪用户：`Reference measurement is required for a firm quote`。
- AI 结果标识 `AI-assisted` + 可追溯说明，不宣称尺寸/价格由 AI 确认。

## 13. Frontend 架构映射

```text
packages/ui/
  tokens/              semantic CSS variables, motion, z-index
  primitives/          shadcn/Radix wrapped Button, Field, Dialog, Sheet...
  patterns/            PageHeader, FilterBar, DataState, VersionBanner...
  domain/              AccuracyBadge, ProjectStepper, JobRail, UsageMeter...
apps/web/src/features/
  opportunities/ui/    map/list/detail composition
  projects/ui/         list/create/workspace
  surveys/ui/          mobile capture/calibration
  mockups/ui/          canvas/workflow/inspector
  pricing/ui/          three-column quote editor
  proposals/ui/        builder/client page
```

- primitives 不读取业务权限/Supabase；domain component 接收显式 typed state。
- 页面 Server Component 负责首屏数据；交互岛只包 toolbar、form、canvas、sheet。
- URL 保存 list filter/tab；draft form 使用 domain store，不建立全局万能 store。
- 图像 canvas 与普通 DOM inspector 分离；scene graph mutation 通过公开 command，不直接改数据库。
- 组件默认支持 light/dark、keyboard 和 reduced motion；应用层不得逐页补救。

## 14. Z-index 与 overlay

| Layer                  | z-index |
| ---------------------- | ------: |
| base/content           |       0 |
| sticky header/stepper  |      20 |
| canvas controls        |      30 |
| dropdown/popover       |      50 |
| sheet/backdrop         |      60 |
| dialog/backdrop        |      70 |
| toast                  |      80 |
| critical system banner |      90 |

禁止使用任意 `9999`。Feedback pill 为 40，不得覆盖 dialog、mobile CTA 或关键 canvas control。

## 15. Visual QA 与完成标准

### 15.1 Viewport matrix

- Desktop：1440×900、1280×720。
- Tablet：1024×768、768×1024。
- Mobile：390×844、360×800；Survey 另测 iOS Safari/Chrome Android safe area 与键盘。

### 15.2 Golden pages

1. Home：loaded/empty/no-access。
2. Opportunities：split map/list + selected detail + suppression。
3. Projects：grid/list/loading/filter-empty。
4. New Project：manual 和 Opportunity conversion。
5. Survey：offline/uploading/calibration/missing measurement。
6. Mockup：cleanup、placement、rendering、QA rejected、accepted day/night。
7. Quote：stale calculation、budgetary、firm、published immutable。
8. Proposal Builder/Client Page：draft/published/seller-signed/executed。
9. Settings/Billing：unsaved、quota warning、limit reached。

### 15.3 Automated gates

- Story/fixture 级截图 diff：稳定区域阈值 ≤0.2%；地图、时间、图片模型输出用 deterministic fixture/mask。
- axe：0 serious/critical；keyboard E2E 覆盖 shell、dialog、forms、stepper 和 public bilateral-signature flow。
- 主题：light/dark/high contrast/reduced motion。
- 文案极值：最长客户名/地址/金额、西班牙语、200% browser zoom。
- Performance：普通页面 p75 LCP <2.5s；canvas 操作目标 60fps、drag frame p95 <20ms；首个操作反馈 <100ms。

### 15.4 UI Definition of Done

- 使用 semantic tokens，无页面散落颜色/duration/z-index。
- initial/loading/empty/error/permission/offline 均有实现与测试。
- desktop/tablet/mobile 主断点通过；无水平滚动（明确 canvas/table 容器除外）。
- keyboard、screen reader label、focus return、reduced motion 通过。
- 权限、额度、`VISUAL_ONLY`、stale calculation 和 immutable version 在动作点可见。
- visual regression、E2E 和设计验收证据回写研发台账后才能 `DONE`。

## 16. MVP 边界

MVP 不做：用户自定义内部后台主题、任意 dashboard builder、复杂页面转场、3D 建筑漫游、手机完整 SVG 编辑、任意 CSS proposal 模板、动画品牌片头。允许组织配置 Proposal logo、主色和模板背景，但内部工作台保持统一 SignFlow 设计系统。

## 17. 待用户确认的设计基线

内部产品规范把 Vuely 当前可观察的暖灰 shell、黑主 CTA、浅卡片、紧凑导航、骨架屏和轻量 100–150ms feedback 作为主要视觉参照；Linear/Stripe 贡献更严格的状态、表单、信息架构、无障碍和设计 token。公开落地页已按 1.1 的 Vuely 同构、Opportunity-first 文案和暖橙 Signal accent 实现原型，等待 Product Owner 视觉验收；验收后再将选定结构转入生产组件、页面 story 和 visual golden。
