# 第一阶段：机会发现 Alpha 版实施计划（单项目云端基线）

> **面向自动化研发代理：** 必须使用 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans` 逐项执行。步骤使用复选框（`- [ ]`）跟踪。G1 自动门通过后必须停止，并请求 Product Owner / Tech Lead 验收；同一轮不得启动 Phase 2。

**目标：** 在唯一 Supabase 云项目 `cqgahycxekkmjgowwldo` 上交付 SignFlow 首个可用纵向切片：从四个获批准的公开来源摄取可追溯 Signal，经招牌场景资格与同店聚合后形成可解释 Opportunity，并在 Vuely 同构的 Map/List/Detail UI 中完成人工审核。原始来源记录不等于 Opportunity，UI 只展示 qualified 结果。

**架构：** Next.js Web 只通过 `packages/opportunity-core` 的公开应用服务读写业务能力；来源适配器位于 `packages/source-connectors`，招牌专用映射位于 `packages/vertical-signage`。`supabase/schemas/` 是声明式事实源，migration 只允许前向部署到固定云项目。该项目按普通生产数据库使用，可同时接入测试、演示和真实业务数据；不建设环境隔离模块，永远不使用 Docker、本地 Supabase 或数据库 reset。

**技术栈：** Node.js 24 LTS、pnpm、Turborepo、Next.js App Router、TypeScript strict、React、Tailwind CSS、Supabase Auth/PostgreSQL 17/PostGIS、Vitest、Playwright、SQL contract tests、OpenTelemetry。

**规范：** `docs/superpowers/specs/2026-08-31-single-project-cloud-supabase-design.md`；`docs/superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md`；`docs/ui-evidence/phase-1-opportunity-discovery.md`；`docs/project-management/change-requests/CR-004-single-project-cloud-supabase.md`。

## 全局约束

- 唯一 Supabase Project Ref 必须精确为 `cqgahycxekkmjgowwldo`；远程命令显式传 `--project-ref`，不依赖本机 link 状态。
- Docker、本地 `supabase start`、Supabase Branching、dev/staging 项目和任何形式的 `db reset` 均不属于开发或验收路径。
- 永久禁止 `drop database/schema/table`、`truncate`、无条件 `delete/update`、破坏性 rollback、修改已部署 migration、伪造 migration history和手工生产 schema 修改。
- 所有 schema 变更均为 `supabase/schemas/` → 审查后的 `supabase/migrations/` → remote dry-run → 人工批准 → forward push；失败只允许新 migration 前滚。
- 数据库凭据只来自批准的 secret store；远程 plan/deploy 明确指向固定 Project Ref。
- 浏览器只使用 Supabase URL 和 publishable key；`service_role`、secret key、数据库密码、个人令牌不得进入源码、日志、fixture、prompt 或 `NEXT_PUBLIC_*`。
- 暴露租户表必须有 `organization_id`、显式 `GRANT`、RLS、`TO authenticated`、active membership 条件；UPDATE 同时包含 SELECT、`USING` 和 `WITH CHECK`。
- 所有写操作携带 organization、actor、idempotency key 和 trace ID；评分、权限、阈值、状态转换只使用确定性代码。
- 不创建系统测试租户、测试运行登记或测试专用副作用开关；测试只按自己创建的唯一主键清理，真实用户和真实外部服务可按产品流程接入。
- 每项 UI 变更必须回查 `docs/ui-evidence/phase-1-opportunity-discovery.md`；Opportunity 功能标为 `OUR DESIGN`，不得伪装为 Vuely 已观察事实。
- 当前 Supabase 规则要求显式决定 Data API 暴露；RLS 与 GRANT 是两个独立门。不得修改已被平台锁定的 `realtime` schema，也不得在 `CREATE EXTENSION` 中固定扩展版本。

## 四源资格与同店聚合合同

**[我们的设计 / OUR DESIGN]** 四个连接器都必须完整摄取合法原始记录，但只有主信号可以创建候选 Opportunity：Sign/Banner permit 为直接主信号；commercial construction permit 仅在明确涉及 tenant improvement、finish-out、remodel、new commercial、storefront/façade、change of use 或目标门店开店/改造时为主信号；Texas Sales Tax location 仅在新增/重启且命中版本化目标行业 allowlist 时为主信号；Certificate of Occupancy 只能佐证同地点/实体的主信号，不得单独创建 Opportunity。

同店聚合使用 Place ID/稳定实体 ID，或“包含 suite/unit 的规范化地址 + 兼容 DBA/法定名/品牌”。精确高置信键只做确定性读取投影折叠并保留所有 Evidence，不等同于后台治理 merge；歧义地址/名称仍进入人工实体候选，自动治理 merge 保持 `0`。验收细则以 `docs/research/us-sign-lead-source-catalog.md#5-phase-1-四源角色与机会资格合同` 为准。

