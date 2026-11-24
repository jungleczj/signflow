# Phase 1 G1 自动验收补齐报告

- 记录时间：2026-09-09（持续更新）
- 范围：Phase 1 当前生产构建、单一云端 Supabase、真实来源同步链路与 G1 自动验收。
- 当前自动决策：`NO_GO`。
- 当前权威状态：四源首次同步和冻结 cursor 重放 `4/4` 已完成，累计 Opportunity/Evidence `749/749`；单按钮 UI 的功能 E2E `7/7 PASS`。Product Owner 于 2026-09-09 书面回复“单按钮 UI 验收通过”；五视口 golden 已据此更新并独立复跑 G1-10 `1/1 PASS`，组合非云端浏览器门以单 worker 复跑 `16/16 PASS`、退出码 `0`。该签核只接受单按钮 UI，不自动接受其他视觉/运行项。剩余硬门包括 100 次真实认证读取 p95 回执、双真实租户隔离回执、migration drift 与其他 G1 运行门。

## 2026-09-14 四源可续跑分页与浏览器契约补充

- **OUR DESIGN / 本地实现**：enabled source 在每批中并行、同一 source 依持久化 cursor 顺序推进。通用编排器保留每 source `100` 页安全上限；30 秒 HTTP 路由则固定每次只提交每 source `1` 页，未穷尽返回 `202 + hasMoreSources`，浏览器续跑，全部完成后才刷新列表。上游页 deadline 为 `20s`，不再与路由预算相等。
- **OUR DESIGN / 保护语义**：每页生成独立的 idempotency key 与 trace；请求中断会在启动下一页、取页返回和提交前停止并保留 abort reason。connector 返回空、当前或已见 cursor 时，在 `ingestPage`/持久化前拒绝，避免回环 cursor 被提交或被标记为完成。
- **OBSERVED / 浏览器契约**：G1-07A 已验证 `749` 条 Opportunity 以两页读取完成；G1-07B 验证同步按 `202 → 200` 两批连续执行并仅在 terminal 后刷新。Source Evidence 的 `Data` 页按 record ID 查询，读模型保留原始 `apiUrl`。
- **OBSERVED / 新鲜自动证据**：Web `98/98 PASS`（两个需人工凭据的云端门按设计跳过）、ingest-worker `113/113 PASS`；全仓 test、typecheck、lint、format、production build 均退出 `0`；Opportunity/工作流/质量非登录浏览器门 `18/18 PASS`，五视口 overflow/console `0/5` 且截图 hash 未漂移；`verify-workspace`、`db:validate` 与 `git diff --check` 均通过。
- **边界**：上述是本地实现及浏览器契约证据，**不是云端认证实测**；登录后的真实 API 全量计数、重复数、四源健康和性能回执仍需 Product Owner 执行。此轮没有云端写入。G1 仍为 `IN_REVIEW` / `NO_GO`。

## 2026-09-14 非登录核心可靠性补充

- 修复审计发现的 source health 缺口：上游超时/连接器错误现在产生受限 `DEGRADED` 健康投影，包含失败次数、错误码和 source trace；不推进 cursor、不覆盖最近成功时间，且健康投影自身失败不掩盖原始错误。
- 新增声明式 SQL 与机械生成 migration `20260914103000_source_sync_failure.sql`，并以权限、租户、actor、cursor-safe 和 migration composition 合同锁定。代理没有操作云端数据库；等待 Product Owner 手动应用。
- 新鲜回归：根静态/验证器 `73/73`，Core `43/43`、Connectors `34/34`、Worker `113/113`、Vertical Signage `7/7`、Web `101/101`（2 个手工云端门跳过）；typecheck、lint、format、`db:validate`、production build、`git diff --check` 均退出 `0`。
- 本次无 UI 变更；沿用同日 Opportunity 非登录 E2E `18/18` 与五视口 golden 无漂移证据。登录按 Product Owner 指示后置。
- G1 仍为 `NO_GO`：新 migration 未在云端应用，真实认证四源全量/重复同步、100 次 p95、双租户 G1-12、migration drift 与整页视觉书面签核仍未闭合。

## 2026-09-14 招牌机会资格与公开全量读取补充

- **OUR DESIGN / 资格边界**：原始公共记录不再直接等同于 Opportunity。招牌许可为直接主信号；商业施工许可仅在租户改善、新店面、零售/餐饮、外立面、改造等招牌相关语义下成为主信号；纯水暖、屋顶、光伏、公用设施、机械/HVAC 记录排除；CO 只能与同址主信号合并为佐证，不能单独建 Opportunity；Texas Sales Tax 仅目标消费行业 NAICS（含零售、面向消费者医疗、文娱餐饮、汽车和个人服务）成为主信号。
- **OUR DESIGN / 聚合边界**：当前公开读取按规范化完整地址生成稳定 site ID；同页与跨页同址记录合并为一个 Opportunity，Evidence 以 `sourceKey + recordId + rawHash` 去重。跨页较新的 CO 不得覆盖主信号业务名、主信号类型或非空地图坐标，只更新最新 Signal 日期并增加佐证分值。
- **OBSERVED / 真实公开数据全量门**：在未登录公开只读路径运行 `RUN_G1_PUBLIC_LIVE=1` 的专用 E2E，真实遍历 `17` 页并抵达 `nextCursor=null`；读取有效原始记录 `13,333`，资格规则纳入主信号或同址佐证 `6,283`，排除 `7,050`，形成唯一 Opportunity `3,741`；四源均在 Evidence 出现，source degraded `0`、quarantine `0`、CO-only Opportunity `0`、多源 Opportunity `85`、跨页 site merge `1,115`。
- **OBSERVED / 自动回归**：资格规则先以失败测试证明汽车服务 `811` 缺口，再补齐；Vertical Signage `38/38 PASS`（其中资格行为 `31`）；公开 service/http/loader `10/10 PASS`；G1-05～08 `4/4 PASS`；真实四源全量 E2E `1/1 PASS`。五视口基线按已接受的单按钮状态和新的公开资格状态更新，G1-10 技术门 `1/1 PASS`。
- **边界**：该公开路径证明来源可读、资格过滤和 UI 数据供给，不替代云端持久化的 `raw snapshots → signals → opportunities` 计数、重复同步幂等、双真实租户或认证 API 100 次 p95 门；G1 仍为 `IN_REVIEW / NO_GO`。

