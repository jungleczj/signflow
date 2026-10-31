# Phase 2 Project 双入口任务合同

状态：`ACCEPTED — WORKSPACE_DETAILED_CONTRACT_ACCEPTED; LOCAL_TASKS_1_TO_9_AUTHORIZED`

## 目标与用户结果

交付 SignFlow 的最薄真实 Project 纵向切片：用户无需 Opportunity 即可从 Projects 创建项目；人工确认的 Opportunity 也能通过同一个应用服务幂等转换；两种来源进入能力相同、可重新打开的 Project Workspace。后台保留八个独立里程碑，前台使用四个常驻阶段，并在 `agreement_executed` 后动态显示第五项 `Handoff`；其页面标题为 `Production handoff`，内部事件为 `handoff_released`。

## 非目标

- Phase 2 不实现真实 Survey、Mockup、Pricing、Proposal、Signature 或 Handoff 产物；只建立可被后续阶段消费的 Project、Sign、Map、Placement 与里程碑边界。
- Phase 2 不引入 CRM 供应商或导入界面；只让 `CRM_IMPORT` 通过同一领域合同测试。
- Phase 2 不生成 fabrication drawing、permit drawing、firm quote 或客户可接受 Proposal。
- 2026-09-18 Product Owner 已书面接受渲染后的 Option B，授权本地 Tasks 1–9 的真实实现；任何云端 Supabase mutation 仍只能由负责人手动执行。

## 证据分类

- `OBSERVED`：Vuely 视频 #3/#4 显示全页 New Project、地址后展开二维地图、地图左上 Sign 列表/行内编辑、Add Map 导入 floor plan、Contacts/Surveyor/Notes、页面底部 actions，以及创建后的 `Project Details → Site Survey → Sign Mockups → Proposal` 横向导航和详情/地图双列内容。
- `INFERRED`：共享 Sign identity 配合每张二维 Map 的独立归一化 placement；Vuely 视频未暴露其内部 schema。
- `OUR DESIGN`：结构化地址字段、统一 `createProject(command)`、三种 origin、八个内部 milestone、4+1 动态导航、内联 Recent changes、明确 blocker、可恢复错误、只读权限，以及签约后出现的可见 `Handoff` / 页面标题 `Production handoff`。

证据事实源：[`docs/ui-evidence/phase-2-project-dual-entry-workspace.md`](../../docs/ui-evidence/phase-2-project-dual-entry-workspace.md)。

## 硬约束

1. `MANUAL | OPPORTUNITY_CONVERSION | CRM_IMPORT` 全部调用同一个 `createProject(command)`；`verticalKey` 固定为 `SIGNAGE`，UI 垂直选择器数为 `0`。
2. `originOpportunityId` 对 `MANUAL` 与 `CRM_IMPORT` 可空；来源只做归因，不参与授权或能力开关。
3. Opportunity 转换由数据库唯一约束和 idempotency key 双重保护；20 次重放返回同一个 Project ID，并且只有一条 active origin link。
4. 每次写操作含 organization、actor、idempotency key 和 trace ID；跨租户 SELECT/INSERT/UPDATE/DELETE 成功数为 `0`。
5. `Shop Location` 不得代替 Client Location、Project Site 或 Sign Location。
6. Project 当前状态可缓存，但 `project_stage_events` 是 append-only 权威历史；只覆盖状态而不写事件的路径数为 `0`。
7. 地图为二维语境；pin 不代表测量、CAD、碰撞或 firm quote。浏览器预览可以读取本地文件，真实文件必须进入 private Storage 且保存内容 hash。
8. 未签约前前台导航数为 `4`；`agreement_executed` 后为 `5`。八个后台检查点不得重新暴露成八项顶栏。
9. 所有 schema 变更只从 `supabase/schemas/` 事实源生成可审查 migration；云端 dry-run、push 和数据写入只能由负责人手动执行。
10. 阶段串接采用共享 Project/active Sign 上下文、产物驱动状态和结果页语义动作；不得添加通用 `Next`、`Continue` 或阶段级 `Confirm` 按钮。Survey 产物可直接生成 Mockup，Mockup 产物可直接计算价格或打开 Proposal，Handoff 只由 executed agreement 解锁。
11. 所有阶段严格复用同一应用壳层：canonical A-06 SignFlow Logo、48px top bar、桌面 256px sidebar、tablet compact rail、移动端 Home/Opportunities/Projects/More 底部导航，以及同一色彩、圆角、排版、焦点与 Reduced Motion token。阶段只能替换主工作区，不能创建独立壳层或重排主导航。
12. 所有 Phase 2 页面和函数必须从已完成的 Phase 1 Opportunities 与共享应用壳层扩展并保持可用链接；不得作为孤立 demo、独立导航或替代壳层实现。
13. New Project 与 Project Workspace 共用响应式内容宽度合同：桌面占满应用壳层剩余画布并保留 `32px` gutter、ultra-wide 最大 `1600px`；tablet gutter `24px`；mobile gutter `16px` 且单列。不得重新收窄为居中的 `680px/980px` 孤岛。
14. 所有页面的 desktop/tablet 左侧应用菜单必须固定于视口，只有主内容随页面滚动；侧栏过高时只允许自身内部滚动。mobile 隐藏左侧栏并保持底部等价导航固定。共享 Shell 的滚动前后位置偏移失败必须为 `0/5`。

