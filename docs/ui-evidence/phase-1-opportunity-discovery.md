# 第一阶段 UI 证据映射——机会发现 Alpha 版

状态：`IN_REVIEW — SINGLE_BUTTON_UI_ACCEPTED; REMAINING_G1_GATES_OPEN`
产品负责人验收：`单按钮 UI：ACCEPTED（2026-09-09，原话：“单按钮 UI 验收通过”）；其他待验收项保持原状态，未授权真实转换接入`

## 强制视觉基线

- 本阶段所有内部产品页面以登录态 Vuely 为第一视觉基准，不以公开官网或独立 Linear/Stripe Dashboard 为基准。
- Opportunity 是 SignFlow 自有功能，但必须使用 Vuely 同构的 sidebar、top bar、page header、toolbar、list/card、map overlay、inspector、dialog/sheet、feedback 和移动端导航。
- `/` 直接进入 `/opportunities`；不得用登录页取代线索发现入口。未认证只改变数据/命令可用状态，不改变首个页面的产品信息架构。
- 登录/注册交互只归属已批准的公开落地页；内部页面不显示登录表单、弹窗或跳转。落地页通过 `Explore opportunities` / `Open the workspace` 直接进入 `/opportunities`，并与工作台使用同一 canonical SignFlow Logo 资产。
- 若实际渲染与本文件引用的视频证据存在冲突，先回看视频与关键帧并更新证据标签，再修改 UI；不得用个人审美覆盖已观察事实。

Vuely 中没有已观察到的机会发现（Opportunity Discovery）模块。因此，SignFlow 仅复用 Vuely 中已观察到的界面框架、信息密度、项目列表延续模式、响应式 Web 行为、反馈入口位置、卡片样式、状态反馈和动效节奏。信号来源、评分、地图/列表审核、来源追溯和禁止处理均明确标记为 `OUR DESIGN`。

