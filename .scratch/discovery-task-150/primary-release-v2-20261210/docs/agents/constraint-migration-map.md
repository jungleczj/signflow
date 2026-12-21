# AGENTS.md Constraint Migration Map

本文记录 2026-09-08 的文档架构迁移，证明根 `AGENTS.md` 从规则百科全书压缩为入口地图时没有丢失实质约束。

| 原 `AGENTS.md` 主题                                                                           | 新 canonical 文档                                                                                      | 根入口保留内容                                       |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| 必读顺序与证据标签                                                                            | [`AGENTS.md`](../../AGENTS.md)、[`PRODUCT_SENSE.md`](../PRODUCT_SENSE.md)、[`DESIGN.md`](../DESIGN.md) | 必读地图与三类证据标签全文保留                       |
| Project 双入口、幂等、人工确认、`VISUAL_ONLY`、版本、Paddle、双签、Shop Location、可移植 Core | [`PRODUCT_SENSE.md`](../PRODUCT_SENSE.md)、[`ARCHITECTURE.md`](../../ARCHITECTURE.md)                  | 全部最高优先级产品不变量以压缩列表保留               |
| Vuely-first、品牌、演示认证、UI Evidence、五视口与 Product Owner 阶段门                       | [`FRONTEND.md`](../FRONTEND.md)、[`QUALITY_SCORE.md`](../QUALITY_SCORE.md)                             | Vuely-first、证据先行、演示路由与人工阶段门保留      |
| 研发任务与 Sign Project 分离                                                                  | [`PRODUCT_SENSE.md`](../PRODUCT_SENSE.md)、[`PLANS.md`](../PLANS.md)                                   | 状态分离摘要保留                                     |
| 来源证据、许可、联系方式、租户、金额/时间/hash、secret/PII                                    | [`SECURITY.md`](../SECURITY.md)                                                                        | secret/PII、租户和来源不可变摘要保留                 |
| AI 确定性、registry、评测、fallback、图片一致性、额度与成本                                   | [`RELIABILITY.md`](../RELIABILITY.md)                                                                  | 确定性计算、人审与无限重试禁令保留                   |
| Supabase 架构、RLS/GRANT、Storage、Edge/worker、单项目生产即测试                              | [`SECURITY.md`](../SECURITY.md)、[`ARCHITECTURE.md`](../../ARCHITECTURE.md)                            | 云端只通知人工执行、单项目、禁止 reset 保留          |
| 核心纵向切片、并行规划、TDD、模块边界、migration、依赖、git 安全                              | [`PLANS.md`](../PLANS.md)、[`ARCHITECTURE.md`](../../ARCHITECTURE.md)                                  | 核心优先、并行条件、最小反馈回路、禁止破坏性操作保留 |
| 测试分层、P0、`DONE` 和新鲜证据                                                               | [`QUALITY_SCORE.md`](../QUALITY_SCORE.md)                                                              | 不得无验证宣称完成、P0 摘要保留                      |
| 主台账、状态、阻塞、Change Request/ADR                                                        | [`PLANS.md`](../PLANS.md)、[`exec-plans/index.md`](../exec-plans/index.md)                             | 主台账和变更控制入口保留                             |
| Issue、triage、domain 与 harness 工作法                                                       | [`agents/`](./)、[`harness-engineering.md`](./harness-engineering.md)                                  | agent 文档索引保留                                   |

## 验证原则

- “迁移”只改变规则的承载和导航，不改变强度、例外或审批角色。
- canonical 文档保留完整细则；根入口保留最容易造成不可逆产品、安全或权限错误的规则。
- 自动链接检查必须覆盖根入口及上表全部新文档。
- 后续删除或改写专题规则时，必须同步更新本表并通过对应 Change Request/ADR，而不是只改根入口摘要。
