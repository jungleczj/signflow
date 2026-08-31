# 第一阶段：机会发现 Alpha 版详细实施计划

> **面向自动化研发代理：** 必须使用子技能 `superpowers:executing-plans`，逐项执行本计划。步骤采用复选框（`- [ ]`）语法跟踪。在 G0 变为 `GO` 前不得开始实施；G1 测试通过后必须停止，并请求产品负责人验收。

**目标：** 交付 SignFlow 首个用户可见的功能切片：将已批准的公开信号转化为可追溯、可解释的机会（Opportunity）。在租户隔离的环境中，审核人员可通过与 Vuely 视觉一致的地图/列表/详情界面查看机会，并手工执行确认、拒绝、合并、分配、安排后续行动或禁止处理。

**架构：** Next.js Web 应用调用 `packages/opportunity-core` 中公开的应用服务；确定性数据源适配器位于 `packages/source-connectors`；招牌行业专用映射保留在 `packages/vertical-signage`。Supabase Auth/PostgreSQL 17/PostGIS 是租户数据的事实源，声明式 SQL 位于 `supabase/schemas/`。第一阶段采用人工实体审核和确定性评分；自动合并、Places、Paddle、付费模型路由、图像 Worker、现场勘测（Survey）、效果图（Mockup）和方案书（Proposal）均不属于本阶段范围。

**技术栈：** Node.js 24 LTS、pnpm/Turborepo、Next.js App Router、TypeScript 严格模式、React、Tailwind、Supabase Auth/PostgreSQL 17/PostGIS、Vitest、pgTAP、Playwright、OpenTelemetry。

**相关规范：** `docs/project-management/change-requests/CR-003-opportunity-first-delivery-sequence.md`；`docs/superpowers/specs/2026-08-29-product-and-lead-intelligence-design.md`；`docs/ui-evidence/phase-1-opportunity-discovery.md`；`docs/technical/complete-technical-specification.md`。

## 全局约束

- 第一个实施复选框被勾选前，G0 必须已经是 `GO`。
- 所有依赖必须锁定版本并提交锁文件；Node.js 版本必须为 `>=24`。
- `supabase/schemas/` 是数据库事实源；使用当前确认有效的 Supabase CLI 命令生成并审查 migration，禁止手工修改生产环境。
- 每张对外暴露的租户表都必须配置显式授权和 RLS。策略使用 `TO authenticated`，并校验有效成员身份和 `organization_id`；UPDATE 必须同时具备 SELECT、`USING` 和 `WITH CHECK`。
- 授权逻辑不得读取用户可编辑的 `user_metadata`；service/secret key 绝不能进入浏览器代码或 `NEXT_PUBLIC_*`。
- 所有写操作必须携带 organization、actor 和 idempotency key。原始来源事实不可变，并保留 source key、record ID、URL、observed time、hash 和 license 信息。
- 评分、阈值、权限及状态转换必须由确定性代码完成，禁止使用 LLM 调用。
- 第一阶段禁用自动实体合并。公开信号绝不能自动创建招牌项目或发起外联。
- 每项 UI 变更均须对照 `docs/ui-evidence/phase-1-opportunity-discovery.md` 检查；如存在不确定性，实施前必须复查 Vuely 视频和关键帧。

## 文件结构

```text
apps/web/                         Next.js UI、路由处理器及 Supabase SSR 边界
apps/ingest-worker/               有界数据源摄取执行器；队列消息仅传递 ID
packages/opportunity-core/        领域类型、评分、审核命令及应用端口
packages/source-connectors/       Socrata/Texas 适配器及数据源注册表
packages/vertical-signage/        仅包含数据源到招牌信号的映射
packages/test-fixtures/           冻结的公共领域测试夹具及跨租户执行者
supabase/schemas/                 声明式 schema、授权、RLS、索引及私有函数
supabase/tests/                   pgTAP 租户/安全/不变量测试
tests/e2e/                        Playwright 机会用户路径及无障碍测试
docs/ui-evidence/                 Vuely 证据映射及 G1 截图
```