| SignFlow 路由/状态               | 用户目标                                                      | Vuely 证据                                                                                   | 标签                                                       | 对齐目标                                                               | SignFlow 差异                                                                                                                                 | 视觉/交互测试                                                         | 产品验收                                       |
| -------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| 公开落地页登录/注册入口          | 登录或创建组织，再进入真实组织工作区                          | 视频 #2：移动端浏览器登录支持 Google/邮箱以及响应式 Web/PWA 访问                             | 登录能力为 `OBSERVED`；仅落地页承载为 `OUR DESIGN`         | 克制的表单层级、明确等待/错误状态、适配移动端安全区域                  | 使用 Supabase Auth；内部页面只显示冻结演示工作台，不承载登录 UI                                                                               | 身份验证键盘顺序、无效/已禁用成员、落地页→工作台入口与 Logo 合同      | `PENDING`                                      |
| 全局产品工作台框架               | 在 Home、Opportunities 和 Projects 之间切换，同时保留审核状态 | 视频 #1：Dashboard/全局导航/反馈；视频 #2：移动端 Home/Projects/Settings 导航                | 界面框架为 `OBSERVED`；Opportunities 导航项为 `OUR DESIGN` | 与 Vuely 相似的紧凑导航、常驻反馈/帮助入口、响应式移动导航、克制的转场 | 将 Opportunities 添加为首个业务操作对象；未登录仍可浏览冻结演示流程                                                                           | 五种视口下的界面框架视觉回归；Reduced Motion；内部登录链接数量 0      | `PENDING`                                      |
| `/opportunities?view=map`        | 查看合格业务信号的地理聚集位置，并选择一条进行审核            | 视频 #4：选择地址后打开地理地图，并支持定位招牌 Pin                                          | `OUR DESIGN`                                               | 复用 Vuely 的地图/卡片叠层、圆角控件、明确选中状态和稳定视口           | 机会 Pin 使用确定性分数区间和来源数量；不得声称 Vuely 具备线索地图                                                                            | Pin/列表同步、聚类、键盘可访问的结果列表、空/错误/加载状态            | `PENDING`                                      |
| `/opportunities?view=list`       | 排序和筛选信号，并在之后继续审核                              | 视频 #3：Project 列表可重新打开并继续持久化工作；视频 #1：Needs Attention 和 Recent Projects | `OUR DESIGN`                                               | 与 Vuely 相似的行密度、渐进披露、持久状态、更新时间和需关注原因        | 增加简明总分和来源新鲜度；Assign/Next action 不在 Opportunity 列表，归 Project 域；展开区不重复标题/地址                                      | 500 行夹具、筛选/排序持久化、唯一标题、五种视口视觉差异测试           | `PENDING`                                      |
| `/opportunities/:opportunityId`  | 理解机会产生原因，并以一次人工确认创建预填项目                | 视频 #3：持久化的聚合工作区；视频 #8：按步骤从 Project 证据延续到输出                        | `OUR DESIGN`                                               | 选中列表行下方的紧凑详情区、明确状态反馈、地图保持无遮挡               | 增加信号时间线、来源追溯、简明确定性总分和唯一 `Create project` UI 预览                                                                       | 直接链接重载、过期版本、权限、无证据及数据源不可用状态                | `PENDING`                                      |
| 机会详情 → 证据抽屉              | 在不离开当前决策上下文的情况下检查不可变来源事实              | 视频 #1：活动/需关注上下文；视频 #3：重新打开并继续                                          | `OUR DESIGN`                                               | 与 Vuely 相似的模态框/抽屉层级、背景变暗、明确的关闭/返回行为          | 主链接打开来源数据集的可读 `Data` 页签；抽屉展示 record ID、observed time、raw hash、license                                                  | 焦点锁定/恢复、Escape、Data 页 URL、provenance 完整性                 | `PENDING`                                      |
| 机会详情 → 评分摘要              | 快速判断机会优先级，不展开评分细则                            | 未观察到 Vuely 中存在等价功能                                                                | `OUR DESIGN`                                               | 仅沿用 Vuely 的字体、间距和克制卡片样式                                | UI 仅显示总分、bucket 和确定性标签；算法细则不在详情展开                                                                                      | 总分可读、无 disclosure/button、屏幕阅读器标签                        | `PENDING`                                      |
| 机会详情 → `Create project`      | 一次点击即为人工确认并预览创建预填项目                        | 视频 #19：分类反馈表单的完成反馈仅作克制状态反馈参考                                         | `OUR DESIGN`                                               | 唯一主操作、明确的预览状态反馈、无阻塞表单、克制的成功确认             | 可见转换操作仅 `1`；无 modal、创建前字段 `0`、点击 `1`；预览成功同一位置显示 `Open project`，不写云端。Reject/Merge/Suppress 留给未来后台治理 | 单按钮 E2E、无可见替代操作、未点击自动建项目 `0`、无云端 Preview 写入 | `ACCEPTED（2026-09-09；“单按钮 UI 验收通过”）` |
| 空/加载/错误/权限/数据源禁用状态 | 正确恢复，避免将“无数据”误认为“操作成功”                      | 视频 #1：Needs Attention 和业务状态界面                                                      | 状态样式为 `INFERRED`；内容为 `OUR DESIGN`                 | 骨架屏保持布局稳定；错误说明原因和下一步；不得伪造成功状态             | 提供 trace ID 和数据源健康状态上下文，便于采取恢复行动                                                                                        | 控制台错误 `0`；重试有界；键盘和屏幕阅读器检查                        | `PENDING`                                      |

## 动效契约

- 路由/内容入场沿用 Vuely 克制的淡入/位移节奏；实施期间必须对照视频 #1/#3 测量准确时长，并在视觉验收前记录。
- 地图选中时可以通过动画强调 Pin/卡片，但评分变化不得使用活泼弹跳，也不得仅依靠颜色表达含义。
- 当 `prefers-reduced-motion: reduce` 启用时，路由转场、地图飞行动画、数字递增动画和骨架屏微光必须停止或立即完成。

## G1 UI 阶段门

2026-09-07 本地浏览器实测证据：公开落地页 `http://127.0.0.1:4173/` 的 `Explore opportunities` 精确解析为 `http://127.0.0.1:3018/opportunities`；Footer `Sign in` 打开原生 Dialog，iframe 精确加载 `http://127.0.0.1:3018/login?next=%2Fopportunities`，其中 `Open your workspace` 标题和 `Create workspace` 操作均可见；落地页 Logo 发布副本可独立加载且与 canonical 源字节一致。该证据只证明页面衔接与资产一致性，不代替 Product Owner 最终视觉签核。

