# Plans, Delivery, and Change Control

本文件定义研发计划、执行和台账规则。当前状态唯一事实源是 [`product-delivery-master-plan.md`](./project-management/product-delivery-master-plan.md)；执行计划索引见 [`exec-plans/index.md`](./exec-plans/index.md)。

## 核心优先与并行规划

- 全项目第一优先级是尽快形成并真实测通最薄的端到端核心链路：`Opportunity（或手工入口）→ Project → Survey → Mockup → Pricing → Proposal → Seller + Client Signatures → Handoff`。阶段计划、任务排序、人员/Agent 分配和验收节奏都必须服务于这条纵向链路，不得因局部模块追求完整而延迟下一核心节点。
- 每个阶段必须优先实现并测通该阶段的核心业务纵向切片，这是最高执行优先级。核心功能尚未形成真实、可运行、可验证的端到端闭环时，不得把时间主要投入 migration history、文档润色、非阻断视觉微调、扩展性预留或其他边缘外围事项。
- 外围需求只能在不争用核心路径资源的前提下并行推进，或在核心量化验收通过后逐步收尾；不得阻塞、延迟、替代核心实现与核心验收，也不得用外围测试通过声称阶段完成。
- 每个阶段的验收必须优先证明其输入能够真实进入、核心转换能够完成、输出能够被下一阶段消费；仅证明孤立页面、局部单元或外围设施，不得视为核心阶段完成。
- 当上一阶段的核心输入、核心转换和下游可消费输出已在当前 diff 上验证，所有未闭合项均登记 owner、影响、解除条件和下一动作，并由 Product Owner 书面确认时，可以启动下一阶段。此重叠只改变启动顺序，不得把上一阶段写成 `DONE/GO/PASS`，也不得跳过任何原量化完成门。
- 若未闭合项会使下一阶段依赖不可信，或涉及跨租户、权限、金额、幂等、不可变版本、数据丢失等 P0 完整性/安全阻断，受影响的下游真实功能必须等待；独立的证据研究、UI 合同、无副作用预览可先行。CR-006 UI-first 门与云端 Supabase 受控写入审查门继续适用。
- 每个阶段开始前必须先规划任务顺序，明确核心纵向切片、前置依赖、关键路径、可并行任务、负责人/代理和汇合验收点。
- 不存在前置依赖、不会争用同一变更面或核心路径资源的任务必须并行开展，不得无故串行等待；存在文件冲突、共享状态或外部副作用依赖的任务必须按依赖顺序执行。
- 并行安排不得削弱核心功能的最高优先级，主执行流必须持续推进核心实现与真实验收。

## 实施纪律

- 先写/更新领域合同和验收场景，再改实现。
- 新功能和缺陷执行 failing test → minimal implementation → passing test → refactor。
- 每个模块保持单一职责；跨模块只能使用公开应用服务或事件，不直接修改其他模块的表。
- 通用包只能依赖通用契约；垂直场景包可依赖内核并注册 adapter，内核反向 import 任何场景包为 CI 硬失败。
- 新增工作流能力必须同时通过 `SIGNAGE` 与匹克球场 fixture 的架构契约测试；匹克球场 fixture 只用于可移植性验收，不扩大 SignFlow MVP 面向客户的范围。
- 所有写操作携带 organization、actor 和 idempotency key。
- migration 必须 forward 可测、rollback/roll-forward 策略明确；禁止手工改生产数据作为正式修复。
- 禁止占位实现、假成功、吞异常和无界重试。错误必须可操作并含 trace id。
- 不新增依赖或外部供应商，除非记录动机、许可、安全、成本、替代方案和 ADR。
- 不执行 destructive git/file 操作，不覆盖用户未提交修改，不 push/发布/迁移生产，除非用户明确授权。

## 研发状态与台账

- 研发状态只使用 `NOT_STARTED/IN_PROGRESS/BLOCKED/IN_REVIEW/DONE/DEFERRED`。
- 开始任务时更新实际开始时间和状态；结束时更新实际完成、完成率、证据、成本和下一步。
- 阻塞超过 2 个工作日必须登记 RAID/issue、owner、解除条件和预计日期。
- 需求、架构、模型、数据源、阶段门或工期变化必须写 Change Request 或 ADR 后才能执行。
- 阶段进度按权重计算；没有证据不得设为 100%。
- 用户消息中以数字序号开头的每条独立需求必须及时进入对应专项待办清单，记录唯一编号、owner、研发状态、验收证据和下一动作；执行期间按进展节点及至少每个工作日复核未完成项，状态变化同步本主台账。
- 软件台账不进入客户可见的招牌项目 UI，也不与招牌项目业务状态共用表。

任务合同、证据和决策日志格式见 [`agents/harness-engineering.md`](./agents/harness-engineering.md) 与 [`agents/issue-tracker.md`](./agents/issue-tracker.md)。
