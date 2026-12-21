# CR-005：Vuely-first 登录态产品 UI

- 状态：`APPROVED`
- 提出/批准日期：2026-09-04
- 提出人/批准人：Product Owner / Tech Lead（当前会话明确要求）
- 基线版本：Baseline 1.2 UI Addendum

## 需求与商业价值

SignFlow 的登录态产品 UI 必须与 Vuely 登录态应用的视觉语言和交互节奏保持一致。Opportunity Discovery 虽然是 SignFlow 的差异化模块，仍需让目标招牌公司感到它是同一类成熟、易上手的工作流产品，而不是另一个通用数据仪表盘。

## 变更

1. 登录态 Vuely 成为内部产品 UI 的第一视觉基准；Linear/Stripe 只补充 Vuely 未展示的可用性、表单和无障碍细节。
2. Opportunity 使用 SignFlow 自有信息架构和数据，但复用 Vuely 已观察的应用壳层、密度、层级、组件形态、响应式模式和 100–150ms 反馈节奏。
3. 公开落地页与内部工作台分开取证；禁止把官网大圆体、天空渐变等营销语言直接套入工作台。
4. `/` 直接进入 `/opportunities`，线索发现页为首个产品入口；登录变为按需动作。未认证用户不得读取真实租户数据或执行命令。
5. 每个 UI 阶段实现前回看对应 Vuely 视频/关键帧并更新 UI Evidence Map，阶段门必须由 Product Owner 进行视觉验收。

## 影响

- 范围：不增加业务功能；重构 Phase 1 及后续内部 UI 的视觉外壳和验收证据。
- 工期：Phase 1 G1 前增加一次视觉校准与五视口回归，不改变 24 周里程碑基线。
- 成本：无新增供应商；增加视觉回归和人工评审时间。
- 风险：逐像素复制品牌资产或把 Opportunity 推断误写成 Vuely 事实；通过证据标签、原创资产和差异清单控制。
- 安全：入口页面可见不代表数据公开；API、Supabase grant 和 RLS 继续 fail closed。

## 替代方案

- 保持现有 Linear/Stripe 混合外观：拒绝，无法满足 Product Owner 对 Vuely 风格一致性的要求。
- 复制 Vuely 品牌与源代码：拒绝，超出允许的同构范围并引入知识产权风险。

## 量化验收

- UI Evidence Map 覆盖本阶段路由/状态：`100%`。
- 未标记的 Vuely 推断：`0`；复制 Vuely 专有品牌资产：`0`。
- 五视口截图：`5/5`；横向溢出：`0`；console/page error：`0`。
- 键盘、焦点与 Reduced Motion 关键路径通过率：`100%`。
- Product Owner 明确接受 Vuely 对齐与有意差异后，相关 UI WBS 才能 `DONE`。

## 决策

`APPROVED`。约束已写入 `AGENTS.md`、UI 设计规范、Phase 1 UI Evidence Map 和研发主台账决策记录。
