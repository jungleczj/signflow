# 自动审核、保图和 Refine 启动检查

沿用[原验收范围和历史证据](current-release-305-verification-2026-12-14.md)及[进度区、刷新和取消核对](mockup-resume-305-verification-2026-12-15.md)。没有 UI 变更。证据基线为 113ab4b 加当前任务差异。运行日志位于 `/private/tmp/signflow-latency.C9oYhp/`。

- OBSERVED 旧版登录旅程任务 113 首图约 65 秒，全链路约 4.5 分钟。只读回溯 114–116 三次自动优化夜景环境 QA 失败。117 和 118 手动优化分别约 8 和 18 秒后保留旧图，尝试记录停在 CALL_STARTED，无已存新图或新评审。按任务幂等键各查到一次 1 积分结算。读取脚本 chain118-read.mjs 与 refine-credits137.mjs 退出 0。
- INFERRED 旧启动命令在模型调用前先扣费。旧库缺少归档接口、反馈过长都可能中断新请求，没有当次请求证据不能据此判定 117 和 118 的具体失败原因。
- OUR DESIGN 新入口先要求归档接口可用。生成和独立评审在实际请求出口统一七项规则，兼容旧冻结文本。七项和程序 QA 通过即停，手动替换仍需更高置信度。取消固定修复文案的 800 字符上限，保留逐项输入验证。只修一景时另一景经哈希核实并记为沿用，纳入本轮排序。首轮完整图已存但评审异常时保留待复核状态和可读图片，不编造审核结论。
- OBSERVED 红测 chain-rank-red135、chain-worker-red135、refine-red137、refine-db-red137、threshold-agent-red-*、worker-red141 均退出非零。worker-red141 的 4 项包含正面形状与夜景等多项失败、低置信度反馈和日夜双向复用。worker-green141 的 160 项全部通过。

| 当前验证 | 结果 |
| --- | --- |
| node run-check142.mjs，apps/web 下 pnpm exec vitest run，109 个目标文件 | 退出 0，price-full142.log 记录 1610 通过，2 项云端测试跳过 |
| vitest run --root packages/vertical-signage src/mockup-prompt.test.ts 及两个 provider 定向测试 | 退出 0，合计 141 项，threshold-agent-green-*.log |
| pnpm exec eslint --max-warnings=0 与 pnpm --dir apps/web exec tsc --noEmit --incremental false | 退出 0，chain-check142.json。根目录 lint 有 pages 目录探测提示 |
| python3 price-build142.py 隔离 Next 生产构建 | 退出 0，price-build142.json。排除用户本地 next-env.d.ts 后 870 个源码文件哈希一致 |
| node --test scripts/db/{ai-image-request-prompts,mockup-flow-repair-forward,mockup-browser-loaded-refinement}.test.mjs 与 pnpm run db:validate | 退出 0，21 项通过，refine-db142.log 和 chain-db142.log |
| node review-dry139.mjs 远程只读历史与 CLI --dry-run，node release135.mjs 12 月 17 日只读复核 | 退出 0，[仅五项的哈希](mockup-review-stop-305-dry-run-2026-12-17.json)。生产 151 项，最新 153200，目标版本 0，未创建归档表，未正式迁移 |

仍需 Mockup / Codex 获得修订版事务预演与本次历史差异例外，验证权限、SQL 以及部署顺序。第三次 Refine 在独立审核前就异常退出仍有直接保留父图的路径，应验证该分支能选择前面最佳完整版本。发布后需经授权用登录的 Chrome 实测日夜生成、评审停链、实际归档与 Proposal，不能以本轮静态合同和本机回归替代。不包含线上改账、付费或发布。
