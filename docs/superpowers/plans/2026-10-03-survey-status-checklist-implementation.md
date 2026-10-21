# Site survey status Checklist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 点击 Open 打开截图式白天模式弹窗，默认三个检查项可真实保存、取消勾选并在刷新及重新登录后恢复。

**Architecture:** 使用已有规划的版本化 SurveyTemplate / Item / Response 最薄切片。通用 CHECK 合同属于 workflow-core，招牌模板定义属于 vertical-signage；受控弹窗和页面摘要消费同一个读模型。SQL、HTTP 与 UI 独立开发，人工视觉验收后才接入新的持久写入口。

**Tech Stack:** 当前仓库 Next.js 15.5.2、React 19.1.1、TypeScript、Supabase PostgreSQL、Vitest 3.2.4、Playwright 1.55.0；不新增依赖。

**Spec:** [2026-10-03-survey-status-checklist-design.md](../specs/2026-10-03-survey-status-checklist-design.md)。2026-10-03 用户在收到规格后要求“实施计划”；记录为允许进入规划，不代表计划或 UI 已验收。

**Status:** IN_REVIEW，实施计划待审核；以下实现任务均未开始。执行方式保留用户明确要求的多智能体并行；本计划不授权云端写入、提交 Git 或启动下一研发阶段。

## Global Constraints

- “本设计仅补齐已确认的三项布尔清单和状态弹窗，不实现完整模板编辑器、异常豁免、离线同步或新的 Survey 完成状态机。”
- “GET 只读，不能因打开弹窗写数据库。”
- “同一检查项更新同一 response，不能每次勾选创建一条新答案。”
- “未回答 response 的预期版本为 0。”使用 response 自有版本，不使用 Project version，不影响地图 placement 版本。
- “全部勾选不能自动提交 Survey、写 survey_complete、创建 measurement 或改变报价准确性。”
- “Exceptions 没有持久化业务模型，本轮显示‘— / Not available’，不伪造 0，也不允许异常自动替代测量。”
- “在 Product Owner 验收前不把新的持久写命令接入生产 UI。”
- “代理不执行任何云端 DDL/DML。”迁移机械生成，只由负责人手动执行；唯一生产 ref `cqgahycxekkmjgowwldo`。
- 保留当前脏工作区、已有上传/地图修复；不 reset、删除未知文件、修改已部署 migration、建测试租户、插入 Auth fixture、开新供应商或依赖。
- 权限、幂等、版本和跨租户真实行为不能用静态 SQL 或 API fixture 宣称通过。

## Review Focus

1. 保存成功但响应丢失：相同幂等键重试只返回原结果，不把勾选反转、不报伪版本冲突。Task 3、4、7 验证。
2. 快速切换项目或多个窗口：旧请求不能更新新项目界面，旧 response 不能覆盖高版本；冲突需显示最新值。Task 4、6 验证。
3. 同一组织中两个项目首次并发勾选：组织模板和每项目实例只能各建一次，答案不能串项目。Task 3、7 验证。
4. 用户属于多个组织或在弹窗打开后失去权限：按目标项目组织重新授权，不取“第一个 membership”；未保存不能显示成功。Task 3、4、7 验证。
5. 弹窗打开时照片或 Sign 数量变化，以及没有 Sign：统计使用最新证据，分母不为零；Exceptions 未知不算完成。Task 1、2、6 验证。

---

## 文件所有权、依赖与验收顺序

所有路径以仓库根目录为基准；新文件的名称在实施前再检查是否已被其他任务占用，不覆盖现有工作。

| 所有者     | 独占文件范围                                              | 可开始条件                    | 交付检查                   |
| ---------- | --------------------------------------------------------- | ----------------------------- | -------------------------- |
| 主智能体   | Task 1 公共合同；Task 6 父组件接线；文档、台账            | 计划批准                      | 类型、跨任务回归、最后审查 |
| UI 智能体  | Task 2 新 dialog、CSS、进度模型及其测试                   | Task 1 合同冻结               | 截图对标、键盘、纯组件行为 |
| SQL 智能体 | Task 3 schema、生成 migration、DB 静态测试、手工 SQL 合同 | Task 1 合同冻结               | 权限/幂等/生成来源审查     |
| API 智能体 | Task 4 新 HTTP、port、client、hook 及测试                 | Task 1 合同冻结；RPC 签名固定 | 请求/响应、失败/并发测试   |

