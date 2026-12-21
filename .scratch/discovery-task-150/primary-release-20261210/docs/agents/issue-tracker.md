# Issue Tracker

当前仓库没有远程 issue tracker，使用本地 Markdown。

- 每个可独立验收的 feature 在 `.scratch/<feature>/` 下创建 issue 文件。
- 用户消息中每条以数字序号开头的独立需求都是必须登记的待办：登记后分配唯一编号和 owner，记录状态、验收标准、当前证据与下一动作；每次有实质进展、至少每个工作日以及阶段收尾时复核并更新，不能因后续编号到来而覆盖未完成项。
- 文件名使用 `<wbs>-<short-title>.md`，例如 `.scratch/project-origin/2.2-create-project-service.md`。
- issue 至少包含 WBS、目标、范围、依赖、验收标准、测试命令、状态、证据和台账回写项。
- issue 完成后可以保留为执行证据；主状态必须同步到 `docs/project-management/product-delivery-master-plan.md`。
- 若未来迁移 GitHub/Linear/Jira，先更新本文件和 AGENTS.md，不同时维护两个事实源。