## 文件职责图

```text
apps/web/                         登录后 shell、Opportunity Map/List/Detail、HTTP adapters
apps/ingest-worker/               有界摄取、游标、重试、outbox consumer
packages/opportunity-core/        Signal/Opportunity 领域规则和应用服务
packages/source-connectors/       获批公共来源 adapters；不含业务状态机
packages/vertical-signage/        来源事实到招牌 Signal 的垂直映射
packages/test-fixtures/           冻结来源样例和 portability fixture
scripts/db/                       无 secret 静态门、remote plan/deploy guard
supabase/schemas/                 目标 schema、GRANT、RLS、index、private functions
supabase/migrations/              已审查且只追加的远程部署历史
supabase/tests/                   SQL invariants 与跨租户矩阵
tests/e2e/                        云端 E2E 生命周期、UI、a11y、visual
.scratch/phase-1-opportunity-discovery/  命令输出、指标、截图和 G1 证据
```

---

### Task 1：单项目云端工作区与静态数据库门（WBS 1.1）

**文件：**

- 修改：`package.json`、`README.md`、`scripts/verify-workspace.mjs`、`.github/workflows/ci.yml`
- 新建：`scripts/db/validate-migrations.mjs`、`scripts/db/assert-project-ref.mjs`
- 新建：`scripts/db/validate-migrations.test.mjs`、`scripts/db/assert-project-ref.test.mjs`
- 新建：`.github/workflows/deploy-production-database.yml`
- 修改：`.scratch/phase-1-opportunity-discovery/1.1-workspace.md`

**接口：**

- 产出七个无 secret 根命令 `lint | format:check | typecheck | test | build | db:validate | test:e2e`，以及必须具备批准凭据的独立命令 `db:plan:remote`。
- `validateMigrationSql(path, sql): ValidationFinding[]`，finding 含 `code/file/line/message`。
- `assertProjectRef(value): 'cqgahycxekkmjgowwldo'`，缺失或不匹配必须抛错。

- [ ] **Step 1：写失败测试，证明旧脚手架违反新基线。**

```js
assert.equal(root.scripts["db:reset"], undefined);
assert.match(root.scripts["db:validate"], /validate-migrations/);
assert.throws(() => assertProjectRef("wrong-project"), /PROJECT_REF_MISMATCH/);
assert.equal(
  validateMigrationSql("x.sql", "truncate app.signals;")[0].code,
  "DESTRUCTIVE_SQL",
);
```

- [ ] **Step 2：运行红灯。**

Run: `node --test scripts/db/*.test.mjs && node scripts/verify-workspace.mjs`

Expected: FAIL，明确指出 `db:reset`、Docker CI step 和缺失的 cloud scripts。

- [ ] **Step 3：最小实现工作区合同。** 删除 `db:reset`、`supabase start` 和 Docker 文档；`db:validate` 无条件执行 SQL 安全扫描、migration 命名/不可变性检查和 project-ref 常量检查。`db:plan:remote` 在缺失凭据时以非零退出，不得显示为 skipped。

```json
{
  "db:validate": "node scripts/db/validate-migrations.mjs",
  "db:plan:remote": "node scripts/db/assert-project-ref.mjs && supabase db push --dry-run --project-ref cqgahycxekkmjgowwldo"
}
```