Task 1 → Tasks 2/3/4 并行 → Task 5 UI 预览验收 → Task 6 正式接线 → Task 7 人工迁移及真实行为 → Task 8 汇合。
Task 5 的测试预览接线可以与 SQL/API 底层工作并行，但不得启动真实写入口。主智能体在三路工作期间准备无副作用的预览验证与迁移交付材料，不被动等待。

执行者先读取 AGENTS.md 必读地图、spec、`.scratch/project-survey-reference/README.md`、`docs/ui-evidence/phase-2-project-dual-entry-workspace.md` 和当前相关 diff。每个任务完成只标 IN_REVIEW；Git 提交需用户另行授权。

## Task 1：冻结通用 CHECK 类型、默认模板与进度规则

**Files:**

- Create: `packages/workflow-core/src/survey-checklist.ts`
- Create/Test: `packages/workflow-core/src/survey-checklist.test.ts`
- Create: `packages/vertical-signage/src/default-pm-checklist.ts`
- Create/Test: `packages/vertical-signage/src/default-pm-checklist.test.ts`
- Modify: 两包的 `src/index.ts`（只导出新增公共类型/函数）
- Create: `apps/web/app/projects/[projectId]/survey-status-model.ts`
- Create/Test: `apps/web/app/projects/[projectId]/survey-status-model.test.ts`

**Interfaces:** 后续任务共同使用这些导出，不各自重建同名类型。

```ts
export type CheckItemDefinition = Readonly<{
  key: string;
  label: string;
  answerType: "CHECK";
}>;
export type CheckTemplate = Readonly<{
  key: string;
  version: number;
  items: readonly CheckItemDefinition[];
}>;
export type CheckResponse = CheckItemDefinition &
  Readonly<{
    checked: boolean;
    answered: boolean;
    version: number;
    savedAt: string | null;
  }>;
export type ChecklistSnapshot = Readonly<{
  organizationId: string;
  projectId: string;
  templateKey: string;
  templateVersion: number;
  canEdit: boolean;
  items: readonly CheckResponse[];
}>;
export type CheckUpdate = Readonly<{
  projectId: string;
  itemKey: string;
  checked: boolean;
  expectedVersion: number;
  idempotencyKey: string;
}>;
```

- [ ] RED：编写 `unansweredChecks(template)`、`checkProgress(items)`、`mergeCheckResponse(snapshot, projectId, response)` 测试，后者忽略其他项目/较旧版本；默认三项 key 固定为 `facade_type`、`power_source`、`width`，标签与 spec 一致。fixture 只写在测试文件内。

```ts
const template: CheckTemplate = {
  key: "test-checks",
  version: 1,
  items: [{ key: "one", label: "One", answerType: "CHECK" }],
};
expect(unansweredChecks(template)[0]).toMatchObject({
  checked: false,
  answered: false,
  version: 0,
  savedAt: null,
});
expect(checkProgress(unansweredChecks(template))).toEqual({
  completed: 0,
  total: 1,
  nextKey: "one",
});
```

- [ ] 在两个包内分别运行 `pnpm exec vitest run src/survey-checklist.test.ts` 与 `pnpm exec vitest run src/default-pm-checklist.test.ts`；记录缺少导出导致的失败。
- [ ] GREEN：实现纯函数、严格 key/版本/布尔验证与不可变返回；SIGNAGE 默认为 `signage.pm.default` v1。使用不同标签的 `pickleball.fixture.checks` 在 workflow-core 测试内回放同一 CHECK 契约，不新增假产品入口或空包。
- [ ] 在 `survey-status-model.ts` 实现 `surveyEvidenceCounts(signs, assets)` 与 `surveyStatusProgress(items, evidence)`；从现有 `MockupSign` 检查 photo.id 与 measurement.photoVersionId 匹配且 accuracy 为 FIELD_CALIBRATED。移除 Sign 不再计数，数组顺序不能当 ID。测试示例：

