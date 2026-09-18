# Frontend and Vuely-First UI Rules

本文件是 SignFlow 前端视觉与交互硬约束的专题入口。详细 token、组件、响应式和动效规格见 [`UI Design System`](./superpowers/specs/2026-08-30-ui-design-system-and-interaction-design.md)；逐阶段观察证据位于 [`ui-evidence/`](./ui-evidence/)。

## 视觉与交互硬约束

- SignFlow 登录态产品 UI 必须以 Vuely 登录态应用为第一视觉与交互基准，不得自行演变成 Linear、Stripe 或其他通用 Dashboard 风格。Linear/Stripe 只能补充 Vuely 未展示的可用性、表单清晰度和无障碍细节，不能改变可见的 Vuely 风格。
- 除 Opportunity Discovery 外，凡 Vuely 已有对应功能、流程或页面的 SignFlow 界面，都必须逐页、逐状态对标 Vuely 登录态界面：信息架构、导航位置、布局比例、组件形态、字段顺序、交互路径、响应式行为和动效节奏均以已观察证据为准。只有品牌标识、业务文案、必要的产品差异和无障碍修正可以调整；不得以品牌统一、技术便利或通用 SaaS 惯例为由另起一套 UI。若缺少关键状态证据，必须先回看 Vuely 视频和关键帧并补齐 `docs/ui-evidence/`，再实施。
- 公开落地页与登录态产品必须严格区分证据：落地页可使用 Vuely 官网的大标题、天空蓝到暖米色背景和品牌型动效；内部工作台必须使用登录态 Vuely 的 256px 暖灰 sidebar、48px top bar、系统字体、白/暖灰内容面、近黑主 CTA、6–8px 圆角、低阴影、32–40px 控件、紧凑导航和 100–150ms 状态过渡。禁止把落地页的大圆体或大面积渐变硬套到内部工作台。
- 公开落地页与所有产品页面必须使用同一 canonical SignFlow Logo 几何和同一小写 `signflow` wordmark；当前采用 Product Owner 指定的第二张参考图中的紧凑 A-06 App Icon 轮廓（左侧下折、中央咬合、下部箭头），不得替换为第一张参考图中上下笔画连续的宽版 S。标记为纯黑，SVG 画布必须透明，不得绘制白色圆角底板或其他背景。禁止分别用 CSS、内嵌 SVG 或重新描摹维护不同几何。当前 canonical 源为 `apps/web/public/brand/signflow-mark.svg`；若静态发布目录需要部署副本，该副本必须与 canonical 源字节一致，并由落地页—工作台品牌合同测试强制校验。浏览器直接加载的静态落地页引用 URL 必须带品牌版本；Next.js 工作台使用构建内容哈希，不给 `next/image` 本地 SVG 添加 query，避免旧缓存同时保持 Next 16 兼容。
- Opportunity Discovery 是 `OUR DESIGN/我们的设计`，也是唯一没有 Vuely 同功能页面可直接逐页复刻的模块；但它的全局导航、页面标题、toolbar、列表/卡片密度、地图叠层、detail inspector、dialog/sheet、反馈入口、移动端导航和状态反馈必须与 Vuely 已观察的应用壳层及共用组件同构。不得以“Vuely 没有线索模块”为理由使用另一套视觉语言。
- 登录/注册窗口只允许作为公开落地页上的入口或由落地页主动触发，不得作为产品内部页面的前置路由。Demo/MVP 测试阶段，访问 Opportunity、Project、Survey、Mockup、Proposal 等内部页面时不得自动跳转到独立登录页；未认证用户必须直接看到可操作、明确标记的演示工作台和冻结演示数据。免登录仅适用于界面与流程演示，真实租户数据、真实来源同步、持久化写命令、通知、计费和付费 AI 仍必须由 Supabase Auth、显式 grant 与 RLS 拒绝未授权访问，禁止用浏览器假身份、service-role 或关闭 RLS 实现免登录。
- 当前研发应用的 `/` 必须直接进入 `/opportunities`；`/opportunities` 是线索发现入口，不得先显示登录页或因会话失效跳转登录页。产品内部页面不得渲染登录表单、登录弹窗或登录页；需要身份的真实操作只能显示非阻塞状态说明，并可引导用户主动返回独立公开落地页完成登录，不得打断演示浏览路径。落地页与研发应用当前可以独立交付，但登录/注册交互只能归属落地页。
- 每个涉及 UI 的阶段在实现前必须阅读对应 `docs/ui-evidence/` 文件，并回看所引用的 Vuely 视频/关键帧；无法判断时先补证据，禁止凭记忆或通用 SaaS 偏好定稿。
- 每个含 UI 的阶段必须严格执行 `证据补齐 → UI 合同/可操作预览 → 自动视觉与可用性验证 → Product Owner 明确书面验收 → 真实数据/持久化命令/外部副作用接入 → 阶段量化门`。UI 未获验收时相关 WBS 最高为 `IN_REVIEW`，不得新增或开启该界面背后的真实同步、写命令、通知、计费或付费 AI；通用底层和安全测试可先完成，但不得宣称阶段功能已交付。
- Opportunity、Project、Survey、Mockup、Pricing、Proposal、Signature 与 Handoff 必须持续复用同一 Vuely-first 应用壳层、canonical Logo、设计 token、组件形态、状态反馈、响应式规则与动效节奏。对应 UI Evidence Map 必须显式记录复用项和有意差异；未解释的跨阶段视觉漂移为阶段门失败。
- 所有登录态产品页面的桌面与 tablet 左侧应用菜单必须固定在视口，页面纵向滚动只能移动主内容区；侧栏内容只有在自身高度超过视口时才允许在侧栏内部滚动。mobile 隐藏左侧栏并使用固定于视口底部的 Home / Opportunities / Projects / More 等价导航。任何阶段、路由或异常状态不得把侧栏降级为随文档滚动的普通块、`sticky` 临时实现或独立页面菜单；共享应用壳层必须以滚动前后位置断言覆盖这一合同。
- 每个 UI 阶段门必须提供 1440×900、1280×720、768×1024、390×844、360×800 五视口截图、横向溢出为 0、控制台错误为 0、键盘/焦点/Reduced Motion 证据，并由 Product Owner 明确接受 Vuely 对齐与所有有意差异后才能 `DONE`。
- 不复制 Vuely 的 Logo、品牌名称、客户素材、专有插画、文案、模板或源代码；允许复刻的是布局比例、层级、信息密度、组件形态、响应式行为和动效节奏。

## 实现与验证入口

- 所有 UI 只使用批准的 semantic token 和共享应用壳层；有意差异写入对应 UI Evidence Map。
- 实现前更新验收场景；实现后运行相关组件测试与定向 `pnpm test:e2e`。
- 阶段完成证据与质量判定见 [`QUALITY_SCORE.md`](./QUALITY_SCORE.md)。