## 依赖、关键路径与文件所有权

- 前置依赖：CR-007 允许无副作用 Phase 2 UI 先行；CR-008 已批准 4+1 信息架构；2026-09-18 Product Owner 已接受渲染后的 Option B Workspace 合同，授权本地 Tasks 1–9。
- 关键路径：UI acceptance → Workflow Core contracts → schema/RLS/RPC → unified application service → web routes/UI → manual/conversion/link E2E → G2 evidence。
- 可并行项：UI golden fixtures 与纯领域 contract 可在不共享写面的前提下并行；schema、RPC 与 Supabase adapter 必须按序汇合。
- `packages/workflow-core/`：Project 通用合同、状态与应用服务；不得 import `vertical-signage` 或 `opportunity-core`。
- `packages/vertical-signage/`：Sign、Map placement 与八个里程碑的 signage 注册；只通过 Workflow Core 公开契约接入。
- `apps/web/app/projects/` 与 `apps/web/src/lib/projects/`：路由、UI、HTTP boundary 与 Supabase adapter。
- `supabase/schemas/31_*` 至 `33_*`、`99_*`：Project 数据、命令、查询和 grants/RLS。
- `tests/e2e/g2-*` 与 `scripts/db/project-*`：G2 E2E、schema、幂等、租户隔离与阶段证据。

## 先失败的检查与验收命令

实施开始时以下检查应因模块/路由尚不存在而失败，而不是用占位实现制造通过：

```bash
pnpm --filter @signflow/workflow-core test
pnpm --filter @signflow/web test -- src/lib/projects
pnpm exec playwright test tests/e2e/g2-project-workflows.spec.ts
node --test scripts/db/project-schema-contract.test.mjs
```

最终最低验证：

```bash
pnpm verify:workspace
pnpm db:validate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright test tests/e2e/g2-project-workflows.spec.ts tests/e2e/g2-project-quality-gates.spec.ts
```

云端行为证据必须由负责人手动执行 migration 后再运行批准的定向验证；未收到回传结果时，租户隔离、真实并发幂等与 API p95 只能标记为 `UNVERIFIED`，不得将内存测试冒充 G2 通过。

## 当前进度与人工门

- 2026-10-03 增量：用户已回传 placement repair `SIGN_PLACEMENT_REPAIR_APPLIED`、`legacy=false / runtime_fix=true` 并确认地图保存“当前功能已正常”；随后代理只读目录检查一致，不再把该 503 故障列为待迁移。用户新增的标题/状态布局、Sign count、Survey 菜单/CTA/备注、Client Name 显示及 Sign 外观/编号同步详见 [当前 UI 任务与实测证据](./sign-appearance-sync.md)。本轮无 schema/migration 或云端写；视觉增量及总体 G2 仍为 `IN_REVIEW`，不把用户功能确认扩张为未测的全套量化门通过。