---

### Task 1 / 任务 1：可复现的工作区与 CI

**文件：**
- 新建：`package.json`、`pnpm-workspace.yaml`、`turbo.json`、`.node-version`、`.npmrc`
- 新建：`apps/web/package.json`、`apps/ingest-worker/package.json`
- 新建：`packages/opportunity-core/package.json`、`packages/source-connectors/package.json`、`packages/vertical-signage/package.json`、`packages/test-fixtures/package.json`
- 新建：`supabase/config.toml`、`README.md`、`.github/workflows/ci.yml`
- 测试：`scripts/verify-workspace.mjs`

**接口/产物：** 提供供后续所有任务使用的工作区命令：`lint`、`format:check`、`typecheck`、`test`、`build`、`db:reset`、`test:e2e`。

- [ ] 编写 `scripts/verify-workspace.mjs`，断言 Node 主版本 `>=24`、package manager 声明精确、所有工作区 package 均为 private、锁文件存在，且所需脚本全部齐备。
- [ ] 运行 `node scripts/verify-workspace.mjs`；由于工作区清单尚不存在，预期测试失败。
- [ ] 创建工作区清单及最小化 Next.js App Router 页面；锁定已安装版本并生成 `pnpm-lock.yaml`。
- [ ] 运行 `pnpm install --frozen-lockfile`、`pnpm lint`、`pnpm format:check`、`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm db:reset`；每条命令都必须以状态码 `0` 退出。
- [ ] 将准确的 CLI 版本和输出记录到 `.scratch/phase-1-opportunity-discovery/1.1-workspace.md`；证据审核完成前，将 WBS 1.1 设为 `IN_REVIEW`，不得设为 `DONE`。

### Task 2 / 任务 2：租户身份、授权与 RLS

**文件：**
- 新建：`supabase/schemas/01_extensions.sql`、`02_identity.sql`、`03_authorization.sql`、`90_grants.sql`
- 新建：`supabase/tests/identity_rls.test.sql`、`supabase/tests/cross_tenant_matrix.test.sql`
- 新建：`apps/web/src/lib/supabase/server.ts`、`apps/web/src/lib/supabase/browser.ts`、`apps/web/src/middleware.ts`
- 测试：`apps/web/src/lib/auth/require-membership.test.ts`

**接口/产物：** 提供 `organizations`、`memberships`、`organization_settings`；`requireActiveMembership({ userId, organizationId })`；`TenantContext { organizationId, actorUserId }`。

- [ ] 编写预期失败的 pgTAP 测试，覆盖有效成员访问及跨租户 SELECT/INSERT/UPDATE/DELETE 拒绝，包括成员资格被禁用和试图重新赋值 `organization_id` 的场景。
- [ ] 运行 `pnpm db:reset`；预期租户表/策略测试失败。
- [ ] 增加声明式 schema、显式授权、使用 `TO authenticated` 的 RLS 策略、成员资格校验、SELECT/USING/WITH CHECK，并为每个策略谓词建立索引。
- [ ] 增加仅暴露获批准 publishable key 的 SSR/浏览器客户端；测试仅服务端可用的 secret 无法从客户端模块导入。
- [ ] 运行数据库测试和 secret 扫描；要求跨租户成功次数为 `0`、已禁用成员成功次数为 `0`、缺少授权的 RLS 表为 `0`、未启用 RLS 的暴露表为 `0`。

### Task 3 / 任务 3：机会领域契约

**文件：**
- 新建：`packages/opportunity-core/src/types.ts`、`signal.ts`、`opportunity.ts`、`review-command.ts`、`ports.ts`、`index.ts`
- 新建：`packages/opportunity-core/src/*.test.ts`
- 新建：`supabase/schemas/10_source_registry.sql`、`11_signal_evidence.sql`、`12_opportunity.sql`、`13_review.sql`
- 新建：`supabase/tests/opportunity_invariants.test.sql`

