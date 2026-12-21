# 当前执行步骤（2026-10-25）

本节优先于下方保留的历史评测步骤。Cleanup 不再要求模型预先评测或累计预算资格；页面只在用户点击后调用 Gemini。正常链路接受配置完整的 `APPROVED` 或 `PENDING_EVALUATION` 路由，禁用路由仍拒绝。

1. 负责人报告正常模型执行 SQL 已手动执行。`OBSERVED`：本轮失败的 job 20 已读取到 `PENDING_EVALUATION` profile 并实际调用 Gemini，因此这次不是模型评测/预算门阻断。云端迁移历史未单独确认；本地 `20261025014829_cleanup_normal_model_execution.sql` 文件当前不是有效 SQL，后续部署前必须从 schema 事实源恢复有效 migration artifact。代理未执行云端写入。
2. `OBSERVED`：本地 `.env.local` 中 worker 开关为启用状态且 Gemini 凭据已配置；job 20 也证明当前服务已进入 provider 请求。页面加载仍只读 Cleanup 状态。
3. 3000 登录态真实页面验收仍未完成：Cleanup → 自动显示并保存最新结果 → 切换另一张照片再切回 → 对话框输入修正 → 验证第二版覆盖活动版本、比较条仍为原图与最新图。

未闭合项：等待负责人手动迁移结果及登录态前端实测。下文的 24h、评测范围、累计额度和“PENDING 必须拒绝”均为历史记录，不再是当前 Cleanup 使用条件。

### 本轮失败排查（2026-10-25）

- `OBSERVED`：遮罩文字为英文 `Removing the sign… This usually takes about 1–2 minutes.`。`Cleanup could not finish. Your current photo is unchanged.` 是失败提示，不是成功提示。
- `OBSERVED`：Project 11 最新任务 job 20 是 `DETECT / FAILED / CLEANUP_PROVIDER_HTTP_BAD_REQUEST`，开始到结束约 5.9 秒；profile 为 `image.cleanup.detect`、`gemini-3.8-flash`、`/v1beta/interactions`、`timeout_ms=180000`、`PENDING_EVALUATION`。因此本次已通过按钮能力/任务领取并到达 Gemini，失败发生在识别请求；没有后续 `GENERATE`，也没有新的擦除版本可保存。不是这次的保存环节故障，也不是模型评测状态或预算挡住了请求。
- `INFERRED`：源代码只保留了固定错误码，数据库与旧服务日志没有保存 Google 的响应正文/字段路径；故 job 20 只能确定收到 HTTP 400，不能从既有记录还原 Google 对哪个字段或输入提出拒绝。代码已增加仅包含 `jobId`、HTTP 状态、内容类型、固定响应形态类别与 allowlist Google 状态的服务端日志，不写图片、提示词、响应正文或密钥；下一次 400 才能看到这组细节。没有重放 Gemini 请求。
- `OBSERVED`：本地服务环境有 `CLEANUP_WORKER_ENABLED=1` 和 Gemini 凭据；当前代码 Provider 发送 Interactions API 的图片块、JSON `response_format` 与 `generation_config`。Google 官方 API 文档当前定义了这些字段，但本轮没有重发图像请求验证 Google 对实际请求体的接受情况。
- 下一验证动作：读取刚新增的 `cleanup.provider.http_error` 服务日志后，先修正具体请求/模型配置，再运行真实登录态 Playwright 验收。三个真实旅程（擦除后切换照片往返、正常 Cleanup 擦除、下拉对话迭代）当前都没有真实端到端证据。

### SQL 执行后按钮仍灰（2026-10-25）

- `OBSERVED`：SQL 76 只把 `PENDING_EVALUATION` 且未评测的 detect/generate/refine 路由标为可用；它不改 `DISABLED` 路由。前端主按钮要求当前照片可写，并且 detect 与 generate（已有擦除版本时为 refine）能力都可用；任一后续路由不可用仍会禁用完整 Cleanup。
- `OBSERVED`：状态查询只在页面载入或有排队任务时发生。若 SQL 在页面已打开后执行且没有运行中的 job，客户端能力状态不会自动重读；需要重新加载页面。
- `OBSERVED`：本地 provider 对 `gemini-3.8-flash` 的 DETECT 请求曾设置 `thinking_level: "minimal"`。Google 当前模型文档只列出 `low/medium/high` 并说明 `minimal` 不受支持；代码已改为 `low`，provider 请求体回归测试通过。由于 job 20 没留原始响应字段，不能断言这就是该次 400 的唯一原因。
- `OBSERVED`：本地 Next 服务已在 `http://localhost:3000` 启动，提升权限的只读 HTTP 检查返回 200。当前仍缺带登录态的真实模型请求/保存/切图/修正 E2E 证据；现有 Playwright 旅程规格只完成了列表/编译检查。