- 方案 B、New Project 地图/Sign 合同、4+1 动态导航与本地可操作 preview 已完成。
- 共享 Project/active Sign 上下文、产物驱动状态和结果页直接衔接已加入方案 B；通用 Next/Confirm 数为 `0`。
- Phase 1 canonical Logo、top bar、sidebar/token 与移动端等价导航已统一到方案 B。五视口 overflow、4→5 导航、canonical Logo 数、Reduced Motion 与 console/page/runtime error 已自动检查；系统 file chooser 的自动接管仍需人工选图验证。
- Product Owner 于 2026-09-18 接受渲染后的 Option B：可见第五项导航为 `Handoff`，页面标题为 `Production handoff`，内部事件为 `handoff_released`；并接受 blocker、内联 activity、refresh error 与 view-only 合同。
- 本验收授权本地 Tasks 1–9 开始真实实现，但不授权云端 Supabase mutation、远端生产副作用或由研发代理执行 migration。
- Product Owner 于 2026-09-18 确认并随后书面通过方案 B 的铺满式宽度修订；预览已按 `32/24/16px` gutter 与 `1600px` cap 更新。五视口宽度利用率均为 `1.00`，overflow 与 console/page/runtime error 均为 `0/5`。
- Product Owner 于 2026-09-18 书面通过修改后的视觉结果，并要求所有页面固定左侧菜单；方案 B 与真实应用共享 CSS 已改为 viewport-fixed sidebar，五视口长页面滚动位置偏移失败为 `0/5`。
- 2026-09-19 已移除运行时样例 Project/Opportunity fallback：未认证 Projects 显示真实权限/空状态；New Project 默认为空；地址地图由用户输入的真实地址驱动；Opportunity 只读取近期有限来源页并先做资格过滤、分页、排序和 CSV 导出。
- 2026-09-19 已将 Survey、Concept、Proposal 与 Handoff 的可见操作接到真实 `advance_project_workflow` RPC 与 append-only stage events，不再使用 localStorage 或按钮假成功。对应 forward migration 为 `20260919111000_project_workflow_actions.sql`，必须由负责人手工执行后才能在真实认证 Project 上持久化。
- 2026-09-19 Add Map 已从浏览器临时预览接入认证上传：服务端验证 PNG/JPEG/WebP 与 6 MB 上限、计算 SHA-256、写入 tenant-scoped private `project-maps` bucket；Project 只保存 hash，Workspace 通过短时签名 URL 重开真实图片并恢复同一 Sign 在附加地图上的 placement。本地 `G2-01A` 已通过；`20260919143000_project_map_assets.sql`、私有 bucket 设置和真实云端上传/跨租户拒绝仍须负责人手工执行与回传。
- 2026-09-20 研发代理使用 Supabase CLI 2.98.2 对固定生产项目执行了纯 catalog `SELECT`：Project 所需表缺失数 `0`、RPC 缺失数 `0`、RLS 异常数 `0`、公开/anon/service-role 异常授权数 `0`，且 `create_project` 与 `advance_project_workflow` 均存在。因此 `projectMigrationApplied` 与 `workflowMigrationApplied` 已有远端对象证据并更新为 `true`。但远端不存在 `supabase_migrations.schema_migrations`，不能证明规范 migration history；`remoteMigrationApplied` 仍保持 `false`。去敏聚合证据见 `g2-cloud-catalog-readonly-2026-09-20.json`。
- 2026-09-20 登录态与 workspace 授权已解耦：SSR 只产生 `SESSION_PENDING` 展示态，Projects/Opportunities 再由真实 API 的 `200/401/403` 收敛为 member、public 或 no-workspace。此修复不放宽任何 API/RLS 权限；当前 diff 的本地 G2 全套重新通过 `11/11`，入口/登录回归通过 `6/6`。
- 同日 onboarding 不再把所有 workspace RPC 失败误报为登录失败：只有真实 `401` 要求重新登录，`400` 指向输入修正，`502` 明确保留现有登录并允许重试。登录后仍不会自动跳转或强制创建 workspace。
- 2026-09-20 最新只读浏览器复核确认 Google/Supabase 会话已存在：Projects 从 `SESSION_PENDING` 收敛为 `SIGNED_IN_NO_WORKSPACE`，没有样例 Project 或假 workspace。真实创建页已打开并保留在 `http://127.0.0.1:3019/onboarding?next=%2Fprojects%2Fnew`；因 Product Owner 尚未提供真实招牌公司名称，研发代理未写入虚构组织，真实 Project 行为门继续等待人工输入。
- 2026-09-20 09:50Z 只读复核确认 `20260919143000_project_map_assets.sql` 的对象已落地：Storage policy 数为 `2`、Project Map hash constraint 与 asset trigger 均存在；`project-maps` bucket 也同时满足 private、6 MB 和 PNG/JPEG/WebP 精确白名单。`mapAssetMigrationApplied`、`privateMapBucketConfigured` 与 `catalogVerification` 均已按远端对象证据更新为 `true`。
- 同次真实行为预检只检查环境变量名和可见页面状态：当前配置的 `G2_*` 变量数为 `0`，内置浏览器与连接的 Chrome 中 `/projects` 都是 `PUBLIC_DEMO` 且明确要求登录，不显示样例 Project，也没有 Opportunity 写入口。未读取 cookie、token、localStorage、业务行或 PII；在负责人提供两个真实 active-member session 与真实业务输入前，不得伪造或绕过 `G2-CLOUD` 门。证据见 `g2-real-behavior-preflight-2026-09-20.json`。
- 新增 `scripts/g2/run-real-gate.sh` 作为负责人侧安全交互入口：所有真实 session/payload/图片路径均隐藏输入、只驻留子进程、退出即清除；JSON、版本、价格、图片大小和 MIME 在任何请求前 fail closed。`scripts/g2/run-real-gate.test.mjs` 以真实脚本行为证明完整输入会调用既有 Playwright G2 门，缺失/非法输入不会调用，并且输出不含敏感值。
- 2026-09-20 当前 diff 回归暴露出本地 `next dev` 与 `next start` 共用 `.next` 会让运行中的生产 HTML 引用已被覆盖的静态 hash chunk，导致所有客户端交互失去水合。`apps/web/next.config.ts` 已将 development 输出隔离到 `.next-dev`，并由落地页—应用集成合同拒绝回归。重新生产构建、重启 3018 后，Phase 2 非云 E2E 恢复为 `9/9`。
- 2026-09-20 在重建后的 3018 真实运行时完成 Phase 1 → Phase 2 只读集成复核：Opportunity 页面查询 `4` 个真实公开源、只评估最近 `150` 条、Page 1 仅保留 `2` 条并排除 `147` 条；分页可进入 Page 2。展开机会后无需进入单独证据页即可看到发布时间、申请决定、源记录状态、机会流程状态、申请号、来源机构、最后观察时间和原始来源链接。公开访客的 Project 创建保持禁用并引导登录，没有样例 fallback 或假写入。去敏聚合证据见 `g2-opportunity-integration-readonly-2026-09-20.json`。
- 当前完整功能差距和后续阶段归属见 [`docs/research/2026-09-19-vuely-functional-flow-gap-audit.md`](../../docs/research/2026-09-19-vuely-functional-flow-gap-audit.md)。Add Map 的本地 private Storage 合同、内容 hash 与重开路径已实现；远端 migration/bucket 和真实资产行为证据未回传前仍为 `IN_REVIEW / NO_GO`。
- 2026-09-20 当前 diff 在隔离的 `.next-e2e` 开发输出与 `http://127.0.0.1:3019` 上完成本地回归：Phase 2 非云 Playwright `11/11`，其中新增 NEW Opportunity 单次显式确认创建，以及 Survey → Mockups → Pricing/Proposal 持久产物串接和 premature Handoff 拒绝；登录 UI、OAuth 请求合同、magic-link mock 和五视口测试 `5/5`，但这些不构成真实认证通过；Vitest `486/486`（另有 `2` 个真实云端门按设计跳过）；Node/DB/workspace/landing 合同 `124/124`；Production Next build、Workspace 和 migration validation 均退出 `0`。Project 列表的 route/list loading 状态已改为不同可访问名称，避免自动化和屏幕阅读器歧义。
- 2026-09-20 真实 Google OAuth 复现得到 Supabase `400 validation_failed: Unsupported provider: provider is not enabled`。在 Product Owner 手动启用 hosted Supabase Google Provider、配置 Google OAuth 凭据及允许 `http://127.0.0.1:3019/auth/callback`，并完成真实授权→callback→session→目标页→授权写入前，登录与依赖登录的 Project 创建保持 `UNVERIFIED / NO_GO`，不得用上述 `5/5` mock 合同代替。
- 2026-09-20 未认证 New Project 的假提交已移除：提交动作改为明确的 `Sign in to create` 并携带 `/projects/new` 目标进入登录，不再显示 `Preview only — not saved`。登录、Opportunities、Projects 与 New Project 的单一应用壳层 E2E `1/1` 通过。公开 Opportunity API 还在评分与 UI 前按 `source_record_id + raw_hash` 去除跨数据集镜像 Evidence；当前固定快照遍历 `5` 页、审计 `98` 个 Opportunity，重复 Evidence 对为 `0`。
- 同日公开 Opportunity API 已改为在完整有界发现窗口内先完成资格筛选、跨来源聚合和去重，再对最终集合稳定分页；实时复核为 `96` 个最终候选，页面大小依次 `20/20/20/20/16`。页面级 UI 不再暴露来源数量、原始抓取批次或过滤计数，单条 Opportunity 的真实 Evidence、来源机构、状态和原始链接继续保留。
- G2 verifier 已随新增旅程升级为本地 `11/11` 强制门，verifier 合同 `9/9` 通过；candidate 仍因真实 `20→1`、双租户、workflow/map reopen、`100` 次 p95、migration history 和运行时验收缺失而正确返回 `NO_GO`。阶段 2 核心重叠交接见 [`docs/exec-plans/active/phase-2-core-overlap-handoff.md`](../../docs/exec-plans/active/phase-2-core-overlap-handoff.md)。
- 2026-09-21 真实 Google 登录态复核发现租户 Opportunity RPC 仍返回旧版 Evidence 投影（缺少 `evidence/effective_at`），前端事实提取因此抛出 `OPPORTUNITY_QUERY_UNEXPECTED`。读取模型现对缺失事实 fail-open 为明确的“来源未提供”，不伪造发布时间/状态；同一真实工作区已恢复加载 `50` 条 Opportunity。共享应用壳层左下账号区同时改为读取已验证 claims，显示真实 Google 姓名、邮箱、头像缩写和 API 确认后的 workspace role；Projects/New Project/Project Workspace 共用同一实现。Project create 的 Supabase adapter/HTTP/UI 现保留去敏后的稳定 database code、resource 和 trace，下一次真实重试可定位原先被吞成泛化 500 的失败。当前 Web Vitest `228/228`（另 `2` 个云端门跳过）、lint、typecheck、production build 均退出 `0`；真实 Project 创建仍须使用负责人真实业务输入重试，未冒充完成。
- 2026-10-01 当前 diff 将 New Project 与 Project Details 收敛为同一 `SignMapEditor`：Add Map 悬停/聚焦下拉 Add Sign；palette 默认窄竖栏、悬停展开；双击名称或铅笔图标原位编辑名称、颜色、`WALL/MONUMENT/PYLON` 形状和边框；地图与 palette 共用同一水滴 pin SVG。历史 Sign 拖动 mutation 成功后保留 optimistic 坐标，直到读模型确认同坐标才解除，避免刷新回弹。实测 `G2-01A/G2-01B/G2-01C` Playwright `3/3`、相关 Web Vitest `14/14`、placement DB contract `5/5`、Project Sign boundary tests `43/43`、lint/typecheck/build 均 exit `0`。云端仍须负责人确认已手工执行 `20261001152000_project_sign_placement_runtime_fix.sql`；未回传前真实生产 placement 保持 `IN_REVIEW`。
- 2026-10-01 后续修复补齐同一组件的草稿/持久化 Sign 删除、第四种 `DIAMOND` 外形、名称与 pin 图标垂直居中，以及删除后的 stale-read 墓碑保护；新建时的归一化坐标继续由 `createProject(command)` 原子写入，编辑时移动由版本化 placement command 写入并在刷新/重开时从 Workspace 投影恢复。地图 chrome 统一使用 `38px` 紧凑尺寸：折叠 palette 宽度、缩放列宽度、Satellite/Add Map/全屏高度相同，全屏为 `38×38px`。当前组合 Playwright `G2-01A/B/C/D` 为 `4/4`，Project Sign 定向 Vitest `69/69`，DB 合同 `7/7`，Web typecheck、migration validation 与 diff whitespace check 均 exit `0`。真实 update/delete/DIAMOND RPC 需要负责人手工执行 [`20261001171000_project_sign_management_commands.sql`](../../supabase/migrations/20261001171000_project_sign_management_commands.sql)；执行及回传前云端删除仍为 `UNVERIFIED / IN_REVIEW`。
 - 2026-10-02 `INFERRED`：针对拖动后回弹及重复创建，Project Overview 在首次新增 Sign 获得真实 ID 后保留 draft→persisted ID 映射，后续拖动只对同一 `signId` 发送版本化 `PATCH /placement`；陈旧 Workspace GET 不再将已确认的 Sign 当作未保存，乐观坐标保持到读模型确认。数据库现有 `sign_map_pins_sign_map_unique (organization_id, sign_id, map_id)` 与 `ON CONFLICT ON CONSTRAINT ... DO UPDATE` 用同一 pin 行更新 x/y；本轮 pgTAP 合同增加“移动前后 pin.id 不变”断言。HTTP 写入后用同一 actor 再读 Workspace，只在同一 Sign/Map 的新坐标被读回时返回成功；未确认返回稳定 `502`，不再误报保存成功。`OBSERVED` 当前 diff 本地实测：Project Vitest `93/93`（含 HTTP read-back 正/反合同）、placement schema/composition Node 合同 `5/5`、浏览器 mock API 旅程 `G2-01A/B/B2/B3/C/D` 为 `6/6`、Web typecheck/lint 退出 `0`。这些不等同于真实云端持久化：负责人须在真实已授权 Project 上拖动、等待保存提示、刷新/重新登录核对同一 Sign 的新位置，并运行 [`sign-placement-readonly-check.sql`](./sign-placement-readonly-check.sql) 核验已手工落地的 runtime fix（只返回布尔值，不读取业务行）。本机 `supabase db query --linked` 因仓库未 link Project 退出 `1`；改用已配置数据库 URL 的同一只读查询亦退出 `1`，未得到云端结果，且未打印连接值或任何业务行。未收到远端结果前，云端位置保存保持 `UNVERIFIED / IN_REVIEW`；若 runtime fix 缺失，须准备新的 forward migration 并由负责人手工执行，不改写已部署 migration。
 - 2026-10-02 `OBSERVED`：用户新提供的红色水滴参考图要求更圆的上半部和尖锐底端。New/Edit 共用 `SignPinIcon` 的 `WALL` 图形已改为从该参考图生成的透明遮罩资源（`public/project-assets/sign-waterdrop-mask.png`，128×192、约 15 KB）；轮廓随 Sign 颜色变化，`S1` 文本仍位于图形头部中心，地图尺寸保持前轮缩小 15% 的 `34×44.2px`。内置浏览器在 New Project 的已选公开测试地址上看到地图与 palette 同一水滴；焦点文字测量为图标横向正中。参考大图与实际地图截图已在同一视觉复核输入中并列查看，但截图未持久化到仓库；精确像素对比证据仍缺失，不将其写作最终视觉签核。
