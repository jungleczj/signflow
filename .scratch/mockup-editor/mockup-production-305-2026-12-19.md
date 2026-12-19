# 生产库 201–206 正式迁移与回读

2026-12-19 08:55 UTC。负责人查看[事务预演](mockup-rollback-305-2026-12-19.md)后，仅批准这六项及其历史差异例外。对应[限定清单、摘要和回读结果](mockup-production-305-2026-12-19.json)。

## OBSERVED · 已观察

- 唯一生产项目、诊断任务所属有效成员、迁移角色、旧定义、触发器与历史摘要均通过检查。执行前排队及运行中的 Mockup、Cleanup 数量都是 0。六份迁移与 schema、预演文件摘要一致。
- 首次远程预检因自动审批服务限额未执行。服务恢复后，同一审批流程通过。两次隔离目录 CLI dry-run 仅列出六个版本。正式 Supabase CLI push 成功一次。历史从 151 条增至 157 条。151 条旧历史的整体摘要未变，保留已确认的 3 条差异和 12 条缺原文。新增版本名和忽略 SQL 空白及分号后的正文摘要全部一致。没有推送计费迁移。
- 只读事务核对项目 19。登录角色返回 SURVEY_COMPLETE、has_current_mockup 为真、有近期图片。原 116 任务、尝试、同项目终态 Cleanup、当前图指针和审计数量与预演前一致。未发起模型请求。
- 七项验收与程序 QA、第三次选图、取消、前轮输入、自动通过即停和手动提优的合同通过。206 的触发器已启用，限定在 ready_at 和 status 更新，未授予直接调用权限。检查了租约、重放、排除过期未完成尝试及所选版本评审的函数定义。
- 新表 `private.ai_image_request_prompts` 启用强制 RLS，普通用户无法直接取表。以 job_kind、job_id、attempt_no、stage、mode 和 captured_at 定位请求。prompt_text 是最终正文，text_parts 是分段内容。08:56 UTC 回读时为空，不回填此前请求。

## INFERRED · 验证范围

目录检查和合成验收不能证明真实生成效果、最新任务中断后的选图、收费、模型耗时或实际请求归档。数据库操作没有发布前端。后续由 Mockup / Codex 使用已授权的单次真实旅程核验。

## OUR DESIGN · 复核证据

本机目录 `/private/tmp/signflow-latency.C9oYhp/` 中 `node approve193.mjs --dry-only`、`node approve193.mjs --apply-approved-six`、`node verify193.mjs` 均退出 0。正式授权已用完。脚本已限制重复执行，不得以此授权再次写入。保留 formal-dry193.json、formal-result193.json、formal-verify193.json 及 contracts193.log。以下本地合同 35 项通过，退出 0。

```sh
node --test scripts/db/{mockup-interrupted-refinement,ai-image-request-prompts,mockup-flow-repair-forward,mockup-browser-loaded-refinement,project-mockup-upstream-projection-contract,project-workflow-migration-composition,projects-page-consistent-status-contract,projects-page-survey-status-contract}.test.mjs
```