# Cleanup session：人工云端执行与核验

状态：IN_REVIEW / 云端功能未验证。Owner：Tech Lead / Product Owner。日期：2026-10-11。

最新状态（2026-10-13 processing排查）：初次READY后的session7706以及重启65151均持续网络/DNS超时，已停止exit0，不再声称常驻可用。前台同scope五次只读查询均200，后台同探针第3次起HTTP0；后台环境差异仍须定位。前端已修复错误/等待提示遮蔽及单次读15秒deadline，保留自动意图且不重试写。本人转换回传四列与实际job状态未核验，当前页面还出现AUTHENTICATION_REQUIRED。代理无云端配置写/付费评测。

用户操作：在正常本机终端运行 `zsh scripts/cleanup/start-worker.command`（工作目录为仓库根目录），保持终端打开；它先只读检查，再启动已有scoped worker，不安装常驻服务或自动重试付费任务。若限定队列仍为0但页面pending，手工执行ignored `owner-processing-status.local.sql`，回传两份去敏结果用于区分转换未生效/起点不匹配/额度耗尽/实际job状态，不直接清空/重置任务。

## 当前步骤：不限时本人评测（取代下文旧24h配置）

1. 手工审查/执行 `supabase/migrations/20261012130000_cleanup_budget_evaluation_parser_fix.sql`，不要重跑已失败的110000文件或已部署62–65；核对云目录与手工执行记录，不伪造migration history。新文件SHA256 `9ec249c75dd90ef7386c8767b9fbb1e31bf468ec87641de448f5e29b0874656a`。
2. 手工执行ignored `.scratch/cleanup-sign-removal/owner-no-expiry.local.sql`。它调用新的owner-only转换，保留相同身份、startsAt和消耗，仅将expiresAt改为null/mode改为BUDGET_BOUNDED；只返回startsAt/expiry/mode/priceReviewAt，不公开身份。
3. 回传这四列。主线确认startsAt没有被重置后，才在ignored `.env.local` 设置NO_EXPIRY=1/EXPIRES_AT为空，并启用workerflag。不得调用旧配置重新生成start或清零额度。
4. 先运行 `node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --check-queue --evaluation`，该模式只读且不启动执行器。收到有效队列后再启动 `--run --evaluation`；必须观察WORKER_READY才能记录常驻连接可用。
5. 用户本人点击Cleanup自行评测。固定每route5次开始，失败也占用，保守provider预留总US$5；priceReviewAt=2027-01-01T00:00:00.000Z只用于当前费率变化复审，不再是24小时评测到期。正式模型审批和原图/历史保护不变。

历史运行记录：用户报告新 SQL 执行后，指定邮箱只读确认唯一账号/组织，scoped pending RPC HTTP 200。私有 `.env.local` 已配置，PTY worker session 51648 曾返回 USER_EVALUATION/WORKER_STARTED。未进行付费测试、云端配置写或历史任务处理；当前以顶端暂停/时间同步记录为准。

最新用户指令：由用户本人点击 Cleanup 自行评测，并授权接通、启动限定身份的 worker。代理不提交评测照片、不调用模型测试、不处理历史队列。2026-10-11 PO 批准的有期限 pending 模型例外见下文；正式模型审批门不变。

## 历史启动前置：旧24小时用户评测（当前不要执行）

`OUR DESIGN`：仅当前评测组织与账号、授权开始后创建的任务可进入评测 worker。三路 Registry 保持 `PENDING_EVALUATION` / `evaluated_at=null`，没有新测试租户/表。**worker 当前尚未启动**；等待负责人手动执行新 SQL、配置评测范围，及确认当前登录账号。

1. 用户报告已执行 62、63；这不是代理独立验证的云端证据。负责人审查并手动执行新增 [20261011160000_cleanup_user_evaluation.sql](../../supabase/migrations/20261011160000_cleanup_user_evaluation.sql)，事实源为 64/65。先检查 dry-run 清单，不能盲推全部历史 migration。
2. 负责人使用 SQL Editor 手动调用以下配置函数；占位符必须替换成当前组织 ID 与当前登录者 UUID，不能选择第一条用户记录。当前身份可由已验证登录/组织成员读模型确认，不需要密码或新的 API key。

```sql
-- Only the owner runs this configuration, after reviewing the migration.
-- Replace both placeholders; do not paste the resulting identity scope publicly.
select private.configure_cleanup_user_evaluation(
  <organization_id>::bigint,
  '<actor_user_uuid>'::uuid,
  date_trunc('milliseconds', now()),
  date_trunc('milliseconds', now()) + interval '24 hours'
);
```