- [ ] **Step 4：建立两条 CI 边界。** `ci.yml` 只执行 frozen install、七个无 secret 根门和浏览器 smoke；`deploy-production-database.yml` 使用 `production` Environment、固定变量校验、concurrency、dry-run、schema evidence、人工批准、forward push 和部署后 E2E。
- [ ] **Step 5：运行绿灯并记录版本/时长。**

Run: `pnpm install --frozen-lockfile && pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build && pnpm db:validate && pnpm test:e2e`

Expected: 八条命令退出 0；仓库中运行时 Docker/reset 引用数为 0。

- [ ] **Step 6：提交独立成果。**

```bash
git add package.json README.md scripts/db scripts/verify-workspace.mjs .github/workflows .scratch/phase-1-opportunity-discovery/1.1-workspace.md
git commit -m "chore(phase-1): adopt cloud-only Supabase gates"
```

**完成标准：** 本地/CI Docker 调用 `0`；reset 命令 `0`；静态门检测植入的六类危险 SQL `6/6`；项目引用误配阻断率 `100%`；无 secret 根命令通过率 `7/7`。

---

### Task 2：普通租户数据库基线与首次前向 migration（WBS 1.2 基础）

**文件：**

- 新建：`supabase/schemas/00_platform.sql`、`01_identity.sql`、`02_authorization.sql`、`90_grants.sql`
- 新建：`supabase/tests/identity.contract.sql`
- 新建：`scripts/db/cloud-smoke.mjs`、`cloud-smoke.test.mjs`
- 生成：`supabase/migrations/*_phase1_platform.sql`，按固定顺序从已审查 schema 文件机械组合；不运行需要 Docker shadow database 的 `db diff`。

**接口：**

- `TenantContext { organizationId; actorUserId; traceId }`。
- `requireActiveMembership(context): Promise<ActiveMembership>`。

- [ ] **Step 1：写失败的身份、授权和 schema 合同。**
- [ ] **Step 2：运行红灯。** Run: `pnpm test -- schema-contract`；Expected: identity schema、RLS 或授权合同尚不存在。
- [ ] **Step 3：实现声明式 schema。** 创建 `app.profiles`、`app.organizations`、`app.organization_members`、PostGIS、索引、显式 GRANT 与 RLS；不创建任何系统测试专用字段或表。
- [ ] **Step 4：实现 active membership 授权与 A↔B 全 CRUD 拒绝合同。** UPDATE 同时具备 SELECT、`USING` 与 `WITH CHECK`；disabled membership 无访问权。
- [ ] **Step 5：机械生成并审查 bootstrap migration。** 固定拼接 `supabase/schemas/*.sql`，输出 hash；migration 内容必须和 schema 组合逐字一致，不运行 Docker/db diff，不直接在 Dashboard 改表。
- [ ] **Step 6：运行静态门。** Run: `pnpm db:validate && pnpm test`；Expected: 危险 SQL findings `0`；未批准 schema Data API 暴露 `0`。
- [ ] **Step 7：运行 remote dry-run、schema evidence 和 forward push。** 凭据来自 secret store；不得在聊天、日志或文件中传递 secret。
- [ ] **Step 8：部署后运行 identity/RLS smoke。** Run: `pnpm db:plan:remote && pnpm test:cloud:smoke`；Expected: fixed project ref、migration history drift `0`，identity 表、GRANT、RLS 与 PostGIS 合同全部通过。

**完成标准：** reset 次数 `0`；migration history 差异 `0`；identity/RLS 合同通过率 `100%`；跨租户 CRUD 成功数 `0`；系统测试专用表/字段 `0`。

---

### Task 3：租户身份、授权与全 CRUD RLS（WBS 1.2）

**文件：**

- 修改：`supabase/schemas/01_identity.sql`、`90_grants.sql`
- 新建：`supabase/schemas/03_authorization.sql`
- 新建：`supabase/tests/identity_rls.contract.sql`、`cross_tenant_matrix.contract.sql`
- 新建：`apps/web/src/lib/supabase/server.ts`、`browser.ts`
- 新建：`apps/web/src/lib/auth/require-active-membership.ts`、`require-active-membership.test.ts`

