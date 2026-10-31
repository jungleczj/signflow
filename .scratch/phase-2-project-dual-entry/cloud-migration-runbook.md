# Phase 2 Project Dual Entry — 人工云迁移清单

状态：`CLOUD CATALOG VERIFIED — BASE + WORKFLOW + MAP-ASSET OBJECTS + PRIVATE BUCKET PRESENT; MIGRATION HISTORY ABSENT; REAL BEHAVIOR EVIDENCE PENDING`

固定 Supabase Project Ref：`cqgahycxekkmjgowwldo`
候选 migrations：

- `supabase/migrations/20260918123807_project_dual_entry.sql`：2026-09-20 只读 catalog 已证明全部 Project 表、RPC、forced RLS 与授权合同实际存在。
- `supabase/migrations/20260919111000_project_workflow_actions.sql`：同次只读 catalog 已证明 `advance_project_workflow` 实际存在。
- `supabase/migrations/20260919143000_project_map_assets.sql`：2026-09-20 09:50Z 只读 catalog 已证明内容 hash 约束、两条 Storage policy 与对象存在性守卫实际存在；`project-maps` bucket 同时满足 private、6 MB 和 PNG/JPEG/WebP 精确白名单合同。

注意：远端当前不存在 `supabase_migrations.schema_migrations`，因此对象存在不等于规范 migration history 已对齐。禁止通过伪造或 repair history 制造通过；必须由负责人审查当前实际 schema 后制定 forward-only 对齐方案。

本清单只能由 Product Owner / Tech Lead 在自己的已认证终端执行。研发代理不得运行远端 dry-run、push、DDL、DML、Auth 写入或清理。

## 0. 硬禁止

- 禁止 `db reset`、rollback、drop、truncate、无条件批量 delete/update。
- 禁止编辑 `supabase_migrations.schema_migrations`、伪造或 repair 本 migration 的 history。
- 禁止修改已部署 migration；失败后只允许修正 `supabase/schemas/` 事实源并生成一个时间戳更晚的 forward migration。
- 禁止创建 dev/staging/test tenant，禁止在唯一生产项目中插入虚构联系人或 PII。
- 禁止复制 access token、数据库密码、session、联系人或原始数据到聊天、日志或验收附件。

## 1. 本地审查门

在仓库根目录运行：

```bash
node scripts/db/assert-project-ref.mjs
node --test scripts/db/project-migration-composition.test.mjs scripts/db/project-workflow-migration-composition.test.mjs scripts/db/project-map-assets-migration-composition.test.mjs scripts/db/project-schema-contract.test.mjs scripts/db/project-map-assets-schema-contract.test.mjs
node scripts/db/validate-migrations.mjs
git diff --check -- supabase/schemas supabase/migrations/20260918123807_project_dual_entry.sql supabase/migrations/20260919111000_project_workflow_actions.sql supabase/migrations/20260919143000_project_map_assets.sql
```

运行第一条命令前，仅在当前 shell 临时设置：

```bash
export SUPABASE_PROJECT_REF=cqgahycxekkmjgowwldo
```

检查点：

1. Project migration 与 `31 → 32 → 33 → 99`、workflow migration 与 `34 → 35`、map-asset migration 与 `36` schema composition 分别字节完全一致。
2. migration 中没有 `drop`、`truncate`、`reset`、破坏性 rollback 或网络请求。
3. 所有 Project 聚合表均含 `organization_id`；RLS 为 enable + force；authenticated 只读表并仅执行批准 RPC。
4. `create_project`、link/unlink、workspace/page 与 `advance_project_workflow` RPC 均存在，写命令有 actor、idempotency、trace 与 optimistic version。
5. Opportunity conversion 必须要求 `CONFIRMED`；不同 request key 的并发转换仍只产生一个 active ORIGIN Project link。

## 2. 远端 dry-run（只列计划，不应用）

在当前 shell 临时设置数据库密码；不要把值写入 history、日志或附件。然后使用仓库锁定的命令：