**接口/产物：**
- 提供 `SourceFact`、`Signal`、`Opportunity`、`OpportunityScore`、`ReviewCommand`。
- 提供 `reviewOpportunity(command: ReviewCommand, ports: OpportunityPorts): Promise<ReviewResult>`。
- 强制执行阶段 `NEW | REVIEW | CONFIRMED | REJECTED | MERGED | SUPPRESSED`；第一阶段不存在 Project 实体。

- [ ] 编写领域测试，覆盖来源事实不可变、UTC 时间戳、来源记录版本唯一性、组织归属、允许的审核状态转换、禁止处理硬拦截及幂等命令重放。
- [ ] 运行 package 和 pgTAP 测试；预期因契约/表缺失而失败。
- [ ] 实现最小化不可变类型、确定性状态转换表及声明式数据表/约束；原始 JSON 保存在私有 schema 中，仅暴露最小化证据投影。
- [ ] 运行单元/数据库测试；要求被接受的非法状态转换为 `0`、重复逻辑事实为 `0`、缺少 actor/idempotency 的写入被接受次数为 `0`。

### Task 4 / 任务 4：获批准的数据源注册表与连接器

**文件：**
- 新建：`packages/source-connectors/src/contract.ts`、`registry.ts`、`socrata.ts`、`cursor.ts`
- 新建：`packages/source-connectors/src/austin-sign-permits.ts`、`austin-construction-permits.ts`、`austin-certificates-of-occupancy.ts`、`texas-sales-tax-austin.ts`
- 新建：`packages/source-connectors/src/*.contract.test.ts`
- 复用：`.scratch/phase-0-validation/evidence/source-health-manifest.json` 和四组冻结样例夹具

**接口/产物：** 提供 `SourceConnector.fetchPage(cursor, limit): Promise<SourcePage>`；每条记录都必须包含 `sourceKey`、`sourceRecordId`、`sourceUrl`、`observedAt`、`rawHash`、`licenseDecision`。

- [ ] 基于冻结的 20 条记录夹具编写契约测试，覆盖 schema 映射、稳定游标、分页无重叠、有界重试、429 处理、PII 最小化及 license 被禁用时的行为。
- [ ] 运行测试；预期因连接器缺失而失败。
- [ ] 实现通用 Socrata 客户端及四个数据源定义，并使用 field mask/select list；TABC 和 Places 保持已注册但禁用，网络调用次数必须为 `0`。
- [ ] 离线运行契约测试；随后在获得明确授权后运行在线健康检查，对比 schema hash，但不得覆盖冻结证据。
- [ ] 要求每个获批准的连接器返回 `>=20` 条记录、provenance 完整率 `100%`、页面重叠数 `0`、未批准数据源请求数 `0`。

### Task 5 / 任务 5：不可变摄取与标准化

**文件：**
- 新建：`apps/ingest-worker/src/run-source.ts`、`ingest-page.ts`、`normalize.ts`、`main.ts`
- 新建：`packages/opportunity-core/src/ingest-service.ts`、`normalization.ts`、`hash.ts`
- 新建：`packages/vertical-signage/src/signal-mapping.ts`
- 测试：`apps/ingest-worker/src/*.test.ts`、`packages/opportunity-core/src/normalization.test.ts`、`supabase/tests/ingestion_idempotency.test.sql`

**接口/产物：** 提供 `ingestSourcePage({ tenant, sourceKey, cursor, idempotencyKey })`；发送仅包含 organization/signal/trace ID 的 `SignalObserved` outbox 事件。

- [ ] 编写预期失败的测试，覆盖原始 hash 稳定性、仅追加的原始版本、标准化不覆盖原始数据、重复拉取、仅在事务完成后提交游标、outbox 前后崩溃，以及地址/地理坐标校验。
- [ ] 实现最小摄取事务和招牌信号映射；绝不将原始 payload、PII、secret 或模型 prompt 放入队列。
- [ ] 运行 100 次崩溃/重放测试；要求每个来源版本仅产生一个逻辑信号和一个 outbox 结果，原始数据覆盖次数为 `0`，provenance 完整率为 `100%`。

