# SignFlow Supabase 项目脚手架规范

**状态：** Approved documentation baseline  
**实现状态：** 尚未创建代码；本文定义 Phase 1 要创建的结构

## 1. 技术栈

- Node.js 24 LTS、pnpm、Turborepo、TypeScript 5.9+
- Next.js App Router、React、Tailwind、shadcn/ui
- Supabase Auth、PostgreSQL 17/PostGIS、Storage、Realtime、Queues/pgmq、Cron
- 独立 Python 3.13 worker：FastAPI 管理接口、OpenCV、NumPy、Pillow/libvips
- Vitest、pgTAP/SQL tenant tests、Playwright、pytest、visual golden tests
- Paddle 负责订阅/交易/退款/税务商业边界；AI provider 通过服务端 adapter 和 Model Registry 路由

## 2. 仓库结构

```text
apps/
  web/                         Next.js Web/PWA、Route Handlers、Paddle webhook
  image-worker/                队列消费者、OpenCV/libvips/PDF/AI 图像适配器
packages/
  contracts/                   command/event/JSON Schema；无框架依赖
  domain/                      纯领域规则、金额/状态/幂等合同
  workflow-core/               场景无关项目/证据/版本/报价/提案/双签/交付契约
  vertical-signage/            招牌字段/测量/场景/渲染/计价/文档 adapter
  vertical-pickleball-fixture/ 仅测试的可移植性 adapter，不入生产 bundle
  database/                    生成的 Supabase TS types 与查询适配器
  ai-platform/                 task policy、provider adapters、cost/quality ledger
  ui/                          无业务权限逻辑的共享组件
  observability/               trace、structured log、error taxonomy
supabase/
  config.toml                  本地栈；secret 仅使用 env()
  schemas/                     声明式 schema 事实源，按数字前缀排序
    00_extensions.sql
    01_schemas_roles.sql
    10_identity.sql
    20_billing.sql
    30_lead_intelligence.sql
    40_projects.sql
    50_survey_artwork.sql
    55_vertical_signage.sql
    60_mockup.sql
    70_pricing_proposal.sql
    80_ai_audit_outbox.sql
    90_rls_grants.sql
  migrations/                  db diff 生成、人工审查、只向前部署
  seed.sql                     合成开发数据，不含真实 PII
  tests/                       pgTAP + 跨租户拒绝 + migration smoke
tests/
  contract/                    官方来源/API 固定样本
  architecture/                依赖方向、vertical registry 和双 fixture 工作流契约
  e2e/                         manual project、conversion、survey、proposal、billing
  visual/                      mockup/PDF golden
docs/                          PRD、ADR、技术规范、台账
infra/
  image-worker/Dockerfile      固定 digest 的非 root 镜像
  environments/               dev/staging/prod 非 secret 配置说明
scripts/
  verify-generated-types.mjs
  verify-model-registry.mjs
  calculate-unit-economics.mjs
```

## 3. 模块边界

`identity`、`lead-intel`、`crm`、`projects`、`survey`、`artwork`、`mockup`、`pricing`、`proposal`、`handoff`、`billing`、`ai-platform` 各自拥有表和公开 application service。跨模块只能调用公开 service 或消费 outbox event，禁止直接写别的模块表。

`workflow-core` 只依赖 `contracts/domain`；`vertical-*` 可依赖 Core 并注册 adapter，Core 不得 import 任何 vertical。生产应用只注册 `vertical-signage`；其专用数据在 `signage` schema，仍必须含 `organization_id`/RLS/grant。匹克球场 fixture 只在 architecture tests 构建，不产生生产 migration。

统一写操作上下文：

```ts
type WriteContext = {
  organizationId: string;
  actorId: string;
  idempotencyKey: string;
  traceId: string;
};
```

## 4. Supabase 使用方式

- Browser 使用 publishable key + RLS；敏感命令走 Server Action/Route Handler。
- SSR session 使用当前 Supabase 官方 Next.js cookie 方案，依赖版本锁定并提交 lockfile。
- Server/worker 使用最小权限角色或 service key；service key 不能作为绕开 organization 校验的通行证。
- Web serverless 连接优先 Data API/官方 client；worker 的长连接使用 Supavisor/direct 连接池配置，禁止每个 job 新建无界连接。
- Realtime 只广播 job/proposal 状态，不传大图片、不修改 `realtime` schema。
- Edge Functions/Route Handler 只承担 Paddle 原始 body 验签 webhook、短时回调校验和轻 I/O；重型图片/PDF 不进入 Edge。

## 5. 数据库工作流

1. 修改 `supabase/schemas/*.sql`。
2. 运行 `supabase db diff -f <name>` 生成 migration。
3. 审查锁、索引、约束、RLS、grants 和破坏性 DDL。
4. `supabase db reset` 从零重建，运行 SQL/tenant tests。
5. 重新生成 TypeScript types，并验证没有未提交 drift。
6. PR 分支数据库验证后，只向 staging/prod 执行受控 `db push`；不得 reset remote。

已部署变更采用 roll-forward 修复。大表约束先 `NOT VALID`、回填、验证，再收紧；外部 API 调用不能放在数据库事务中。

## 6. 环境

| 环境 | 数据 | Supabase | 外部 API | 目的 |
|---|---|---|---|---|
| local | synthetic | CLI local stack | fake/recorded | 开发、RLS、migration |
| preview | synthetic | branch/isolated | sandbox | PR E2E |
| staging | approved non-production | 独立 paid project | sandbox/low budget | 发布候选 |
| production | customer data | 独立 paid project | production | 真实业务 |

禁止用 production 数据刷新 preview/local。staging 和 production 必须分离 Auth、Storage buckets、Paddle vendor/account/API key/webhook secret 与 AI keys。

## 7. CI 门

- format/lint/typecheck/build
- unit + database + contract + E2E smoke
- `supabase db reset`、migration list、generated types drift
- RLS matrix：anon、非成员、同组织不同角色、跨组织、service worker
- dependency/secret/license scan
- architecture graph：Core→vertical edge 为 0；Signage/Pickleball fixture 共用契约 100% 通过
- AI registry schema、费率生效期与 eval gate
- visual golden/PDF diff（相关文件变更时）

## 8. 脚手架完成标准

- 新开发者按 README 在干净环境一次启动成功。
- local database 从空库重建，所有 RLS 跨租户拒绝测试通过。
- 一个手工 Project 写入、一个 Opportunity 幂等转换、一个私有文件上传和一个 durable job 的 vertical slice 通过。
- worker 强制终止后恢复消息，不重复扣额度或创建业务对象。
- Paddle 非法签名不产生写入，event 重放/乱序后本地 entitlement 与 provider 一致。
- 工程完成率在上述证据出现前保持 0%；本文落盘不等于代码脚手架已实现。