- 2026-10-02 `OBSERVED（Product Owner 回传只读云目录）`：`placement_rpc_present`、`placement_runtime_present`、`placement_rpc_calls_runtime`、`placement_unique_constraint_present` 及相关授权全部为 `true`，但 `legacy_ambiguous_conflict_present=true`、`placement_runtime_fix_present=false`。故线上仍是 schema 49 的歧义 `ON CONFLICT` 函数；这与 `PATCH /placement 503` 及刷新后旧坐标一致，不是 Webpack 缓存导致。新前滚文件 [`20261002161321_project_sign_placement_runtime_reapply.sql`](../../supabase/migrations/20261002161321_project_sign_placement_runtime_reapply.sql) 仅从 schema 50 的已修正函数机械重放；云端仍须负责人按人工阶段门审查、执行和回传，只读复核须变为 `legacy=false / runtime_fix=true`，再验证同一 Sign 的 pin ID 不变且刷新/重新登录保持新坐标。状态保持 `IN_REVIEW / NO_GO`，不得把本地模拟 API 通过写成云端完成。
- 2026-10-02 `OUR DESIGN`：开发端口 3019 改用独立 `NEXT_DIST_DIR=.next-dev-3019`，避开已验证损坏的共享 Webpack pack；未删除用户其他端口的缓存或停止服务。placement 503 响应现在仅附安全 SQLSTATE 和资源名，不含 SQL 消息或业务数据；编辑地图保存失败保留精确坐标并提供 `Retry save`，旧请求不能覆盖新拖动的状态提示。主线 Project Vitest `142/142`、Web typecheck/定向 ESLint 退出 `0`；mock API 的地图 E2E 只证明前端交互，不证明生产写入成功。