## 2026-09-08 单按钮 UI 合同取代记录

Product Owner 已确认 Opportunity 详情的单按钮方案。此前 G1-03 所记录的 Start/Confirm/Reject/Merge/Assign/Next action/Suppress 七路径仅为历史证据，不能作为当前 G1-03 的通过依据。

- 当前 G1-03 只验证 UI 预览：可见转换操作=`1`（`Create project`）、创建前字段=`0`、点击=`1` 即人工确认、未点击自动建项目=`0`；无 modal，预览成功后原位置显示 `Open project`。
- 本轮没有真实 Project 创建：`createProject(command)` 调用=`0`、云端 Project 写入=`0`。因此 Phase 1/G1 保持 `IN_REVIEW`，不把 UI 预览写成转换完成。
- Product Owner 对本轮 UI 的书面验收后，才可接入统一 `createProject(command)`；真实转换固定使用 `OPPORTUNITY_CONVERSION`、`originOpportunityId` 和稳定 idempotency key，量化门为 20 次重放=`1` Project/`1` link、provenance 继承=`100%`。
- Assign/Next action 归 Project 域；Reject/Merge/Suppress 不在 MVP Opportunity UI 中展示，但底层治理/合规能力仍供未来后台使用。

## 2026-09-09 Product Owner 单按钮 UI 书面签核

Product Owner 原话：“单按钮 UI 验收通过”。本签核仅接受 G1-03 的单按钮 UI 合同：可见转换操作=`1`、创建前字段=`0`、点击=`1`、未点击自动建项目=`0`，以及预览成功态 `Open project`。它允许按该已接受差异更新 golden。

该签核不代表真实转换已完成，不关闭 100 次认证 p95、双真实租户、migration drift 或其他待验收项。Phase 1/G1 继续为 `NO_GO` / `IN_REVIEW`；在 G1 全部完成前不得启动 Phase 2 或调用真实 `createProject(command)`。

### 单按钮 UI 当前验证回执

- TDD 红灯：新增认证读取路径用例后，原实现只显示 `UI preview only` 且不切换 `Open project`，定向用例 `1/1 FAIL`；随后统一冻结演示与认证读取的本地预览成功态。
- 绿灯：`tests/e2e/opportunity-discovery.spec.ts` `7/7 PASS`。其中冻结演示和认证读取两条路径均为可见转换按钮 `1`、字段 `0`、modal `0`、一次点击显示 `Open project`，同源应用的 `POST/PUT/PATCH/DELETE` 请求 `0`。
- G1 质量门：G1-08、08A、09、11 `4/4 PASS`；Product Owner 接受单按钮 UI 后已更新五视口 golden，G1-10 独立复跑 `1/1 PASS`，五视口 overflow/console/page error 技术断言 `5/5 PASS`。
- 五视口成功态候选位于 `visuals/single-button-candidate/`：1440×900、1280×720、768×1024、390×844、360×800 均显示同一 `Open project` 成功态和“未写入云端”状态。
- 正式 golden SHA-256：desktop-wide `b40a17be…ea8a05`、desktop-compact `64301f25…f5013`、tablet `810ac241…8b521`、mobile-large `bc9101ab…8a05`、mobile-small `9dce5865…d645a`。
- 并行只读审查提出的两项问题均已关闭：认证读取路径现在与冻结演示一致；无写入断言扩展为拦截同源全部 mutation method，可捕获未来 `/api/projects` 等误接入。
- 非云端浏览器组合门在 `--workers=1` 下 `16/16 PASS`、退出码 `0`。同一组合以 3 workers 运行时，16 条测试均显示通过但两个 Playwright worker 未退出；已登记为测试基础设施局部 issue，不作为产品失败，也不以强制修改全局 worker 数掩盖。

## 2026-09-05 历史执行快照

> 本节只记录当日状态，不代表当前云端行数或 UI 基线；当前状态以“2026-09-08 核心真实数据与 Google Maps 进展”和“实现缺口与解除条件”为准。

- `/opportunities` 已改为真实 query adapter；未登录时保留明确标识、只读的 Vuely 风格 Preview，不再强制先进入登录页。
- 新增注册、组织幂等初始化、4 个来源启用、持久化 cursor 查询、真实来源同步 API 与 UI `Sync sources` 操作。
- 数据管道：连接器 `34/34`、worker `110/110`、Web `58/58`；Web typecheck、lint、production build 均退出 0。
- 应用内浏览器已验证 `/opportunities` 直接入口、Preview 标识和 `Create workspace` 表单可达。
- 云端 migration 已部署；摄取/物化/同步状态合同 `26/26`。最近一次云端权威读取为 Auth 0、Organization 0、Opportunity 0；本轮应用页面刷新后仍为登录表单，因此真实非零同步与双租户 E2E 尚未满足。
- G1 继续 `NO_GO`：免登录冻结演示模式的 G1-01～09、G1-11 已通过；G1-10 当前候选因按硬约束移除内部登录 CTA，与旧 golden 产生约 1% 的有意差异，等待 Product Owner UI 预接入签核后再 rebaseline 并复验五视口。按 CR-006，首次同步、重复同步、真实数据回放、双租户、安全和性能验证在 UI 书面验收前暂停。首次提交暴露 Next.js Client bundle 未静态注入公开 Supabase 配置，现已修复并以构建产物检查确认项目 URL 已被注入。