```bash
export SUPABASE_DB_PASSWORD='由负责人在本机安全输入'
pnpm db:plan:remote
```

必须保存去敏后的完整输出。由于 Product Owner 已报告基础 migration 手工执行，正常情况下待执行项应只包含 `20260919111000_project_workflow_actions.sql` 与 `20260919143000_project_map_assets.sql`。如果 dry-run 仍列出基础 migration，则先核对 remote history 和 catalog，不得直接重复执行或 repair history；若包含更早 migration、删除对象、history mismatch 或其他未知 SQL，立即停止，不得 push。

## 2.1 人工创建私有 Storage bucket

不要用 SQL 插入 `storage.buckets`。在 Supabase Dashboard → Storage 中创建或核对：

- bucket id：`project-maps`
- Public bucket：关闭
- File size limit：`6 MB`（`6291456` bytes）
- Allowed MIME types：`image/png`、`image/jpeg`、`image/webp`

如果 bucket 已存在，不要删除、清空或重建。保存不含 token/对象名称的设置截图或去敏结果。RLS policies 由 reviewed migration 管理，不在 Dashboard 临时追加宽松 policy。

## 3. 人工 forward push

只有 dry-run 审查通过后，由同一负责人运行：

```bash
pnpm exec supabase db push --project-ref cqgahycxekkmjgowwldo --password "$SUPABASE_DB_PASSWORD"
unset SUPABASE_DB_PASSWORD
```

保存退出码、开始/结束时间和去敏输出。失败时不得 rollback 或修改该 migration；记录错误，回到 schema 事实源修正，生成新的 forward migration，再重新执行本清单。

## 4. 迁移后只读结构核验

在 Supabase SQL Editor 中运行：

```text
.scratch/phase-2-project-dual-entry/post-migration-verification.sql
```

期望：`missing_tables = {}`、`bad_rls_tables = {}`、`missing_functions = {}`、`bad_grants = {}`、三个 migration 均为 `true`，且 `private_map_bucket_configured`、`map_asset_policies_present`、`map_asset_integrity_present` 均为 `true`。其中 `missing_functions` 必须覆盖 `advance_project_workflow`。该 SQL 只读取 catalog，不输出业务行或 PII。

## 5. 经批准的行为核验

使用现有真实 active member 和 Product Owner 明确指定的已确认 Opportunity；不得自动创建测试租户。所有写入必须记录精确主键，且只允许通过公开 RPC：

1. `MANUAL`、`OPPORTUNITY_CONVERSION`、`CRM_IMPORT` 都通过 `api.create_project(jsonb)`。
2. 对同一 confirmed Opportunity 并发执行 20 个相同转换请求：返回 Project ID 唯一数为 `1`、active ORIGIN link 数为 `1`。
3. 同 idempotency key 改变 command hash：必须冲突，成功数为 `0`。
4. manual Project link → unlink：两次返回的 Project ID 均与原 ID 相同，并含 actor/time/before/after/version 审计结果。
5. 非成员与跨租户 SELECT/INSERT/UPDATE/DELETE/RPC 成功数均为 `0`。
6. 错误响应均带 trace ID；不得打印 session 或联系人字段。
7. 在一个真实 Project 上依次执行 `SAVE_SURVEY → SELECT_CONCEPT → PUBLISH_PROPOSAL`，重新打开 workspace 后三个产物均来自 `project_stage_events`；未形成双方签署的 `agreement_executed` 时，`RELEASE_HANDOFF` 必须失败。
8. 使用一张负责人有权上传的真实 `PNG/JPEG/WebP` floor plan：上传成功数=`1`；创建后重开恢复相同内容 hash 和 map=`1`；另一真实租户读取该 asset 成功数=`0`。不得上传客户 PII 或未经授权的图片。

按 `g2-cloud-evidence-return-template.md` 回传去敏结果。收到结果前，云 schema、真实并发、跨租户和 p95 均保持 `UNVERIFIED / NO_GO`。

## 6. 可重复 G2-CLOUD harness

