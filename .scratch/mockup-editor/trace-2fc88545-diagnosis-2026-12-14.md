# Reference 2fc88545-b5f5-4db6-9e16-be13b36cb80d 生产诊断证据

本文件仅记录诊断与实测，不维护任务状态；状态只在 current-task-status-2026-11-01.md。

## OBSERVED：真实任务与运行时

- 用户给出的Reference对应job109，project18/sign47，2026-12-14 00:14:43 +08:00创建。首两轮分别约44秒、18秒以MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT结束；这表示程序QA拒绝，不是已人工确认实际建筑漂移。
- 00:25:32 +08:00只读快照：三轮candidate_day/candidate_night均存在，DAY=true、NIGHT=false；正式job day_result/night_result为空。首两轮QA_FAILED，第三轮CALL_STARTED；不能用“正式结果为空”推断“模型没有出图”或“所有候选都未保存”。三轮候选不需再次模型生成才存在。
- job已由线上既有超时路径于00:21:51转MANUAL_REVIEW / MOCKUP_PAID_SUBMISSION_AMBIGUOUS，未向正式current发布。第三轮attempt仍未完成账务/状态收尾；本诊断没有改写它、推定费用或调用reconcile将未知费用改0。
- 生产history仍144条，job deliveryPolicy为空，自动Refine RPC不存在，仍使用旧三轮运行时。
- Vercel当前部署dpl_4QPhrTKLLNXoEkNJxR99fz5sHCe4同一路径最近39条日志中有连续read_rpc / MOCKUP_DATABASE_FAILED / HTTP500；初始Reference的worker日志也出现fail_reviewed_attempt / MOCKUP_DATABASE_FAILED。
- 只读获取生产函数定义证实：read_mockup_generation_preview调用private.select_mockup_generation_attempt(bigint)，但to_regprocedure为null，实际pg_get_functiondef(regprocedure)查询报42883。生产收尾定义也引用同一选择器；缺依赖可以解释预览500与第三轮收尾事务失败。原始读取路径缺依赖已观察；未执行生产修改来把推断冒充修复实测。
- 相关私有产物：/private/tmp/signflow-latency.C9oYhp/trace-2fc88545-read.json、trace-2fc88545-vercel.json、trace-2fc88545-poll-logs.json、trace-read-privatePreview.sql。只含安全状态/函数定义，不含Cookie、signed URL、账号、原始prompt或评审原文。

## OUR DESIGN：当前最小修复及完整修复边界

- 主任务状态先经用户RPC授权读取成功；可选preview遇到PGRST202或42883时，保留主状态、preview=null并记录read_preview/skipped/MOCKUP_SCHEMA_NOT_DEPLOYED。权限错误、其他数据库错误、跨租户/无效候选仍拒绝。既不返回伪图，也不把QA失败提升为通过。
- 完整SQL修复在已审查195中补齐选择器及权限，并与194/196/197成组发布；本地保护只阻止可选预览拖垮主状态，不能替代首图交付、自动Refine或迁移依赖补齐。当前仍需本次四项历史差异例外；不得为快速发布绕过AGENTS门或修改旧历史。

## OBSERVED：当前diff验证

- 红测：HTTP/client贯通回归注入生产42883，修复前返回MOCKUP_READ_FAILED/500，1失败1通过，退出1，trace-2fc88545-red.log。
- 修复后：pnpm exec vitest run src/lib/projects/mockup-generation-server.test.ts src/lib/projects/mockup-generation-http.test.ts src/lib/projects/mockup-generation-client.test.ts，3文件/159项通过，退出0，trace-2fc88545-green.log。覆盖主状态读取、缺selector、预览签名、权限及不同组织候选拒绝。
- pnpm exec eslint 两个改动文件退出0，trace-2fc88545-lint.log；pnpm exec tsc --noEmit --incremental false退出0，trace-2fc88545-types.log；git diff --check退出0。日志位于上述私有临时目录。
- 本轮未调用付费模型、未执行数据库写、未push/发布/迁移。原Playwright会话23037实时检查仍Project access required；未复制凭据或提升角色。本地测试不证明生产完整出图成功或稳定1–2分钟。

## 2026-12-14 补充：既存候选恢复预演

- OBSERVED：限定四项迁移的ROLLBACK预演对真实job109选择attempt1，完整日夜hash与已存候选一致；source/artwork仍current，DAY=true/NIGHT=false。补齐选择器可读取候选，但job原day_result/night_result仍空，因此不能宣称仅部署迁移就能恢复这笔旧终态任务。
- OUR DESIGN：单笔恢复SQL为 recover-job109-saved-candidates.sql，精确匹配109/18/47/原Reference、原actor active membership及当前来源/Artwork，无更新后的同照片任务才允许；固定第一轮已存hash，核对Storage对象和card层合同。保留MANUAL_REVIEW和QA，不修改正式current指针、任一attempt或费用/积分，不触发自动Refine；写一条审计及同org幂等回执。它不是新增迁移，实际执行须等四项限定历史例外获批及成组发布。
- OBSERVED：事务内应用四项迁移后，恢复SQL连续执行两次，只有一条审计及一条回执；job拥有完整日夜结果且仍BEST_CANDIDATE_REVIEW_REQUIRED，正式current指针不动。原夜景QA失败仍保留，旧任务autoRefine=false。事务最终ROLLBACK，job/attempt/current业务行、审计/回执记录、Registry、函数及144历史回读与执行前一致；序列正常分配可能留下空号，未reset或回拨序列。日志 /private/tmp/signflow-latency.C9oYhp/trace109-selector-preflight.log、trace109-recovery-preflight.log 及同名JSON，进程均退出0。
- 本预演没有持久恢复生产图片，也没有浏览器显示或付费E2E通过证据。后续仍需限定迁移例外和独立Playwright正常登录；首图/一次自动Refine/归档/CAD的完整付费验收范围保持不变。
