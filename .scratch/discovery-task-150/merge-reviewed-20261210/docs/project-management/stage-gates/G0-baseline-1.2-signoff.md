# G0 基线 1.2 签核单

- 阶段门：`G0`
- 基线版本：`1.2`
- 自动审计：`NO_GO 0/2`，等待责任人决策
- 审计证据：`.scratch/phase-0-validation/g0-gate-audit.md`
- 测试命令：`node --test .scratch/phase-0-validation/*.test.cjs`
- 阶段门后的产品实施状态：`NOT_STARTED`

## 决策 A — `OPPORTUNITY_BASELINE_READY`

- 责任角色：产品负责人（Product Owner）
- 当前决策：`ACCEPTED`
- 接受声明：我接受将“机会发现（Opportunity Discovery）”作为第一阶段（Phase 1）首个用户可见能力；接受以 Austin/Texas 和一个首发招牌类型作为 MVP 边界；接受在创建招牌项目或开展外联前必须进行人工审核；接受文档中规定的 Vuely 证据边界，以及第一阶段 UI Evidence Map 中列明的差异。
- 证据：
  - `docs/project-management/change-requests/CR-003-opportunity-first-delivery-sequence.md`
  - `docs/vuely-benchmark-mvp-prd.md`
  - `docs/ui-evidence/phase-1-opportunity-discovery.md`
  - `.scratch/phase-0-validation/evidence/source-health-manifest.json`
  - `.scratch/phase-0-validation/evidence/model-eval-candidate-manifest.json`
- 作出决策时必须记录：责任人姓名/角色、`ACCEPTED` 或 `REJECTED`、UTC 时间戳，以及可选的附加条件和有效期。
- 签核记录：当前会话用户；角色：产品负责人（Product Owner）；决定：`ACCEPTED`；UTC 时间：`2026-08-31T06:41:27Z`；附加条件：无；有效期：本基线 `1.2` 有效。

## 决策 B — `DELIVERY_BASELINE_READY`

- 责任角色：技术负责人（Tech Lead）
- 当前决策：`ACCEPTED`
- 接受声明：我接受使用 Supabase 作为后台、Paddle 作为 SaaS 商业交易边界、销售方先签/客户方后签的双方电子签署流程、工作流核心（Workflow Core）与垂直场景包（Vertical Pack）的依赖方向、模型路由与成本规则、两阶段风险分流方案，以及量化交付阶段门具备实施可行性。
- 证据：
  - `docs/adr/0001-adopt-supabase-backend.md`
  - `docs/adr/0002-server-managed-ai-routing-and-credits.md`
  - `docs/adr/0003-adopt-paddle-billing.md`
  - `docs/adr/0004-portable-workflow-core-and-vertical-packs.md`
  - `.scratch/phase-0-validation/portable-contracts.test.cjs`
  - `.scratch/phase-0-validation/unit-economics.test.cjs`
- 作出决策时必须记录：责任人姓名/角色、`ACCEPTED` 或 `REJECTED`、UTC 时间戳，以及可选的附加条件和有效期。
- 签核记录：当前会话用户；角色：技术负责人（Tech Lead）；决定：`ACCEPTED`；UTC 时间：`2026-08-31T06:41:27Z`；附加条件：无；有效期：本基线 `1.2` 有效。

## 阶段门规则

只有当两项决策均为 `ACCEPTED`，且当前自动审计继续保持通过时，G0 才能变为 `GO`。代理不得自行签核。G0 进入 `GO` 后，应更新 `g0-evidence.json`，重新运行 Phase 0 的全部测试和浏览器阶段门，更新研发主台账，然后开始 Phase 1 的任务 1。若任一项被拒绝，必须记录原因并提出新的 Change Request 或 ADR；不得静默降低阶段门标准。
