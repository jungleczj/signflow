# Cleanup 当前 diff 验证 — 2026-10-11

2026-10-27 编号需求跟踪：用户 #15（切换照片时 `Loading latest image…` 等待过久）已归档至 [任务合同](./15-photo-switch-image-loading.md)，总览见 [Cleanup 任务 1–15 审计](./tasks-1-13-audit-2026-10-26.md)。状态 `IN_REVIEW`；当前项目其它照片的已保存后图会低优先级预热，After 解码后才结束 loading；本地两照片 A→B→A 测试 `4/4` 通过，热切换耗时小于 250ms。待对真实 Storage 做只读冷/热计时，不触发 Gemini。

**REAL VERIFIED（2026-10-27，只读 #15）：** Project 11 Sign 38/Photo 19 → Sign 39/Photo 20 → 返回并 reload，真实登录态 `inspect-persistence` `1 passed (20.8s)`，活动 Cleanup 版本保持一致、无 Cleanup POST。After 冷加载 `5,372ms`，Before `4,002ms`，reload 浏览器缓存命中 `0ms`。Sign 39/Photo 20 没有已保存 Cleanup 后图，所以尚缺真实跨照片“第二张后图已预热”的量测；仅由本地双图 E2E 验证此分支。

## 2026-10-23：应用后不显示候选状态弹窗

`OUR DESIGN`：临时预览点 `Use preview` 后，以及持久候选执行 `APPLY` 成功后，隐藏 Cleanup 成功状态条；候选尚未应用时保留 Use/Discard 操作，失败状态仍显示在图片外的状态区域。

`OBSERVED（当前 diff）`：本地预览应用事件设置 `statusHiddenAfterApply`，服务端 `APPLY` 成功事件也设置该状态；状态条可见性由 `cleanupStatusPanelVisible` 决定。定向 UI 测试覆盖成功应用后隐藏、错误状态继续显示。复跑 `node node_modules/vitest/vitest.mjs run 'apps/web/app/projects/[projectId]/mockups/new/cleanup-ui-model.test.ts' 'apps/web/app/projects/[projectId]/mockups/new/cleanup-controls-session.test.tsx' 'apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx'`：3 个文件、19 tests 通过，退出 0；`git diff --check` 退出 0。

`OBSERVED（Product Owner 回报）`：前后对比条现在可拖动。浏览器自动化当前被 Work 设置禁用；虽然 localhost:3000 的 Next.js 进程工作目录是当前仓库，应用后的实页隐藏状态尚未在浏览器里重新观察。状态 `IN_REVIEW`；不为检查 UI 重复调用 Gemini，也未接受/丢弃当前待审候选。

## 2026-10-23：3000 页面真实预览与 Restore 控件状态

`INFERRED（代码路径）`：本地临时预览未应用时曾被当作 `Original` 显示；点击会进入持久 session 的 RESTORE，而该分支不清除本地候选，候选会继续禁用下一次 Cleanup。现将临时预览与 session Restore 分流：未应用的本地候选不显示 `Original`，从 `Discard` 清除；已应用预览仍显示 `Original` 并只恢复本页原图；若确有持久活动版本，则保留 session Restore，并在成功后清除同时存在的临时候选。此处是由条件分支推断的锁死路径，不宣称曾在旧代码上真实点击复现。

`OBSERVED（测试）`：回归用例先红（`cleanupToolbarRestoreControls` 尚未提供）；改完后 Cleanup UI 定向测试 11/11 通过。完整 Web Vitest：115 文件通过、2 个既有云端用例跳过；797 passed、2 skipped，退出 0。`tsc --noEmit -p apps/web/tsconfig.json` 退出 0；定向 ESLint 退出 0（保留既有 `pages` 路径警告）；Prettier 退出 0。

`OBSERVED（真实页面，localhost:3000，Project 11 / Sign 4）`：从 Cleanup 按钮发起一次 Gemini 预览，约 45 秒返回 `TACO BELL`、95% confidence；页面出现 Before/Candidate 对比，当前候选为 preview-only，Fill QA 要求人工视觉复核，`Use preview` 暂不可用。当前页面 active photo 未被应用或写入历史；本轮未接受/丢弃候选，也未手动执行 Apply → Original → 再次 Detect。页面错误条上的旧 `CLEANUP_PROVIDER_TIMEOUT` 在这轮成功预览后消失。模型真实效果只作一次观察，不据此通过固定评测或宣布质量验收。

`OBSERVED（当前 UI）`：未应用的临时候选状态下，Toolbar 不显示 `Original`，状态条留在照片下方；因此不会由该按钮触发持久化 RESTORE。截图/状态栏、人工视觉 review 与恢复后重试流程的最终 Product Owner 验收仍未闭合。Owner：Product Owner；下一动作：在页面审查当前候选并决定 `Use preview` 或 `Discard`；之后再验证应用后提示隐藏和还原后可再次清理。状态 `IN_REVIEW`。

## 2026-10-23：前后对比条拖动与应用后提示

`OUR DESIGN`：对比条改用原生 `input[type=range]`，由浏览器处理指针拖动与焦点/键盘语义，步进 5%。透明 44px 控件横跨图片；左右各扩出 22px，使原生滑块中心从图片左边缘到右边缘移动，并与可见分割线对齐。可见手柄不接收指针事件。清理应用到当前照片且没有待审候选时隐藏成功状态条；仍显示失败提示，且待审候选仍保留 Use/Discard 操作。

`OBSERVED（当前 diff）`：对比组件断言检查 range 控件的 `type/min/max/step`。Product Owner 确认当前对比条已可拖动；浏览器 DOM 观察到原生 range，拖动带内各点命中 INPUT。新增应用后提示隐藏测试先红后绿；Web Vitest 115 文件通过、2 个既有用例跳过，796 tests 通过、2 skipped；TypeScript、定向 ESLint、Prettier、`git diff --check` 退出 0。

`OBSERVED（应用后提示）`：回归测试先因应用后仍返回显示而失败；加入成功应用状态后，定向 Cleanup 测试 10/10 通过。应用临时预览或服务端 APPLY 成功后隐藏状态条；页面重载时，已应用照片且没有候选/错误反馈也隐藏；失败反馈仍显示。当前页面的 Gemini 候选尚未被接受，本轮没有点击 Use preview，也没有新发模型请求或持久化写入，因此应用后实际页面截图未手动验收。

状态 `IN_REVIEW`（代码及自动化通过，实际应用后页面状态未手动验收）。Owner：Frontend / Tech Lead；实页确认需由 Product Owner 决定接受当前候选后进行；不为验证重复调用 Gemini。

## 最新：Product Owner 将同一评测总上限调整至 US$7（2026-10-18）

`OBSERVED（负责人回报）`：Interactions 前滚迁移 `20261018101829_cleanup_interactions_detection.sql` 已由负责人手动执行；代理未执行云端 SQL。尚无云端只读结果能证明新 endpoint 实际生效。随后 Product Owner 授权将**同一** Cleanup 评测共享预算从 US$6 提至 US$7，不改变起算时间、操作者、组织、三路线单次费用上界或既有 job。

`OUR DESIGN / 待负责人执行`：新 schema 74 及唯一前滚迁移 `supabase/migrations/20261018113000_cleanup_seven_dollar_budget.sql` 仅把三条 owner-scoped Registry scope 和共享 `cleanup_evaluation_allowed` 门从 6,000,000 调至 7,000,000 微美元；脚本显式事务、锁三行，前置事实漂移则整笔回滚。Web pending evaluation 门同步要求 7,000,000。新只读 `owner-seven-dollar-budget-status.local.sql` 与当前费用 CASE 相符；旧 `owner-spend-cap-status.local.sql` 已过时，不得用它判定可付费。Owner：Product Owner 手工审查/执行新迁移并运行只读查询，回传六个非敏感字段；Tech Lead 依据真实结果决定是否只发起一次 DETECT，不绕过云端上限。

`OBSERVED（本地当前 diff）`：新 SQL 合同先因缺 schema/migration 0/2、加入共享锁后再红 2/3，最终 3/3；Web 111 文件/771 tests 通过，2 个既有手工云端门跳过，退出 0；TypeScript、定向 ESLint、Prettier、migration 静态校验退出 0。完整 DB 静态套件 174 通过、1 个既有 Project dual-entry composition 失败，退出 1。只读队列检查 HTTP200、pendingCount=0；未 claim、未调用模型、未产生本轮费用。真实前后图、Apply/Original 仍未验证，状态 `IN_REVIEW`。

