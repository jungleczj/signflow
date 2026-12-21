# WBS 0.8 — Supabase、模型路由与 SaaS 单位经济基线

- Status: DONE
- Actual start: 2026-08-30
- Actual finish: 2026-08-30
- Owner: Tech Lead / Product
- Goal: 将后台统一为 Supabase，定义不暴露给用户的模型路由，补齐中外生图 API 对比、套餐额度和防亏损测算。
- Deliverables:
  - `docs/technical/complete-technical-specification.md`
  - `docs/technical/supabase-database-schema-spec.md`
  - `docs/technical/supabase-repository-scaffold-spec.md`
  - `docs/research/model-api-cost-routing.md`
  - `docs/business/saas-pricing-and-unit-economics.md`
  - `docs/adr/0001-adopt-supabase-backend.md`
  - `docs/adr/0002-server-managed-ai-routing-and-credits.md`
- Acceptance:
  - Supabase/worker 边界、schema/RLS/Storage/queue/migration 约束明确。
  - Seat、Shop Location、Project、AI image、signals、Places 额度可计量。
  - Vuely 套餐对比和 100% 配额 COGS/毛利可复算。
  - 中国模型至少覆盖万相、Seedream、混元、百度，并区分美国生产候选与实验候选。
  - 原 PRD、设计、实施计划、AGENTS 和研发台账已对齐。
- Verification: Markdown link scan、legacy-provider scan、placeholder scan、`git diff --check`。
- Actual external cost: $0（仅文档研究；未调用付费模型 API）。
- Next action: WBS 0.4 数据源 health；WBS 0.5 100 图模型评测集和真实 accepted-image 成本；WBS 0.6 geometry/cleanup spike。