**接口：** `TenantContext { organizationId: string; actorUserId: string; traceId: string }`；`requireActiveMembership(context): Promise<ActiveMembership>`。

- [ ] **Step 1：写 A→B、B→A 的 SELECT/INSERT/UPDATE/DELETE 失败矩阵，以及 disabled membership 和 organization reassignment 测试。**

```ts
for (const operation of ["select", "insert", "update", "delete"] as const) {
  await expect(runAs(orgAActor, operation, orgBResource)).rejects.toMatchObject(
    { code: "42501" },
  );
  await expect(runAs(orgBActor, operation, orgAResource)).rejects.toMatchObject(
    { code: "42501" },
  );
}
```

- [ ] **Step 2：运行红灯。** Run: `pnpm test:integration -- identity_rls`；Expected: FAIL，策略尚未完整。
- [ ] **Step 3：实现 active membership helper、RLS、显式 GRANT 和谓词索引。** helper 位于未暴露 schema；固定 `search_path`；撤销 PUBLIC execute；不读取 `user_metadata`；view 使用 `security_invoker=true`。
- [ ] **Step 4：生成新前向 migration，运行 `db:validate`、remote dry-run、受控 push 和真实云端矩阵。**
- [ ] **Step 5：运行 secret/bundle 检查。** 浏览器产物只允许 URL/publishable key；service/secret key 命中数为 0。

**完成标准：** 跨租户 CRUD 非预期成功 `0/8`；disabled membership 成功 `0`；无 RLS 暴露表 `0`；缺 GRANT 合同表 `0`；客户端 secret 命中 `0`。

---

### Task 4：Signal、Opportunity 与人工审核领域合同（WBS 1.3）

**文件：**

- 新建：`packages/opportunity-core/src/{types,signal,opportunity,review-command,ports,state-machine}.ts`
- 新建：`packages/opportunity-core/src/*.test.ts`
- 新建：`supabase/schemas/10_source_registry.sql`、`11_signal_evidence.sql`、`12_opportunity.sql`、`13_review.sql`
- 新建：`supabase/tests/opportunity_invariants.contract.sql`

**接口：** `SourceFact`、`Signal`、`Opportunity`、`ReviewCommand`；`reviewOpportunity(command, ports): Promise<ReviewResult>`；阶段仅为 `NEW | REVIEW | CONFIRMED | REJECTED | MERGED | SUPPRESSED`。

- [ ] **Step 1：写失败测试。** 覆盖来源事实不可变、UTC、`sourceKey + sourceRecordId + rawHash` 唯一、合法状态转换、suppression 硬拦截、actor/idempotency 必填和并发重放。

```ts
expect(transition("CONFIRMED", "NEW")).toEqual({
  ok: false,
  reason: "ILLEGAL_TRANSITION",
});
expect(await replay(command, 20)).toEqual({ businessEffects: 1, replayed: 19 });
expect(() => createSourceFact({ ...valid, rawHash: "" })).toThrow(
  "RAW_HASH_REQUIRED",
);
```

- [ ] **Step 2：运行红灯。** Run: `pnpm --filter @signflow/opportunity-core test`；Expected: FAIL，领域模块缺失。
- [ ] **Step 3：实现最小确定性状态机、不可变值对象和应用端口。** Phase 1 不导出 Project 创建、自动外联或自动合并能力。
- [ ] **Step 4：增加 schema/constraints/RLS/grants，生成并受控部署前向 migration。** raw payload 仅存 private schema；app 只暴露证据投影。
- [ ] **Step 5：运行单元和云端合同。**

**完成标准：** 非法转换成功 `0`；重复业务事实 `0`；重放副作用 `1/20`；缺 provenance 记录 `0`；Phase 1 Project/auto-contact exports `0`。

---

### Task 5：四个获批公共来源连接器（WBS 1.4）

**文件：**