`OBSERVED（并行审查发现的 P0）`：旧 claim 只锁当前 Registry route，而额度求和跨 DETECT/GENERATE/REFINE；不同 Sign 的跨 route 并发 claim 可能共同通过检查。**本轮尚未执行的 74 migration** 已加入所有 route 按固定顺序加锁，并在锁后复核共享预算；没有放宽单次上限。新静态合同先红后绿 3/3；PostgreSQL [SELECT 锁语义](https://www.postgresql.org/docs/current/sql-select.html)支持这一串行化路径，但没有云端并发事务实测，故仍不能宣称硬预算已经在生产验证。Owner：Tech Lead；解除条件为负责人手动执行 74 后，在受控环境验证不同 route 同时 claim 仅一个能在剩余额度不足时领取。当前真实付费 E2E 坚持单 worker、单次请求。

## 最新：检测切换至 Gemini Interactions（2026-10-18）

`OUR DESIGN`：本轮只更换自动检测的请求/结构化轮廓合同；唯一明确候选仍走既有 Gemini 补全与掩码外像素保护，UI、Apply/Original、版本历史不重做。检测输出的 0–1000 整数坐标在服务端转换成既有 0–1 多边形；无目标、畸形坐标或含糊结果不得自动擦除。生成与修复的凭据检查已改为实际使用的 Gemini key，不再错误要求 BFL key。

`OBSERVED（本地当前 diff）`：先写失败测试后完成接线。Web Vitest 111 文件通过、2 文件按既有设置跳过、771 tests 通过，退出 0；Web TypeScript `--noEmit` 退出 0；本轮五个 TS 文件 ESLint `--max-warnings=0` 退出 0；新 SQL 合同 2/2 通过、migration 静态校验退出 0、`git diff --check` 退出 0。全量 DB 静态测试 171 通过、1 个既有 Project dual-entry migration composition 失败，退出 1；未跳过或改写该失败。未运行 Playwright、未触发模型付费请求、未写云端数据库，因此**没有真实前后图或生产持久化证据**。

`OBSERVED（独立只读审查）`：适配器请求/响应结构与 [Gemini Interactions 官方合同](https://ai.google.dev/api/interactions-api-v1) 相符，坐标归一化与后续几何校验均失败关闭；迁移与 schema 73 机械一致，未发现明确部署阻断问题。剩余风险是模型的语义误框只能通过真实照片视觉验收发现；SQL 前置状态若和预期不同会整笔回滚。响应体 1 MiB 上限低于几何 schema 理论极限，但 4096 output tokens 下属于低优先级容量风险，不延迟核心交付。

`OUR DESIGN / 待负责人执行`：唯一新前滚迁移为 `supabase/migrations/20261018101829_cleanup_interactions_detection.sql`，从 schema 73 机械生成。它只切换 pending owner-scoped DETECT 的 endpoint、prompt/schema，并让既有预算资格函数接受新 endpoint；生成/修复路由及 US$6 总预算不变。Owner：Product Owner 手工审查、执行并回传结果；代理不得云端执行。当前账本保守预留约 US$5.40，下一次检测预留 US$0.90，因此在核销费用、同一 US$6 门重新允许前不做付费 E2E。Owner：Tech Lead 核账；下一验证是迁移结果、只读资格检查，然后在预算允许时单次真实检测→补全→前后图/Apply/Original 验收。状态仍 `IN_REVIEW`，不能宣称真实擦除完成。

状态 IN_REVIEW（代码已接线，未获真实持久化、视觉和模型验收）；Owner：Tech Lead / Product Owner。当前 checkout `/Users/chenzhijiang/Documents/ChatGPT/totti`，分支 `codex/phase-0-validation`；保留既有大量未提交修改，无 commit/push。付费调用/云端写/Playwright/Docker 均未运行，费用 US$0。

## 最新：processing 停滞排查与前端读状态修正（2026-10-13）

后续时间对齐 `OBSERVED`：负责人回传云端startsAt=2026-10-12T10:27:29.588Z。本地ignored环境仅同步该start（原为2026-10-11T09:11:43.863Z），身份/key/no-expiry/workerflag保持；不调用云端配置、不改变云端额度或任务。主线单次 `--check-queue --evaluation` HTTP200、pendingCount由0变1、exit0，trace7bb5879a-499c-49f6-81d9-9a700f337362；确认不同时间点而非仅格式差异阻挡队列。job3创建于云端start之后；失败job2创建于该start之前，绝不自动重跑。检查模式没有claim/provider调用，当前没有代理后台执行器；用户正常终端中已有worker需Ctrl-C后通过自启脚本重启，旧进程不会自动重载env。任务3真实DETECT/生成/恢复仍未验证。

费用审计未闭合：job2已经started且发生在当前云端start之前，现有schema66按currentstart统计请求次数，因此不能仅据新scope声称历史总费用仍被累计US$5覆盖；本地时间同步未重置数据库消耗，但云端start曾更换。Owner：Tech Lead / Product Owner；需要核对该失败请求usage/费用以及跨scope计数，未来额度重配不得漏记旧已启动请求；当前主线不进行付费评测或重复提交。

进一步 `OBSERVED（负责人SQL回传）`：三路mode=BUDGET_BOUNDED/no_expiry=true/actor与organization匹配，model_status=PENDING_EVALUATION；三路start_matches=false且can_claim=false。已排除“未转换不限时”这一假设；云端配置startsAt与本地literal不匹配需核对实际值，不能用刷新UI/重启worker绕过SQL范围。诊断现增加云端startsAt原值（非身份/密钥），下一步只读取该值后对齐本地环境，再核验同一job3是否处于云端范围；不重新配置云端、不清零消耗、不重试job2。start_matches为字符串比较，仅取得实际值后才能区分格式差异与不同时间点，不能静态声称其为唯一阻断。Owner：Product Owner回传实际startsAt；主线后续本地同步与只读验证。

后续 `OBSERVED（负责人SQL回传）`：job3 DETECT/QUEUED、started_at/lease_expires_at为空，actor_matches/after_scope_start均true；job2 DETECT/FAILED、CLEANUP_PROVIDER_FAILED且已启动一次。job3从未领取，不是推理慢；不得重复提交或重跑已失败job2。此前两条SELECT诊断用户仅回传后一个结果集，故Registry mode/no-expiry/start/actor/can_claim仍未核实。ignored诊断现合成单条WITH/SELECT，返回registry_status与job_status两列JSON；只读，无新DDL/DML/配置/claim。该artifact本地检查不等于云端执行通过，Owner负责回传。

`OBSERVED（主线只读连接器检查）`：Google v1beta Models List GET HTTP200、key accepted、gemini-3.8-flash列出，无API错误状态；未上传图片、未调用generateContent或收费模型测试，也未输出key/响应原文。只能排除缺少/无效key和未列出模型，不证明模型请求体、图片、结构化输出或历史job2失败根因。真实job3推进仍等待Registry诊断和正常本机终端worker；后台managed进程已停止。

`OBSERVED`：用户报告一直processing。原session7706日志反复HTTP0/ENOTFOUND/ETIMEDOUT/UND_ERR_CONNECT_TIMEOUT；SIGINT后exit0。新session65151先WORKER_READY/200，随后同样持续连接超时，已SIGINT/exit0，**当前不能宣称常驻worker正常**。只读singlecheck两次HTTP200、pendingCount0；这不证明当前网页待处理任务属于可领取范围。本人转换返回四列仍未收到，已提出核对请求，并生成ignored `owner-processing-status.local.sql`（只读Registry授权与当前project/sign任务状态，无DDL/DML/claims/models，结果不含actor/org原值）。Owner：Product Owner回传；需要补齐scope/额度/实际job状态，不能盲重试付费请求。

`OBSERVED`：同一SDK与scope五次只读探针，前台yield30000连续5/5HTTP200（exit0，10.35s）；后台yield1000前2次200、后3次HTTP0/无有效数组（exit0，探针没有cloudwrite）。`INFERRED`：问题与后台执行环境/连接延续有关，不证明具体网络权限机制；不能把重启/初次READY当作修复。新增用户自启 `scripts/cleanup/start-worker.command`，只读queuecheck后执行现有scopedworker；用户可在自己的正常终端运行以继续定位，非自动安装服务/开机自启/云端部署。脚本zsh语法检查exit0，未代用户执行付费任务。

`OBSERVED`：Chrome现有用户页最初显示processing/Refresh，点击Refresh只读不变；HMR后出现AUTHENTICATION_REQUIRED trace e3a01db8-8441-4cd8-9d94-92a57d2a71c7，未绕过认证或提取cookies。尝试直接导航同源只读API被浏览器阻止后立即停止并关闭该临时tab，未绕过该限制。需要用户确认登录态或重登，不能推断必然登录过期；未运行Playwright本地E2E。

前端真实缺陷：busy分支覆盖读取失败和120次等待上限提示，catch停止轮询且单次load无deadline。修正为同一布局显示读取/等待反馈，已知pending有限重试只读、15秒请求deadline/abort/迟到响应拒绝；保留用户已授权自动DETECT→GENERATE意图，读取错误和Refresh不冒充取消，也不重复模型提交。子智能体最初清除读失败时的intent被主线审查拒绝，新增实际poll+flow续接回归后移除该错误。

主线当前diff验证：定向status/canvas/automatic-flow20/20、exit0；完整Web110文件/705passed、2既有人工云端门未运行，exit0（10:38:29，3.40s）；tscexit0；格式/diffcheckexit0。Agent提供红→绿：初始8fail，意图续接2cases，hang-read3fail→通过。既有lint缺react-hooks、DBProjectcomposition失败仍未修复。当前状态IN_REVIEW/blocked evidence（非DONE）；核心真实Cleanup效果与恢复不能声称完成。

## 历史：本人不限时 worker 初次就绪（2026-10-13）

`OBSERVED（负责人回报）`：修正版迁移与本人授权转换已执行；代理未执行云端DDL/DML/config/Auth写。根据该回报，本地ignored `.env.local`仅更新workerflag1、NO_EXPIRY1、EXPIRES_AT为空；startsAt仍为2026-10-11T09:11:43.863Z，身份/密钥不变、未输出。该回报不等于独立Registry读取或DB并发/RLS验收。

`OBSERVED（主线当前diff实测）`：`node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --check-queue --evaluation` exit0、QUEUE_CHECK_OK、HTTP200、有效空数组，trace fe53fe5e-51ab-4114-8be1-23bc101b78c8。随后同env `--run --evaluation`实际进程session7706返回WORKER_STARTED及WORKER_READY、HTTP200、transportCode/databaseCode null，trace28304c6b-c54e-47d3-b3cc-d71816bb33aa；后续两次轮询进程仍运行，无新增错误。不是--once，不扫描旧全局队列。CLI测试18/18、exit0；ignored状态验证通过。权限受限的首次curl返回000不能判定服务停机；批准的只读curl访问http://localhost:3000/projects返回200、exit0，已有应用服务无需另起。

限定本人评测执行器现在可接收用户主动提交的新任务；不声明图像效果、持久Apply/Original或所有UI状态已验收。没有代理提交测试照片、付费评测、Playwright、安装依赖、commit/push或新SQL。保留累计provider预留US$5、已用次数与费率复审门。本地进程依赖当前主机/运行会话，不是云端常驻部署；用户应刷新已登录编辑页自行点击Cleanup测试。Owner：Product Owner实测效果与恢复；Tech Lead复核真实DB权限/并发/预算/模型与视觉门。当前功能仍IN_REVIEW。

## 历史：不限时评测接线与 SQL 前滚修正（2026-10-12）

`OUR DESIGN / PO 已确认并行执行`：取消24小时到期，保留原 startsAt、本人/组织、新任务边界与累计US$5预留额度，不清零已用次数。仅显式 expiresAt=null、mode=BUDGET_BOUNDED 才允许，Registry 的 priceReviewAt 仍阻止未经复审的费率变化；不是批准 pending 模型进入生产。

`OBSERVED`：三个子智能体分别拥有 SQL、应用 helper、CLI 诊断，主线整合/验证。用户执行初版 SQL 回报42601；原因是PL/pgSQL IF条件中4处未加括号的CASE表达式。schema66已修正，失败的110000 migration保持原hash，不可重跑或blindpush。当前仅执行新 `20261012130000_cleanup_budget_evaluation_parser_fix.sql`（SHA256 `9ec249c75dd90ef7386c8767b9fbb1e31bf468ec87641de448f5e29b0874656a`），然后执行ignored `owner-no-expiry.local.sql`；代理没有云端写。Owner：Product Owner手工执行/回传；本地无PostgreSQL编译器，静态语法guard不能替代真实编译。

`OBSERVED`：安全CLI新增 `--check-queue --evaluation`，只读单次scoped pending、15秒超时、脱敏白名单错误码、不会claim/runtime/model；真实运行首次有效队列后才发WORKER_READY。主线临时仅对只读子进程开启no-expiry解析，nonTTY trace `9b0ed7f4-cc00-429c-8f8a-81190a3e4dcd` 与TTY trace `66fae665-98c2-45b3-8e6c-f9881630ecb0` 均QUEUE_CHECK_OK、HTTP200、pendingCount0、exit0。该证据证明当前两种运行方式能连接，不证明云端不限时授权已生效，也不解释历史PTY失败；CLEANUP_WORKER_ENABLED仍0，尚未重启执行器。

当前 diff 主线实测：Web全量 `node node_modules/vitest/vitest.mjs run apps/web` 109文件/691通过、2既有人工云端门未运行，exit0（20:55:33）；定向scope/provider/worker/runtime86/86、exit0；Web tsc exit0；CLI18/18、exit0；新SQL合同9/9、exit0；migration validator exit0；Prettier/scoped diff check exit0。全DB静态套件148/149、exit1，既有Project dual-entry composition失败（project-migration-composition.test.mjs:43），日志 `/private/tmp/cleanup-noexpiry-db-tests.log`，未放宽或跳过。ESLint仍缺既有react-hooks插件，exit2。首次agent用pnpm exec意外触发依赖自动检查后已中止；不能确认当前lockfile修改来源，保留不回滚，后续全部直接运行现有Node入口。主线第一次误把shell Prettier wrapper传给node的命令exit1，随后正确执行wrapper格式检查exit0。

未闭合：云端SQL编译/权限/并发和本人转换、常驻WORKER_READY、真实检测/生成/Apply/Original效果与视觉PO验收。无自动付费测试、Playwright、Docker或新供应商；状态IN_REVIEW，不能声称所有擦除功能已正常。

## 历史：运行核验与到期状态（2026-10-12）

`OBSERVED`：负责人返回 startsAt=2026-10-11T09:11:43.863Z / expiresAt=2026-10-12T09:11:43.863Z，已同步本地环境。只读诊断使用实际 CLI 的 TS loader、相同 SDK 与 scoped discovery，返回 sdkStatus=200 / workerListOK=true / pendingCount=0 / exit 0；没有 claim、模型调用或云端写。实际 PTY 90393 返回 WORKER_STARTED 后仍重复 CLEANUP_QUEUE_FAILED；该运行与只读诊断的差异尚未定位，不得把启动日志当作接通证据。SIGINT 工具两次审批超时，不能声称已证实该进程停止。

`OBSERVED`：2026-10-12T10:15:52Z 已超过有效期；本地 CLEANUP_WORKER_ENABLED 已改为 0，新启动关闭，原 CLI 在下一次队列循环按既有到期检查退出。CLI 测试 `node --test scripts/cleanup/run-worker.test.mjs` 4/4、exit 0；此结果不证明常驻连接或模型效果。用户随后要求取消时间限制，当前仅提出“不限时、限定本人、累计 $5、保留费率审核且不清零额度”的设计，尚未实施。Owner：主线诊断常驻连接 / Product Owner 确认新的评测约束；下一动作：设计确认后增加前滚 SQL 与无到期范围测试，SQL 仍由负责人执行。无付费评测、Playwright、新供应商或自动云端配置。

## 历史：CLEANUP_EVALUATION_WINDOW_INVALID 配置修正（2026-10-11）

用户回报 owner 配置失败于函数 line 5。`OBSERVED`：本地范围检查 startOlderThanFiveMinutes=true、startInFuture=false、endExpired=false、windowOver24Hours=false、windowHours=24；部署事实源函数拒绝开始早于 now()-5min。根因是代理把生成时刻的固定 timestamp 放入人工执行文件，用户执行延迟导致时间窗拒绝，不是账户、key 或 migration 缺失。

仅修改 Git 忽略的 owner 配置文件：开始和结束均使用数据库执行时 `date_trunc('milliseconds',now())`，CTE MATERIALIZED 保证配置函数调用一次；只返回 startsAt/expiresAt，两列不含账号、组织或 key。没有修改已部署 schema/migration，也没有放宽 5 分钟/24h/预算/身份准入。此为人工配置产物修正，无生产代码变更；本地静态检查不能证明 SQL 在云端执行通过，仍由用户执行并回传两列时间后验证。

`OBSERVED`：PTY session 51648 接收 SIGINT、exit 0；`.env.local` CLEANUP_WORKER_ENABLED 从 1 改为 0，其它凭据和身份保留。**当前 worker 已暂停，不再宣称运行或 Cleanup 已可用。** Owner：Product Owner 执行修正文件；主线收到两列时间后只在本地同步范围、恢复 flag、启动 scoped worker，再只读核验连接。错误 SQL 事务未成功的报告不等于已授权模型；无付费测试/云端写/新迁移/Playwright。

## 历史运行状态：本地 worker 已启动（2026-10-11）

`OBSERVED`：用户报告 64/65 SQL 已执行并提供评测邮箱后，使用服务端凭据只读匹配到唯一账号、唯一合格组织，未输出身份或密钥。Auth/membership/新增 scoped pending RPC 均 HTTP 200；RPC 返回有效数组。没有调用云端配置函数、DDL/DML 或模型。

限定评测 `.env.local` 已通过 apply_patch 写入，原 key 保留；一次性 owner 配置文件 `.scratch/cleanup-sign-removal/owner-config.local.sql` 含私有身份，已 git-ignore，不进入源码/日志。启动 `node --env-file=apps/web/.env.local scripts/cleanup/run-worker.mjs --run --evaluation`，PTY session `51648` 返回 `WORKER_STARTED/USER_EVALUATION`；后续轮询仍运行、无新增错误。配置有效且未过期，独立只读连接确认 RPC 可用，不证明 pending Registry 已授权。

**worker 进程已启动；Cleanup 模型运行仍等待负责人执行私有文件中的一次评测授权配置，不是另一次 migration。** 文件当前包含与本地完全一致的窗口，须在生成后 5 分钟内执行（既有配置函数限制）；若过期由代理刷新本地范围和该文件，不改已部署 schema。不调用全局队列、不补跑旧任务。Web dev 服务需加载新环境，用户刷新后实测。用户先前禁止 Playwright，未运行；模型效果/真实 Apply/Original、RLS/Storage/DB 并发及视觉门仍未验证。

Owner：Product Owner / Tech Lead；下一动作：手动配置授权，用户自行点击 Cleanup 测效果。本地 worker 随终端/主机结束停止，最长 24h 窗口后退出，不宣称云端常驻部署或整个功能验收通过。

## 历史：本人 pending 评测接线与启动前置（2026-10-11）

PO 已批准仅本人主动点击的 pending 模型评测例外，并授权启动 worker；正式审批门不改变。本节替代更早记录中“必须先批准正式模型才能自行测试”的阻断。主线与已有 cleanup_schema agent 分工：主线实现，子智能体只读审查 SQL/权限/锁与边界，没有并行云端副作用。

- `OBSERVED`：新增 scope helper 与测试；HTTP 使用已验证组织/actor、provider/worker 对所有 profile 校验同一 scope；evaluation CLI 拒绝缺失身份或不匹配参数。运行时只调用新 scoped discovery/claim，保持旧生产 path。
- `OBSERVED`：追加 64/65 + 20261011160000 migration，严格机械 composition。owner-only 配置最长 24h、新任务、每 route 5 次；不修改 pending/evaluated_at。第 5 次耗尽后 expired RUNNING 的恢复合同先红 1/2，修正后绿 2/2，不重试付费请求。独立 agent 复核当前恢复/权限/预算未发现静态阻断。
- `INFERRED`：SQL Registry 行锁及 count 对同 route 限额串行化、租户拒绝、版本幂等和恢复；没有 PostgreSQL/云端行为证据，静态测试不等于 integration 通过。
- `OUR DESIGN`：保守总 provider 预留上限 $5；当前模型配置用于用户效果验证，不是 primary/fallback 批准或实际账单。

当前 diff 实测：

| 检查                                                                                                                                                                                                                 | 结果                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node node_modules/vitest/vitest.mjs run apps/web`                                                                                                                                                                   | 109 文件通过，682 tests 通过；2 个既有人工云端门保持未运行；退出 0（16:00:14，6.14s）                                                                             |
| `node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json`                                                                                                                                            | 当前 diff 退出 0                                                                                                                                                  |
| apps/web 限定 scope/HTTP/worker/provider/runtime/server-dependencies `eslint --max-warnings=0`                                                                                                                       | 退出 0                                                                                                                                                            |
| `node --test scripts/cleanup/run-worker.test.mjs scripts/db/cleanup-evaluation-schema-contract.test.mjs scripts/db/cleanup-detection-registry-contract.test.mjs scripts/db/cleanup-session-schema-contract.test.mjs` | 15/15，退出 0；无云端/模型请求                                                                                                                                    |
| `node scripts/db/validate-migrations.mjs`                                                                                                                                                                            | 退出 0                                                                                                                                                            |
| `node scripts/cleanup/run-worker.mjs --check`                                                                                                                                                                        | 退出 0，只加载真实模块，不连接队列或模型                                                                                                                          |
| 完整 DB 静态门                                                                                                                                                                                                       | 139/140，退出 1；唯一既有 Project composition 失败 `project-migration-composition.test.mjs:43`，未修改或跳过；日志 `/private/tmp/cleanup-evaluation-db-tests.log` |
| 新 migration SHA256                                                                                                                                                                                                  | `f55b8177d90a360a8268607a5a99e1ae30393150e4f81387d5c272130af58bd3`                                                                                                |

未闭合：**worker 尚未启动**。Owner：Product Owner / Tech Lead；解除条件：负责人执行新增 migration 并手动配置 Registry scope，确认当前登录身份，在 Git 忽略的 `.env.local` 配置完全相同的 scope，重启 Web 并启动 scoped worker、核验限定队列 RPC 可用。材料见 [cloud-runbook](cloud-runbook.md)。已执行 62/63 仅为用户报告，尚无独立 catalog/运行证据；未运行真实模型/Storage/跨租户 DB 集成或视觉评测，不宣称所有功能正常、DONE 或 worker 可用。

以下保留较早阶段的历史证据；审批阻断以本节为准。

## 13:20 当前补充 diff：主按钮自动推进与灰色诊断

- `OBSERVED`：用户要求主按钮自动擦除、箭头独立打开修复；当前本地两把 provider key 已配置，但 worker/UI 开关未设置。已去除误导的 manual cleanup 提示；不可用原因即使下拉关闭也可读。不能把开关缺失归因于用户未手工框选。
- `OUR DESIGN`：唯一非歧义目标由本次明确点击的 DETECT job 自动推进 GENERATE/REFINE；无当前 intent、历史 job、失败/取消、新 revision、照片变化与卸载不得自动调用。Apply/Discard 仍由用户确认，紧凑地显示在画布状态区；不打开修复对话框。测试先经历缺模块失败，再经历 stop stub 的 4/5 失败，再最小实现 5/5。
- `OBSERVED`：原 Registry 检测候选不支持 structured outputs；新增 pending 候选前滚 63，不修改用户已执行的 62。官方能力兼容不是质量/账号验证，费用/限额留空待审核。

| 当前命令                                                                                                                                  | 结果                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `node node_modules/vitest/vitest.mjs run apps/web`                                                                                        | 108 文件、673 tests 通过；2 个既有人工云端测试按原门未运行；退出 0，13:20:26，4.02s   |
| `node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json`                                                                 | 退出 0                                                                                |
| 在 apps/web 运行 eslint，限定 cleanup-controls-session.tsx、cleanup-controls.tsx、cleanup-automatic-flow.ts 与其 test，`--max-warnings=0` | 退出 0                                                                                |
| `node --test scripts/db/cleanup-detection-registry-contract.test.mjs scripts/db/cleanup-session-schema-contract.test.mjs`                 | 9/9，退出 0；仅 SQL 文本/机械 composition，不是 PostgreSQL 行为                       |
| `node scripts/db/validate-migrations.mjs`                                                                                                 | 退出 0                                                                                |
| `node --test scripts/db/*.test.mjs`                                                                                                       | 137/138，退出 1；唯一原有失败仍是 project-migration-composition.test.mjs:31，不改测试 |

未通过项：实际模型检测/补全/还原/刷新与上下游 UI、SQL/RLS/Storage、五视口和点击交互未验证。Owner：Tech Lead / Product Owner；影响：Cleanup 真正可用与完成均不可宣称。下一动作：负责人执行新前滚 63，提供三条路由真实评测及 UI 验收/配置证据并部署 worker，然后用户测试效果。当前不运行付费评测、Playwright 或云端写。

### 用户回报执行 63，要求启动 worker 自行评测

- 用户回报已执行 SQL，并明确要求启动 worker、自行评测；不视为已通过模型固定评测或 UI 验收，也不生成虚假 evaluated_at。
- 本轮 presence-only 检查四个服务端凭据存在，两个运行开关仍未设置；没有输出值。CLI 2.98.2 的只读 Registry 检查退出 1：本地未 linked，无法确认远程当前路由。未 link、未执行云端写、未启动 --run、未调用模型。
- 代码与 SQL claim/provider 均要求 APPROVED + 有效 evaluated_at，pending 候选不能实际执行；仅启动进程不会让 Cleanup 可评测。当前阻断 Owner：Product Owner / Tech Lead；下一动作：确认是否明确批准“仅用户手动评测的 pending 模型运行”例外，再单独建立评测准入契约（不伪造正式批准、不扩散到其他用户、不自动清理历史队列）；既有生产审核门保持原状。

## 三方核对

| 依据 / 标签                                                                         | 当前实现与证据                                                                                                                                                                                                                                     | 尚未验证                                                                                       |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| OBSERVED：用户上传 Cleanup/Original、小型下拉与前后照片样图；既有 Mockup 编辑页参考 | 沿用整页真实照片、紧凑顶栏与 `1ft grid`；增加真实双图竖分割线，触控/键盘位置纯函数及静态组件测试                                                                                                                                                   | 五视口、遮挡、焦点、console、真实图片 golden；本轮禁止 Playwright，不能以 SSR 测试冒充视觉验收 |
| OUR DESIGN：用户最新要求全部自动识别，无手工框选                                    | 活跃编辑器仅挂载 AutomaticCleanupOptions；首次图像模型检测、唯一非歧义目标自动载入，多个/歧义目标仅确认候选；自动修正输入当前结果与冻结基线。客户端手工 polygons 被拒绝；GENERATE/REFINE 用 detectionJobId/candidateId，SQL 从当前持久化检测取区域 | 实际模型定位成功率、修补质感、漏检误检；不承诺任意照片必成功                                   |
| 仓库 mockup-pipeline spec、ADR-0006、SECURITY/RELIABILITY                           | 不可变 session baseline/version，租户/actor/key/revision，有限单次 submit、超时、lease、迟到/取消/还原、keep 优先、无损 PNG、区外零 RGBA 差；新增 ADR amendment                                                                                    | 真实 PostgreSQL RPC/RLS/并发、Storage、实际付费 receipt；mock 合同不是这些证据                 |
| 仓库 upstream/downstream 不变量                                                     | Apply 才选活动底图，Original 恢复首次 Cleanup 前版本；只重算当前 Concept/Mockup 草稿摘要，浏览器本页/跨页失效通知与 focus refetch；Survey 原图、测量、照片计数及已发布冻结内容不改                                                                 | 真实上下游 UI/刷新/重新登录/发布版本 hash 核验                                                 |

## 当前可重放本地证据

| 命令                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 结果                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node node_modules/vitest/vitest.mjs run apps/web`                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 107 文件通过；668 tests 通过；2 个既有人工云端门按原配置未运行；退出 0（10:45）                                                                                                                       |
| `node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json`                                                                                                                                                                                                                                                                                                                                                                                                                              | 退出 0；最终再运行见后续记录                                                                                                                                                                          |
| 在 apps/web 运行 `../../node_modules/.bin/eslint src/lib/projects/cleanup-session-*.ts src/lib/projects/cleanup-processing*.ts src/lib/projects/cleanup-background*.ts src/lib/projects/project-artifacts-events*.ts 'app/projects/[projectId]/mockups/new/cleanup-automatic-options.tsx' 'app/projects/[projectId]/mockups/new/cleanup-controls-session.tsx' 'app/projects/[projectId]/mockups/new/cleanup-controls.tsx' 'app/projects/[projectId]/mockups/new/cleanup-ui-model.ts' --max-warnings=0` | 退出 0                                                                                                                                                                                                |
| `node --test scripts/db/cleanup-session-schema-contract.test.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                                      | 7/7，退出 0；仅 SQL 静态/composition，不是 PostgreSQL 编译                                                                                                                                            |
| `node scripts/db/validate-migrations.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 退出 0                                                                                                                                                                                                |
| `node --test scripts/db/*.test.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 135/136，退出 1；原有 Project dual-entry migration composition mismatch，`project-migration-composition.test.mjs:43`；未改、未跳过、未放宽                                                            |
| `node --test scripts/cleanup/run-worker.test.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 3/3，退出 0；默认不启动、无凭据模块 check、无授权 --run 拒绝                                                                                                                                          |
| `node scripts/cleanup/run-worker.mjs --check`                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 退出 0；实际 provider/runtime/worker 可加载，无网络/队列调用                                                                                                                                          |
| 在 apps/web 运行 `NEXT_DIST_DIR=.next-cleanup-build NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next build`                                                                                                                                                                                                                                                                                                                                                                              | 退出 0，生产编译/生成完成，包含新 cleanup-session route；**内置 ESLint 报缺少 eslint-plugin-react-hooks，不能标全量 build gate PASS**。新 dist include 自动添加后只撤回该新增行，保留原 tsconfig 修改 |

新功能 red→green 已实测：schema 未建立 0/5；provider 缺实现 0/39；取消目标/prompt 5/7→7/7；活动 Concept 清理 31/32→32/32；Apply 后继续对比 6/7→7/7；新自动检测契约 8/10→10/10；双图修正 provider 39/40→40/40；worker 双图修正 24/25→25/25；新 generation HTTP 7/8→8/8；事件模块 missing→2/2。协议测试使用合成像素/受控 fetch，无实际 API 调用。

## 接线与风险门

| 未通过项 / Owner                                         | 影响                                                          | 解除条件与下一动作                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 新 SQL 人工执行与真实 P0 合同 / Tech Lead                | 未证明生产持久化、RLS、幂等、取消/迟到并发及真实关联          | 依 cloud-runbook 审查 dry-run 清单和 hash，手动 forward migration，回传去敏 catalog/行为证据；失败用新迁移前滚                                |
| 模型凭据、registry 和独立 worker / Tech Lead + Imaging   | 生产图像检测/补全尚不可运行；不能凭 key 自动批准 pending 路由 | 配置服务端 key、目的正确的视觉模型与有界 request_limits；固定评测与许可/费用审批后手动批准；部署 worker。用户自行效果测试需遵守同一生产评测门 |
| 视觉与真实操作 / Product Owner + Frontend                | 没有五视口/实际触控/焦点/截图或重新登录证据                   | 获准后执行 UI/真实授权流程；目前继续遵守“不运行 Playwright”                                                                                   |
| 内置 build lint plugin 缺失 / Workspace tooling owner    | 编译退出 0 不代表全量 lint 成功                               | 核对既有锁文件/依赖解析，修复工具链后重新 build；不加 ignoreDuringBuilds，不新增依赖掩盖                                                      |
| 既有 Project migration composition 失败 / Database owner | remote push 清单不可盲推                                      | 核对既有已部署事实与 schema；不得修改 deployed migration 或伪造 history；独立前滚解决后重跑完整 DB 静态门                                     |
| 独立代码审查 agent 额度不可用 / Tech Lead                | 只有主线代码/合同审查，不宣称独立审查通过                     | 后续可用时审查当前 diff；主线已核对取消 job scope、检测来源、Apply pointer、原图保护、无 client mask、单次提交、未批准门                      |

数据库材料与服务端配置见 [cloud-runbook](cloud-runbook.md)。所有生成结果是合理视觉补全，不是恢复被遮挡历史事实。无效输入、模糊目标、供应商失败、QA 不合格必须保留活动原图并明确失败，不能用假成功、手工选区或无限重试代替自动识别。

# 2026-10-21：3000 基线内联执行路径

`OBSERVED`：3000 的真实 Mockup 页面已通过 Chrome 登录态打开（Project 11 / Sign 4 / Survey photo 38）。Cleanup 仍显示 `CLEANUP_MODEL_NOT_APPROVED`，旧任务显示 `CLEANUP_PROVIDER_TIMEOUT`；本轮没有发起 Gemini 请求或写云端数据。

`OUR DESIGN`：为复用当前 Cleanup Session 表与 RPC、同时去掉 Web 请求以外的独立 worker 进程依赖，Cleanup 命令创建 DETECT/GENERATE/REFINE job 后，由同一 Node API 请求调用现有 worker runtime 领取并处理；DB lease 仍负责与外部 worker 并发时的单次领取，任务重放仍沿用原 idempotency key。Route 最大执行时长设为 300 秒。没有新增 migration 或云端操作。

`OBSERVED（本地）`：`pnpm --filter @signflow/web exec vitest run src/lib/projects/cleanup-session-http.test.ts` 9/9 通过，`pnpm --filter @signflow/web typecheck` 退出 0。页面复查仍被 Registry 状态挡住，因此真实模型调用、清理前后图、Apply/Original 尚未验证。Owner：Tech Lead；下一步是在现有模型评测资格满足后从 3000 页面触发一次完整识别→生成→Apply/Original 验收。

## 2026-10-21：3000 基线前端预览与超时诊断

`OBSERVED`：3000 页面显示临时 Gemini 预览入口后，触发了一次当前 Sign 4 照片预览。页面持续忙碌超过 300 秒，未展示结果；原 Survey 照片仍显示。随后关闭了本轮新开的浏览器标签，未重试。因为没有 API 响应或服务端阶段日志，无法判断请求停在原图读取、访问/工作区校验、Gemini 检测、Gemini 补图或响应传输，也无法判断 Google 是否已经处理或计费。

`OUR DESIGN`：临时路径在当前页面内展示候选，只通过现有只读身份、membership 和照片工作区校验；不调用 Cleanup 命令、不写 Cleanup session/history、不改数据库 schema。Gemini 仅做一次检测与一次补图，客户端超时后保留原图。QA 逐像素复合保证掩码外像素不变。

`OBSERVED（本地 diff）`：增加检测能力与生成能力分离的预览模式条件、原图读取 30 秒期限、预览请求 280 秒期限及对应阶段提示；请求期限 2/2、Cleanup 定向用例 24/24、全 Web 114 文件 / 780 tests 通过，2 个既有 cloud tests 跳过；typecheck、定向 ESLint、`git diff --check` 均退出 0。一次真实请求没有可验证结果，因此 Cleanup 核心功能仍未验收。Owner：Tech Lead；下一动作：核实 3000 服务请求边界与当前进程状态，再决定是否安全发起一次新的真实预览；须获得可见前后图并验证原图、区外像素与 Apply/Discard 后才可判通过。

### 继续核验：3000 基线与双阶段期限（2026-10-21）

- `OBSERVED`：回退点为 `ede3d46 chore: checkpoint port 3000 application baseline`；当前 Chrome 的 3000 标签仍指向 Project 11 / Mockup / Sign 38。
- `OBSERVED`：该标签显示 `Loading project photos…`；本地 `GET http://localhost:3000/api/health` 被拒绝连接（HTTP 000），表明当前没有可访问的 3000 服务。两次申请仅绑定 `127.0.0.1:3000` 的启动权限均在自动审批期限内未完成，未绕过权限流程，也未发起第二次 Gemini 请求。
- `OBSERVED`：新增 provider 超时回归用例先失败（旧默认 180 秒在 120 秒边界未结束），将检测与补图各自期限设为 120 秒后通过。两阶段合计最多 240 秒，落在浏览器 280 秒与 API route 300 秒期限内。
- `OBSERVED`：当前 diff 实测 `pnpm --filter @signflow/web test` 为 114 文件通过、2 个既有 cloud tests 跳过，781 tests 通过、2 skipped；`pnpm --filter @signflow/web typecheck`、Cleanup 定向 ESLint（`--max-warnings=0`）及 `git diff --check` 退出 0。
- 未闭合：没有可见 Gemini 成果、前后图或实际页面交互证据，Cleanup 核心功能仍未验收。Owner：Tech Lead；解除条件：可在当前运行环境访问 3000；下一步恢复页面并进行浏览器检查，再评估首个未返回 Gemini 请求是否已结束，避免重复调用或重复计费。

## 2026-10-21：3000 基线移植 v2 识别与擦除核心

`OBSERVED`：实现基于回退点 `ede3d46 chore: checkpoint port 3000 application baseline`。只移植 v2 的纯图像合同、Gemini provider 和像素算法到 `apps/web/src/lib/projects/cleanup-v2-core/`；没有移植其 HTTP、DB/RPC、预算/注册或持久化流程。临时预览继续通过现有登录态、membership 与照片工作区校验，结果只留在页面状态。

`OUR DESIGN`：预览并行运行三次 Gemini 识别；每次候选先过置信度、歧义和最大覆盖率校验，再选有效轮廓中面积最大的完整招牌。随后从遮罩外采样 RGB/纹理，将样本和场景上下文加入 Gemini image fill 提示；生成结果只在服务器端扩展遮罩内进行色调/颗粒校正与合成，并计算 seam/tone/texture 分数。每次预览仅执行一次补图。仅当本地开发环境存在 Gemini key 时显示该临时路径，不再依赖 worker 开关；生产环境仍关闭。

`OBSERVED（当前 diff 实测）`：核心集成测试先红（旧实现只发一次检测，无法处理 v2 多检测协议），替换后 Cleanup 预览相关用例通过。全 Web Vitest 114 文件通过、2 个既有 cloud tests 跳过，784 tests 通过、2 skipped，退出 0；`pnpm --filter @signflow/web typecheck` 退出 0；改动文件 ESLint `--max-warnings=0` 退出 0；`NEXT_DIST_DIR=.next-cleanup-build NEXT_TELEMETRY_DISABLED=1 pnpm --filter @signflow/web build` 退出 0；`git diff --check` 退出 0。Next build 自动将临时 build types 目录加入 `apps/web/tsconfig.json`，已撤销该构建器改动，只保留原配置。

`OBSERVED（前端运行限制）`：以工作区当前基线启动 `pnpm --filter @signflow/web exec next dev --hostname 127.0.0.1 --port 3000` 失败，系统返回 `listen EPERM`；此前该端口健康检查也是连接拒绝。因此未验证 3000 浏览器按钮、前后图和应用/Discard 交互。未发起新的 Gemini 请求，也未执行云端数据库写入。先前超过 300 秒的 Gemini 预览请求仍无可判定服务端/供应商结果；本轮没有重试以避免重复请求或重复计费。

状态 `IN_REVIEW`：v2 核心已在当前本地预览代码路径接线并通过自动验证，真实 Gemini 结果和可见页面验收未完成。Owner：Tech Lead；解除条件：3000 在可绑定本地端口的运行环境启动后，登录到 Project 11 / Sign 38，运行一次预览，检查招牌范围、区外像素、前后对比及 Apply/Discard；完成前不声称端到端验收通过。

## 2026-10-21：3000 页面照片读取停滞诊断

`OBSERVED`：Chrome 当前登录态的 3000 页面 URL 为 Project 11 / Sign 38 Mockup；截图与可访问性树显示应用壳层正常，但主体一直显示 `Loading project photos…`。当前没有错误提示。Chrome 控制台无 warn/error。通过 Chrome 控制台自动化读取 DOM、刷新后的截图等操作超时；浏览器中已发生的页面读取没有触发 Cleanup/Gemini。

`INFERRED`：页面状态由 `loadMockupWorkspace()` 的只读 fetch 驱动，原请求无 abort signal 与 deadline；只要 Mockup API 请求不返回，UI 就会永久停在 Loading。已观察到的空加载与该实现相符，但远端 API / Supabase 请求本身的停滞阶段尚未定位。

`OUR DESIGN`：给照片 workspace 只读加载添加 30 秒请求 deadline，并让页面卸载/重试时 abort 前一请求；deadline 到期显示明确的 `MOCKUP_WORKSPACE_TIMEOUT` 与原有 Retry 按钮。它只结束浏览器等待，不写 Cleanup、项目或数据库数据。

`OBSERVED（当前 diff 实测）`：新客户端测试先失败（旧请求 30 秒后仍未结束），实现后通过。全 Web Vitest 115 文件通过、2 个既有 cloud tests 跳过，785 tests 通过、2 skipped，退出 0；TypeScript `--noEmit`、改动文件 ESLint `--max-warnings=0` 和最新 Next production build 均退出 0；`git diff --check` 退出 0。Next build 自动改写 `apps/web/tsconfig.json` 的临时 types include，已移除此构建器产生的行。

`OBSERVED（仍未完成的前端验收）`：3000 的登录态页面加载项目照片仍未成功，自动化刷新与新页导航在 CDP 阶段超时；`curl http://127.0.0.1:3000/api/health` 在 shell 网络隔离中连接失败（HTTP 000）。本地 `lsof` 仅证明 `node` PID 87056 在 `apps/web` 目录持有 TCP 3000 listen socket，不能证明该进程可响应 HTTP。未发起 Gemini 付费请求，未写数据库。状态保持 `IN_REVIEW`；下一步需让 3000 API 可响应，再验证真实照片载入、Cleanup 入口、预览前后图及临时 Apply/Discard。

## 2026-10-21：恢复 v2 的质量引导二次补图

`OUR DESIGN`：将 v2 的照片相对 seam/tone/texture 阈值、首次补图缺陷提示和最多两次生成/选优逻辑接入临时预览。第二次请求复用相同检测多边形、遮罩与周边采样，只将上次实测缺陷加入提示；两次都无法达标时返回得分较好的结果，并向页面报告 `withinLimits=false` 供人眼复查。检测上限 120 秒，单次补图 70 秒；最坏模型时长 260 秒，低于浏览器预览请求 280 秒和 API route 300 秒期限。

`OBSERVED（当前 diff 实测）`：新回归先红，原路径仅发送 3 次检测和 1 次补图；完成质量重试后可观察到第二次补图携带第一次测出的 defect。全 Web Vitest 115 文件通过、2 个既有 cloud tests 跳过，785 tests 通过、2 skipped；TypeScript build 检查、改动文件 ESLint、最新 production build 和 `git diff --check` 均退出 0。Next build 自动添加的临时 types include 已从 `apps/web/tsconfig.json` 清除。

`OBSERVED（尚未完成）`：真实 3000 登录态页面仍停在照片加载态；刷新/访问由 Chrome CDP 超时阻断，shell 无法访问本地监听端口。未触发 Gemini、未写云端数据库、未声称视觉擦除通过。Owner：Tech Lead；下一动作：让 3000 API 与 Chrome 控制恢复后，验证照片加载与 Cleanup 按钮，并在一次受控预览中检查识别轮廓、真实前后图、质量提示及页面内 Use/Discard。

## 2026-10-22：3000 页面实测 v2 识别与擦除

`OBSERVED`：回退基线仍为 `ede3d46 chore: checkpoint port 3000 application baseline`。授权启动本地 Next dev server 后绑定 `::1:3000`，保留浏览器原 `localhost` 登录态；Project 11 / Sign 4 / photoVersionId 19 页面加载成功。项目 workspace、Cleanup session、照片读取请求均返回 200。服务继续运行在 `http://localhost:3000`，Chrome 页面保留当前本地预览。

`OBSERVED`：第一次预览因原图由跨域签名重定向提供，浏览器 fetch 在读取期限内失败，尚未发出 Gemini 请求。加入现有 membership、项目归属和可读历史照片校验之后，同源 `?download=1` 图片流工作；真实存储读取耗时约 30–48 秒，因此原图读取 deadline 从 30 秒提高到 90 秒。该路径限制为不超过 12 MiB 的 JPEG/PNG/WebP，`private, no-store`，普通图片显示仍使用原签名重定向。

`INFERRED`：服务端本次成功前，首次 Gemini preview 返回 `DETECTION_FAILED`；代码对照 v2 发现当前实现额外发送了 `thinkingBudget: 0`，而 v2 默认省略该字段，且 v2 注释指出部分模型会拒绝它。移除强制 thinking 配置后，本次真实请求成功；因此该差异是前一次失败的最可能原因，但前次 provider HTTP 子状态未被保留，不能当作直接观察到的 400。

`OBSERVED（Gemini 与前端）`：一次真实 `POST /api/projects/11/mockup/cleanup-preview` 返回 200，服务器耗时 84.6 秒。页面识别标签为 `Taco Bell`、置信度 95%，呈现 Before/Candidate 分屏；候选移除了店面招牌。页面质量提示为 `The seam or texture score needs visual review`，故候选只供人工目视复核，不能标记为自动 QA 达标。点击 `Use preview` 后，页面明确显示 `Applied to this mockup page only. It is not saved to Cleanup history.`；没有调用 Cleanup 命令、写入 Cleanup 历史或持久化图片/数据库。原 Survey photo 保持不变。

`OBSERVED（当前 diff 实测）`：新同源照片流测试先红（旧 handler 返回 307，测试要求可读取的 200），实现后通过；检测请求合同测试先红（请求中含 `thinkingConfig.thinkingBudget=0`），移除后通过。`pnpm --filter @signflow/web test`：115 个文件通过、2 个既有 cloud tests 跳过，786 passed / 2 skipped，退出 0。`pnpm --filter @signflow/web typecheck`、Cleanup 定向 ESLint `--max-warnings=0`、`git diff --check` 退出 0。`NEXT_DIST_DIR=.next-cleanup-build NEXT_TELEMETRY_DISABLED=1 pnpm --filter @signflow/web build` 退出 0。构建器把 `.next-cleanup-build` 类型路径写入 `tsconfig.json` / `next-env.d.ts`；已清除这两项构建产物改动并保留 dev 路径。

`IN_REVIEW`：当前 diff 已证明登录页面上的真实 Gemini 识别、图像补全、前后对比和页面内应用动作；未证明持久化 CleanupVersion、Reload 后保留或自动 QA 达标。Owner：Tech Lead / Product Owner；解除条件：Product Owner 对候选视觉质量书面验收；持久化仍沿现有 Cleanup session 公共流程处理，本次未执行云端数据库写入。

## 2026-10-22：QA 失败候选的人工复核门

`OBSERVED（v2 对照）`：v2 的 `contract.ts` / `pixels.ts` 与当前移植核心一致；本次实际候选 QA 未达 seam/texture 自动阈值。此前本地预览把该候选硬编码为 `qaPassed: true`，而状态文案却提示需要目视复核。

`OUR DESIGN`：候选通过自动 QA 时可直接页面内预览/采用；未通过或缺少明确 QA 结果时，仍显示真实前后图供人检查，但“Use preview”保持禁用，直到用户明确点击 `Confirm visual review`。确认仅放行本页临时预览，不写 Cleanup 历史或项目资产；真实 Cleanup Apply 仍走现有 session/job/worker/version 公共链路。

`OBSERVED（当前 diff 实测）`：新增候选复核合同与 UI 测试先红：QA 未通过候选被隐藏、也没有人工复核控件；最小实现后定向 12/12 通过。`pnpm --filter @signflow/web test`：115 文件通过、2 个既有 cloud tests 跳过，788 passed / 2 skipped；`pnpm --filter @signflow/web typecheck`、Cleanup 定向 ESLint `--max-warnings=0` 和 production build 退出 0。定向 Prettier 已修正 `cleanup-controls-session.tsx` 格式；build 自动生成的 `.next-cleanup-build` include/type 路径已恢复为构建前配置。

`OBSERVED（3000 前端）`：在登录态 Project 11 / Sign 4 页逐一设置 `1440×900`、`1280×720`、`768×1024`、`390×844`、`360×800`；五个尺寸均能看见 Cleanup，`documentElement.scrollWidth > innerWidth` 为 `false`。页面 console error 为 0；保留一条既有 Next.js LCP 图片 priority warning。截图中检查的是已应用的本页临时候选，未为本次修改重新调用付费模型。键盘焦点、Reduced Motion 和五视口截图文件归档尚未完成，不能据此关闭 UI 验收门。

`IN_REVIEW`：算法核心、真实 Gemini 预览与真实页面显示已验证；自动 QA 失败候选现要求用户明确目视复核。当前还没有 Product Owner 对图像质量和 UI 合同的书面验收；候选仍只在页面内、不跨 Reload 保存，未完成 CleanupVersion 持久化。Owner：Product Owner 验收候选；下一动作：获书面验收后，使用既有 session/job/worker/Storage/Apply 流程验证一次持久识别→补全→Apply→Reload/Restore，不增加数据库结构或代理执行云端写入。

## 2026-10-23：修复前后对比拖动

`INFERRED（缺陷原因）`：旧控件只在 44px 的分隔线自身监听指针事件，且移动时要求该节点报告 `hasPointerCapture(pointerId)`；从图片其它位置开始拖动不起作用，窄目标也容易让用户误以为分隔条失灵。

`OUR DESIGN`：整个对比图接收主指针按下、拖动、抬起、取消和失去捕获事件；按下即按图片内坐标定位，拖动期间在对比图容器上捕获同一指针。保留 slider 键盘操作，触屏横向拖动优先交给 slider，同时保留页面纵向滚动。

`OBSERVED（当前 diff 实测）`：新增指针状态测试先红（`comparisonPointerTransition` 尚不存在），随后实现后通过。`pnpm --dir apps/web test`：115 个文件通过、2 个既有 cloud tests 跳过，798 passed / 2 skipped，退出 0；`pnpm --dir apps/web typecheck`、改动 TS 文件 ESLint `--max-warnings=0` 与定向 Prettier 检查均退出 0。

`OBSERVED（3000 前端）`：当前已显示的 Project 11 / Sign 4 临时候选仍保持在原标签页；slider 键盘操作从 50% 到 55% 再回到 50%，状态可见且候选未丢失。新标签加载了修改后的对比图 CSS（`touch-action: pan-y`、`cursor: ew-resize`），但该标签没有临时候选，且显示既有 `CLEANUP_PROVIDER_TIMEOUT` 状态，因此其中没有可拖动的前后对比控件。原标签为保留未保存的临时预览没有刷新；鼠标拖动新代码尚未在有候选的页面上做浏览器实测，也未为此重复调用付费模型。

`IN_REVIEW`：拖动范围和同指针状态已有自动测试，键盘操作已在 3000 实测；新指针实现的真实浏览器拖动仍待有候选的页面上确认。Owner：Tech Lead；解除条件：当前临时预览可丢弃后刷新 3000，或在已有本页候选时验证从图片左侧拖到右侧能同步移动分隔线；下一动作：验证 `aria-valuenow` 随鼠标/触控更新且释放后停止变化。

## 2026-10-23：同一遮罩修复残留招牌与底部阴影

`OUR DESIGN`：在临时 Gemini 预览上提供二次修复，复用服务端短时保存的检测多边形和原 Survey 照片，不再调用检测模型。`REMOVE_RESIDUAL` 与 `REPAIR_SEAM` 按 v2 的增长策略扩展遮罩（不超过 48 px），重新采样周边并要求 Gemini 去除残余字迹、完整软阴影及其下缘阴影带；区外像素仍必须完全不变。临时 continuation 只保存在进程内 15 分钟、绑定 actor/organization/project/sign/photo，使用后轮换不透明 ID；没有数据库、历史记录或项目资产写入。

`OBSERVED（合成像素测试）`：新测试构造原检测遮罩边缘外一行渐变软阴影。首轮断言发现初始 fixture 的检测轮廓太宽，阴影点已在首轮遮罩内被擦除；调窄测试轮廓后，首轮保留该阴影，同一多边形扩边再将其擦除，且 `outsideChangedPixels=0`。它验证遮罩扩展机制，不代表真实 Taco Bell 照片的阴影已经清除。

`OBSERVED（当前 diff 实测）`：Cleanup 定向 5 个测试文件、28 tests 通过；`pnpm --dir apps/web test` 为 116 个文件通过、2 个既有 cloud tests 跳过，806 passed / 2 skipped，退出 0；`pnpm --dir apps/web typecheck` 退出 0；定向 ESLint `--max-warnings=0` 退出 0（ESLint 打印既有 Pages 目录配置提示）；Prettier 已格式化目标文件，`git diff --check` 退出 0。没有触发新的 Gemini 请求，也没有执行云端 SQL。

`INFERRED（产品效果）`：扩大同一遮罩可处理落在原检测边界之外的紧邻残留；若模型初始轮廓把阴影或支架遗漏超过扩边范围，当前流程仍可能留下残影，需由真实页面图像检查发现。

`IN_REVIEW`：前端已提供“Repair automatically”，重用同一检测与短时授权的 continuation；本轮未在真实页面点击该按钮，也未对真实照片做二次模型调用。浏览器自动化在当前 Work 设置中不可用；Product Owner 需在 3000 的现有预览页检查二次修复前后图、阴影下缘和区外像素。此项完成前，不宣称真实残影已消除或 Cleanup 核心已验收。

## 2026-10-23：Restore 后复用原检测继续擦除

`INFERRED（缺陷原因）`：临时预览的 continuation 令牌原先只放在候选对象里；Restore 清空候选时也失去令牌，Cleanup 主按钮随后重新调用检测。若同一照片的检测请求再次失败，就无法利用已经成功的招牌轮廓。

`OUR DESIGN`：把短时 continuation 与预览图分开保存。Restore 只清掉本页候选并恢复 Survey 原图，保留同项目/Sign/照片的 continuation；之后主 Cleanup 按钮直接以原图和旧轮廓发 `REFINE`，不再重新识别。Cleanup 下拉菜单仍可选 `Detect again` 强制重新识别。令牌过期或原照片变化时清掉令牌并提示重跑检测；切换 Project/Sign/Photo 时清理客户端令牌。

`OBSERVED（当前 diff 实测）`：自动 Cleanup 选项测试先红（没有 Restore 后复用检测的操作文案）；客户端请求合同测试覆盖有令牌时使用 `REFINE`、无令牌时回退 `DETECT`。`pnpm --dir apps/web test`：116 个文件通过、2 个既有 cloud tests 跳过，810 passed / 2 skipped，退出 0；`pnpm --dir apps/web typecheck` 退出 0；改动文件 ESLint `--max-warnings=0` 退出 0（有仓库既有 Pages 目录配置提示）；定向 Prettier 与 `git diff --check` 退出 0。

`OBSERVED（运行环境）`：`lsof` 显示 PID 37416 在 `[::1]:3000` 持有监听 socket；当前 shell 对 `localhost:3000/api/health` 与 `[::1]:3000/api/health` 的请求均返回 HTTP 000 / 连接失败。Work 浏览器控制在此会话设置中禁用，因此本轮没有观察真实页面上的 Restore → Cleanup 点击链，也没有为它触发 Gemini 付费请求。

`OBSERVED（本轮工具复核）`：CUA `getState()` 返回 `browsers=[]` 及 `Local browser use is disabled in Work settings`；Codex App 当前线程没有附加 terminal session。没有使用原生 Chrome 控制绕过这项 Work 设置。

`IN_REVIEW`：代码和自动化验证显示 Restore 后会沿同一检测区域再次擦除，且保留显式重新识别入口；但真实 3000 页面交互、Gemini 实图输出、阴影清除效果仍未验证。Owner：Tech Lead / Product Owner；下一步在 3000 的 Cleanup 页面应用一次候选并点击 Original，再点 Cleanup 查看是否直接显示/运行同轮廓擦除；目视检查新候选下缘、分隔条和遮罩外像素。完成前不把合成像素或静态 UI 测试当作实图验收。

## 2026-10-23：将临时预览状态转换编码为 reducer

`INFERRED（缺陷风险）`：候选图、已应用状态和 continuation 曾分别保存在三个 React state 中；Restore、Discard、过期错误等回调需同时正确更新多个 setter，易使“原图已还原但 token 丢失/仍显示旧候选”再次出现。

`OUR DESIGN`：用单一 reducer 管理临时候选、应用状态和检测令牌。`RESTORE`/`DISCARD` 清除候选但保留令牌；`CONTINUATION_INVALID` 同时清除令牌并禁用候选的继续修复；Project/Sign/Photo 切换执行完整 `RESET`。主 Cleanup 用该状态决定 `REFINE` 或 `DETECT`。

`OBSERVED（当前 diff 实测）`：新状态测试先红（reducer 模块缺失），再通过三条状态转换测试，覆盖 Preview → Apply → Restore 后 continuation 仍触发 `REFINE`、令牌失效后回到检测，以及照片上下文切换清空状态。`pnpm --dir apps/web test`：117 个文件通过、2 个既有 cloud tests 跳过，813 passed / 2 skipped，退出 0；`pnpm --dir apps/web typecheck`、改动文件 ESLint `--max-warnings=0`、定向 Prettier 和 `git diff --check` 均退出 0。

`IN_REVIEW`：客户端状态转换有独立自动测试；Work 仍禁用浏览器控制，因此真实 3000 页面和 Gemini 实图未验证。本轮未发起模型请求或云端数据库操作。

## 2026-10-23：Refresh status 收到 HTML 响应

`OBSERVED（当前 3000 路由）`：只读请求 `GET http://[::1]:3000/api/projects/11/mockup/cleanup-session?signId=4&photoVersionId=19` 在不带浏览器登录态时返回 `401 application/json`，正文为 `AUTHENTICATION_REQUIRED`；因此当前监听服务的 Cleanup API 路由可达。监听进程的工作目录为 `/Users/chenzhijiang/Documents/ChatGPT/totti/apps/web`。未读取 Cookie、图片或项目数据，也未触发 Cleanup/Gemini。

`OBSERVED（当前 diff 实测）`：客户端已在解析前检查 Content-Type，404 HTML 显示 `CLEANUP_ROUTE_NOT_FOUND (404)`，其它非 JSON / 畸形 JSON 显示 `CLEANUP_RESPONSE_INVALID (status)`；未登录跳转显示 `AUTHENTICATION_REQUIRED`。路由依赖初始化异常也由安全 JSON 500 响应处理。定向测试 `pnpm --dir apps/web exec vitest run 'app/api/projects/[projectId]/mockup/cleanup-session/route.test.ts' src/lib/projects/cleanup-session-client.test.ts 'app/projects/[projectId]/mockups/new/cleanup-status-polling.test.ts'`：3 个文件、20 tests 通过，退出 0；`pnpm --dir apps/web typecheck`、目标 Prettier 检查、`git diff --check` 均退出 0。

`INFERRED（错误来源）`：用户界面仍出现原始 `Unexpected token '<'`，与当前 Cleanup status 客户端的错误处理不一致，说明该浏览器请求可能仍运行旧客户端代码，或错误来自当前不可见的不同请求。当前 Work 设置禁止读取浏览器 Network 登录态；没有获得该次页面请求的 URL、HTTP 状态和 Content-Type，故尚不能断言根因。

`IN_REVIEW`：API 非 JSON 响应不会再暴露原始 HTML 解析异常，定向验证通过；用户报告的登录态实页刷新尚未复验。Owner：Tech Lead；下一动作：在保留当前页面状态的前提下让浏览器加载最新客户端资源，再点 Refresh status；若仍失败，记录 Network 中该请求的 HTTP 状态和 Content-Type，以区分 stale client、鉴权响应与服务器异常。没有发起付费模型请求或云端写入。

## 2026-10-23：状态错误兜底与持久路径优先

`OBSERVED`：用户再次看到 `Unexpected token '<'`。新增状态轮询回归测试后可精确复现：抛入 `<!DOCTYPE html>` JSON 解析异常时，旧轮询层会把异常原文显示给用户。现由轮询层只接受受限的大写错误码/状态码/trace 格式，其它异常统一显示 `CLEANUP_READ_FAILED`，不再泄露 HTML 解析细节。

`OUR DESIGN`：当登录态 Cleanup workspace 明确报告写入获准、DETECT 获准、GENERATE 获准时，自动选择现有 session/job/version 持久流程；只有该持久路径不可用时才选择开发预览。已存在修复能力未获准时不把持久路径降级成临时预览。此选择不跳过 QA、模型评测、预算或租户写入门。

`OBSERVED（当前 diff 实测）`：轮询异常测试先红，断言看到原始 `Unexpected token '<'`；加错误码白名单后通过。持久路径偏好测试先红（合法的写入/检测/生成能力仍选本地预览），调整能力选择后通过。Cleanup 定向测试 6 文件、44 tests 通过，退出 0；`pnpm --dir apps/web exec tsc --noEmit`、四个变更文件 ESLint `--max-warnings=0`、Prettier 检查和 `git diff --check` 均退出 0。只读 HTTP 检查：3000 API 返回 `401 application/json`（无浏览器 Cookie）；3001 无监听服务。没有读取 Cookie/图片，没有调用 Gemini 或云端写入。

`OBSERVED（全量回归）`：`pnpm test` 在 `apps/web` 退出 0，118 个文件通过、2 个既有 cloud tests 跳过，819 passed / 2 skipped。

`INFERRED`：当前源码无论遇到 HTML 还是畸形 JSON 都会显示安全错误码；用户看到旧的 parser 原文与当前源码不一致，仍可能是旧页面 bundle 或登录态请求进入另一服务响应。因 Work 禁用了浏览器控制，尚未检查这次错误的 URL/status/content-type，也未强刷用户页面。持久化 capability 在登录态页面是否获准尚未观察；代码优先级变更不等于擦除已成功保存。

`IN_REVIEW`：状态错误文案与持久路径选择的本地回归已通过；登录态刷新、自动保存后重载仍保留、再次调整后活动版本更新以及原图/最新图对比尚未实页验收。下一验证：让 3000 页面加载最新资源，检查 status 请求是否返回 JSON，并在持久能力获准时完成 Cleanup → 自动应用 → 刷新 → 调整的完整流程。未在缺少模型评测或写入批准时绕过既有门。

## 2026-10-23：重载 3000 以清除旧 Cleanup 客户端包

`OBSERVED（本地服务）`：用户再次看到 `Unexpected token '<'`。检查当前 3000 监听进程工作目录仍为此工作树；停止并从 `apps/web` 以 `pnpm dev --hostname ::1 --port 3000` 重启。重启后无浏览器 Cookie 的只读 Cleanup session GET 返回 `401 application/json`，路由可达且无 HTML 登录页响应。未访问登录态数据或调用模型。

`OBSERVED（当前 diff 实测）`：重启后定向验证 `pnpm exec vitest run 'app/api/projects/[projectId]/mockup/cleanup-session/route.test.ts' src/lib/projects/cleanup-session-client.test.ts 'app/projects/[projectId]/mockups/new/cleanup-status-polling.test.ts'`：3 个文件、21 tests 通过，退出 0。当前客户端解析 JSON 前检查 Content-Type；HTML / 畸形 JSON 不再透出原始 parser 错误，轮询层也将未知异常映射为 `CLEANUP_READ_FAILED`。

`INFERRED`：当前 API 本身在无登录态时返回 JSON；原始 `Unexpected token '<'` 与当前源码处理不一致，因此旧浏览器 bundle 或另一个不可见请求仍是较可能原因，尚未从登录态 Network 请求确认。Schema 73 与 74 的最新仓库契约均要求 DETECT 使用 Interactions，与当前 endpoint 一致；此状态刷新错误不能归因于 endpoint 迁移不匹配。

`IN_REVIEW`：Next 服务已从当前工作树重启，但浏览器仍需重新载入页面才能获取新客户端资源。Work 的本地浏览器控制关闭，无法代用户执行页面刷新或查看登录态 Network；因此这次报告在真实前端的消失效果尚未验证。下一步：用户刷新 3000 页面后再点 `Refresh status`；若仍失败，需检查该 Cleanup session 请求的 HTTP status 与 Content-Type。未触发付费模型调用、云端 SQL 或云端写入。

## 2026-10-23：状态展示防漏与自动保存

`OBSERVED（状态错误回归）`：新增“显示边界收到 `Unexpected token '<'` / `<!DOCTYPE` 时只显示 `CLEANUP_READ_FAILED`”测试；测试先红，修复后绿。轮询错误和 API 客户端仍分别过滤解析异常，状态面板现在也会规范化未经轮询层过滤的 `readFeedback`，并仅保留固定提示尾文。

`OUR DESIGN（自动保存）`：自动 Apply 由当前 session 的唯一 `CANDIDATE_READY`、成功 GENERATE/REFINE job 与其同 session/照片版本的 CleanupVersion 决定，不依赖当前页面内存中的点击 intent；因此刷新后遗留的 QA 成功候选也会只提交一次 APPLY，不重新调用模型。持久 Cleanup 的状态栏及下拉选项不再要求用户点 Apply/Save。每次前后图仍以冻结 Survey baseline 为前图、活动的最新 CleanupVersion 为后图。

`OBSERVED（当前 diff 实测）`：新 auto-apply helper 测试与“无 Apply 按钮”UI 测试先红后绿。`pnpm test`（`apps/web`）：118 个文件通过、2 个既有 cloud tests 跳过，820 passed / 2 skipped，退出 0；`pnpm exec tsc --noEmit`、9 个目标文件 ESLint `--max-warnings=0`、9 个目标文件 Prettier check、`git diff --check` 均退出 0。

`INFERRED（错误根因）`：这次用户仍看到原始 parser 错误，与当前 API 客户端和轮询处理均不一致；显示边界兜底已覆盖其它状态写入路径。最可能仍是浏览器中运行旧组件 chunk 或另一路由状态代码；登录态 Network 的最终 URL/status/Content-Type 尚不可见。

`IN_REVIEW`：代码侧错误不再能由 Cleanup 状态呈现层直接透传；全量 Web 自动测试通过。3000/3001 监听进程分别位于主工作树与 Cleanup 工作树；本轮 shell 对 `[::1]:3000/3001` 的请求因本地网络隔离连接失败，Work 设置仍禁用浏览器控制；Codex 面板打开 3000 的请求处于 queued，未取得真实登录页截图/Network 证据。因此不能声称用户标签页已加载本轮 bundle 或实页错误已消失。Owner：Tech Lead；下一动作：加载当前 3000 页后复点状态；若 parser 文案仍出现，只需查看该 GET 的最终 URL、状态码及 Content-Type（不回传 Cookie/响应体），定位旧 chunk 或另一读取入口。未调用模型、未做云端写。

## 2026-10-23：Cleanup 控件状态文案清洗

`OBSERVED（根因边界）`：Cleanup status panel 已通过 `cleanupStatusMessage()` 清洗 `readFeedback`，但同一错误还直接作为 `CleanupOptions.feedback` 传入下拉控件。状态 panel 的保护未覆盖下拉控件这一第二显示路径，因此原始 HTML JSON 解析文本可能仍显示在控件里。

`OUR DESIGN`：复用同一个 `sanitizeCleanupReadFeedback()` 显示边界函数处理传入 Cleanup 控件的状态错误；未知解析异常统一显示 `CLEANUP_READ_FAILED`，不显示 HTML/解析器原文。没有改变 Cleanup API、照片或持久化状态。

`OBSERVED（当前 diff 实测）`：新增控件显示路径回归测试先红（尚无 sanitizer export），实现后绿。定向测试 `pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/cleanup-status-polling.test.ts' src/lib/projects/cleanup-session-client.test.ts 'app/api/projects/[projectId]/mockup/cleanup-session/route.test.ts'`：3 个文件、23 tests 通过，退出 0；`pnpm --dir apps/web exec tsc --noEmit`、目标 ESLint `--max-warnings=0`、目标 Prettier 检查和 `git diff --check` 均退出 0。

`OBSERVED（本地 3000）`：监听进程 PID 14700 的工作目录为主 checkout `apps/web`，打开 `.next-dev/trace`；本次无 Cookie Cleanup status GET 返回 `401 application/json` / `AUTHENTICATION_REQUIRED`。无 Cookie 请求 `/projects/11/mockups/new` 后，Next 生成该页本地 client chunk（`21:00`），并可在生成的页面 bundle 中搜索到 `sanitizeCleanupReadFeedback` 与 `CLEANUP_READ_FAILED`。请求未附 Cookie，未检查响应体或登录态数据；没有 Gemini 调用或云端写入。

`IN_REVIEW`：3000 的页面 bundle 已包含最新 UI 清洗逻辑；Work 设置仍禁用浏览器控制，因此登录态页面上的实际可见文案尚未由代理复核。Owner：Tech Lead；下一动作：在用户现有 3000 页面重新载入后再刷新 Cleanup 状态，确认下拉控件与状态横幅都只显示安全错误码。若仍看到 `Unexpected token`，应检查页面是否实际加载 3000 与最新 `/mockups/new` chunk。未触发 Cleanup 命令、付费模型或云端 SQL。

## 2026-10-23：Inline worker 异常后保留已排队 Cleanup

`OBSERVED（缺陷）`：Cleanup HTTP command 在 `applyCommand()` 已返回持久化 job receipt 后，同步执行器的异常会落入外层通用 catch，错误地返回 `CLEANUP_COMMAND_CONFLICT` 409。前端因此把已接受的任务当作写入冲突处理，不会继续读取该 job 的真实状态。

`OUR DESIGN`：只把已接受 job 的 inline executor 异常映射为 202，返回原始持久化 receipt，允许客户端按原流程重新读取 session 并轮询；真实命令写入/校验异常仍维持原来的错误响应。记录稳定事件 `cleanup.session.execution_deferred`，仅含 request trace 和 operation，不回传底层异常或凭据。逻辑操作仍由数据库幂等 receipt 去重。

`OBSERVED（当前 diff 实测）`：新增 HTTP 回归测试先红（executor 抛错返回 409），修复后通过，断言 202 保留 `jobId`/`QUEUED` receipt、客户端响应不含底层异常，并写入安全结构化事件。`pnpm test`（apps/web）：118 个文件通过、2 个既有 cloud tests 跳过，822 passed / 2 skipped，退出 0；`pnpm exec tsc --noEmit`、目标 ESLint `--max-warnings=0`、目标 Prettier 和 `git diff --check` 均退出 0。

`OBSERVED（3000 当前 route）`：更新源码后无 Cookie GET 返回 `401 application/json`；本地 `.next-dev/server/app/api/projects/[projectId]/mockup/cleanup-session/route.js` 已于 `21:08:45` 重新生成，含 `execution_deferred` 路径。没有携带登录态、检查项目数据、发起 Gemini 请求或云端写入。

`IN_REVIEW`：route 的持久 job receipt 与异步状态刷新边界已由本地合同测试和当前 3000 产物验证；真实登录态端到端 Cleanup、模型填充结果和刷新后的版本持久性仍需在页面复验。Owner：Tech Lead / Product Owner；下一动作：从 3000 登录态页面触发 Cleanup，确认错误/延迟时仍能看到当前 job 状态，成功后确认自动应用、重载保持以及再次调整替换活动版本。未运行迁移、模型调用或数据库写入。

## 2026-10-23：状态刷新收到 Unexpected token '<'

`OBSERVED（3000 当前服务）`：无 Cookie 的 Cleanup session GET 返回 `401 application/json` 与 `AUTHENTICATION_REQUIRED`，不是 HTML；请求没有读取项目数据或触发 Cleanup。当前 `.next-dev` 的 `/projects/[projectId]/mockups/new` 客户端 bundle 已包含 `CLEANUP_RESPONSE_INVALID` 内容类型保护和 `sanitizeCleanupReadFeedback`。

`OBSERVED（当前 diff 实测）`：`pnpm --filter @signflow/web exec vitest run src/lib/projects/cleanup-session-client.test.ts 'app/projects/[projectId]/mockups/new/cleanup-status-polling.test.ts' --reporter=dot`：2 个文件、22 tests 通过，退出 0。非 JSON/畸形 JSON 响应会转为安全错误码；原始解析异常不会从当前状态读取和展示路径透出。

`INFERRED`：用户看到的原始解析器文案与当前客户端及显示层不一致，最可能是当前标签页仍持有旧 JS bundle，或错误来自另一条不可见的读取请求。点击 Cleanup 内的 `Refresh status` 只会重试 API，不会更新已加载的页面脚本。

`IN_REVIEW`：API 与当前编译的客户端均通过本地验证；登录态实页尚未自动复验（Work 禁用了本地浏览器控制）。需要重新载入 3000 的项目页面后再点 `Refresh status`；若仍出现 parser 文案，记录该 GET 的最终 URL、HTTP 状态与 Content-Type，即可分辨旧脚本与其它读取入口。未读取 Cookie、调用 Gemini 或进行云端写入。

## 2026-10-23：持久擦除复用 v2 掩码外扩

`OUR DESIGN`：持久 worker 沿用 v2 的 bounded polygon margin，只在服务端从检测候选生成的 remove polygon 周围外扩掩码；margin 为短边 2%、限制在 1–32 px，并受图像边缘空间限制。keep mask 在外扩后重新扣除，始终优先。检测候选和数据库累计多边形仍保留原始检测结果；mask margin 随 job QA 报告记录，使后续检测、GENERATE/REFINE 与累计基线 QA 用同一规则重建授权区域。不改变模型 Registry/prompt、会话接口或云端 schema。

`OBSERVED（当前 diff 实测）`：新像素用例先红后绿，验证边界外一像素进入 remove mask、keep 重叠区仍为黑、范围外不变；worker 合成用例先红后绿，验证 100×100 图像底边邻近阴影进入 provider mask、外扩区外保留源像素，并记录 `maskMarginPx=2`。同一 worker 用例随后继续 REFINE：前一轮外扩区内的像素变更通过继承 QA，新的修补区也带同一 margin。`pnpm --filter @signflow/web exec vitest run --reporter=dot`：118 个文件通过、2 个既有云端测试跳过，825 passed / 2 skipped，退出 0；`pnpm --filter @signflow/web exec tsc --noEmit`、四文件 ESLint `--max-warnings=0`、Prettier check、Cleanup session schema 静态合同 7/7、`git diff --check` 均退出 0。3000 无 Cookie Cleanup session GET 仍返回 `401 application/json`；新 worker bundle 已出现 `cleanupMargin` / `maskMarginPx`。

`INFERRED`：生产 mask 已覆盖检测轮廓外的邻接投影边缘，但是否足以去掉当前照片实际阴影，仍需真实模型输出与登录态页面观察；合成像素测试不代表视觉验收。实际 Gemini 请求和用户图片均未使用。

`IN_REVIEW`：持久 worker 的掩码外扩及零区外像素 QA 已在本地测试验证，没有云端副作用；登录态 status 页需重新载入 3000 最新 bundle，真实擦除、REFINE 自动替换、Original 和原始/最新对比尚未复验。Owner：Tech Lead / Product Owner；下一动作：加载 3000 最新页面并在已授权的当前 Sign 上验证 Cleanup → 自动保存/应用 → 刷新 → REFINE → Original，确认底部阴影和前后图；不从当前回归推断付费模型质量。

## 2026-10-24：刷新时重复展示旧 Cleanup 超时

`OBSERVED（代码路径）`：Cleanup workspace 初次读取会返回当前 session revision 的 FAILED/REJECTED/MANUAL_REVIEW/STALE jobs；旧 `acceptRead` 对每条终态失败都设置当前页面 `feedback`。页面刷新再次读取同一 job 时就会再次显示 `Cleanup needs attention (CLEANUP_PROVIDER_TIMEOUT)`。这是 UI 对已持久化失败记录的重复展示，不证明页面重载重新调用了 Gemini。未读取云端任务 ID，也未调用模型或云端 SQL。

`OUR DESIGN`：只对当前挂载页面发起的 job 显示新失败提示。保存本页提交得到的 job id；该任务进入终态时显示并消费一次提示。页面重载恢复的旧失败仍留在 session/jobs 数据中，但不会冒充新故障反复弹出；新任务若仍超时，仍会显示失败状态，不会假报成功或自动重试。

`OUR DESIGN`：持久 worker 在 provider fill 后复用 v2 `compositeMasked`，对服务端候选的多个 remove polygons 统一做同 margin 外扩、tone-plane 校色、局部 grain 匹配和边缘融合；再通过现有授权 mask 合成，确保 keep 优先并保持授权区外像素不变。检测/填充 provider、Registry 和模型 prompt 未更换。

`OBSERVED（当前 diff 实测）`：100×100 两个分离招牌的 worker 回归确认两个区域都做 tone match、keep 区保持原图、招牌底边 margin 内阴影像素被处理且 margin 外像素保持原图；REFINE 继续通过继承/累计 QA。UI 模型回归确认恢复的旧 timeout 不显示，而当前页面自己启动并失败的 job 仍生成错误反馈。`pnpm --filter @signflow/web exec vitest run --reporter=dot`：118 个文件通过、2 个既有 cloud tests 跳过，826 passed / 2 skipped，退出 0；`tsc --noEmit`、6 文件 ESLint `--max-warnings=0`、6 文件 Prettier check、Cleanup schema contract 7/7 与 `git diff --check` 均退出 0。

`INFERRED`：现有页面中的 timeout 提示来自重新读取的持久失败 job。隐藏重复提示不会修复 Gemini 供应商超时本身；下一次新任务若再失败，仍需以该新 job 的只读诊断结果分析真实 Provider timeout。当前测试为合成像素和本地契约测试，不是付费模型视觉验收。

`IN_REVIEW`：重复错误提示逻辑及持久像素合成已在本地自动测试通过。3000 登录态页面尚未由代理复验（Work 禁用本地浏览器控制）；真实 Gemini 擦除、刷新后活动版本、REFINE 覆盖与 Original 对比仍未验收。Owner：Tech Lead / Product Owner；下一动作：重新载入 3000，确认旧任务错误不再反复显示；随后由授权操作者发起一次新 Cleanup，核验实际图片和任务结果。未执行云端写入、迁移、Auth 写或 Gemini 调用。

## 2026-10-25：关闭 Cleanup 点击前评测与费用阻断

`OBSERVED（当前 diff 实测）`：Provider/Worker 接受配置完整的 `PENDING_EVALUATION` 路由，不再检查评测范围或单次费用上限；Runtime 总是走正常 `claim_cleanup_job`；服务端不再要求 `CLEANUP_EDITOR_ACCEPTED`；用户修正文字仍从当前有效租约的命令回执读取，并拼在 Registry 固定提示词后，与当前活动图片一起发送。Cleanup 正常主线无需累计评测额度。

`OUR DESIGN`：新增 `supabase/schemas/76_cleanup_normal_model_execution.sql` 和机械生成的 `supabase/migrations/20261025014829_cleanup_normal_model_execution.sql`。Workspace 仅允许 APPROVED 或 `PENDING_EVALUATION + evaluated_at IS NULL` 路由；claim 继续验证 service role、活动组织成员、当前照片、session revision、job 状态与 lease。DISABLED 仍拒绝。保留原有 command/RPC migration，不修改已部署 migration。

`OBSERVED（验证）`：Cleanup Provider/Worker/Runtime/HTTP 158 项通过；Web 120 文件通过，849 passed / 2 skipped；Cleanup migration 合同 4/4；`pnpm db:validate`、Web typecheck、lint、build、Prettier 和 `git diff --check` 退出 0。

`IN_REVIEW`：新迁移未由代理执行；Work 禁用本机登录浏览器，故没有声称 3000 实页或真实 Gemini 输出已通过。Owner：Product Owner 先核对 `supabase db push --linked --dry-run`，确认无未审查的 pending migration 后手动 forward push；随后在 3000 登录态验收第一次自动保存、切照片往返、再次修正覆盖活动版、前图为原始图且后图为最新图。没有云端 SQL、Auth 写或 Gemini 请求。

## 2026-10-24：三点 Cleanup 主流程

`OUR DESIGN`：按用户要求保留最短主线：Cleanup 自动 DETECT → 生成有效图 → 持久化版本 → 自动 APPLY；下拉对话把用户修正文字与 Registry 固定提示词、当前擦除图/授权 mask 一起提交；每轮成功结果成为最新活动版本，而比较前图仍是冻结 Survey 原图。删除 worker 中 seam/tone/texture 分数拒存，保留 PNG/尺寸/hash/Storage、租户归属和区外像素保护。

`OBSERVED（先红后绿）`：worker 测试原先显示低审美分数会拒存有效 Gemini 图片；provider 测试显示修正文字未进入提示词；runtime 测试显示没有按有效 lease 取回命令中的修正文本。改动后均通过。命令 `pnpm --dir apps/web exec vitest run src/lib/projects/cleanup-session-worker.test.ts src/lib/projects/cleanup-session-provider.test.ts src/lib/projects/cleanup-session-runtime.test.ts`：3 文件 / 151 tests passed，退出 0；`node --test scripts/db/cleanup-conversation-schema-contract.test.mjs`：2/2 passed，退出 0；`pnpm db:validate` 通过，退出 0。

`IN_REVIEW`：新增前滚 migration `supabase/migrations/20261024120000_cleanup_conversation_instruction.sql` 必须负责人手动审查、dry-run 和 forward push；代理没有执行云端 SQL、Auth 写或 Gemini 请求。Work 禁用本地浏览器控制，故未实际操作用户的 3000 登录态页面。当前未证明 Gemini 实际返回、云端版本持久化或页面跨照片重载行为。
