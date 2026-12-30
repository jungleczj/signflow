# Architecture Decision Records

命名：`NNNN-short-title.md`。状态使用 `Proposed / Accepted / Superseded / Rejected`。

每份 ADR 至少包含：Context、Decision、Alternatives、Consequences、Security/Cost impact、Rollback 或 superseding 条件。跨模块边界、数据供应商、模型策略、不可逆 schema 和外部协议变化必须记录 ADR。

## 当前 ADR

- [ADR-0001：采用 Supabase 作为核心后台](./0001-adopt-supabase-backend.md) — Accepted
- [ADR-0002：后台托管模型路由与业务额度](./0002-server-managed-ai-routing-and-credits.md) — Accepted
- [ADR-0003：采用 Paddle Billing](./0003-adopt-paddle-billing.md) — Accepted
- [ADR-0004：可移植 Workflow Core 与 Vertical Pack](./0004-portable-workflow-core-and-vertical-packs.md) — Accepted
- [ADR-0005：单项目云端 Supabase，生产即测试](./0005-single-project-cloud-supabase.md) — Accepted
- [ADR-0006：服务端受保护区域图像 QA](./0006-server-side-protected-region-image-qa.md) — Accepted
- [ADR-0014：固定来源及公开商机联系人档案](./0014-public-discovery-source-contact-archive.md) — Accepted，限定本轮数据库档案，不含前端采用或外联
- [ADR-0015：权威原始登记与独立渠道联系人核验](./0015-authoritative-contact-cross-verification.md) — Accepted，保留独立双源、唯一最高与禁止联系硬门；不代表采购权限或外联授权
- [ADR-0016：可切换的 SaaS 收款服务商（Paddle / CREEM）](./0016-creem-payment-provider-switch.md) — Accepted，数据库开关即时切换，共享意图/事件/权益投影
- [ADR-0017 签署用 Proposal 的服务端打印](./0017-proposal-print-chromium.md) — IN_REVIEW
- [ADR-0018 搜索、授权与业务归因](./0018-search-and-consented-attribution.md) — Proposed