`tests/e2e/g2-project-workflows.spec.ts` 中的 `G2-CLOUD-01/02/03/04` 已覆盖上述真实行为。所有测试都要求显式设置 `RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER`，缺少该值会在任何请求前失败。不要把 cookie、payload、联系人、图片内容或数据库密码提交到文件或复制到聊天。

负责人在本机安全设置以下临时环境变量：

- `G2_ALPHA_SESSION_COOKIE`、`G2_BETA_SESSION_COOKIE`：两个不同真实组织的 active-member session。
- `G2_CONFIRMED_CONVERSION_PAYLOAD`、`G2_CONVERSION_IDEMPOTENCY_KEY`：负责人选定的真实 confirmed Opportunity 转换命令与稳定 key。
- `G2_RELATED_OPPORTUNITY_ID`、`G2_PROJECT_VERSION`：用于 link/unlink 的真实 related Opportunity 与当前 Project version。
- `G2_MANUAL_CREATE_PAYLOAD`、`G2_MANUAL_IDEMPOTENCY_KEY`：负责人确认的真实手工 Project 命令与稳定 key。性能门用同一个 key 进行 5 次 warmup + 100 次 replay，只允许产生 `1` 个 Project，禁止生成 100 条记录。
- `G2_WORKFLOW_PROJECT_ID`、`G2_WORKFLOW_PROJECT_VERSION`、`G2_WORKFLOW_IDEMPOTENCY_PREFIX`：负责人指定、允许写入 G2 阶段事件且当前处于 `details_complete` 的真实 Project。
- `G2_SURVEY_MEASUREMENT_REFERENCE`、`G2_SURVEY_CONDITIONS`、`G2_CONCEPT_NAME`、`G2_PROPOSAL_PRICE_CENTS`：该真实 Project 的真实业务输入；不得使用示例名称、虚构价格或占位测量。
- `G2_MAP_ASSET_FILE`、`G2_MAP_ASSET_MIME`：负责人本机的一张已授权真实 floor plan 路径和对应 MIME（仅允许 `image/png|image/jpeg|image/webp`，不超过 6 MB）。
- `G2_MAP_ASSET_CREATE_PAYLOAD`、`G2_MAP_ASSET_IDEMPOTENCY_KEY`：真实手工 Project 命令，必须包含至少一张 `FLOOR_PLAN` 或 `INTERIOR` map；harness 会把真实上传返回的 hash 写入该 map 后再创建。

推荐直接在仓库根目录运行安全交互启动器：

```bash
./scripts/g2/run-real-gate.sh
```

启动器仅在当前子进程内保存输入，所有提示均隐藏回显，不写 `.env`、shell history 或其他文件；它先验证确认语、JSON、正整数、图片存在性、6 MB 上限和 MIME，再调用下方同一个 Playwright 门，退出时清除进程内变量。已有安全环境变量时会直接复用，但同样不会打印其值。不要通过聊天、提交文件或命令行参数传递 cookie、payload 或联系人资料。

等价的手工运行命令：

```bash
RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER \
E2E_BASE_URL=http://127.0.0.1:3018 \
PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
pnpm exec playwright test tests/e2e/g2-project-workflows.spec.ts --grep G2-CLOUD --workers=1
```

`G2-CLOUD-02` 将生成 `g2-create-performance.json`，`G2-CLOUD-03` 将生成 `g2-workflow-persistence.json`，`G2-CLOUD-04` 将生成 `g2-map-asset-persistence.json`。附件只含聚合计数，不含 Project ID、session、payload、联系人、对象路径或签名 URL。测试不会清理或回滚业务对象：同 key 重跑必须走幂等 replay，失败后按 forward-only 原则处理。

## 7. 2026-10-01 Sign placement 持久化前滚

本节只处理 Project 地图上 Sign pin 刷新丢失的问题，不替代上述 G2 云端门。负责人必须人工审查并执行：

```text
supabase/migrations/20261001101500_project_sign_placement_persistence.sql
```

审查用 SHA-256：