### Task 6 / 任务 6：人工实体审核与确定性评分

**文件：**
- 新建：`packages/opportunity-core/src/entity-candidate.ts`、`score-policy.ts`、`score-breakdown.ts`
- 新建：`packages/opportunity-core/src/entity-candidate.test.ts`、`score-policy.test.ts`、`score-properties.test.ts`
- 种子数据：`supabase/seed/phase1_score_policy.sql`
- 复用：`.scratch/phase-0-validation/evidence/entity-review-candidates.json`

**接口/产物：** 提供 `buildEntityCandidates(signals)`、`calculateOpportunityScore(input, policyVersion)`、`ScoreBreakdown`；自动合并函数必须不存在或处于禁用状态。

- [ ] 编写测试，覆盖评分分项上限、惩罚项、阈值边界、排列不变性、确定性重放及整数求和；断言导出的自动合并函数数量为 `0`。
- [ ] 针对 300 对审核候选编写测试，不得将建议标签视为真实标签。
- [ ] 实现确定性候选特征和版本化评分策略；所有不确定的候选对都进入人工审核。
- [ ] 运行单元/属性测试；要求评分重放一致率 `100%`、LLM 调用数 `0`、自动合并数 `0`、候选数据被声明为人工标签的次数 `0`。

### Task 7 / 任务 7：审核应用服务与合规门禁

**文件：**
- 新建：`packages/opportunity-core/src/review-service.ts`、`assignment-service.ts`、`suppression-service.ts`、`queries.ts`
- 新建：`apps/web/src/app/api/opportunities/[id]/review/route.ts`、`assign/route.ts`、`suppress/route.ts`
- 测试：对应的 `*.test.ts` 和 `supabase/tests/review_audit.test.sql`

**接口/产物：** 提供命令 `confirmOpportunity`、`rejectOpportunity`、`mergeOpportunity`、`assignOpportunity`、`setNextAction`、`suppressEntity`；每条命令都返回 `traceId`、结果版本及重放状态。

- [ ] 编写预期失败的测试，覆盖权限、必填原因、过期版本、重复 idempotency key、循环合并、禁止处理优先级，以及尝试对未确认 Opportunity 执行创建项目/导出/联系操作的场景。
- [ ] 实现事务型服务和路由处理器；不得存在自主外联或创建 Project 的端点。
- [ ] 运行并发/重放测试；要求重复副作用数 `0`、审计完整率 `100%`、未确认机会的自动操作成功数 `0`、绕过禁止处理的成功数 `0`。

### Task 8 / 任务 8：与 Vuely 对齐的地图/列表/详情 UI

**文件：**
- 新建：`apps/web/src/app/(app)/opportunities/page.tsx`、`[opportunityId]/page.tsx`、`loading.tsx`、`error.tsx`
- 新建：`apps/web/src/features/opportunities/{opportunity-map,opportunity-list,opportunity-detail,evidence-drawer,score-breakdown,review-actions}.tsx`
- 新建：`apps/web/src/features/opportunities/*.test.tsx`
- 修改：`docs/ui-evidence/phase-1-opportunity-discovery.md`
- 测试：`tests/e2e/opportunity-discovery.spec.ts`、`tests/e2e/opportunity-accessibility.spec.ts`、`tests/e2e/opportunity-visual.spec.ts`

**接口/产物：** 使用任务 6–7 提供的读取模型和审核命令；由 URL 持有 `view`、筛选条件、排序规则及选中的机会。UI 不直接写入数据库。