3. 在被 Git 忽略的 `apps/web/.env.local` 中配置以下服务端变量。开始/结束时间必须与上述函数返回值完全一致；禁止 `NEXT_PUBLIC_` 前缀。保留现有 `SUPABASE_URL`、`SUPABASE_SECRET_KEY`、`GEMINI_API_KEY`、`BFL_API_KEY`，不复制到文档或日志。不设置全局 `CLEANUP_EDITOR_ACCEPTED=1`。

```dotenv
CLEANUP_WORKER_ENABLED=1
CLEANUP_EVALUATION_ENABLED=1
CLEANUP_EVALUATION_ORGANIZATION_ID=<organizationId>
CLEANUP_EVALUATION_ACTOR_USER_ID=<actorUserId>
CLEANUP_EVALUATION_STARTS_AT=<startsAt UTC Z>
CLEANUP_EVALUATION_EXPIRES_AT=<expiresAt UTC Z>
```

4. 重启本地 Web 服务加载私有环境，再启动独立进程：

```bash
node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --run --evaluation
```

只有进程实际运行、限定队列 RPC 可读且无 `CLEANUP_QUEUE_FAILED` 才能记录“worker 已启动”。不使用 `--once` 作为常驻服务，不调用旧全局 pending/claim RPC，不自动提交任何示例图片。到期退出，SIGINT/SIGTERM 停止；终端/主机关闭会停止本地进程，本文不是云端常驻部署。

5. 用户点击主 Cleanup：自动检测 → 唯一目标生成 → 真实前后对比；有歧义只确认目标。箭头打开进一步修复；Apply 后 Original 恢复冻结的擦除前底图。代理没有运行此真实付费旅程，效果与持久化仍待用户实测。

