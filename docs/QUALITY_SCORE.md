# Quality Score and Completion Gates

本文件定义研发变更的最低质量证据。具体阶段量化指标仍以 [`product-delivery-master-plan.md`](./project-management/product-delivery-master-plan.md) 和已批准 stage gate 为事实源。

## 测试分层

- 单元测试覆盖纯领域规则；integration 覆盖 DB/queue/storage；contract 覆盖连接器；E2E 覆盖关键用户路径；视觉功能有 golden/visual regression。
- 权限、金额、幂等、版本和租户隔离是 P0 测试，不得通过 mock 掩盖。
- 新功能和缺陷遵循 failing test → minimal implementation → passing test → refactor。
- 发现与任务无关的失败时保留现场并登记 issue；不得删除、跳过或放宽测试来制造通过。

## 完成门

- 每次交付必须附逐项三方核对：Vuely `OBSERVED` 证据、仓库既有 PRD/spec/验收条目、当前 diff 的命令或产物证据；无法直接观察的行为只能标记为 `INFERRED` 或 `OUR DESIGN`。
- 未满足项不得省略或模糊处理，必须记录 owner、影响、解除条件和可重放的下一验证动作；页面存在、交互文案或单一状态字段不能作为核心功能完成证据。
- `DONE` 必须同时具备：实现、相关测试通过、验收标准通过、证据链接、文档/台账更新。
- 不得声称“完成/通过/修复”而没有在当前变更上运行验证命令并记录结果。
- 证据必须记录精确命令、退出状态、关键计数、运行时间和产物路径；旧提交、其他 worktree 或变更前的结果无效。
- 命令因环境或权限无法运行时只能标记为未验证/阻塞，并记录 owner、解除条件与下一条命令。
- 人工验收、法律/商业决定和云端 Supabase 手动操作没有完成时，自动门通过也不能代替对应阶段门。
- 认证功能的完成证据必须包含一次真实 `provider → Supabase callback → session → requested next route → authorized read/write` 旅程；mock OAuth、仅检查请求 URL 或仅渲染登录页只能算本地合同测试，结果必须明确标记为 `UNVERIFIED`，不得写成登录可用或验收通过。

## UI 阶段门

- 每个 UI 阶段提供 1440×900、1280×720、768×1024、390×844、360×800 五视口截图。
- 每个登录态 UI 阶段必须在可滚动长页面上验证：desktop/tablet 左侧应用菜单滚动前后相对视口位置不变，mobile 底部导航滚动前后仍贴合视口底边；五视口偏移失败数必须为 `0/5`。
- 横向溢出为 0、控制台错误为 0，并保存键盘/焦点/Reduced Motion 证据。
- Product Owner 必须书面接受 Vuely 对齐与全部有意差异后才能 `DONE`。
- UI 未获验收时相关 WBS 最高为 `IN_REVIEW`，不得开启背后的真实同步、持久化写命令、通知、计费或付费 AI。

## 风险匹配的标准命令

| 变更类型            | 最低入口                                                         |
| ------------------- | ---------------------------------------------------------------- |
| 纯文档              | `pnpm exec prettier --check <changed.md...>`、`git diff --check` |
| TypeScript/应用逻辑 | 相关测试、`pnpm lint`、`pnpm typecheck`                          |
| 工作区/脚本         | 相关测试、`pnpm verify:workspace`                                |
| Schema/migration    | 相关 DB contract、`pnpm db:validate`                             |
| UI                  | 相关组件测试、定向 `pnpm test:e2e`、五视口人工门                 |
| 跨模块/发布候选     | `pnpm test`、`pnpm build` 及相关阶段 gate                        |

完整反馈回路与 verifier 规范见 [`agents/harness-engineering.md`](./agents/harness-engineering.md)。