```ts
expect(
  surveyStatusProgress(
    [{ checked: true }, { checked: false }, { checked: false }],
    { ready: 1, total: 3 },
  ),
).toEqual({ completed: 2, total: 6 });
expect(surveyStatusProgress([], { ready: 0, total: 0 })).toEqual({
  completed: 0,
  total: 0,
});
```

函数可只读取 `Pick<CheckResponse, "checked">`；渲染层对总数 0 显示无进度而非除零。真实默认模板始终有 3 项。

- [ ] 从 apps/web 运行 `pnpm exec vitest run 'app/projects/[projectId]/survey-status-model.test.ts'`；绿色后冻结导出，通知三路代理，审查 Core 没有 import vertical-signage。

## Task 2：受控状态弹窗与白天样式

**Files:**

- Create: `apps/web/app/projects/[projectId]/survey-status-dialog.tsx`
- Create: `apps/web/app/projects/[projectId]/survey-status-dialog.module.css`
- Create/Test: `tests/e2e/survey-status-dialog.spec.ts`
- Create test-only fixture helper: `tests/e2e/fixtures/survey-status.ts`

**Interfaces:** 消费 Task 1 类型，输出 `SurveyStatusDialog`。组件不 fetch、不读取 localStorage、不直接写库。

```ts
type SurveyStatusDialogProps = Readonly<{
  open: boolean;
  snapshot: ChecklistSnapshot | null;
  loading: boolean;
  error: string | null;
  pendingKeys: readonly string[];
  evidence: Readonly<{
    ready: number;
    total: number;
    firstMissingLabel: string | null;
  }>;
  onChange: (key: string, checked: boolean) => void;
  onRetry: () => void;
  onClose: () => void;
  onReview: () => void;
}>;
```

- [ ] RED：写 Open → dialog → close 的浏览器断言；预览接线由主智能体 Task 5 管理。当前应失败于不存在 Site survey status dialog。

```ts
await page.getByRole("button", { name: "Open", exact: true }).click();
const dialog = page.getByRole("dialog", { name: "Site survey status" });
await expect(dialog).toBeVisible();
await expect(
  dialog.getByRole("checkbox", { name: "Check facade type", exact: true }),
).not.toBeChecked();
await page.keyboard.press("Escape");
await expect(dialog).not.toBeVisible();
await expect(
  page.getByRole("button", { name: "Open", exact: true }),
).toBeFocused();
```

- [ ] GREEN：使用原生 `<dialog>.showModal()`/`close()`，不要只设置 open 属性；用 `<input type="checkbox">` 和对应 label，checked 来自 snapshot，pending 或 !canEdit 时禁用。父组件负责焦点回到 Open。
- [ ] 复刻固定标题、副标题、总体进度条、PM 组 amber 边框/左线、n/3 与 n left、Next 行、分组进度、Checked 行删除线；Sign evidence 有 Review 和三项统计。用现有字体/颜色与图标组件，无新图标库，不复刻暗色背景或屏幕录制浮层。
- [ ] loading/error/null snapshot 必须有明确状态，不显示初始默认为已保存；没有权限只读，错误包含父层传入 trace；未知 Exceptions 显示 — 和 Not available。顶部进度的可访问名称为 Checklist and sign evidence progress。
- [ ] 写 pending、失败、全勾选、全部未勾选、0 Sign、Review、Tab 焦点约束、Escape、连续关闭重开测试；避免复用旧照片分配弹窗曾有的延迟 close-event 清理新状态问题。
- [ ] 执行 Task 5 预览后运行 `E2E_BASE_URL=http://127.0.0.1:3019 pnpm exec playwright test tests/e2e/survey-status-dialog.spec.ts --reporter=list`。保留截图给人工验收，不连接云端。

## Task 3：最小版本化模型、事务与可审查前滚迁移

**Files:**

- Create: `supabase/schemas/53_survey_checklist_domain.sql`
- Create: `supabase/schemas/54_survey_checklist_commands.sql`
- Create: `supabase/schemas/55_signage_pm_template.sql`
- Create/Test: `scripts/db/survey-checklist-schema-contract.test.mjs`
- Create: `supabase/tests/survey_checklist_manual.contract.sql`
- Create generated migration: 执行时以 UTC 时间戳和 `_survey_checklist.sql` 命名，登记准确路径，禁止覆盖。