```text
0c0c2d7ce9b2077cf03cbdcde62b855729d5bd8f740d9c060b1a2d15b1c5e0b3
```

该 migration 仅增加原子创建 Sign + placement 以及 placement upsert RPC，不删除、不批量改写既有 Sign，也不为历史缺失 placement 的 Sign 编造坐标。历史 Sign 会先显示在地图的 `Unplaced` 列表中；用户显式放置后才保存位置。

人工执行前，在仓库根目录运行：

```bash
node --test scripts/db/project-sign-placement-schema-contract.test.mjs scripts/db/project-sign-placement-migration-composition.test.mjs
node scripts/db/validate-migrations.mjs
shasum -a 256 supabase/migrations/20261001101500_project_sign_placement_persistence.sql
```

由 Product Owner / Tech Lead 使用既有、已认证的安全流程 forward-apply migration；禁止 reset、rollback、history repair 或修改已部署 migration。随后在 SQL Editor 执行：

```text
supabase/tests/project_sign_placement.contract.sql
```

该 pgTAP 合同位于 transaction 内并在结尾 rollback，验证权限、原子创建、幂等 replay、移动不产生重复 pin、第二个 Sign 不被覆盖、workspace 重读和审计事件。不要把 session、token、Project/组织标识或业务行复制到聊天。

回传去敏的 migration 退出状态与 pgTAP 结果后，再由负责人明确指定一个可写的真实 Project 进行浏览器验收：新增两个 Sign、刷新、移动其中一个、再次刷新，确认两个 Sign 均存在且位置正确。代理在收到这一步的明确授权前不执行真实云端写入。

## 8. 2026-10-02 Placement 503 前滚修复（已收到人工执行与功能确认）

最新 `OBSERVED`：负责人执行 `APPLY-AND-VERIFY-sign-placement-repair.sql` 后回传 `SIGN_PLACEMENT_REPAIR_APPLIED`、`legacy_ambiguous_conflict_present=false`、`placement_runtime_fix_present=true`，随后确认功能正常。代理后续只读目录复核亦一致。以下保留历史修复步骤，不要求重复执行；本次已关闭旧 runtime 引发的 503 故障。整体 G2 的 migration-history、pin-ID 不变及跨登录量化验收仍按原门独立核对，不因单项确认自动通过。证据汇总见 [sign-appearance-sync.md](./sign-appearance-sync.md)。

`OBSERVED（Product Owner 回传只读目录）`：线上 RPC 和 `sign_map_pins_sign_map_unique` 均存在且授权有效，但运行函数仍含旧版 `ON CONFLICT (organization_id, sign_id, map_id)`；`legacy_ambiguous_conflict_present=true`、`placement_runtime_fix_present=false`。这证明线上修复定义未生效，不证明远端 migration history 中哪一项被记录。

已生成新的、只替换该 private 函数并重申原授权的前滚文件：

```text
supabase/migrations/20261002161321_project_sign_placement_runtime_reapply.sql
```

它由 `supabase/schemas/50_project_sign_placement_runtime_fix.sql` 的既有修正定义机械生成，不修改此前的 migration，也不移动或删除任何 Sign/pin 行。负责人须先审查新 SQL、只读核对远端 history 与目录，并做 remote dry-run；若 CLI 计划重放已存在对象的旧 migration 或出现 history mismatch，立即停下制定 forward-only 对齐方案，不得 reset、repair 或伪造 history。通过阶段门后才由负责人手工执行，代理不得运行云端 DDL/DML。

执行后重跑 [`sign-placement-readonly-check.sql`](./sign-placement-readonly-check.sql)：`legacy_ambiguous_conflict_present=false`、`placement_runtime_fix_present=true`，其他存在性/授权布尔值均为 `true`。再由负责人在已有授权的真实 Project 上移动同一 Sign，等待保存成功，刷新并重新登录核对最新坐标及同一 pin ID；只回传去敏布尔结果、HTTP 状态/错误码与测试结论，不回传地址或业务行。未拿到该真实行为证据前保持 `IN_REVIEW / NO_GO`。