- 新建：`packages/source-connectors/src/{contract,registry,socrata,cursor}.ts`
- 新建：`packages/source-connectors/src/{austin-sign-permits,austin-construction-permits,austin-certificates-of-occupancy,texas-sales-tax-austin}.ts`
- 新建：`packages/source-connectors/src/*.contract.test.ts`
- 复用：`.scratch/phase-0-validation/evidence/source-health-manifest.json` 和冻结夹具

**接口：** `SourceConnector.fetchPage(input: { cursor?: string; limit: number; signal: AbortSignal }): Promise<SourcePage>`；每条记录含 source key、record ID、URL、observedAt、rawHash、licenseDecision。

- [ ] **Step 1：为每个 adapter 写 20 条冻结记录合同。** 覆盖 select/field mask、稳定 cursor、分页无重叠、429/5xx 有界重试、schema drift quarantine、PII 最小化和 disabled license。

```ts
expect(page.records).toHaveLength(20);
expect(new Set(page.records.map((record) => record.sourceRecordId)).size).toBe(
  20,
);
expect(page.records.every(hasCompleteProvenance)).toBe(true);
expect(fakeHttp.callsFor("disabled-source")).toBe(0);
```

- [ ] **Step 2：运行红灯。** Run: `pnpm --filter @signflow/source-connectors test`；Expected: FAIL，adapters 缺失。
- [ ] **Step 3：实现通用 Socrata transport 和四个定义。** 超时 10 秒；最多 3 次重试；指数退避带 jitter；TABC/Places 只登记 disabled，网络调用为 0。
- [ ] **Step 4：离线合同全绿后，获得在线健康检查授权再读取公共数据；在线结果只生成新健康证据，不覆盖冻结母版。**

**完成标准：** 4×20 记录；provenance `100%`；页重叠 `0`；未批准来源请求 `0`；schema drift 静默接受 `0`；重试上限 `3`。

---

### Task 6：不可变摄取、标准化与 Outbox（WBS 1.5/1.9）

**文件：**

- 新建：`apps/ingest-worker/src/{run-source,ingest-page,normalize,main,telemetry}.ts`
- 新建：`packages/opportunity-core/src/{ingest-service,normalization,hash,outbox,idempotency}.ts`
- 新建：`packages/vertical-signage/src/{signal-mapping,opportunity-qualification}.ts`
- 新建：`supabase/schemas/20_idempotency_outbox.sql`、`21_source_health.sql`
- 新建：对应 `*.test.ts` 与 `supabase/tests/ingestion_idempotency.contract.sql`

**接口：** `ingestSourcePage({ tenant, sourceKey, cursor, idempotencyKey, traceId })`；`qualifySignageLead(record): PRIMARY | CORROBORATING | EXCLUDED`（`EXCLUDED` 仅表示不进入 Opportunity UI，合法原始事实仍保留）；`aggregateQualifiedSignals(signals): OpportunityProjection[]`；`SignalObserved` 队列消息只含 organization/signal/trace ID。

- [ ] **Step 1：写 100 轮故障注入与四源资格测试。** 覆盖 raw hash、append-only、重复页、游标提交前崩溃、outbox 前后崩溃、毒性记录、重试耗尽、地址/坐标校验，以及 sign 直接、相关 construction 主信号、CO-only 拒绝、目标行业 sales-tax 主信号和同店四源聚合。

```ts
const result = await runCrashReplaySequence({
  attempts: 100,
  crashPoints: ALL_CRASH_POINTS,
});
expect(result.logicalSignals).toBe(1);
expect(result.outboxMessages).toBe(1);
expect(result.rawOverwriteCount).toBe(0);
expect(result.unboundedRetries).toBe(0);
```

- [ ] **Step 2：运行红灯。** Run: `pnpm --filter @signflow/ingest-worker test`；Expected: FAIL，摄取服务缺失。
- [ ] **Step 3：实现事务型 cursor/idempotency/outbox、隔离坏记录和最多三次重试。** 资格判断必须是版本化确定性代码；UI 查询只能返回 qualified Opportunity，未通过资格的合法 Signal 仍保留。队列不得含 raw payload、PII、secret 或 prompt。
- [ ] **Step 4：部署前向 migration，使用本次运行的唯一 ID 摄取云端样例，并只按本次创建的精确主键清理。**