**Interfaces:** SQL 公共 RPC 签名冻结如下；返回 JSON 与 Task 1 Snapshot 对齐。

```sql
api.read_project_survey_checklist(p_project_id bigint) returns jsonb
api.save_project_survey_check(
  p_project_id bigint, p_item_key text, p_checked boolean,
  p_expected_version bigint, p_idempotency_key text, p_trace_id text
) returns jsonb
```

保存返回 `{projectId, item, replayed}`；item 为完整 CheckResponse。模板来源由项目 vertical 与可信注册项确定，不能由浏览器提交任意 JSON。

- [ ] RED：静态测试读取新增三份 SQL，断言五张 app 表、organization 复合外键、强制 RLS、私有授权、布尔列、实例/response 唯一键、GET 无写入与不可变模板。测试先因文件缺失失败：`node --test scripts/db/survey-checklist-schema-contract.test.mjs`。
- [ ] 实现五张 app 表，使用 spec 的最小列；版本与 item 建立不可变保护；把模板注册定义放私有配置中供通用命令按项目 vertical 读取。注册是部署时产品配置，不是租户业务数据，撤销所有客户端修改权；55 文件只注册 signage 默认项。注册内容与 TypeScript 默认定义用静态合同逐项比较，不能维护不一致的两套标签/key。
- [ ] 实现实例/答案约束，版本关联必须纳入外键，而不只是同 organization。核心约束形态：

```sql
unique (organization_id, project_id, template_id)
unique (organization_id, survey_id, item_id)
check (response_version > 0)
```

`survey_responses` 同时保存 template_version_id；以组织、实例、版本及 item 的复合引用防止错版本 item。身份/时间必须由数据库生成。

- [ ] 实现 private runtime 与 public API wrapper 的明确授权：撤销 PUBLIC/anon，authenticated 只获精确 EXECUTE；read 校验成员，save 校验 spec 的写角色白名单；所有表 force RLS，客户端无直接写权限。严禁用 service_role 修复访问错误。
- [ ] save 在一个事务中依次：验证目标项目和实际组织成员 → 校验输入 → 锁幂等 scope → 命中时比对 actor/project/payload → 锁目标项目以串行初始化（不增加 Project.version）→ 按唯一键建立模板/实例 → 校验 response.expectedVersion → 设置 boolean 并加一版本 → 写审计和幂等结果。不要使用裸 `ON CONFLICT (organization_id, ...)` 与同名输出变量产生歧义；引用已命名 constraint。
- [ ] GET 已绑定版本时读取该版本，不切到最新模板；未建实例时返回受控默认和 unanswered，不写任何行。不存在或无权限均不暴露别的租户信息。模板空/不支持时返回明确配置错误，不假成功。
- [ ] SQL 行为合同包含 TRUE→FALSE 同 ID、重复请求、payload 冲突、过期版本、失效成员、viewer、跨租户、模板/实例并发初始化。手工文件只能接收负责人指定的既有授权项目/身份，不创建组织/Auth 用户；注明即使 ROLLBACK 也是写操作，代理禁止执行。
- [ ] 生成迁移：使用 `scripts/db/generate-schema-migration.mjs` 按 53→54→55 顺序组合；从生成函数返回值得到真实文件路径，composition 测试比较逐字节内容。运行 `node --test scripts/db/survey-checklist-schema-contract.test.mjs`、`pnpm db:validate`。DB 行为仍标 UNVERIFIED，交付 Task 7，不运行云端 smoke。

## Task 4：HTTP、Supabase adapter 与可靠保存状态

**Files:**

- Create: `apps/web/src/lib/projects/survey-checklist-http.ts`、`.test.ts`
- Create: `apps/web/src/lib/projects/supabase-survey-checklist-port.ts`、`.test.ts`
- Create: `apps/web/src/lib/projects/survey-checklist-client.ts`、`.test.ts`
- Create: `apps/web/src/lib/projects/server-survey-checklist-dependencies.ts`
- Create: `apps/web/app/projects/[projectId]/survey-checklist-state.ts`、`.test.ts`
- Route 只由主智能体在 Task 6 创建：`apps/web/app/api/projects/[projectId]/survey-checklist/route.ts`

