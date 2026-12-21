# CR-001 — Quantified Stage Gates

**状态：** PROPOSED  
**提出日期：** 2026-08-30  
**提出角色：** Project Planning Agent  
**批准角色：** Product Owner、Tech Lead  
**关联基线：** `docs/project-management/product-delivery-master-plan.md` Baseline 1.0

## 需求

将现有文档中只有方向、尚无精确数值的阶段门补成可自动或人工复核的量化标准。已有数值继续沿用；下列五项为 `OUR DESIGN` 新增建议：

1. Phase 7 容量测试达到 5 家试点预估峰值的 `3倍`。
2. Phase 7 试点灾备目标为 RPO `<=24小时`、RTO `<=4小时`。
3. Phase 8 Survey→Proposal 相对每家试点前基线的中位时间缩短 `>=30%`。
4. Phase 8 每家至少 1 个 Qualified Opportunity 到达 Published Proposal，North Star 总样本 `>=3`。
5. G8：全部 P0 指标通过且 `>=8/10` 为 GO，`6–7/10` 为 CONDITIONAL，`<=5/10` 或任一 P0 失败为 NO-GO。

## 商业价值

- 阶段评审可以基于同一分母、样本量和阈值决定是否继续投资。
- 避免把“能演示”误判为“可试点”，或用平均分掩盖安全、金额、版本和数据完整性失败。
- 为试点客户建立明确的可靠性、提速和恢复预期。

## 影响

- **范围：** 不增加产品模块，只增加验证、测量和签署要求。
- **工期：** Phase 7 预留一次负载演练和一次灾备演练；仍在原 W21–W22 内执行。
- **成本：** 增加临时负载环境、演练工时和埋点分析成本，纳入 WBS 7.5、7.6、8.4 实际成本。
- **风险：** 若 Supabase 备份产品或试点网络条件不能满足目标，G7 必须 CONDITIONAL/NO-GO，不能降低数字后静默通过。

## 替代方案

1. 只要求“完成演练”而不设阈值：不可比较，拒绝。
2. 直接采用更严格的 RPO `<=1小时`：需要 PITR 和更高成本，首个 3–5 家试点暂不采用。
3. 不设相对提速，只看 `<15分钟`：会忽略客户原流程已很快或基线差异，作为绝对门保留但不足以单独判断价值。

## 决策条件

- Product Owner 接受 Phase 8 业务价值阈值和 G8 计分。
- Tech Lead 接受 3 倍容量、RPO/RTO 的技术可行性与预算。
- 批准后，将五项数字回写研发主台账 Baseline 1.1；拒绝时保留本记录并在新 CR 中给出替代数字。

## 当前决定

`PROPOSED`。在 Product Owner 与 Tech Lead 共同批准前，配套阶段计划中的五项数字用于估算与评审准备，不改变 Baseline 1.0 的正式阶段门。
