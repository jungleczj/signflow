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

- 方案 B、New Project 地图/Sign 合同、4+1 动态导航与本地可操作 preview 已完成。
- 共享 Project/active Sign 上下文、产物驱动状态和结果页直接衔接已加入方案 B；通用 Next/Confirm 数为 `0`。
- Phase 1 canonical Logo、top bar、sidebar/token 与移动端等价导航已统一到方案 B。五视口 overflow、4→5 导航、canonical Logo 数、Reduced Motion 与 console/page/runtime error 已自动检查；系统 file chooser 的自动接管仍需人工选图验证。
- Product Owner 于 2026-09-18 接受渲染后的 Option B：可见第五项导航为 `Handoff`，页面标题为 `Production handoff`，内部事件为 `handoff_released`；并接受 blocker、内联 activity、refresh error 与 view-only 合同。
- 本验收授权本地 Tasks 1–9 开始真实实现，但不授权云端 Supabase mutation、远端生产副作用或由研发代理执行 migration。
- Product Owner 于 2026-09-18 确认并随后书面通过方案 B 的铺满式宽度修订；预览已按 `32/24/16px` gutter 与 `1600px` cap 更新。五视口宽度利用率均为 `1.00`，overflow 与 console/page/runtime error 均为 `0/5`。
- Product Owner 于 2026-09-18 书面通过修改后的视觉结果，并要求所有页面固定左侧菜单；方案 B 与真实应用共享 CSS 已改为 viewport-fixed sidebar，五视口长页面滚动位置偏移失败为 `0/5`。