## 12 条关键 Opportunity 工作流覆盖矩阵

| ID    | 验收路径                                                         | 证据位置                                     | 当前状态                                                                                                                                                                                                                                                                                              |
| ----- | ---------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1-01 | Map/List、筛选、排序和选中项写入 URL                             | `tests/e2e/opportunity-discovery.spec.ts`    | **PASS（冻结演示数据）**：Map/List、排序、选择与 URL 持久化通过；真实数据回放待首次同步                                                                                                                                                                                                               |
| G1-02 | Source evidence 对话框、来源 Data 页签、焦点陷阱与焦点恢复       | `tests/e2e/opportunity-discovery.spec.ts`    | **PASS（冻结演示数据）**：主链接打开 Socrata 人类可读 Data 页签，record ID 在弹窗保留；Dialog 初始焦点、Escape 关闭与触发器焦点恢复通过                                                                                                                                                               |
| G1-03 | 简明确定性总分与唯一 `Create project` UI 预览合同                | `tests/e2e/opportunity-discovery.spec.ts`    | **ACCEPTED（UI，2026-09-09）**：Product Owner 原话“单按钮 UI 验收通过”。冻结演示与认证读取路径均实测可见转换操作 `1`、创建前字段 `0`、点击 `1`、未点击自动建项目 `0`；无 modal，预览后显示 `Open project`，同源 mutation 请求 `0`。历史七路径结果已失效；真实幂等转换仍须待 G1 完成后才可进入 Phase 2 |
| G1-04 | Reduced Motion 不播放工作区入场动效                              | `tests/e2e/opportunity-discovery.spec.ts`    | **PASS**：生产预览在 `prefers-reduced-motion: reduce` 下实测 `animation-name: none`；该视觉行为不依赖租户数据                                                                                                                                                                                         |
| G1-05 | 左侧 List 是唯一选择入口，内联 Detail 与 Map/URL 共享选择状态    | `tests/e2e/g1-opportunity-workflows.spec.ts` | **PASS（冻结演示数据）**：详情仅在选中行下展开；连续选择第二/第三行时始终只有一个 Detail，`aria-pressed`、Google Map title 与 URL 原子切换                                                                                                                                                            |
| G1-06 | score bucket 与距离排序在 reload 后保持                          | `tests/e2e/g1-opportunity-workflows.spec.ts` | **PASS（冻结演示数据）**：筛选与排序 reload 后保持                                                                                                                                                                                                                                                    |
| G1-07 | 关闭详情仅清除 `selected`，保留 List/搜索/排序                   | `tests/e2e/g1-opportunity-workflows.spec.ts` | **PASS（冻结演示数据）**：关闭详情不破坏其他 URL 状态                                                                                                                                                                                                                                                 |
| G1-08 | 无匹配查询显示可恢复的 empty state                               | `tests/e2e/g1-opportunity-workflows.spec.ts` | **PASS（冻结演示数据）**：空结果说明与地图上下文保留                                                                                                                                                                                                                                                  |
| G1-09 | 关键控件可命名、可聚焦，证据对话框键盘可关闭                     | `tests/e2e/g1-quality-gates.spec.ts`         | **PASS**：生产预览实测 1/1；搜索、筛选、排序、Map/List 和证据控件均可聚焦，Dialog Escape 后焦点恢复                                                                                                                                                                                                   |
| G1-10 | 五视口无横向溢出/console error 且有 visual baseline              | `tests/e2e/g1-quality-gates.spec.ts`         | **PASS（技术门）**：Product Owner 接受单按钮 UI 后已更新正式 golden 并独立复跑 `1/1 PASS`；5/5 视口均选择真实列表项并确认 Detail 位于列表内，地图展开前后宽高一致，overflow=0、console/page error=0；动态地图被 mask。该签核只覆盖单按钮 UI，不自动接受其他有意视觉差异                               |
| G1-11 | real adapter 的 source-disabled、loading、error、permission 状态 | `tests/e2e/g1-quality-gates.spec.ts`         | **PASS**：生产预览路由注入四状态 4/4；未登录同步 API 返回 401、`AUTHENTICATION_REQUIRED` 与 trace id                                                                                                                                                                                                  |
| G1-12 | 双真实租户下跨租户读取/命令拒绝且 Alpha 记录不变                 | `tests/e2e/g1-quality-gates.spec.ts`         | **待人工真实门**：749 条 Opportunity 已存在；仍需 Product Owner 使用两个不同 Organization 的 active-member 会话验证 Beta 对 Alpha 记录的 GET 与 `/review` POST 均返回 403/404 + trace，同时 Alpha 的 stage/version 前后不变、成功状态写入 `0`；不以 service-role key 代替                             |

历史非云端组合门中的七路径 G1-03A/B 已被单按钮合同取代，不能计入当前 G1-03。G1-12 仍是独立真实双租户人工隔离门，但不再允许成功写入旧 Review 状态；真实 Project 转换的 20 次重放属于 Phase 2，不得以 Preview 结果代替。

## 可重复验证器

