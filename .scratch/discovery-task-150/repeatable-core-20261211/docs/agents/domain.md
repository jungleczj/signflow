# Domain Documentation Rules

本仓库使用 single-context 布局：

- `CONTEXT.md`：稳定的领域术语、边界和不变量。
- `docs/PRODUCT_SENSE.md`：产品不变量、领域分离和证据标签的专题事实源。
- `ARCHITECTURE.md`：模块边界、依赖方向和平台决策地图。
- `docs/adr/`：重要且难以逆转的架构决定。
- `docs/vuely-benchmark-mvp-prd.md`：产品范围和用户价值。
- `docs/superpowers/specs/`：批准后的设计合同。
- `docs/project-management/`：当前 SaaS 的研发计划与状态。

代理先按根 `AGENTS.md` 地图读取 `CONTEXT.md` 和任务专题入口，再读直接相关的 spec/ADR。新的稳定术语或边界先更新 CONTEXT/PRODUCT_SENSE；架构取舍写 ADR；暂时性执行状态只写研发台账，不污染领域文档。