**Interfaces:**

```ts
type SurveyChecklistPort = {
  read(projectId: string): Promise<ChecklistSnapshot>;
  save(
    command: CheckUpdate,
    traceId: string,
  ): Promise<{
    projectId: string;
    item: CheckResponse;
    replayed: boolean;
  }>;
};
// HTTP body: { itemKey, checked, expectedVersion }, key 在 Idempotency-Key header。
// GET/PATCH /api/projects/:projectId/survey-checklist
// 客户端函数：loadSurveyChecklist(projectId, signal?)、saveSurveyCheck(command, signal?)。
```

HTTP 导出固定为 `getSurveyChecklist(request, projectId, dependencies): Promise<Response>` 和 `patchSurveyChecklist(request, projectId, dependencies): Promise<Response>`；dependencies 包含 `port: SurveyChecklistPort` 与 `verifiedActorUserId(): Promise<string | null>`。服务端工厂为 `createSurveyChecklistServerDependencies()`，使用当前请求的用户 Supabase client。组织/角色最终由 RPC 按目标项目校验，不依赖浏览器 canEdit。客户端函数分别返回 `ChecklistSnapshot` 和 port.save 的结果；错误携带 code/status/traceId，不把网络异常吞成空清单。

- [ ] RED：HTTP 输入测试 reject checked="true"、负版本、未知 key、额外 organizationId/actor、无幂等键；401 无 session、403 viewer save、404 无可见 Project；成功 GET/PATCH 必须 `Cache-Control: no-store`。从 apps/web 运行 `pnpm exec vitest run src/lib/projects/survey-checklist-http.test.ts`。
- [ ] GREEN：复用服务端真实 session 校验模式，按目标项目组织授权；adapter 只调用 Task 3 两个 RPC，不扫描第一个 membership。数据库错误映射 401/403/404/409/503 并携带 trace，不输出 SQL、PII 或 token。
- [ ] 用严格 parser 校验 RPC snapshot/item 的项目、模板、key、boolean、版本、savedAt；请求失败不能生成默认成功。network/non-JSON/缺字段分别测试。
- [ ] 实现可单测状态转换：按 projectId + itemKey 管理 pending 命令。每次新意图生成 key；显式 Retry 保留原 key 和 expectedVersion；未决项禁用；409 清除旧意图、重读并提示再次操作；401/403不自动重试。跨项目切换 abort 并丢弃旧 generation，不能仅依赖 abort 取消已提交的写事务。
- [ ] 重放响应更新采用 Task 1 merge 规则；失败保留最后确认值；不同项目的 itemKey 相同也不能混用。

```ts
// client test 核心断言，fetch stub 来自当前测试内 vi.fn。
expect(request.headers.get("Idempotency-Key")).toBe(command.idempotencyKey);
expect(await request.json()).toEqual({
  itemKey: command.itemKey,
  checked: false,
  expectedVersion: 2,
});
// 网络超时后的 Retry 必须逐字段等于原 command，不能生成第二个 key。
```

- [ ] 从 apps/web 定向运行四个新测试文件；审查没有导入 server-secret，也未创建正式 route。这些测试只证明协议，不证明生产 RLS。

## Task 5：无副作用预览与 UI 人工门

**Files:**

