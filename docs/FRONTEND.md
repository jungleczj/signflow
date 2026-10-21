# Frontend and Vuely-First UI Rules

本文件是 SignFlow 前端视觉与交互硬约束的专题入口。详细 token、组件、响应式和动效规格见 [`UI Design System`](./superpowers/specs/2026-08-30-ui-design-system-and-interaction-design.md)；逐阶段观察证据位于 [`ui-evidence/`](./ui-evidence/)。

## 视觉与交互硬约束

- SignFlow 登录态产品 UI 必须以 Vuely 登录态应用为第一视觉与交互基准，不得自行演变成 Linear、Stripe 或其他通用 Dashboard 风格。Linear/Stripe 只能补充 Vuely 未展示的可用性、表单清晰度和无障碍细节，不能改变可见的 Vuely 风格。
- 除 Opportunity Discovery 外，凡 Vuely 已有对应功能、流程或页面的 SignFlow 界面，都必须逐页、逐状态对标 Vuely 登录态界面：信息架构、导航位置、布局比例、组件形态、字段顺序、交互路径、响应式行为和动效节奏均以已观察证据为准。只有品牌标识、业务文案、必要的产品差异和无障碍修正可以调整；不得以品牌统一、技术便利或通用 SaaS 惯例为由另起一套 UI。若缺少关键状态证据，必须先回看 Vuely 视频和关键帧并补齐 `docs/ui-evidence/`，再实施。
- 公开落地页与登录态产品必须严格区分证据：落地页可使用 Vuely 官网的大标题、天空蓝到暖米色背景和品牌型动效；内部工作台必须使用登录态 Vuely 的 256px 暖灰 sidebar、48px top bar、系统字体、白/暖灰内容面、近黑主 CTA、6–8px 圆角、低阴影、32–40px 控件、紧凑导航和 100–150ms 状态过渡。禁止把落地页的大圆体或大面积渐变硬套到内部工作台。
- 公开落地页与所有产品页面必须使用同一 canonical SignFlow Logo 几何和同一小写 `signflow` wordmark；当前采用 Product Owner 指定的第二张参考图中的紧凑 A-06 App Icon 轮廓（左侧下折、中央咬合、下部箭头），不得替换为第一张参考图中上下笔画连续的宽版 S。标记为纯黑，SVG 画布必须透明，不得绘制白色圆角底板或其他背景。禁止分别用 CSS、内嵌 SVG 或重新描摹维护不同几何。当前 canonical 源为 `apps/web/public/brand/signflow-mark.svg`；若静态发布目录需要部署副本，该副本必须与 canonical 源字节一致，并由落地页—工作台品牌合同测试强制校验。浏览器直接加载的静态落地页引用 URL 必须带品牌版本；Next.js 工作台使用构建内容哈希，不给 `next/image` 本地 SVG 添加 query，避免旧缓存同时保持 Next 16 兼容。
- Opportunity Discovery 是 `OUR DESIGN/我们的设计`，也是唯一没有 Vuely 同功能页面可直接逐页复刻的模块；但它的全局导航、页面标题、toolbar、列表/卡片密度、地图叠层、detail inspector、dialog/sheet、反馈入口、移动端导航和状态反馈必须与 Vuely 已观察的应用壳层及共用组件同构。不得以“Vuely 没有线索模块”为理由使用另一套视觉语言。
- Opportunity Discovery 页面级状态不得暴露“共有几个数据源”、来源完成数、来源降级数、原始抓取批次或被过滤原始记录数；这些属于后台采集实现。单条 Opportunity 必须继续显示其真实 Evidence 数量、来源机构、原始记录状态与可访问原始链接。列表必须先在完整有界发现窗口内完成资格筛选、跨来源证据聚合与去重，再对最终 Opportunity 集合稳定排序和分页；禁止先按原始来源记录分页、再筛选去重后把零散余数当成一页。
- 登录、Opportunity Discovery、Projects、New Project 和 Project Workspace 是同一产品入口与同一验收单元，不得作为互不相干的页面分别交付。登录成功必须返回原始目标页；所有工作页面必须复用同一个 `ApplicationShell`、同一 Logo、同一工作区身份、同一导航顺序、同一选中态和同一固定/移动端行为。允许登录页在认证前使用专用公开版式，但不得因此断开登录后的应用流。
- 登录/注册窗口只允许由公开落地页入口，或由用户主动点击需要身份的操作触发；不得自动作为产品内部只读页面的前置路由或阻断公开浏览。未认证用户可查看无需租户权限的实时公开机会；真实租户数据、来源同步、持久化写命令、通知、计费和付费 AI 必须由 Supabase Auth、显式 grant 与 RLS 拒绝未授权访问。禁止用冻结样例记录、浏览器假身份、service-role 或关闭 RLS 实现免登录演示。
- 登录成功与创建工作空间是两个独立动作：新登录用户即使尚无 active membership，也必须先返回安全的原始目标页（无目标时进入 `/opportunities`），并可继续浏览真实公开机会；不得自动停留或强制重定向到 `/onboarding`。工作空间只能由用户稍后主动创建，或在首次触发保存 Project、来源同步等租户写操作时通过明确 CTA 引导创建；此时仍不得伪造写入成功。
- SSR 只可把 Supabase session cookie 的存在当作“等待 API 确认”的展示提示，不得据此宣称 active membership 或授权租户数据。带会话的页面必须先调用真实租户 API：成功后进入 member UI，`401` 回到登录提示，`403` 才显示创建/加入工作空间或无权访问；后端 session、membership、RLS 仍是唯一授权事实源。
- 未认证页面不得展示会在提交后变成 `Preview only`、本地假成功或静默丢弃输入的写按钮。需要身份的 Project 创建、转换或修改操作必须在动作前明确标为登录后执行，并携带安全的 `next` 目标进入真实登录；只有建立真实会话后才能执行持久化命令。
- 当前应用的 `/` 必须显示已验收的 SignFlow 落地页，所有产品页面的 canonical Logo 必须返回 `/`。`/opportunities` 是公开机会入口；需要身份的真实操作只能显示明确的权限说明并引导用户返回落地页登录，不能用样例数据假装成功。
- **已验收落地页冻结约束：** `prototypes/signflow-landing-page/index.html` 是 Product Owner 已确认的落地页终稿和唯一运行时事实源，commit `94f92da` 中的 Phase 0 可见构图是恢复基线；后续仅允许保留 Product Owner 另行确认的 canonical A-06 Logo，以及 2026-09-20 书面确认恢复的 Hero `Explore opportunities` CTA。该 CTA 必须打开现有真实登录界面并把 `/opportunities` 作为安全回跳目标，不得绕过登录直达机会页。后续阶段不得重新设计、重排、改写或用另一套 React 页面替换落地页；只允许在不改变已验收外观与内容的前提下，将同一终稿接入运行中的应用服务器、修复真实入口链接、复用 canonical Logo，以及处理安全、兼容性和无障碍缺陷。不得在顶栏新增登录入口或在 closing 区增加第二个按钮。任何超出这些范围的落地页变更必须先取得 Product Owner 新的书面确认。
- 运行时界面不得展示样例业务记录、假交互结果、伪坐标、假地图、占位业务图片或冻结 fallback。真实数据不可用时显示真实加载、空、降级、权限或错误状态；原始来源未提供字段时明确标注“源数据未提供”。测试 fixture 不得被产品运行代码导入。
- 每个涉及 UI 的阶段在实现前必须阅读对应 `docs/ui-evidence/` 文件，并回看所引用的 Vuely 视频/关键帧；无法判断时先补证据，禁止凭记忆或通用 SaaS 偏好定稿。
- 每个含 UI 的阶段必须严格执行 `证据补齐 → UI 合同/可操作预览 → 自动视觉与可用性验证 → Product Owner 明确书面验收 → 真实数据/持久化命令/外部副作用接入 → 阶段量化门`。UI 未获验收时相关 WBS 最高为 `IN_REVIEW`，不得新增或开启该界面背后的真实同步、写命令、通知、计费或付费 AI；通用底层和安全测试可先完成，但不得宣称阶段功能已交付。
- Opportunity、Project、Survey、Mockup、Pricing、Proposal、Signature 与 Handoff 必须持续复用同一 Vuely-first 应用壳层、canonical Logo、设计 token、组件形态、状态反馈、响应式规则与动效节奏。对应 UI Evidence Map 必须显式记录复用项和有意差异；未解释的跨阶段视觉漂移为阶段门失败。
- 所有登录态产品页面的桌面与 tablet 左侧应用菜单必须固定在视口，页面纵向滚动只能移动主内容区；侧栏内容只有在自身高度超过视口时才允许在侧栏内部滚动。mobile 隐藏左侧栏并使用固定于视口底部的 Home / Opportunities / Projects / More 等价导航。任何阶段、路由或异常状态不得把侧栏降级为随文档滚动的普通块、`sticky` 临时实现或独立页面菜单；共享应用壳层必须以滚动前后位置断言覆盖这一合同。
- 每个 UI 阶段门必须提供 1440×900、1280×720、768×1024、390×844、360×800 五视口截图、横向溢出为 0、控制台错误为 0、键盘/焦点/Reduced Motion 证据，并由 Product Owner 明确接受 Vuely 对齐与所有有意差异后才能 `DONE`。
- 不复制 Vuely 的 Logo、品牌名称、客户素材、专有插画、文案、模板或源代码；允许复刻的是布局比例、层级、信息密度、组件形态、响应式行为和动效节奏。唯一经 Product Owner 于 2026-09-20 明确批准的素材例外是登录页：允许直接引用 Vuely `/sign-in` 当前使用的 `left_cloud.avif`、`right_cloud.avif` 及对应渐变、定位和裁切方式；不得把该例外外推到其他页面或素材。

## 实现与验证入口

- 所有 UI 只使用批准的 semantic token 和共享应用壳层；有意差异写入对应 UI Evidence Map。
- 实现前更新验收场景；实现后运行相关组件测试与定向 `pnpm test:e2e`。
- 阶段完成证据与质量判定见 [`QUALITY_SCORE.md`](./QUALITY_SCORE.md)。