| 门                          | 命令                                                                                                            | fail-closed 条件                                                                                                                                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 500 条真实组织数据 API 性能 | `E2E_BASE_URL=<running-web> G1_ALPHA_SESSION_COOKIE=<real-session> node scripts/g1/measure-opportunity-api.mjs` | 每轮仅请求 `/api/opportunities?limit=500`，禁止 fixture selector；必须返回当前认证组织 500 条、每轮 trace ID、100 次样本 p95 `<800ms`                                                            |
| 静态 RLS/tenant + 云端安全  | `G1_CLOUD_EVIDENCE_PATH=<captured-json> node scripts/g1/verify-static-security.mjs`                             | 所有受检 Opportunity 表有 `organization_id`、强制 RLS、active-membership policy；并要求 fixed-project 云端合同输出、drift=0、cross-tenant successes=0、P0/P1=0、trace coverage=1                 |
| UI/a11y/visual 证据         | `G1_UI_EVIDENCE_PATH=<captured-json> node scripts/g1/verify-ui-evidence.mjs`                                    | 要求 12/12 E2E、5 个带 hash 的 viewport captures、overflow=0、console=0、键盘/reduced motion、WCAG 关键阻断=0、已批准 visual baseline                                                            |
| 云端手动脱敏回执            | `G1_MANUAL_CLOUD_EVIDENCE_PATH=<receipt-json> node scripts/g1/verify-manual-cloud-receipts.mjs`                 | 只读回执必须满足四源、500 条、证据链、100 次 p95；隔离目标必须来自同次 A 门候选且初始状态匹配，并证明两个不同 Organization、Beta 读取/命令被拒绝、Alpha stage/version 前后不变且成功状态写入 `0` |

脚本本身的防回归测试：`node --test scripts/g1/g1-verifiers.test.mjs`。它覆盖 500 条/trace/p95、四源/证据链、双租户拒绝且记录不变回执，以及云端和 UI 证据缺失时必须 `NO_GO` 的行为。

## 本次运行结果