预算：每路最多 5 次已开始的请求，失败也占次数；同 route Registry 行锁保护并发计数。Google 检测每次保守预留 $0.90，BFL 生成/修正各 $0.05；三路合计预留上限 $5（不含税/存储，**不是实测账单**）。依据 [Google 当前费率](https://ai.google.dev/gemini-api/docs/pricing)、[BFL Fill 价格](https://docs.bfl.ai/quick_start/pricing)；2027 年 Google 费率变更前必须重新审核，配置函数拒绝跨该日期窗口。不承诺免费额度适用于该账号。

已启动 lease 超时：只标记 `MANUAL_REVIEW`，不重新提交可能已付费的请求；额度耗尽不会挡住该恢复。评测结束后 worker 退出，负责人须检查本范围残留 `RUNNING`，通过已有 scoped recovery RPC/审核流程处理，不能启用全局 worker 扫旧队列。生产级 DB 权限、并发和恢复执行仍未验证，需保留去敏结果。

本文件是 [已批准任务合同](../../docs/superpowers/plans/2026-10-11-cleanup-sign-removal.md) 的数据库执行材料。`OUR DESIGN`：独立 session/job 与可还原活动底图；不代表 Vuely 内部实现。`OBSERVED`：当前 schema 与机械生成 migration 的本地静态合同结果。静态匹配不证明数据库权限、并发、Storage 或 RPC 行为。

## 事实源与前置条件

- 事实源：[62_cleanup_sessions.sql](../../supabase/schemas/62_cleanup_sessions.sql)。前滚材料：[20261011120000_cleanup_sessions.sql](../../supabase/migrations/20261011120000_cleanup_sessions.sql)。不得修改已部署 migration。
- 已部署 37–41 与 57–61 的前序 migration：现有 Mockup、Model Registry、Survey current-photo 和删除 Sign 契约必须存在。先核对真实 migration history 与 catalog；缺少前序 schema 时停止，不能用手工改表补齐。
- 唯一项目 `cqgahycxekkmjgowwldo` 由 [assert-project-ref.mjs](../../scripts/db/assert-project-ref.mjs) 固定。负责人先确认 linked project 与固定 ref 相符；不新增环境、租户或 reset 路径。
- 负责人执行 remote dry-run，审查完整待推送清单后手动 forward push。代理不得执行云端 DDL/DML/migration/Auth 写操作。
- 未完成 UI 书面验收、真实固定评测与供应商许可/地域核验时，三个新 registry route 均保持 `PENDING_EVALUATION`。本 migration 不启用任何 provider、不调用付费 API、不扣 Image Credit。

## 本地可重放检查

```bash
node --test scripts/db/cleanup-session-schema-contract.test.mjs
node scripts/db/validate-migrations.mjs
node --test scripts/db/*.test.mjs
git diff --check -- supabase/schemas/62_cleanup_sessions.sql scripts/db/cleanup-session-schema-contract.test.mjs .scratch/cleanup-sign-removal/cloud-runbook.md
```

生成命令（仅新建；拒绝覆盖）：

```bash
node scripts/db/generate-schema-migration.mjs 20261011120000_cleanup_sessions.sql 62_cleanup_sessions.sql
```

已记录基线：新增合同首次运行 0/5，退出 1，原因是 schema/migration 尚不存在。实现后初次运行 5/5，退出 0；直接 migration validator 退出 0。全 DB 静态套件 133/134，退出 1，已有 `scripts/db/project-migration-composition.test.mjs:31` 的 Project dual-entry composition 不一致；未改动或放宽该测试。此后增加 invoker 与审计范围静态合同，最终结果见下方。

环境说明：`pnpm db:validate` 被本机 bundled pnpm 的依赖预检转为自动 install，网络 `ENOTFOUND` 后中止，退出 1；改用项目脚本的直接 Node 入口，未增加依赖。无本地 psql/Docker，因此 SQL 编译、真实租户隔离和 RPC 行为仍须人工云端核验。

最终本地记录（2026-10-11，当前 schema diff）：

| 命令 / 材料                                                                                                                                              | 结果                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `node --test scripts/db/cleanup-session-schema-contract.test.mjs`                                                                                        | 7/7，退出 0，约 62 ms；含 migration composition、Apply/Original、累计选区与锁合同 |
| `node scripts/db/validate-migrations.mjs`                                                                                                                | 退出 0                                                                            |
| `node --test scripts/db/*.test.mjs`                                                                                                                      | 135/136，退出 1；唯一已有失败仍是 Project dual-entry composition                  |
| `node node_modules/prettier/bin/prettier.cjs --check scripts/db/cleanup-session-schema-contract.test.mjs .scratch/cleanup-sign-removal/cloud-runbook.md` | 退出 0                                                                            |
| 限定本任务四文件的 `git diff --check`                                                                                                                    | 退出 0                                                                            |
| schema SHA-256                                                                                                                                           | `e1e2b2018ed3b0c12bf595567a77343ead271cf5717b0fead4304bc5ac3d7b54`                |
| migration SHA-256                                                                                                                                        | `9b33404eb5adcefe9c42907ba943e6c581e5c7de42f37c9b04a807a0a25081e6`                |

以上是 SQL 文本/静态合同证据，不是 PostgreSQL 执行或生产集成证据；云端和付费行为全部未运行。

## 人工执行

1. 从仓库当前工作树审查 schema 与生成 SQL；比较组合测试。检查新 API wrapper 全部 `SECURITY INVOKER`，提升权限的函数全部位于 `private`，固定空 `search_path` 且撤销 PUBLIC 权限。
2. 用已配置生产连接执行 `supabase db push --help` 确认当前 CLI 参数，然后只由负责人执行对应 remote dry-run。不要把连接串、服务 secret、JWT 或客户图片发到聊天/日志。
3. 确认 remote dry-run 清单只有已审查的前滚变更，保存去敏结果；负责人手动 forward push。任何失败保留原错误，停止依赖功能，用新 migration 前滚修复；不运行破坏性 rollback。
4. 手动执行下列只读 catalog 检查，仅回传布尔值、对象名、状态及去敏错误。不要输出 actor UUID、客户数据或完整 registry prompt。

负责人终端入口（先读 help，参数以当前 CLI 为准）：

```bash
supabase --version
supabase link --help
supabase db push --help
supabase migration list --help
supabase link --project-ref cqgahycxekkmjgowwldo
supabase migration list --linked
supabase db push --linked --dry-run
```

`db push` 会处理所有待部署 migration；清单包含未审查变更或 migration history 与 catalog 不一致时停止，不能使用 `--include-all`、`migration repair`、复制 SQL 到 Studio 或手工写 history 绕过。只有完整清单已审查且本 migration hash 确认后，负责人手动运行 `supabase db push --linked`。仓库旧 `db:plan:remote` 不是本任务已验证入口。

```sql
select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'signage'
  and c.relname in ('cleanup_sessions','cleanup_session_jobs','cleanup_session_commands');

select table_name,
  has_table_privilege('anon','signage.' || table_name,'SELECT') as anon_read,
  has_table_privilege('authenticated','signage.' || table_name,'INSERT') as member_insert,
  has_table_privilege('authenticated','signage.' || table_name,'UPDATE') as member_update,
  has_table_privilege('service_role','signage.' || table_name,'UPDATE') as service_direct_update
from (values ('cleanup_sessions'),('cleanup_session_jobs'),('cleanup_session_commands')) as tables(table_name);

select p.proname, p.prosecdef, p.proconfig,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as member_execute,
  has_function_privilege('service_role',p.oid,'EXECUTE') as worker_execute
from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'api' and p.proname in
  ('apply_cleanup_session_command','project_cleanup_workspace','project_mockup_workspace',
   'pending_cleanup_jobs','claim_cleanup_job','complete_cleanup_job');

select route_key,status,evaluated_at is not null as has_evaluation
from private.ai_model_registry
where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine');
```

期望：三张表 RLS 与 FORCE RLS 全为 true；直接客户端/worker 写表权限全 false；API 都是 invoker，anon execute 全 false，成员只可 command/read，worker 只可 pending discovery / claim / complete。首次安装新 route 为 PENDING_EVALUATION、has_evaluation false；已存在路由被保留，不凭 migration 自动批准。

## 行为与并发核验（不得以静态测试替代）

在真实授权 Project/Sign/当前 Survey 照片及两个真实组织的既有成员会话上验证；不创建系统测试租户、不伪造生产 profile approval。所有请求携带真实 actor 上下文、唯一幂等键和 trace ID；回传 hash/布尔结果，隐藏 PII。

| 条目                                                          | 预期                                                            | 未通过影响 / 解除条件                      |
| ------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------ |
| 匿名/他租户 read、command；成员调用 claim/complete            | 拒绝，无数据/版本改变                                           | P0；Tech Lead 修复后重新测试               |
| 成员直接 insert/update/delete 三张表                          | 权限拒绝                                                        | P0；核对 grants/RLS                        |
| 首次 DETECT，sessionId null、expectedRevision 0               | 新冻结 session，revision 1，独立 QUEUED job；无活动底图         | 真实 command 持久化未验证                  |
| 同键同命令重放；同键换 actor/payload/hash                     | 重放返回相同结果；不相同命令冲突                                | P0；幂等拒绝证据                           |
| 同 session/revision 两个并发不同命令                          | 一个成功，一个 revision conflict；仅一个有效任务                | P0；至少 20 次并发验证                     |
| 非当前/删除/重新分配照片                                      | command 拒绝；历史 read sourceCurrent=false；旧 worker STALE    | P0；Survey 当前版本证据                    |
| PENDING_EVALUATION route claim                                | CLEANUP_MODEL_NOT_APPROVED；不调用 API，不假成功                | 固定评测后才可批准路由                     |
| 生产已批准且配置限额的 route：并发 claim 同 job               | 仅一份有效 lease；其它 null；没有重复付费提交                   | P0；worker provider receipt 与实际费用核对 |
| 过期 RUNNING lease 再 claim/complete                          | MANUAL_REVIEW；不得重新付费提交                                 | P0；故障注入与成本记录                     |
| DETECTED 候选                                                 | normalized Point[][]，明确 ambiguous；没有自动 generation/apply | 人工确认与真实检测评测                     |
| 输出 missing blob、非 PNG、尺寸不同、区外变化或 QA 未接受     | finalizer 拒绝；无成功 version                                  | P0；真实字节 QA/Storage 证据               |
| SUCCEEDED 后 GET；重复 completion                             | 候选版本可读；active pointer 不变；相同结果重放，异结果冲突     | 不可变与读取证据                           |
| APPLY 当前成功候选                                            | active pointer 才更新；revision 增加；下游新草稿消费该版本      | 真实端到端入口测试                         |
| CANCEL / RESTORE 后原 lease 返回                              | job CANCELLED；无新输出/自动 apply；RESTORE active null         | P0；迟到完成顺序测试                       |
| 修改已成功 session output / terminal job / baseline / receipt | 不可变拒绝                                                      | P0；真实触发器证据                         |
| Apply/Original 前后 Survey 数量、测量、校准、发布版本 hash    | 全部保留；活动 Mockup 草稿摘要重新读取                          | Project/Survey/Mockup owner 端到端核验     |

Worker `complete_cleanup_job` 只接受 DETECTED、SUCCEEDED、FAILED、REJECTED。成功输出必须已存 private project-assets，内容 hash 路径与 PNG 元数据一致，包含 `inputHash` 等于已 claim 的实际 source hash、`qaReport.accepted=true`、`qaReport.outsideChangedPixels=0`、`qaReport.baselineHash` 等于冻结 baseline hash、`modelSnapshot.provider/modelId` 与冻结 registry profile 一致、`usage` 对象。DETECTED 也校验当前输入 hash、冻结 modelSnapshot 和 usage。上述字段是服务端字节处理证据；客户端不能调用 finalizer。SQL 不独立解码图片，真实字节/QA/费用证据由 worker 与固定评测提供。

## RPC JSON 冻结合同

成员写 `apply_cleanup_session_command(projectId,signId,operation,payload,idempotencyKey,commandHash,traceId)` 返回 `{sessionId,revision,jobId,status,activeCleanupVersionId,replayed}`；ID 为十进制字符串，revision 为整数。操作为 INIT / DETECT / GENERATE / REFINE / APPLY / RESTORE / CANCEL。**最新用户合同为全部自动识别：payload 禁止 removeMask/keepMask，GENERATE/REFINE 必须提交 detectionJobId/candidateId，SQL 从同 session、当前 revision 的 DETECTED job 取回选区。** 初始 DETECT 识别当前照片；再次 DETECT 可指定 cleanupVersionId 与 REMOVE_RESIDUAL / REPAIR_TEXTURE / REPAIR_SEAM，自动检测修正区域，输入当前结果和冻结基线。REFINE 的 source 与 goal 必须和该检测完全一致，不能复用过期/他 session 检测。CANCEL 的 jobId 也必须匹配当前 session/revision。可选 `correctionText` 最多 500 字，保存在不可变命令回执；新增 RPC `cleanup_job_correction_text` 只允许 service_role 在 job 有效 lease 下读取同租户、session、actor 和幂等键的文本，供 worker 作为用户修正要求附加到固定提示词，且不写日志。初次 DETECT 使用 sessionId null/revision 0；INIT 仅保留兼容基线命令。

成员读 `project_cleanup_workspace(actor,projectId,signId,photoVersionId)` 返回 `{projectId,organizationId,signId,photoVersionId,sourceCurrent,capabilities,session,jobs,candidates,versions}`。capabilities 的 detect / generate / refine 各为 `{available,reason}`，只有 APPROVED 且 evaluatedAt 非 null 才 available=true，否则 reason=CLEANUP_MODEL_NOT_APPROVED；不暴露模型 ID、prompt、profile 或 secret。服务端还须独立核对实际凭据与配置，SQL approval 不代替这些门。session nullable；非 null 为 `{id,revision,status,baselinePhotoVersionId,baselineContentHash,activeCleanupVersionId,sourceCurrent,createdAt,updatedAt}`。jobs 为 `{id,sessionId,operation,status,sessionRevision,cleanupVersionId,errorCode,createdAt,completedAt}`；candidates 为 `{jobId,id,label,confidence,ambiguous,removeMask,keepMask}`；versions 为 `{id,jobId,sessionId,photoVersionId,contentHash,storageObjectName,mimeType,widthPixels,heightPixels,removeMask,keepMask,createdAt}`。

Worker claim 返回 null 或 `{jobId,sessionId,organizationId,projectId,signId,operation,sessionRevision,photoVersionId,source,baseline,removeMask,keepMask,inheritedRemoveMask,inheritedKeepMask,correctionGoal,leaseToken,profile}`。source 为 `{contentHash,storageObjectName,mimeType,widthPixels,heightPixels}`；baseline 额外包含 photoVersionId。profile 为 `{routeKey,provider,modelId,purpose,status,evaluatedAt,unitCostMicros,promptTemplate,requestLimits,outputSchema}`，必须 APPROVED 且 evaluatedAt 非 null。REFINE source 来自所选同 session 成功候选；inherited masks 来自该候选的累计选区，非 REFINE 为空数组。baseline 始终首次 Cleanup 前当前 Survey 版本。requestLimits 保留 registry 的服务域名、分辨率、steps/guidance 与费用上限，worker 继续严格校验，不因 SQL 获 lease 放宽。

成功结果额外含 `cumulativeRemoveMask` / `cumulativeKeepMask`：SQL 从自己持有的 source version 与 job masks 计算继承数组 + 本轮数组，要求结果完全相同且累计 remove + keep 不超过 32 polygons，每个不超过 256 points；首次生成就是本轮 masks。生成版本保存累计 masks，本轮 provider patch 仍只能使用当前选区；最终基线 QA 用累计授权区域且 keep 优先。超过上限的 REFINE 在命令阶段拒绝，worker 也应在付费提交前核验。SQL 不接受 worker 自行扩大累计权限。

现有 `project_mockup_workspace` 通过新的 invoker/private wrapper 只追加 `photo.activeCleanupVersionId` / `photo.cleanupSessionId`、`sign.activeCleanupVersionId` / `sign.cleanupSessionId`（首张当前照片）与 `cleanup.sessionOwned`；cleanupSessionId 区分“无 session，可继续旧 Cleanup 选择”与“已有 session 但未 Apply/Original，需要基线”。保留完整旧照片/Concept/cleanup 列表与 hash，资源读取仍可授权真实候选与冻结 Concept 的历史底图。未来 CREATE Concept 若该 photo 有 session，cleanup 引用必须严格等于 active pointer：未 Apply/Original 后为 null，已 Apply 必须引用活动版本。已有 Concept 的 EDIT/REFINE 与 Proposal/Handoff 不追改。客户端仍须选活动底图，不能默认使用最新 session-owned 成功候选。

并发保护：Cleanup 的 Sign 锁使用 `FOR NO KEY UPDATE`，与 Survey 派生照片插入的 FK `KEY SHARE` 兼容，同时串行 Cleanup 和 Sign business deletion。成员命令通过现有 `private.survey_photo_state_for_update(org,project,originalPhotoId,actor)` 初始化缺失的原始状态并锁定当前状态，阻止首次 Survey processing 与 Cleanup 的 current-photo 检查之间出现缺失行竞态；初始化不会改变照片内容、测量、照片数或 state version。

Worker completion 返回 `{jobId,status,cleanupVersionId,replayed}`。迟到、取消、还原、源变化、成员失效及 lease 过期不会生成可 Apply 输出。所有生成版本兼容既有 `signage.cleanup_versions` 外键，独立 job 绑定 session，旧无 session Cleanup 不进入本 workspace。

Worker discovery `pending_cleanup_jobs(p_limit=10)` 返回 JSON 字符串 ID 数组，按 createdAt/id 稳定排序，参数范围 1–10。只可 service role 调用，只发现 QUEUED 与 lease 已过期的 RUNNING，不取得 lease、不开放任务表读写；过期 RUNNING 由 claim 切至 MANUAL_REVIEW。工作进程必须逐个 claim、有限轮询、无自动重提交；取消全部付费评测不意味着可以运行未批准模型。

Registry 配置合同：本 migration 只继承已有 `request_limits`，目前空对象不代表可调用。生产 profile 即使未来 APPROVED，运行时仍须拒绝缺少限额/endpoint 的配置。负责人在固定评测、许可/地域与费用审查后确定配置；本文不提供或自动写入模型价格、endpoint、steps、guidance 等值。通用必需 snake_case keys 为 `endpoint`、`max_cost_micros`、`max_input_bytes`、`max_output_bytes`（最多 12 MiB）、`timeout_ms`（最多 60,000）。GOOGLE 额外要求 `max_output_tokens` / `temperature`；BFL 额外要求 `steps` / `guidance` / `safety_tolerance` / `max_poll_attempts`（最多 60）/ `poll_interval_ms`（最多 5,000）。endpoint 必须是 provider 的允许 HTTPS host，模型 path 与 registry `model_id` 精确匹配：BFL `/v1/<modelId>`；GOOGLE `/v1beta/models/<modelId>:generateContent`。运行时代码不得用另一份模型 ID/价格 mapping 补齐缺项；server secret 不进入 registry request_limits、read workspace、日志或文档。

成员 workspace 的每项 job 额外提供 sourceCleanupVersionId（nullable string）与 correctionGoal（nullable enum），用于自动修正检测、刷新后的目标还原及失败重试。该历史候选不是本轮最新可 Apply 结果；Apply 仍检查当前 sessionRevision，不能把失败或过期任务当作新候选。

## 服务端接线（负责人部署，不是已执行）

- 应用与独立 worker 服务端配置 GEMINI*API_KEY（图像理解/自动区域识别）、BFL_API_KEY（局部擦除和背景补全）；worker 另需固定生产项目 SUPABASE_URL 与服务端 SUPABASE_SECRET_KEY。不得使用 NEXT_PUBLIC* 前缀，不把值发到聊天或日志。
- UI 书面验收后才设置 CLEANUP_EDITOR_ACCEPTED=1；固定评测/许可/地域/费用审查完成后才由负责人以前滚配置批准 registry，设置有界 endpoint、max_pixels、费用、输入输出、超时与 provider-specific 限额。三个路由当前 PENDING_EVALUATION；有 key 不等于已获模型批准。
- 服务配置 CLEANUP_WORKER_ENABLED=1，运行 `node scripts/cleanup/run-worker.mjs --run`。这会处理已授权用户发起的真实队列，可能产生供应商费用；**本次代理没有运行它**。`--once` 只跑一批，默认参数不启动；`--check` 仅加载模块，无凭据、网络、队列或付费调用。
- 识别/修正不成功时保留当前活动图并显示失败原因，不提供手动画框补救，不假成功或无限重试。识别准确率和内部补全视觉质量只可由真实评测与用户效果测试证明，不能承诺所有照片 100% 成功。
- 协议依据：[Google 图像理解](https://ai.google.dev/gemini-api/docs/image-understanding)、[结构化输出](https://ai.google.dev/gemini-api/docs/structured-output)、[BFL API](https://api.bfl.ai/docs)；研究支持接线设计，不代表当前 pending model 已实际评测或批准。

## 未完成门与回传材料

### 2026-10-11 检测候选修正与不可点击诊断

- `OBSERVED`：本地 presence-only 检查两把 provider key 存在，`CLEANUP_WORKER_ENABLED` / `CLEANUP_EDITOR_ACCEPTED` 未设置。按钮因此被服务端 capability 禁用；不是手工框选步骤缺失。有 key 不代表凭据已有效验证，开关也不证明独立 worker 正在运行。
- `OBSERVED`：Google 官方能力表显示原检测候选 `gemini-3.1-flash-image` 不支持 structured outputs；`gemini-3.8-flash` 支持图片输入和 structured outputs。`OUR DESIGN`：只纠正 pending 的 `image.cleanup.detect`，清空继承自旧模型的费用与限额，保留 pending 和原 prompt/schema，不自动评测/批准。已批准或 disabled 的不兼容候选必须由 Tech Lead 单独审查，迁移拒绝静默重写。
- 新事实源：[63_cleanup_detection_model.sql](../../supabase/schemas/63_cleanup_detection_model.sql)；新前滚文件：[20261011133000_cleanup_detection_model.sql](../../supabase/migrations/20261011133000_cleanup_detection_model.sql)，SHA-256 `a6904d086334f8df74144f886b69fd91b24f33504abfb26f9e96825ae50dcb5a`。用户报告已执行的是 62，不能把该报告视为 63 已执行。按上方 history/dry-run/人工 forward push 门执行；不要修改、重放已部署 62。
- 本地新旧静态合同 9/9、validator 退出 0；未进行 PostgreSQL 执行、模型定位/质感、权限集成或付费测试。修正后仍需负责人确定三个 Registry 路由的限额/费用、提供固定评测与 UI 书面验收；否则不能启用实际调用。
- 审批完成后，负责人为应用与 worker 分别配置 `CLEANUP_WORKER_ENABLED=1`，应用配置 `CLEANUP_EDITOR_ACCEPTED=1`，重启应用加载配置，再启动独立进程 `node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --run`。该命令可能产生供应商费用与队列/Storage 写入，本轮代理未执行；`--check` 仅证明模块能加载。禁止把 pending 改为 APPROVED 来绕过评测。

负责人只读核验（仅回传配置状态，不回传 prompt、secret 或客户数据）：

```sql
select route_key, provider, model_id, purpose, status,
       evaluated_at is not null as has_evaluation,
       unit_cost_micros is not null as has_cost,
       request_limits <> '{}'::jsonb as has_limits
from private.ai_model_registry
where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine');
```

未通过项 Owner：Tech Lead / Product Owner；影响：真实 Cleanup 不可用，不能声称所有功能正常。解除条件：人工 63 执行结果、实际配置/审批证据、worker 部署与用户效果验收；下一动作先提供审批与只读配置状态，不能用 UI 解灰替代。

### 2026-10-11 本地凭据与迁移交付更新

- 后续用户回报已执行本轮迁移，并授权提供 BFL 凭据；本地 `BFL_API_KEY` 已写入同一被 Git 忽略的 `apps/web/.env.local`。这是人工执行回报，不是代理独立云端核验；未记录任何密钥值、未运行付费调用、未启用 worker/UI/model 审批开关。两把 key 均建议轮换，不要求在聊天中再次粘贴。

- 按用户授权将 `GEMINI_API_KEY` 写入 `apps/web/.env.local`，仅核验配置存在一次、无 `NEXT_PUBLIC_` 暴露且被 Git 忽略；不记录值、不提交。未发起凭据验证或付费模型请求，因此不宣称该凭据有效。聊天已出现凭据，建议负责人轮换。
- Next.js 应用从应用目录加载该文件；独立 worker 不会自动加载。负责人明确启动时，可用 Node 内置 `--env-file=apps/web/.env.local`，同时提供 worker 所需服务端配置。本次未运行 `--run`、未开启服务开关。
- 本轮待手动执行材料仍为 `20261011120000_cleanup_sessions.sql`，SHA-256 与上表一致；再次运行 schema 合同 7/7、migration validator 退出 0。没有新增重复 migration，也没有云端执行。若此文件已经部署，必须先确认实际部署版本，不得修改或重放已部署文件；差异只能新建前滚 migration。
- BFL 登录阻断与替代候选见 [调研补充](../../docs/research/cleanup-technology-comparison-2026-10-10.md)。当前实现的背景补全仍需 BFL；替换供应商需要 ADR、安全/许可与 Registry 审批、适配与回归，不能只换 key/URL。

负责人回传：fixed project ref 核对布尔值、dry-run 去敏摘要、forward migration 成功/失败、上方 catalog 布尔结果、真实两租户/幂等/并发/迟到结果证据。Owner Tech Lead；当前影响是未证明生产持久化与 P0 权限边界。下一动作是负责人手动执行与上述行为验证。模型评测、UI 五视口/键盘与 Product Owner 书面验收由主线记录；未全部闭合不得标 DONE。
