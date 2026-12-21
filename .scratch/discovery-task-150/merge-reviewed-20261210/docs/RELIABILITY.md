# Reliability and AI Determinism

本文件是 AI 路由、确定性计算、降级、可观察性和结果一致性的专题规则。模型策略的正式决定见 [`ADR-0002`](./adr/0002-server-managed-ai-routing-and-credits.md)。

## AI 与算法硬约束

- 计价、税费、尺寸、几何、评分求和、权限和状态机必须用确定性代码实现，不得交给 LLM。
- 模型 ID、费率、prompt version、schema 和 token 限制只在 Model Registry 配置，禁止散落在业务代码。
- AI 输出必须通过结构化 schema；保存输入 hash、模型、usage、费用、延迟和人工覆盖结果。
- 未通过固定评测集的模型不得进入生产候选或 fallback。
- 成本优化必须同时报告质量变化；不得为了降价绕过质量门。
- API 失败按“有限重试→已评测 fallback→人工队列”降级，禁止无限重试。
- 图像生成不得修改受保护的建筑线、门窗、Logo 几何或测量基准；几何和尺寸由 scene graph 决定。
- 同一门店的测试、演示和评测图片必须使用带内容 hash 的冻结母版派生；白天/夜晚、左右视角、遮挡和画质变体必须保持建筑体量、屋顶线、招牌基准面、门窗数量与相对位置、立面材料、路缘及可见周边环境一致。任何无法证明同源或出现结构漂移的生成结果必须拒收，不得进入评测集或作为产品能力证据。
- 用户不得选择或看到具体模型/API；UI 只表达业务动作，后台只能在已通过任务评测和区域/许可门的候选中路由。
- AI Image Credit 仅在成功结果保存且通过系统 QA 后扣减；供应商失败、内部重试和 QA 拒绝不得扣用户额度。
- 模型比较使用 `cost_per_accepted_result`，必须包含输入、重试、worker 和失败率，不能只比较供应商标价。

## 可观察性与失败语义

- 禁止占位实现、假成功、吞异常和无界重试；错误必须可操作并含 trace id。
- 结构化日志使用稳定 event name 和可查询字段，但不得含 secret、token、会话或 PII。
- 可重试写操作必须使用业务幂等键；重试不得重复扣额度、创建版本、发送通知或生成业务结果。
- 性能门必须明确数据规模、冷热状态、测量边界、样本数和判定阈值；只报告供应商标称延迟不算验证。
- 运行证据必须与当前 diff、当前输入 hash 和当前配置版本绑定；旧运行结果不能证明新变更。

图像与场景一致性详见 [`mockup-pipeline-spec.md`](./templates/mockup-pipeline-spec.md)，质量证据见 [`QUALITY_SCORE.md`](./QUALITY_SCORE.md)，成本与模型研究见 [`model-api-cost-routing.md`](./research/model-api-cost-routing.md)。