按 [CR-006](../project-management/change-requests/CR-006-ui-first-stage-sequencing.md)，`/opportunities` 仍是预接入 UI 审核版。Product Owner 于 2026-09-09 书面回复“单按钮 UI 验收通过”；这只接受唯一主操作的 UI 合同，并允许按该已接受差异更新 golden。当前预览仍须保持 Project 写命令 `0`、云端 Project 写入 `0`；在 G1 全部完成前不得启动真实 `createProject(command)` 或 Phase 2。

- 已映射 UI 路由/状态：第一阶段范围的 `100%`。
- 每项对齐声明均有视频/路由证据；未标记的推断数量：`0`。
- 2026-09-07 Product Owner 接受当前候选后，已按“内部登录 CTA 数量为 0”和统一 `A-06` Logo 重建 1440×900、1280×720、768×1024、390×844、360×800 五视口 golden；更新后独立复跑 G1-10 为 `PASS`，横向溢出 `0/5`、console/page error `0/5`、视觉基线匹配 `5/5`。
- 2026-09-08 按 Product Owner 反馈移除 Google 地图右上角的重复 Opportunity 列表。左侧列表现在是唯一选择入口，点击或键盘 `Enter` 同步驱动 URL、选中态、Detail 与 Google Maps Embed。更新后的 G1-01～08 为 `8/8 PASS`，G1 UI 门为 `5/5 PASS`，五视口 overflow/console 为 `0/5`；动态 Google 地图在 golden 中被 mask，未遮罩地图截图单独保留在 `.scratch/phase-1-opportunity-discovery/visuals/google-maps-embed/`。本轮 visual baseline 仍待 Product Owner 书面接受。
- 2026-09-08 按 Product Owner 进一步反馈，Opportunity Detail 不再作为右侧覆盖式 inspector；它仅作为选中列表行的兄弟节点在该行下方展开。列表行按钮、内联详情及详情内操作控件使用独立 DOM 边界，详情内点击不会重复触发行选择。`selected` URL 参数是列表展开态和 Google Map 目标位置的唯一事实源：选择另一行时一次提交新 ID，旧详情卸载、新详情展开、地图 iframe 重建到新机会位置，页面任一时刻最多存在一个 Detail。桌面端详情只在左栏滚动，地图宽高不变；小于 768px 时改为地图在上、列表/详情在下，二者不重叠。G1-05 与增强后的五视口 G1-10 已分别验证单一详情、Map title/URL 同步、Map 展开前后宽高一致、overflow `0/5`、console/page error `0/5`；单按钮差异的正式 golden 已在 2026-09-09 签核后更新，其他有意视觉差异仍待分别书面接受。
- 2026-09-08 单按钮决策取代此前七路径 Demo：详情仅显示 `Create project`。点击即人工确认；无 modal、创建前字段 `0`，预览成功后在同一位置显示 `Open project`。冻结演示和认证读取路径均已按该合同复验；功能 E2E `7/7 PASS`，同源 mutation 请求 `0`。当前 UI 不调用 `createProject(command)`、不写云端，也不得把这个预览描述为真实转换完成。真实接入固定使用 `OPPORTUNITY_CONVERSION`、`originOpportunityId`、稳定 idempotency key；20 次重放=`1` Project/`1` link、provenance 继承 `100%`。Reject/Merge/Suppress 保留未来后台治理，Assign/Next action 归 Project 域。canonical Logo 继续使用第二张参考图的紧凑 A-06 App Icon 轮廓，透明画布、纯黑图形且不含白色或其他底板。
- 键盘、焦点、Reduced Motion 及 WCAG 2.2 AA 关键路径的既有证据有效；当前候选 G1-09 键盘/焦点复验通过。
- G1-03 新量化门已通过技术验证：可见转换操作=`1`、创建前字段=`0`、点击=`1`、未点击自动建项目=`0`；五视口成功态候选 `5/5`，overflow/console/page error `0/5`，键盘焦点和 Reduced Motion 通过。Product Owner 于 2026-09-09 接受该单按钮 UI；正式 golden 已更新，G1-10 独立复跑 `1/1 PASS`。真实幂等转换仍是 G1 完成后的后续接入门。
- 该签核不改变本表其他 `PENDING` 项，也不关闭 100 次认证 p95、双真实租户、migration drift 或其他 G1 门；Phase 1/G1 继续保持 `IN_REVIEW`，WBS 1.10 不得变为 `DONE`。