**完成标准：** 100 轮每轮 logical signal `1`、outbox `1`；raw overwrite `0`；provenance `100%`；四源角色/资格冻结合同 `80/80`；UI 非 qualified 记录 `0`、CO-only Opportunity `0`；source-realistic 同址四源夹具=`2` 个强意图组（Construction+CO、Sign+Tax）/`4` Evidence/证据去失 `0%`，仅地址折叠为 `1` 必须失败；冻结 cursor 重放新增逻辑 Opportunity/Evidence 均为 `0`；无 trace ID 错误 `0`；清理残留 `0`。

---

### Task 7：后台实体治理、确定性评分与合规命令（WBS 1.6/1.7）

**文件：**

- 新建：`packages/opportunity-core/src/{entity-candidate,score-policy,score-breakdown,review-service,suppression-service,queries}.ts`
- 新建：对应 `*.test.ts`
- 新建：`supabase/seed/phase1_score_policy.sql`
- 新建：`apps/web/src/app/api/opportunities/[id]/{review,suppress}/route.ts`
- 新建：`supabase/tests/review_audit.contract.sql`

**接口：** `buildEntityCandidates`、`calculateOpportunityScore`、`confirmOpportunity`、`rejectOpportunity`、`mergeOpportunity`、`suppressEntity`；命令响应含 traceId/version/replayed。Assign/`setNextAction` 属于后续 Project 域，不是 Opportunity UI 接口；Reject/Merge/Suppress 只保留为未来后台治理/合规能力。

- [ ] **Step 1：写评分属性和审核命令红灯测试。** 覆盖整数求和、分项上限、惩罚、排列不变性、策略版本、300 对人工候选、不自动合并、必填理由、旧版本、双击、循环合并和 suppression 优先级。

```ts
expect(calculateOpportunityScore(input, policy)).toEqual(
  calculateOpportunityScore(shuffle(input), policy),
);
expect(exportedApi).not.toHaveProperty("autoMerge");
expect(await concurrentSubmit(command, 10)).toMatchObject({
  effects: 1,
  auditEvents: 1,
});
```

- [ ] **Step 2：运行红灯。** Run: `pnpm --filter @signflow/opportunity-core test -- score review`；Expected: FAIL。
- [ ] **Step 3：实现确定性评分、人工候选、后台治理事务命令和审计。** 精确高置信地址/实体键可将证据折叠为同一读取投影；歧义匹配自动治理 merge 为 `0`。不存在 LLM、自动项目创建、群发、短信、拨号或绕过 suppression 的路径；这些后台命令不渲染为 MVP Opportunity 的可见操作。
- [ ] **Step 4：使用两个普通组织运行权限/并发/重放矩阵，并只清理测试本次创建的记录。**

**完成标准：** 评分重放一致 `100%`；LLM 调用 `0`；歧义实体自动治理合并 `0`；全量 UI 精确实体重复率 `<2%`（不同 Opportunity 重复消费相同 Evidence），display collision 单独报告且不得触发 address-only 合并，高置信聚合 precision `>=98%`；人工分层抽样 `min(100, 全部展示数)` 的 qualified precision `>=70%`、误报率 `<=30%`；重复副作用 `0`；审计完整 `100%`；未经确认自动操作成功 `0`；suppression 绕过 `0`。

---

### Task 8：Vuely 同构的 Opportunity Map/List/Detail 单按钮预览 UI（WBS 1.8）

**文件：**

- 新建：`apps/web/src/app/(app)/opportunities/page.tsx`、`[opportunityId]/page.tsx`、`loading.tsx`、`error.tsx`
- 新建：`apps/web/src/features/opportunities/{opportunity-map,opportunity-list,opportunity-detail,evidence-drawer,score-breakdown,review-actions}.tsx`
- 新建：对应 `*.test.tsx`
- 修改：`docs/ui-evidence/phase-1-opportunity-discovery.md`
- 新建：`tests/e2e/opportunity-{discovery,accessibility,visual}.spec.ts`

