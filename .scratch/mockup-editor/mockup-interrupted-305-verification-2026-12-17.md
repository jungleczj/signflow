# 第三次自动优化中断时保留完整图片

2026-12-17，Mockup / Codex。沿用[七项审核与既有 UI 证据](mockup-review-stop-305-verification-2026-12-17.md)，没有改变页面。

- OBSERVED 195 的正常评审会调用 publish_mockup_refinement。模型异常、失联和 197 的过期读取会跳过它，原来仅保留父图。197 还能将未完成的尝试号记到旧图。193 清理失联尝试的 MOCKUP_ATTEMPT_ORPHANED 不属于图像质检码。
- INFERRED 在这些路径上，末轮可能漏选更好的旧图，或将中断原因交给下一次付费 Refine，导致启动后输入校验失败。
- OUR DESIGN 独立的 206 在服务端设置 ready_at 时通过 204 校验三层父任务并冻结此前最佳完整版本。仅最终异常时使用它，保留选中图的日夜、规格层、评审、来源和待复核状态。取消、正常评审、来源失效、更新任务和手动请求不触发替换。重放校验租约、追踪号及输入摘要。未完成的尝试不参与评分，手动优化取所选图片的意见，不借最后一次失败的错误码。不写验收指针和积分。

## 实测范围

临时日志位于 /private/tmp/signflow-latency.C9oYhp/。以下为静态合同和只读检查，没有执行新增 SQL 定义。

- node --test scripts/db/mockup-interrupted-refinement.test.mjs，interrupted-red149.log 退出 1，新增保护及迁移一致性共 4 项失败。用 generate-schema-migration.mjs 的 composeSchemaMigration 重新生成本轮未部署文件，interrupted-green149.log 退出 0，5 项通过。
- node --test scripts/db/{mockup-interrupted-refinement,ai-image-request-prompts,mockup-flow-repair-forward,mockup-browser-loaded-refinement}.test.mjs 退出 0，interrupted-suite149.log 共 26 项通过。pnpm run db:validate 和 pnpm run verify:workspace 均退出 0，见 interrupted-db149.log、interrupted-workspace149.log。pnpm exec eslint --max-warnings=0 scripts/db/mockup-interrupted-refinement.test.mjs 退出 0，根目录有 React 与 pages 探测提示。
- node release149.mjs 退出 0，唯一项目的 3 处完成函数锚点与评审输入基线存在。node review-dry149.mjs 退出 0，CLI --dry-run 的 repair-cli-dry149.json 只列 201–206，不含其他工作。前五项与[原有清单](mockup-review-stop-305-dry-run-2026-12-17.json)逐字节一致，206 版本 20261217063000 的 SHA256 为 83f7e52b561f9afc5bc75199c80ecf9d1e13f888857f89fc8857153ffd5aedda。生产 151 条历史中 3 条差异，12 条缺原文，六项均未应用。

Mockup / Codex 需单独取得 206 事务预演许可，核验准备、正常通过、异常选图、5 分钟过期、取消、空或不匹配租约、同输入重放和后续手动输入，检查回滚前后数据及权限。历史差异例外和准确发布清单仍需单独确认。CLI 清单检查无法证明运行正确。未发起付费验证。
