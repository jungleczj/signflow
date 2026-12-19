# SignFlow Architecture Map

本文件是架构导航，不重复完整技术规范。稳定领域语言见 [`CONTEXT.md`](./CONTEXT.md)，产品边界见 [`docs/PRODUCT_SENSE.md`](./docs/PRODUCT_SENSE.md)，安全与运行边界见 [`docs/SECURITY.md`](./docs/SECURITY.md)。难以逆转的决定以 [`docs/adr/`](./docs/adr/README.md) 为事实源。

## 系统边界

- `apps/web`：Next.js 产品界面和服务端应用入口。
- `apps/ingest-worker`：来源同步和持久任务执行。
- `packages/contracts`、`packages/domain`、`packages/workflow-core`：场景无关契约与工作流内核。
- `packages/opportunity-core`：Opportunity 应用能力；只能通过公开服务/事件跨模块协作。
- `packages/source-connectors`：外部来源 adapter，不承载招牌领域决策。
- `packages/vertical-signage`：招牌类型、信号映射、测量、场景、渲染、计价和 Proposal 片段。
- `packages/vertical-pickleball-fixture`、`packages/test-fixtures`：仅用于可移植性验收，不扩大客户产品范围。
- `supabase/schemas`：目标数据库事实源；`supabase/migrations`：只追加部署历史。

完整目录、依赖与 CI 基线见 [`docs/technical/supabase-repository-scaffold-spec.md`](./docs/technical/supabase-repository-scaffold-spec.md)，完整模块/API/队列规范见 [`docs/technical/complete-technical-specification.md`](./docs/technical/complete-technical-specification.md)。

## 不可违反的依赖方向

```text
contracts/domain → workflow-core → application adapters/UI
                         ↑
                  vertical packs register
```

- Workflow Core 不得 import 任何 vertical pack；vertical pack 只能依赖 Core 的公开契约。
- 通用代码不得通过 `if vertical === SIGNAGE` 固化招牌语义。
- 跨模块写操作只能调用公开应用服务或事件，不直接修改其他模块的表。
- 新工作流能力必须同时通过 `SIGNAGE` 与匹克球场 fixture 的同一契约套件。
- 所有持久化写操作携带 organization、actor 和 idempotency key。

正式决定与验收门见 [`ADR-0004`](./docs/adr/0004-portable-workflow-core-and-vertical-packs.md)。

## 平台决策

- Supabase Auth、PostgreSQL 17/PostGIS、private Storage、Realtime、Cron 和 Queues/`pgmq` 是后台基线；CPU/内存密集图像与 PDF 工作在独立 worker。见 [`ADR-0001`](./docs/adr/0001-adopt-supabase-backend.md)。
- SaaS 商业交易事实源是数据库开关选中的 Merchant of Record（Paddle 或 CREEM）；Supabase 只保留验证事件及派生投影。见 [`ADR-0003`](./docs/adr/0003-adopt-paddle-billing.md) 与 [`ADR-0016`](./docs/adr/0016-creem-payment-provider-switch.md)。
- 模型由服务端 registry 路由，金额、尺寸、几何、评分、权限和状态机使用确定性代码。见 [`ADR-0002`](./docs/adr/0002-server-managed-ai-routing-and-credits.md)。
- 只有一个普通生产 Supabase 项目；不建设 dev/staging、Branching、系统测试租户或 reset 路径。见 [`ADR-0005`](./docs/adr/0005-single-project-cloud-supabase.md)。

任何架构、供应商、不可逆 schema 或外部协议变化，先更新/新增 ADR 和对应 Change Request，再实施。

## 验证入口

- 工作区结构：`pnpm verify:workspace`
- 依赖与类型：`pnpm lint && pnpm typecheck`
- 单元/合同：`pnpm test`
- 构建：`pnpm build`
- migration 静态门：`pnpm db:validate`

运行要求、失败证据和风险匹配矩阵见 [`docs/agents/harness-engineering.md`](./docs/agents/harness-engineering.md) 与 [`docs/QUALITY_SCORE.md`](./docs/QUALITY_SCORE.md)。