**接口：** URL 保存 `view/filter/sort/selected`；详情只显示一个 `Create project` 主操作。点击是人工确认，不弹 modal、不显示创建前字段，并在预览中只切换为 `Open project` 状态；本阶段不调用真实写命令、不直写 Supabase。Product Owner UI 书面验收后，后续接入只能调用统一 `createProject(command)`，并传入 `OPPORTUNITY_CONVERSION`、`originOpportunityId` 和稳定 idempotency key。

- [x] **Step 1：回看 Vuely 视频 #1/#2/#3/#4 及关键帧。** Evidence Map 已记录 shell 密度、列表行高、抽屉层级、入场时长和移动导航；机会行为保持 `OUR DESIGN`。
- [x] **Step 2：写组件/E2E 红灯测试。** 已覆盖 URL 同步、地图/键盘列表等价、筛选排序持久化、证据抽屉焦点恢复、评分摘要、唯一 `Create project` 操作、无 modal、创建前字段 `0`、单击确认、预览 `Open project` 状态、空/加载/错误/权限/source-disabled 和 reduced motion。Reject/Merge/Suppress/Assign/Next action 不在 MVP Opportunity UI 中出现。

```ts
await page.getByRole("button", { name: "List view" }).click();
await expect(page).toHaveURL(/view=list/);
await page.keyboard.press("Enter");
await expect(
  page.getByRole("dialog", { name: "Source evidence" }),
).toBeFocused();
```

- [x] **Step 3：实现 SignFlow token 下的 Vuely 同构层级和克制动效。** Opportunity signal 只使用暖橙语义强调；分数不只靠颜色；地图始终有等价列表。
- [x] **Step 4：五视口 visual/a11y/E2E。** 1440×900、1280×720、768×1024、390×844、360×800 均已生成单按钮成功态候选；normal/reduced motion、overflow、console/page error、键盘焦点已复验。Product Owner 于 2026-09-09 书面回复“单按钮 UI 验收通过”，现可按已接受单按钮差异更新 golden。

**完成标准：** 横向溢出 `0`；控制台错误 `0`；WCAG 2.2 AA 关键阻断 `0`；12 条工作流 `12/12`；五视口 `5/5`；未标记推断 `0`；可见转换操作 `1`、创建前字段 `0`、点击数 `1`、未点击自动建项目 `0`。Product Owner 于 2026-09-09 已书面验收单按钮 UI，Task 8 的 UI 工作完成并可更新 golden；这仍只验证 UI 预览。Phase 2 与真实幂等转换接入必须等到 G1 全部完成后才可启动。

---

### Task 9：云端运维证据、性能与安全回归（WBS 1.9）

**文件：**

- 新建：`apps/web/src/app/api/health/route.ts`
- 新建：`scripts/db/capture-migration-evidence.mjs`、`verify-remote-history.mjs`
- 新建：`tests/e2e/cloud-production-safety.spec.ts`
- 新建：`.scratch/phase-1-opportunity-discovery/cloud-operations.md`

**接口：** health 返回不含 secret 的 build/schema/source 状态与 traceId；remote-history verifier 输出 `{ local, remote, drift }`。

- [ ] **Step 1：写远程漂移、secret redact、授权和可观察性红灯测试。**
- [ ] **Step 2：实现脱敏 evidence capture 和 fail-closed verifier。** migration drift、RLS 或关键 health check 任一失败即停止。
- [ ] **Step 3：对 500 条 fixture 运行 API 性能测试和 100 轮恢复测试。**
- [ ] **Step 4：运行 Supabase advisor/安全检查。** 检查 RLS、函数 search_path、PUBLIC execute、索引、暴露 schema 和生产日志；不把 advisory 忽略为通过。

**完成标准：** migration drift `0`；secret 泄漏 `0`；跨租户访问成功 `0`；API p95 `<800ms`；错误 trace 覆盖 `100%`；开放 P0/P1 安全项 `0`。

---

### Task 10：G1 量化门、台账与人工验收包（WBS 1.10）

**文件：**