- [ ] 开始样式开发前，重新查看视频 #1/#2/#3/#4 的证据；将测得的界面框架密度、转场和状态记录到 UI Evidence Map。不得将 Opportunity 行为标记为 `OBSERVED`。
- [ ] 编写预期失败的组件/E2E 测试，覆盖地图/列表 URL 同步、证据抽屉焦点恢复、评分计算展示、审核操作、空/加载/错误/权限/数据源禁用状态及移动端导航。
- [ ] 使用 SignFlow 设计令牌实现语义化 UI；保持 Vuely 的布局层级、密度和动效，仅用机会专属橙色强调信号。
- [ ] 增加 Reduced Motion 行为和符合 WCAG 2.2 AA 的键盘/焦点标签；地图始终必须提供等价的键盘可操作列表。
- [ ] 在五种视口下运行视觉测试；要求溢出数 `0`、控制台错误数 `0`、关键键盘路径通过率 `100%`、12 条工作流 E2E 通过率 `100%`。用户审核截图/运行效果前，产品验收保持 `PENDING`。

### Task 9 / 任务 9：幂等性、Outbox、健康状态与可观测性

**文件：**
- 新建：`supabase/schemas/20_idempotency_outbox.sql`、`21_source_health.sql`
- 新建：`packages/opportunity-core/src/idempotency.ts`、`outbox.ts`、`telemetry.ts`
- 新建：`apps/web/src/app/api/health/route.ts`、`apps/ingest-worker/src/telemetry.ts`
- 测试：`supabase/tests/idempotency_outbox.test.sql`、`apps/ingest-worker/src/recovery.test.ts`

**接口/产物：** 提供可由 trace 串联的 `requestId/sourceRunId/signalId/opportunityId`、有界重试策略及数据源健康状态读取模型。

- [ ] 编写故障注入测试，覆盖请求重放、事务回滚、Worker 终止、毒性记录、重试耗尽及 schema 漂移。
- [ ] 实现事务型幂等/outbox 和有界队列处理；瞬时故障最多重试三次，随后进入 dead letter/告警流程。
- [ ] 运行 100 轮重放/崩溃序列；要求业务结果数为 `1`、outbox 结果数为 `1`、无界重试数为 `0`、不含 trace ID 的错误数为 `0`。

### Task 10 / 任务 10：G1 量化阶段门与验收包

**文件：**
- 新建：`.scratch/phase-1-opportunity-discovery/g1-evidence.json`、`g1-readiness.cjs`、`g1-readiness.test.cjs`、`g1-gate-audit.md`
- 新建：`.scratch/phase-1-opportunity-discovery/wbs-1.1.md` 至 `wbs-1.10.md`
- 修改：`docs/project-management/product-delivery-master-plan.md`

**接口/产物：** `assessG1(evidence)` 返回 `GO | NO_GO`、失败的 P0 检查项及分子/分母；不得通过平均值掩盖任何 P0 失败。

- [ ] 先根据主计划中的全部 G1 阈值编写就绪度测试：可复现构建、租户隔离、4×20 条数据源记录、provenance `100%`、自动合并 `0`、自动操作 `0`、确定性评分一致率 `100%`、E2E `12/12`、五种视口、控制台错误 `0`、API p95 `<800ms`、LCP p75 `<2.5s`、P0/P1 缺陷 `0` 及产品验收。
- [ ] 在证据缺失的情况下运行就绪度测试；预期返回 `NO_GO` 和准确的阻塞项。
- [ ] 在最终变更上运行全部单元、数据库、连接器、集成、E2E、安全、性能、视觉及无障碍测试命令；保存命令、时间戳、版本、分母和输出链接。
- [ ] 更新 WBS 实际开始/完成时间、成本和证据，并计算第一阶段加权进度；不得将没有充分证据支持的任务设为 100%。
- [ ] 只有在全部自动检查通过后，才停止实施并向产品负责人提交 UI/运行环境/证据验收包。仅在获得明确验收后记录 `GO`；同一轮不得开始第二阶段。

## 最终验证命令

```bash
node scripts/verify-workspace.mjs
pnpm install --frozen-lockfile
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm db:reset
pnpm test:integration
pnpm test:e2e
pnpm test:visual
pnpm build
node .scratch/phase-1-opportunity-discovery/g1-readiness.cjs
git diff --check
```

**预期最终状态：** 每条命令均以状态码 `0` 退出；`g1-readiness` 不存在自动化阻塞项；在 G1 变为 `GO` 前，必须明确停止并等待产品负责人审核验收。
