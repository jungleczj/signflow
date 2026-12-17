# 当前 Mockup 方案发布前收尾证据

2026-12-14，Owner：Mockup / Codex。编号状态只在既有唯一任务台账维护；本文件是当前diff的发布合同与证据，不表示生产已完成。

当前用户规则：原稿正面轮廓、图案、确认尺寸及原透明语义锁定；首图加载后继续审核，全七项与程序QA通过即停止；最多3次自动Refine，全部未过则从四轮完整配对中择优保留并提示手动；手动Refine只提交仍需优化的视图，带前图和细化意见，仅更优合格结果替换。审核优先，允许总耗时超过两分钟。用户已明确最优候选也进入Proposal和新PDF，无需额外确认，后续真正替换的图同步更新。

## 本轮真实缺陷与修复

- OBSERVED：113–116实际每轮文本相同、没有前图；193覆盖claim漏掉refinement。202恢复冻结输入和成员守卫，统一五分钟；worker归档程序QA失败码，独立review PASS不能抹掉实际失败。
- OBSERVED：运行中preview读RPC缺授权导致500；198已部署必要的authenticated执行权，保留匿名拒绝和租户/来源验证。199/200已部署可用图独立读取及服务端最多三次auto合同。
- OUR DESIGN：203在父日夜真正加载后允许取消自动链并保图/意见；204仅到第三次自动优化后做最终择优，不把MANUAL_REVIEW伪装成SUCCEEDED。全通过即停的自动分支不受旧不合格图的乐观分数阻挡，手动替换仍要求严格更高置信度。
- OBSERVED：当前项目列表旧RPC缺状态字段，201修复公开投影。页面、概览和Proposal复用同一可用图解析，不改正式接受指针或已发送文件。
- OBSERVED：单Artwork存档漏口已独立本地提交3759b04；局部提示词重写的approximate尺寸已独立本地提交5879897。后台请求归档实际边界、白名单与查询方式见docs/technical/ai-image-request-prompts.md。
- OBSERVED：额度预检原先使用actor第一个组织。现从经过授权的project_workspace读取当前项目组织，64条server测试通过；不改变既有订阅策略或实际扣费合同。
- OBSERVED：合法评审多文本part需合并，截断/安全/非法schema仍拒绝；reason/fix上限统一1024，避免丢掉合法长意见。Refine增加逐条修复计划和PASS保护，NIGHT带实际配对DAY几何参照。

## 当前源码验证

- `pnpm --dir apps/web exec vitest run` 的明确84文件集合：1,412 passed，2个既有云开关未跑。日志`/private/tmp/signflow-latency.C9oYhp/mockup-full106.log`，退出0。误在根目录运行导致匹配pnpm缓存的93日志不计为通过；已在web包目录按真实路径重新执行。
- tsc退出0：types106.log；33个本任务变更文件eslint退出0：lint106.log。22项SQL/脚本合同、db:validate、verify:workspace退出0：contracts107/db-validate107/workspace107。
- 隔离Next生产构建退出0：prompt-build108.json；864个受比较源码hash与当前工作区相同，排除用户next-env开发改动：build-current-source-readback108.json。构建基于任务overlay，不冒充已提交/已部署代码。
- Playwright使用Google Chrome真实可执行文件的隔离fixture四条通过：根任务PASS无auto、一次auto后PASS立即停且手动不再请求、三次仍未过停下保图、运行中取消保父图。日志chrome-pass100.log；不是新的付费E2E。
- Proposal六条Chrome通过：五视口无横向溢出、工具栏包含按钮、焦点、Reduced Motion、无pageerror、刷新保卡；打开页面时收到当前项目的无数据失效通知后，左卡和PDF预览同步更优Refine图。旧实现红测确认仍显示旧hash，新实现通过：proposal-sync-red101 / proposal-sync-green105。

## 数据库证据及剩余门

[限定数据库证据JSON](current-release-305-database-evidence-2026-12-14.json)包含201–205源hash、机械迁移hash、真实角色回滚结果和CLI精确dry-run清单。201–204此前各自获准预演；205已单独得到本次批准。最终Mockup全文归档、真实attempt、幂等与角色隔离通过；事务ROLLBACK后151条旧历史、函数权限、任务、attempt、正式指针、审计、照片、Cleanup摘要一致，零新任务、零模型、零费用。

原照片已分类且Cleanup已完成，不能为正向模拟而重置；早期测试被不可变保护拦下，未关闭触发器。最终只验证这两种终态拒绝。**未分类PHOTO和RUNNING Cleanup的正向生产归档仍需在后续真实授权流程回读；本地正向provider/runtime检查不冒充生产证据。**

生产目前只到198/199/200，201–205均未正式迁移。精确待推送清单仅162000/162100/162200/162300/162400五项；原151条历史仍有3条SQL差异、12条缺原文。上次正式迁移例外不覆盖本次五项，须取得本次限定历史差异批准；不改旧migration/history。数据库先前滚读回，再部署使用新归档RPC的应用，避免应用先上线导致所有付费请求被日志前置门拦住。

真实113→116旅程仍属于失败基线，不能称已达到每次稳定输出。下一步是在成组发布后完成已授权的真实Chrome/Playwright旅程，核对完整请求确实含前图/意见、实际日夜轮廓、达标停链、最终加载状态、规格刷新/CAD与Proposal同步；未取得这些证据保持IN_REVIEW。下一版本的几何渲染研究已单独归档，不纳入当前功能改动。

2026-12-17 复核。上文的回滚预演仅对应当时的 SQL。204 与 205 已在未上线状态修订，须按[本轮核对](mockup-review-stop-305-verification-2026-12-17.md)重新核验，原记录不能证明新版通过。
