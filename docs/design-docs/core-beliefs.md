# Core Beliefs

这些原则用于导航取舍，具体可执行约束以所链接专题文档为准。

1. **人类掌舵，代理执行。** 产品判断、审批、外部权限和云端 Supabase 写操作保留给明确授权的人；代理准备可审查材料并自动化可安全验证的部分。见 [`SECURITY.md`](../SECURITY.md)。
2. **核心用户闭环优先。** 先交付当前阶段真实、可运行、可验证的纵向切片，再处理不阻断核心的外围整理。见 [`PLANS.md`](../PLANS.md)。
3. **证据先于断言。** `OBSERVED/已观察`、`INFERRED/实现推断`、`OUR DESIGN/我们的设计` 不混写；完成声明必须绑定当前变更的新鲜验证。见 [`PRODUCT_SENSE.md`](../PRODUCT_SENSE.md) 与 [`QUALITY_SCORE.md`](../QUALITY_SCORE.md)。
4. **边界强约束，边界内自主。** 产品、领域、租户、版本、金额、依赖方向和副作用由 contract/constraint 强制；局部实现可以在边界内选择最简单可维护方案。见根 [`ARCHITECTURE.md`](../../ARCHITECTURE.md)。
5. **确定性决定业务真相。** 金额、尺寸、几何、评分、权限、状态机和签名有效性不用 LLM 猜测。见 [`RELIABILITY.md`](../RELIABILITY.md)。
6. **仓库是记录系统。** 事实、决策、计划、验证和反馈必须版本化、可发现、可重放；聊天和代理记忆不是事实源。见 [`agents/harness-engineering.md`](../agents/harness-engineering.md)。
7. **重复反馈变成工具。** 可检测的缺陷模式转成 schema、contract、test、lint 或 verifier，并提供可操作错误。见 [`agents/harness-engineering.md`](../agents/harness-engineering.md)。
8. **Vuely-first，不复制专有资产。** 登录态体验以已观察 Vuely 证据为第一基准；SignFlow 品牌、文案、素材和源码保持独立。见 [`FRONTEND.md`](../FRONTEND.md)。
