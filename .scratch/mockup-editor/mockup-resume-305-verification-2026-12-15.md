# 重新打开编辑器后恢复任务

2026-12-15 · Mockup / Codex

OBSERVED 按[现有进度区与审核合同](current-release-305-verification-2026-12-14.md)，首图能预览，自动阶段仍显示进度，达到要求停止，依旧未达标时提示可以手动 Refine。沿用已有交互、文案、权限和样式。

OBSERVED 本机只读脚本 chain118-read.mjs 退出 0。只取项目 19、同一成员与同一招牌、照片和 Cleanup 的上游状态、耗时和审核摘要。114、115、116 三次自动任务 65.70、71.34、69.60 秒，日景 QA 为真，夜景 QA 为假，错误为 MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT。两次手动任务 117、118 分别 8.08、18.30 秒，终态 MANUAL_REVIEW、MOCKUP_REFINEMENT_UNCHANGED，保留日夜图。两者 attempt 均为 CALL_STARTED，未填审核、失败码或完成时刻。五个待发布版本均未出现。本次没有发起新生成或业务写入。

INFERRED 仅凭上述记录无法确定 117、118 的调用是否送达模型、获何响应或扣费情况，不能把它们归因为审核拒收。参考[第一次实际旅程](refine-dispatch-305-verification-2026-12-14.md)。需正式部署后对照服务端阶段、后台请求归档和结算证据。

OUR DESIGN 优先跟踪照片和 Cleanup 对应的新任务，兼容先于工作区快照的提交。已完成的编号不会从旧工作区快照重启。新的标签页仅轮询服务器已授权的任务。原标签页按相同作用域保存自动子任务、父任务与候选标识，不保存链接、图片或凭据。刷新时从有权限的当前照片重新读图，匹配父任务，待日夜图加载齐后恢复 Cancel，数据库仍须核对完整图片哈希、成员与取消权限。清空整个会话后无法证明父子关系，仍接回进度但不推测取消凭据。手动提示从当前可用版本派生。

## 验证

临时记录位于 `/private/tmp/signflow-latency.C9oYhp/`，未更改生产角色校验。

| 操作 | 实测证据 |
| --- | --- |
| 修复前 Google Chrome + Playwright，mockup-three-auto-refinements.spec.ts | chain-chrome131.log 退出 1，刷新后手动提示消失、无本地任务 ID 时不读取运行中任务、刷新后取消入口缺失，三处均可重现 |
| apps/web 下 pnpm exec vitest run，mockup-pending-read、mockup-editor 和 mockup-generation-client | chain-red131.log 退出 1，新增两个单测失败。chain-green132.log 退出 0，85 通过。覆盖不同照片和底图、本地较新、已完成保护以及超出 JS 安全整数的编号 |
| pnpm exec tsc --noEmit --incremental false，pnpm exec eslint --max-warnings=0 | chain-types132.log 退出 0。chain-lint132.log 退出 1，补足依赖后 chain-lint133.log 退出 0 |
| 隔离 Next 构建，python3 price-build134.py 和 price-build133.py | 均退出 0。134 为正式入口，排除环境生成的 next-env.d.ts 后 864 项源文件哈希相同。133 仅将 mockups/new/page.tsx 替换为既有 Owner 测试入口，编辑器实现相同 |
| Playwright 指定 Google Chrome，mockup-three-auto-refinements.spec.ts 与 proposal-details-integration.spec.ts 定向场景 | chain-chrome133.log 退出 0，16/16。包含通过即停、三次上限、新标签页恢复、刷新后取消、10 个 Proposal 场景和五视口。无新增可见组件，无生产请求 |

Owner 为 Mockup / Codex。仍需在生产前滚后以授权成员真实验证，包括同一任务在不同标签页恢复、真实取消与审核、费用和完整请求追踪。当前不认定已经上线或通过真实付费验收。