- 新建：`.scratch/phase-1-opportunity-discovery/g1-evidence.json`、`g1-readiness.cjs`、`g1-readiness.test.cjs`、`g1-gate-audit.md`
- 新建：`.scratch/phase-1-opportunity-discovery/wbs-1.1.md` 至 `wbs-1.10.md`
- 修改：`docs/project-management/product-delivery-master-plan.md`、`docs/ui-evidence/phase-1-opportunity-discovery.md`

**接口：** `assessG1(evidence): { decision: 'GO' | 'NO_GO'; failures: GateFailure[]; metrics: GateMetrics }`；任一 P0 失败不得被平均值掩盖。

- [x] **Step 1：先写缺证据必为 NO_GO 的测试。** 2026-09-14 已补充招牌资格、CO-only、重复率、聚合 precision、人工抽样与可读 Evidence 链接的 fail-closed 红—绿合同，共 `6/6 PASS`。

```js
assert.equal(assessG1({}).decision, "NO_GO");
assert.equal(assessG1(allGreenEvidence).decision, "GO");
assert.equal(
  assessG1({ ...allGreenEvidence, crossTenantCrudSuccesses: 1 }).decision,
  "NO_GO",
);
```

- [x] **Step 2：实现完整门。** 门必须逐项验证：无 Docker/reset、远程 history 一致、RLS、双真实租户下 Beta 对 Alpha 的读取与命令均被拒绝且 Alpha stage/version 前后不变、成功状态写入 `0`、4×20 来源、provenance、四源资格 `80/80`、UI 非 qualified `0`、CO-only `0`、source-realistic 四源夹具=`2` 个强意图组/`4` Evidence/丢失 `0` 且仅地址折叠为 `1` 必须失败、重复率 `<2%`、高置信聚合 precision `>=98%`、qualified 人工抽样 precision `>=70%`/误报率 `<=30%`、来源同步幂等重放、歧义实体自动治理 merge/自动操作、评分重放、G1-03 单按钮 UI 合同（可见转换操作 `1`、创建前字段 `0`、点击 `1`、未点击自动建项目 `0`）、E2E 12/12、五视口、console、API p95、LCP p75、P0/P1 和 Product Owner UI 书面验收。旧 Review 状态推进不再是 G1 成功写门；真实转换的 `20` 次重放=`1` Project/`1` link 与 provenance `100%` 是 Phase 2 接入门，不得用 Preview 代替。2026-09-14 已将上述新增资格与 Evidence 指标编码进 `assessG1`；未取得的人工/云端字段保留 `null` 并正确输出 `NO_GO`。
- [ ] **Step 3：在最终 commit 候选上运行所有验证命令并保存版本、UTC 时间、分子/分母、输出 hash 和 evidence path。**
- [ ] **Step 4：回写 WBS 实际时间、完成率、成本、证据和 next action。** 无证据任务不得为 100%；研发状态只用规范枚举。
- [ ] **Step 5：自动门全部绿色后停止。** 提交可点击 UI、五视口截图、G1 audit、测试报告和已知限制给 Product Owner / Tech Lead；只有明确验收后记录 G1=`GO`，不得自动进入 Phase 2。

**完成标准：** 1.1–1.10 自动证据齐全；G1 自动检查失败 `0`；P0/P1 缺陷 `0`；Product Owner 单按钮 UI 验收已于 2026-09-09 记录；100 次认证 p95、双真实租户、migration drift 与其他运行门仍须完成。G1 完成前 Phase 1/G1 保持 `IN_REVIEW`，本轮 Phase 2 与真实转换接入次数 `0`。

## 最终验证命令

```bash
node scripts/verify-workspace.mjs
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm db:validate
pnpm db:plan:remote
pnpm test:integration
pnpm test:e2e
pnpm test:visual
pnpm test:cloud:smoke
node .scratch/phase-1-opportunity-discovery/g1-readiness.cjs
git diff --check
```

**预期最终状态：** 所有命令在固定项目 `cqgahycxekkmjgowwldo` 的批准凭据边界内退出 0；任何 reset/Docker 路径均不存在；G1 自动阻塞项为 0。随后停止，等待 Product Owner / Tech Lead 进行阶段验收。
