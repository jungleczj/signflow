# CR-006：阶段 UI 先行与跨阶段视觉一致性

- 状态：`APPROVED`
- 提出/批准日期：2026-09-07
- 提出人/批准人：Product Owner / Tech Lead（当前会话明确要求）
- 基线版本：Baseline 1.2 Delivery Addendum

## 需求与价值

每个含 UI 的研发阶段必须先把完整页面、关键状态和 Vuely 对标差异做成可操作预览，交由 Product Owner 审核；审核通过后才允许接入该阶段的真实数据、持久化命令和外部副作用。这样可以在昂贵的业务集成前固定交互方向，并保证 Opportunity、Project、Survey、Mockup、Proposal 等阶段属于同一套 SignFlow 产品。

## 变更

1. 每个含 UI 的阶段按 `证据补齐 → UI 合同/预览 → 自动视觉与可用性验证 → Product Owner 书面验收 → 真实功能接入 → 阶段量化门` 顺序执行。
2. UI 未获书面验收时，相关 WBS 最高为 `IN_REVIEW`；不得启动该 UI 背后的新增真实数据同步、持久化写命令、通知、计费或付费 AI 调用。
3. 可以在 UI 审核前完成不改变用户可见行为的通用底层、测试夹具与安全基础，但不得把它们声明为该阶段功能已交付。
4. 所有阶段复用同一 Vuely-first 应用壳层、canonical Logo、色彩/字号/间距 token、组件形态、状态反馈、响应式规则和 100–150ms 动效节奏；有意差异必须登记在对应 UI Evidence Map。
5. Opportunity Discovery 的剩余真实数据激活从本变更批准时起暂停，待 Product Owner 明确接受当前 Phase 1 UI 后继续。

## 量化验收

- 对应阶段 UI Evidence Map 覆盖率：`100%`。
- 五视口预览：`5/5`；横向溢出：`0`；console/page error：`0`。
- 键盘、焦点、Reduced Motion 关键路径通过率：`100%`。
- 未解释的跨阶段 token/组件偏差：`0`；未登记的 Vuely 偏离：`0`。
- Product Owner UI 书面验收：`1/1`，之后才解除真实功能接入门。
- 功能接入完成后仍需通过该阶段原有 G 门；UI 预审不替代最终阶段验收。

## 决策

`APPROVED`。写入 `AGENTS.md` 与研发主台账，并从 Phase 1 当前 UI 评审点立即生效。