- Modify (main only): `apps/web/app/projects/[projectId]/project-survey-reference.tsx`
- Modify (main only): `apps/web/app/projects/[projectId]/project-mockup-workspace.tsx`
- Create: `.scratch/survey-status-checklist/README.md`
- Modify: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`
- Test: Task 2 的两个 tests/e2e 文件

**Interfaces:** 父组件增加可选 checklist props 与回调；无回调时不允许保存。测试 route fixture 拦截清单 URL，所有写请求仅在测试进程返回，不将 fixture 导入 app。

- [ ] 记录最初 Open disabled 的失败证据；把主页面受控输入与 dialog 连接。正式 API route 尚不存在时显示清单不可用/只读，不默认启用临时本地保存。
- [ ] 用浏览器测试预览截图的三种状态：0/3、1/3、3/3；五视口分别测试长标题、错误消息、内部滚动、焦点返回、Review 定位、reduced motion。`review` 后对 Project signs 的标题执行 focus（tabIndex=-1）并滚动。
- [ ] 若端口 3019 已运行，复用它；否则从 apps/web 启动：`NEXT_DIST_DIR=.next-dev-3019 pnpm exec next dev --hostname 127.0.0.1 --port 3019`。测试配置没有自动 webServer，不能只运行 Playwright 后等待不存在的服务。
- [ ] 主智能体按原截图核对构图，保存 `.scratch/survey-status-checklist/status-{width}x{height}.png` 和比较结论。测试必须含：

```ts
expect(
  await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
).toBe(false);
await expect(
  page.getByRole("dialog", { name: "Site survey status" }),
).toBeInViewport();
// 监听 console.error/pageerror 并在每个测试结束断言数组为空。
```

- [ ] 提供预览与差异说明给 Product Owner；获得书面视觉验收后再开始 Task 6。没有验收只保留 IN_REVIEW；SQL/API 底层测试可继续，不得绕过此门。

## Task 6：正式入口接线、刷新与回归

**Files (main only):**

- Create: `apps/web/app/api/projects/[projectId]/survey-checklist/route.ts`
- Modify: `apps/web/app/projects/[projectId]/project-mockup-workspace.tsx`
- Modify: `apps/web/app/projects/[projectId]/project-survey-reference.tsx`
- Modify: `tests/e2e/project-survey-reference.spec.ts`
- Create/Test: `tests/e2e/survey-checklist-persistence.spec.ts`

**Interfaces:** route 调用 Task 4 handlers/dependencies；父组件调用同一个 load/save 状态控制器，摘要和弹窗不得各 fetch/各算一份清单。

- [ ] RED：本地拦截 API 场景断言 PATCH 成功后 GET 刷新恢复；服务端失败时不能增加完成数。首次默认 GET 不发 PATCH，重复打开不创建 instance。

```ts
await page.getByRole("button", { name: "Open", exact: true }).click();
await page.getByRole("checkbox", { name: "Power Source", exact: true }).check();
await expect(page.getByText("1/3 complete", { exact: true })).toBeVisible();
await page.reload();
await page.getByRole("button", { name: "Open", exact: true }).click();
await expect(
  page.getByRole("checkbox", { name: "Power Source", exact: true }),
).toBeChecked();
```

fixture 捕获请求并在内存模拟权威 GET；单独测试 response timeout→Retry 同 key、409→最新值、多窗口旧请求、切换项目和只读，标明并非生产持久化证据。

- [ ] GREEN：创建 GET/PATCH route；父组件加入加载/重试/错误状态和 onChange，初次与重新打开读取 no-store。只展示成功确认的 checkbox；离开页面时不得宣称未返回请求已经保存。
- [ ] 更新旧 `Checklist not configured` 的测试预期，使用清单 GET fixture；保留并重跑照片上传/刷新/分配取消测试。检查新旧父组件不混用两个原生 dialog 的 state/ref。
- [ ] 运行新旧合并浏览器测试：

```bash
E2E_BASE_URL=http://127.0.0.1:3019 pnpm exec playwright test tests/e2e/survey-status-dialog.spec.ts tests/e2e/survey-checklist-persistence.spec.ts tests/e2e/project-survey-reference.spec.ts tests/e2e/g4-survey-mockup.spec.ts tests/e2e/project-sign-appearance.spec.ts tests/e2e/project-pin-label.spec.ts --reporter=list
```

- [ ] 确认没有更改地图、已发布 Proposal 或原 Survey completion 命令；3/3 不改变 milestone/accuracy 的测试必须明确断言没有调用 workflow PATCH。

## Task 7：人工前滚与真实保存验收

**Files:**

- Create: `.scratch/survey-status-checklist/cloud-runbook.md`
- Create: `.scratch/survey-status-checklist/catalog-readonly.sql`
- Manual contract: `supabase/tests/survey_checklist_manual.contract.sql`

**Interfaces:** 使用 Task 3 的实际生成文件路径；本计划不提前伪造不存在的迁移路径或声称已执行。

- [ ] 准备交付包：新 migration、对应 schema 文件清单/哈希、只读检查、用户手工行为脚本和失败时 forward 修复方式。
- [ ] 负责人检查唯一 ref；使用当前安装 CLI `--help` 确认支持的 dry-run 参数后手动审核本次变更。不要直接使用根目录旧 `db:plan:remote` 作为已验证命令；不让 dry-run 顺带推送整个脏工作区其他迁移。
- [ ] 负责人手工执行 forward SQL。代理只可在获得结果后进行只读目录检查；不运行 `test:cloud:smoke`、不运行 `RUN_G4_REAL`、不创建测试组织或 Auth 用户。
- [ ] 只读核验字段包括五张表存在、RLS/force RLS、wrapper/runtime authenticated execute、anon 拒绝、版本/唯一约束、默认定义一致性；输出只包含布尔及聚合结果，不输出客户或会话资料。
- [ ] 负责人用已有授权项目执行：勾选→刷新→取消勾选→重新登录；核对 response.id 不变、版本递增、其他项目不变。用现有获授权角色验证 viewer/非成员/撤销成员拒绝；用两个窗口验证409；用同 key 重放和首次并发验证幂等。不能安全取得第二身份时记录该门未验证，不新建测试租户。
- [ ] 把真实行为结果和只读目录结果分开记录。失败不开 rollback，不改历史 migration，回到事实源修复后生成另一份 forward 文件。

## Task 8：集成审查、命令证据与交付

**Files:** `.scratch/survey-status-checklist/README.md`、本计划、spec 状态、UI evidence、`docs/project-management/product-delivery-master-plan.md`、`docs/exec-plans/index.md`。

- [ ] 主智能体读取三路真实 diff；安排独立审查者检查契约、权限、模板不可变、边界失败和非目标变动。审查结论不能代替测试。
- [ ] 运行下列验证，逐条记录 exit code、计数、日期、截图/日志路径；存在既有无关失败时保留记录和 owner，不删测试：

```bash
pnpm --dir packages/workflow-core test
pnpm --dir packages/vertical-signage test
pnpm --dir apps/web test
node --test scripts/db/survey-checklist-schema-contract.test.mjs
pnpm db:validate
pnpm verify:workspace
pnpm typecheck
pnpm lint
pnpm test
pnpm build
git diff --check
```

全量检查若触发新的环境/权限问题，先安全诊断，不能改成跳过而宣称通过。运行 root Vitest 会混入 E2E，禁止用它代替包范围命令。

- [ ] 更新三方对照表：截图观察 → spec/既有验收条目 → 当前 diff 实测结果。UI 可见差异是白天配色、真实数值、未知 Exceptions；必须由 Product Owner 明确接受。
- [ ] 最终说明哪些已本地验证、哪些已人工云端验证、哪些仍待验收；不得只凭32条历史回归或 SQL 正则说这次功能完成。未取得完整证据前状态最高 IN_REVIEW。

## 计划自检与本轮记录

- 规格覆盖：弹窗/交互 Task 2/5；默认与统计 Task 1；版本化持久化、权限、幂等 Task 3/4；初始化/新旧项目 Task 3/6；刷新/登录 Task 6/7；非测量/非自动完成 Task 1/6；人工云端及验收 Task 7/8。
- 五项 Review Focus 已逐一分配测试；未知异常没有落入完成计数。
- 当前无业务代码、SQL 或测试实现；这里只记录计划，不把计划示例当成已经存在的导出/命令。
- 已确认实际仓库没有独立 `vertical-pickleball-fixture` 包和 Vitest config，因此采用测试内可移植性 fixture 与 package-local runner，不创建无关基础设施。
- 每次并行汇合先冻结接口并核对文件所有权。当前工作区未提交修改很多，本任务不自动 commit、push 或切换 checkout。
- 2026-10-03 文档验证：`prettier --check` 对本计划、规格与执行索引 exit 0；定向 `git diff --check` exit 0。占位标记扫描无匹配（rg exit 1 为无匹配）。未运行功能测试，未更改业务代码，未生成或执行数据库迁移。