| 命令                                                             | 结果                                                                           | 说明                                                                                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node --test scripts/g1/g1-verifiers.test.mjs`                   | PASS，`8/8`                                                                    | 性能、安全、UI、云端脱敏回执的解析与 fail-closed 规则通过                                                                                         |
| 静态 schema 检查（调用 `checkStaticOpportunitySecurity()`）      | PASS，`[]`                                                                     | 仅验证声明式 schema；不是云端 RLS 执行证据                                                                                                        |
| `pnpm exec prettier --check tests/e2e/g1-*.spec.ts scripts/g1`   | PASS                                                                           | 格式正确                                                                                                                                          |
| `pnpm exec eslint tests/e2e/g1-*.spec.ts scripts/g1/*.mjs`       | PASS                                                                           | 仅有现有 React/Pages 配置警告，无 lint finding                                                                                                    |
| `pnpm exec playwright test --list`                               | PASS                                                                           | 新增 8 条被发现；总数 13（其中 12 条 Opportunity 工作流）                                                                                         |
| `node scripts/g1/measure-opportunity-api.mjs`                    | PENDING：等待 Product Owner 手动认证执行                                       | 749 条数据已取证；验证器不接受 Preview 或 fixture 查询参数                                                                                        |
| `node scripts/g1/verify-static-security.mjs`                     | 按设计 FAIL：`G1_CLOUD_EVIDENCE_PATH_REQUIRED`                                 | 未连接生产云端，也没有伪造云端证据                                                                                                                |
| `G1_UI_EVIDENCE_PATH=... node scripts/g1/verify-ui-evidence.mjs` | 按设计 FAIL：仅剩 `E2E_12_OF_12_REQUIRED`、`VISUAL_BASELINE_APPROVAL_REQUIRED` | 五视口 hash、overflow、console、键盘、Reduced Motion 与关键无障碍证据已写入 `g1-ui-evidence.candidate.json`；等待 G1-12 和 Product Owner 书面接受 |

## 2026-09-07 生产预览 E2E

| 命令/范围                                  | 结果           | 证据                                                                                                                                  |
| ------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| G1-01～08（冻结演示数据）                  | PASS，`8/8`    | 内部页面无登录跳转/登录链接，URL、键盘、详情、评分和空状态均通过                                                                      |
| G1-09                                      | PASS，`1/1`    | 键盘焦点、Dialog Escape、焦点恢复以及内部登录链接 0                                                                                   |
| G1-10                                      | PASS（技术门） | 第二款紧凑 A-06 透明 Logo 五视口 golden 已重建并独立复跑通过，overflow=0、console/page error=0；该新视觉差异待 Product Owner 书面确认 |
| G1-11                                      | PASS，`1/1`    | 四种 query 状态与未登录同步 API fail-closed 均正确                                                                                    |
| G1-01～08（真实回放）、G1-12、500 条性能门 | 待真实会话     | 真实数据、跨租户拒绝和记录不变证据不能用 Preview 或 service-role key 代替                                                             |

## 2026-09-07 云端权威状态复核

通过固定项目数据库连接执行 `.scratch/phase-1-opportunity-discovery/cloud-state-counts.sql` 单条只读查询，结果为：Auth 用户 `0`、Organization `0`、active membership `0`、source definition/enabled source `0/0`、raw snapshot `0`、Signal `0`、Opportunity `0`、source cursor `0`、quarantine `0`。因此此前浏览器中的 Create workspace 流程没有在当前固定云项目形成账户或组织；不得把 Preview 页面到达视为真实账号创建成功。

随后由 Product Owner 在 Supabase SQL Editor 运行结构验收。首次发现 `private.opportunity_score_policies` 为唯一未强制 RLS 的表；仓库从 `supabase/schemas/27_score_policy_security.sql` 机械生成增量 migration `20260907074847_secure_opportunity_score_policies.sql`，由 Product Owner 手动执行。修复后最终汇总为：`missing_extensions=[]`、`missing_tables=[]`、`bad_rls_tables=[]`、`missing_api_functions=[]`。当前业务行数仍全为 `0`，且 `supabase_migrations.schema_migrations` 为 `MISSING`；前者阻塞真实同步/E2E，后者阻塞 migration history 对齐但不影响应用运行。

五视口 baseline SHA-256：

- desktop-wide：`b40a17bea5a35ec6af264cac901d3d74ff736134eb76731a68746b82c6ea8a05`
- desktop-compact：`64301f253f2da08994130dd324c3cf6d63c3ef1af69177509e92574cc1df5013`
- tablet：`810ac2413e33e545fabaeaffedcf59c3d2eb448f123293c900d6b63b1128b521`
- mobile-large：`bc9101abc34cff65a1a070863527d5a48431a54f02933d9f992279d7c14e71d0`
- mobile-small：`9dce5865eccd37aaecaf6e9d9f59354f14cd8ce69258c27550aa7cb9c87d645a`

## 2026-09-08 核心真实数据与 Google Maps 进展

- 已建立普通 Auth 用户、Organization `24` 与 active Membership；不再需要由测试创建或重置 Auth 用户。
- 四个批准的真实公共来源首次同步成功；冻结初始 cursor 后重放 `4/4`，重复物化 Opportunity 为 `0`，满足幂等核心路径。
- 已取证累计 Opportunity `749`、关联 Evidence `749`、四 Source Health 全部 `HEALTHY`，Evidence 通过 Signal 外键关联 immutable Raw Snapshot；满足 `>=500` 数据量门。该结果为本轮早先云端运行证据，按 2026-09-08 新边界后研发代理不再直接运行云端操作。
- Opportunity 读取改为单次、set-based、security-invoker RPC；云端数据库执行约 `130ms`。应用增加按 actor、limit、revision 隔离的 30 秒内存缓存并由同步/审核 revision 主动失效；100 次 HTTP p95 仍需 Product Owner 手动运行正式门。
- Maps 已从错误使用的 Maps JavaScript API 改为用户提供的 Maps Embed API。免登录 Preview 使用 City of Austin 官方 `Issued Sign/Banner Permits` 冻结真实公共记录、真实地址、真实经纬度、真实 record id、HTTPS source URL、raw hash 和 Public Domain 许可；地图内重复机会列表已移除，左侧列表成为唯一选择入口，应用内浏览器与 E2E 均确认选择会同步更新 Google Map、URL、详情与选中态。
- 云端测试边界已硬化：`live-source-pipeline.cloud.test.ts` 只允许已有普通账号执行只读验证，不调用 Admin API、不创建/更新用户、不触发同步；双租户隔离门独立为 `manual-cloud-isolation-gate.cloud.test.ts`，只有 Product Owner 手动设置完整确认值时才运行，预期成功业务写入为 `0`。
- 本轮新鲜本地证据：仓库/数据库合同 `53/53`、Core `43/43`、Connectors `34/34`、Worker `111/111`、Web `70/70`（云端门默认跳过 `2`）；全仓 typecheck、lint、production build 退出 `0`。地图交互修订后 G1-01～08 `8/8`、不含云端写操作的 G1 UI 门 `5/5` 通过；五视口未遮罩截图与稳定 visual baseline 见 `visuals/google-maps-embed/verification-2026-09-08.md`。
- 2026-09-08 内联详情修订的新鲜证据：定向 G1-05 `1/1 PASS`；G1-01～08 `8/8 PASS`；G1-08/08A/09/10/11 `5/5 PASS`；五视口选择前后地图宽高一致、横向溢出 `0/5`、console/page error `0/5`；`pnpm test` 退出 `0`，Web production build、typecheck、lint 与变更文件 Prettier 均退出 `0`。本轮未操作云端 Supabase。
- 2026-09-08 Logo 修订的新鲜证据：canonical 资产已切换为用户第二张参考图的紧凑 A-06 App Icon 轮廓，SVG 背景节点 `0`，落地页、工作台、App Icon 三份 SHA-256 一致；品牌合同 `4/4 PASS`，Web `73/73 PASS`，typecheck/lint 退出 `0`；G1-10 首次运行仅旧 Logo 像素差异，更新五视口 golden 后独立复跑 `1/1 PASS`。Product Owner 视觉书面接受前仍保持 `IN_REVIEW`。
- 2026-09-08 19:08 本地完整门：新增 fail-closed `assessG1(evidence)` 总评估器并完成红—绿测试 `4/4 PASS`；根静态/验证器测试 `65/65 PASS`，Core `43/43`、Connectors `34/34`、Worker `111/111`、Vertical Signage `7/7`、Web `73/73`（云端两门按约束跳过）；全仓 lint、typecheck、format、db:validate、production build 与 `git diff --check` 全部退出 `0`。浏览器 G1 非云端组合门 15 条均显示通过，另对 G1-11 独立复跑 `1/1 PASS`。总评估器当前仍按设计输出 `NO_GO`，没有把未执行的真实双租户/100 次性能/视觉签核伪装成通过。
- 2026-09-08 21:09 租户投影加固：新增 Evidence/Source Health 组织归属与 Evidence Opportunity 范围三条 fail-closed 回归合同；Web `76/76 PASS`（云端两门按约束跳过），typecheck、lint、变更文件 Prettier 全部退出 `0`。这补齐了并行审计发现的读取边界，但不能替代第二真实组织的云端 CRUD/RLS 手动门。
- 2026-09-08 21:14 全仓并行复验：根静态/验证器 `65/65 PASS`，Core `43/43`、Connectors `34/34`、Worker `111/111`、Vertical Signage `7/7`、Web `76/76`（云端两门按约束跳过）；全仓 lint、typecheck、format 与 `db:validate` 均退出 `0`。当时 `assessG1` 准确输出 `NO_GO`，列出真实双租户、100 次性能、migration drift 和 Product Owner UI/运行签核；其中单按钮 UI 签核已于 2026-09-09 关闭，其余门仍未闭合。
- 2026-09-09 单按钮 UI 签核后复验：正式五视口 golden 已更新；G1-10 独立复跑 `1/1 PASS`。`opportunity-discovery`、`g1-opportunity-workflows`、`g1-quality-gates` 排除需要两个真实会话的 G1-12 后以 `--workers=1` 组合复跑 `16/16 PASS`、退出码 `0`。3 workers 同组测试全部显示通过后出现 worker teardown 不退出，已登记局部 issue，权威验收结果采用能够正常退出的单 worker 运行。
- 2026-09-09 G1 边界收口：旧“Alpha 成功推进 Review 并重放”门已由“Beta 读取/命令均拒绝、Alpha stage/version 前后不变、成功写入 `0`”替代，避免与单按钮 UI 及 Phase 2 `createProject(command)` 边界冲突。TDD 红—绿：手动回执验证器先按预期失败，再通过；Cloud Projection 候选字段改为 `isolationCandidates` 后先红后绿。新鲜全仓结果：根门 `65/65 PASS`，Core `43/43`、Connectors `34/34`、Worker `111/111`、Vertical `7/7`、Web `76/76`（两个人工云端门跳过）；typecheck、lint、format、db:validate、`git diff --check` 全部退出 `0`。浏览器门需在沙箱外启动本机 Chrome；最终权威运行 `16/16 PASS`、退出码 `0`。
- 云端只读门已进一步 fail-closed：必须精确匹配四个 enabled/HEALTHY 来源、同一 Organization、`>=500` Opportunity/Evidence、有效 Signal 关联、完整来源记录/许可/HTTPS/`sha256:<64 hex>` provenance，并在 `G1_REAL_EVIDENCE.isolationCandidates` 输出最多 5 个可供隔离门选择的 `NEW/REVIEW` 记录。隔离门输出不含凭据的 `G1_MANUAL_ISOLATION_EVIDENCE` 单行回执，且成功状态写入必须为 `0`。手动执行步骤见 `docs/project-management/stage-gates/G1-manual-cloud-verification.md`。
- 2026-09-09 回执关联加固：B 门目标必须来自同一次 A 门 `isolationCandidates`，并逐项匹配候选的 Opportunity ID、初始 `stage/version`；`CONFIRMED` 或来源不明的记录均 fail-closed。加固后 `g1-verifiers` `8/8 PASS`，全仓根门 `65/65`、Core `43/43`、Connectors `34/34`、Worker `111/111`、Vertical `7/7`、Web `76/76`（人工云端门跳过 `2`），typecheck、lint、format 与 db:validate 全部退出 `0`。
- 2026-09-09 人工门入口收敛：根目录新增 `pnpm g1:cloud:read` 与 `pnpm g1:cloud:isolation`，只封装既有显式门控的只读/隔离测试，不包含同步、Admin、service-role、`db push` 或 reset。合同测试先红后绿 `2/2 PASS`；全仓根门随之由 `65/65` 增至 `67/67 PASS`，其余 Core `43/43`、Connectors `34/34`、Worker `111/111`、Vertical `7/7`、Web `76/76` 保持通过。账号密码仍只由 Product Owner 在当前终端临时输入和清除。
- 2026-09-09 全量游标分页迁移：Product Owner 已书面确认在唯一云端 Supabase 项目执行 `20260909093000_opportunity_workspace_pagination.sql`。随后使用匿名只读探针调用 `api.opportunity_workspace_page` 得到 HTTP `401` / PostgreSQL `42501`，证明函数已存在且未向匿名角色开放；该探针没有读取业务数据、没有写入云端。Web 本地门 `85/85 PASS`、typecheck/lint/db:validate/`git diff --check` 退出 `0`，Opportunity 浏览器回归 `7/7 PASS`。真实会话的全量页数、总数、重复数与四源状态仍需登录后验证，不能由匿名探针替代。
- 2026-09-09 登录入口改造：按 Product Owner 确认方案将落地页认证改为 Google OAuth + Email Magic Link；密码字段 `0`，Magic Link 允许新用户创建账号后进入 onboarding。新增 PKCE `/auth/callback`、token hash `/auth/confirm`、active Membership 去向判定和外部跳转拦截。TDD 领域合同 `9/9 PASS`，认证浏览器 E2E `4/4 PASS`，Web 全量 `88/88 PASS`，lint/typecheck/build、落地页合同和 `git diff --check` 退出 `0`。云端 Google Provider、URL allow list 与邮件模板仍由 Product Owner 按 `docs/project-management/stage-gates/phase-1-google-magic-link-auth-manual-setup.md` 手动配置；真实登录前不得把模拟 E2E 写成云端认证通过。
- 2026-09-14 招牌资格规则复验：招牌许可继续作为直接主信号；商业施工许可只保留招牌相关工程；CO-only Opportunity=`0`；sales-tax 只保留高招牌需求 NAICS。同址跨页记录合并后，首轮真实四源公开读取曾形成 `3,741` 个 Opportunity；随后补齐 commercial feed 内嵌 Sign Permit/明确 Finish Out 类别并收紧普通 Repair 边界，最终权威结果见下方人工质量抽样包记录。专用 live E2E `1/1 PASS`；全仓测试、lint、typecheck、format、db:validate、build 与 `git diff --check` 均退出 `0`。重启预览后，使用系统 Chrome 独立复跑 G1-09/G1-10 为 `2/2 PASS`；阶段总评估仍因云端/人工证据未闭合而正确输出 `NO_GO`。
- 2026-09-14 G1 fail-closed 门补齐：`assessG1` 新增四源资格 `80/80`、UI 非 qualified、CO-only、无关 construction-only、非目标 sales-tax-only、四源同址 `1 Opportunity/4 Evidence`、重复率、聚合 precision、100 条人工抽样 precision/误报率和 `4×20` 可读 Evidence 链接检查。新增红灯测试先证明旧门会错误放行，再实现至 `6/6 PASS`；四源同址服务合同现直接验证 `5` 条输入（含 `1` 条无关记录）输出 `1` 个 Opportunity、`4` 个 Evidence、丢失 `0`，Web 套件 `111/111 PASS`。未取得的真实云端/人工指标继续保留 `null`，不得借本地合同伪造完成。
- 2026-09-14 人工质量抽样包：新增 `pnpm g1:review:public`，确定性遍历当前真实公开 API、合并跨页同址 Evidence，并按 `bucket + signal` 轮转分层抽样。边界复核发现 commercial feed 内含 `permitClass=Sign Permit`，规则已通过红—绿测试改为直接主信号；只有明确 Sign Permit/Finish Out/Tenant Improvement 类别可由 permit class 晋级，普通 Commercial Remodel/Repair 不因此晋级。最终候选包遍历 `17` 页、原始记录 `13,333`、纳入 `6,772`、过滤 `6,561`、唯一 Opportunity `3,925`、跨页合并 `1,236`、多源 `127`、CO-only=`0`、精确重复 `0/3,925=0%`、四源齐全、样本 `100`；样本 ARCHIVE/NURTURE/REVIEW=`47/45/8`，Sign permit/Tenant improvement/New business registration=`39/30/31`。脚本合同 `4/4 PASS`，资格包当前为 `AWAITING_HUMAN_REVIEW`，未填写 verdict 前 precision/误报门继续为 `MISSING`。
- 2026-09-14 人工结果验证器：新增 `pnpm g1:review:verify`，要求样本数与 `requiredSampleSize` 精确一致、每条 verdict/reviewer/reviewedAt 完整、每个 `FALSE_POSITIVE` 都有原因，并在 `70%/30%` 临界值上通过。缺项、低 precision 或高误报均 fail-closed；红—绿合同 `4/4 PASS`。候选包尚未人工填写，当前运行该命令应为 `NO_GO`，这属于正确行为。
- 2026-09-14 四源冻结资格与可读 Evidence 门：新增独立静态期望表覆盖四源各 `20` 条真实冻结记录，不由被测资格函数生成期望；Sign/Banner=`20` 个直接主信号，CO=`20` 个仅佐证，construction 与 sales-tax 按固定 record ID 分别标注主信号/排除及原因。合同 `80/80 PASS`（Vitest `4/4`）。另从完整 Opportunity 总体独立抽出每源 `20` 条 Evidence，不能用质量样本中仅 `7` 条 CO 冒充；首轮不足正确 `NO_GO`，补充独立 `evidenceAuditSample` 后实际打开 `80/80` 个官方人类可读 Data 页面，HTTP/HTML 检查 broken=`0`。证据为 `.scratch/phase-1-opportunity-discovery/g1-readable-evidence-links.candidate.json`。
- 2026-09-14 聚合人工审计准备：当前多源 Opportunity `127` 个，生成器已确定性抽取 `100` 个 `mergeAuditSample`；独立验证器要求 `100/100` 完整判断、错误合并有原因且正确率 `>=98%`，`97%` 必须失败、`98%` 边界通过，合同 `6/6 PASS`。候选包尚未填写，当前 `reviewedMerges=0/100` 并正确 `NO_GO`。
- 2026-09-14 最新本地收口回归：修正四源冻结资格测试辅助函数的静态类型边界后，`pnpm typecheck` 全部 `5/5` workspace 通过；Web `115/115 PASS`（另有 `2` 个需人工云端凭据的用例按设计跳过）；G1 审计与验证器 `33/33 PASS`；`pnpm format:check` 与 `git diff --check` 均退出 `0`。总门禁再次执行并正确输出 `NO_GO`：资格冻结显示 `80/80`，但人工资格判断、高置信聚合判断、认证 API 性能、双租户隔离、migration drift、12/12 真实 E2E 与整体 UI/运行书面签核仍未闭合。
- 2026-09-16 地址聚合缺陷核查：只读抽样发现地址级 site key 会误并大型园区、医院和酒店内的独立工程。`6801 RIVER PLACE BLVD` 的一个结果聚合 `60` 条 Evidence，官方记录至少出现三个不同 master permit，且包含货梯门工程；`1201 W 38TH STREET` 把锅炉房/水箱改造与 “ASC Women's Ambulance” 招牌许可混为同一机会。该问题已登记为 `.scratch/phase-1-opportunity-discovery/1.5-address-only-merge-defect.md`；现有 `mergeAuditSample` 在修复并重新生成前失效，WBS 1.5 退回 `IN_PROGRESS`，G1 继续 `NO_GO`。
- 2026-09-17 实体聚合修复实现：Construction/CO connector 现保留 `projectId/masterPermitNumber/permitTypeCode/permitTypeDescription`；`MP/EP/PP` 及明确 Mechanical/Electrical/Plumbing 子许可不再产生主意图。公开读取从 address-only 改为稳定强意图键：Construction+CO 使用 site+master/project，Sign+Tax 仅在相同 site（含 suite/unit）与强业务标识一致时合并；不同 master、不同 suite、缺失 site 或泛化招牌描述均保守拆分。source-realistic 四源夹具不再给 Sign/Tax 伪造 master 字段，结果为 `2` 个强意图组、`4` Evidence、丢失 `0`；仅地址折叠为 `1` 现由 G1 fail-closed 拒绝。Connectors `34/34`、Vertical `47/47`、Web `127/127`（另 `2` 个云端人工门跳过）及全仓 typecheck 已通过；真实四源 E2E 因本地服务进程启动被工具用量限制拒绝，尚未重跑，旧 `3,925` 统计与旧 merge 样本不得作为修复后证据。
- 2026-09-17 实体聚合修复真实重跑：系统 Chrome 专用 live E2E `1/1 PASS`；确定性遍历 `16` 页，读取原始 `13,304`、纳入 `4,560`、过滤 `8,744`，形成 `4,380` 个唯一 Opportunity。四源齐全、degraded `0`、quarantine `0`、CO-only `0`；跨页同一稳定实体合并 `21`，基于强关系的多源 Opportunity `38`。不同 Opportunity 重复消费相同 `sourceKey + recordId` Evidence 为 `0/4,380=0%`。另有 `183` 个同址同泛化显示名 collision；抽查为不同 master/project/permit 的保守拆分，不得用显示文本把它们重新合并。新 `mergeAuditSample` 为全部 `38` 个多源聚合，当前人工判断 `0/38`，因此 G1 继续 `NO_GO`。官方 Data 页面四源各 `20` 条再次验证，`80/80` 可达、broken `0`。
- 2026-09-17 修复后全仓回归：根静态/验证器 `95/95 PASS`，Core `43/43`、Connectors `34/34`、Worker `113/113`、Vertical Signage `47/47`、Web `127/127`（另 `2` 个需人工云端凭据的用例按设计跳过）；typecheck、lint、format 与 `git diff --check` 均退出 `0`。修复后的 live E2E 与 Evidence 链接门均通过；`assessG1` 仍因人工 `100` 条资格判断、`38` 条 merge 判断、认证性能/隔离、migration drift 与整体验收未闭合而正确输出 `NO_GO`。
- 2026-09-17 浏览器门复跑：修正 G1-01 非精确 heading locator 造成的测试歧义后，Opportunity/Workflow/Quality 非云端组合门以单 worker `18/18 PASS`；G1-10 五视口截图无漂移、横向溢出 `0/5`、console/page error `0`。该结果是技术证据，不自动把 `visualBaselineApproved` 或 Product Owner 整页 UI 签核改为 true。
- 2026-09-17 资格精度预审：100 条真实样本中发现至少 `23` 条明确低意图候选，主要是 NAICS `454110` 电商、`711510` 独立艺术家、APT/TRLR/PMB/虚拟邮箱地址，以及普通 office/multi-family/common-area/stair remodel。该问题记录于 `.scratch/phase-1-opportunity-discovery/1.5b-qualification-precision-audit.md`。在 Product Owner / Tech Lead 确认最小收紧规则前不静默改变资格政策；G1 人工样本仍未开始，状态保持 `NO_GO`。
- 2026-09-17 人工审核工作表：新增 `g1:review:csv:export/import`，将资格 `100` 条与当前全部 merge `38` 条导出为 RFC4180 CSV；导入时锁定样本 identity/Evidence，只允许填写 verdict、reviewer、ISO reviewedAt 和原因，缺行、未知 verdict、无 reviewer/时间、负面判断缺原因或修改 Evidence 均 fail-closed。合同 `4/4 PASS`；空工作表回导后验证器仍正确 `NO_GO`，不会伪造人工判断。

## 实现缺口与解除条件

1. Product Owner 通过落地页登录现有普通账号，并运行 G1 只读门：确认 UI/API 遍历至 `nextCursor=null`、全量总数等于数据库投影、重复数 `0`、四源健康、`>=500` Opportunity/Evidence 与 100 次 API p95 `<800ms`。分页 migration 已应用，不再是阻塞项。
2. Product Owner 手动准备第二个不同 Organization 的普通 active-member 账号，对明确选中的 Alpha Opportunity 运行双租户隔离门：Beta 读取/命令均被拒绝，Alpha stage/version 前后不变，成功业务写入 `0`。真实 `createProject(command)` 与 20 次重放=`1` Project/`1` link、provenance=`100%` 明确留在 Phase 2。
3. 单按钮 UI 已获 Product Owner 明确接受，并已完成五视口 golden 更新与技术复验；新 Google Maps Embed 版式、第二款紧凑 A-06 透明 Logo 等其他有意视觉差异仍须分别取得明确接受，`g1-ui-evidence.candidate.json` 暂不得整体转为正式证据。
4. migration history 对齐仍是发布治理缺口，但不影响当前 Opportunity 核心数据读取、地图或隔离路径；Product Owner 按 `docs/project-management/stage-gates/G1-migration-history-alignment.md` 先复核结构，再用官方 `migration repair --status applied` 只修 tracking，禁止 reset 或 `db push` 重放已存在 SQL。

在以上未闭合门关闭、更新后的 G1-03 单按钮 UI 及全部 12 条工作流实测通过前，G1 保持 `NO_GO` / `IN_REVIEW`，不得进入真实转换接入或 Phase 2。单按钮 UI 的 Product Owner 书面验收已于 2026-09-09 完成。
