# Phase 1 / G1 量化门审计

- 审计时间：2026-09-17
- 当前决策：`NO_GO / IN_REVIEW`
- 评估入口：`node .scratch/phase-1-opportunity-discovery/g1-readiness.cjs`
- 候选证据：`g1-evidence.candidate.json`
- 云端边界：只消费 Product Owner 手动执行后提供的脱敏回执；研发代理不执行 Supabase 云端写入。

## 已满足的核心指标

| 指标                             | 当前证据 |  门槛 | 结论 |
| -------------------------------- | -------: | ----: | ---- |
| 已批准真实来源                   |        4 |     4 | PASS |
| 冻结连接器合同记录               |       80 |  4×20 | PASS |
| 公开只读 qualified Opportunity   |    4,380 |   >=1 | PASS |
| 公开四源 Evidence 可读抽样       |    80/80 | 80/80 | PASS |
| provenance 完整率                |     100% |  100% | PASS |
| raw overwrite / duplicate Signal |    0 / 0 | 0 / 0 | PASS |
| 自动合并 / 未授权自动操作        |    0 / 0 | 0 / 0 | PASS |
| 非云端浏览器门                   |    18/18 | 18/18 | PASS |
| 五视口技术回归                   |      5/5 |   5/5 | PASS |
| 横向溢出 / console error         |    0 / 0 | 0 / 0 | PASS |
| 第二款紧凑 A-06 Logo 合同        |      4/4 |   4/4 | PASS |

## 尚未满足的硬门

1. 完成 `100/100` 条资格判断和本轮全部 `38/38` 条强关系 merge 判断；precision/误报/merge precision 分别达到 `>=70% / <=30% / >=98%`。当前为 `0/100` 与 `0/38`。
2. Product Owner 书面接受当前五视口 Opportunity 整体视觉基线；单按钮 UI 已接受，但不自动等于整页视觉接受。接受后将 `visualBaselineApproved` 与 `productOwnerUi` 设为 `true`。
3. Product Owner 按 `docs/project-management/stage-gates/G1-manual-cloud-verification.md` 执行 A 门，回传 `G1_REAL_EVIDENCE`；必须证明云端持久化 qualified 投影、100 次真实认证读取、p95 `<800ms`、trace 覆盖率 `100%`。旧 `749` 是资格规则前历史投影，不再作为当前质量完成证据。
4. Product Owner 准备另一个不同 Organization 的 active-member 普通账号，执行 B 门并回传 `G1_MANUAL_ISOLATION_EVIDENCE`；必须证明 Beta 的读取/命令均被拒绝、Alpha stage/version 前后不变、成功状态写入数 `0`。
5. migration history drift 必须通过只前滚/官方 repair 流程对齐为 `0`；不得 reset、伪造历史或直接修改 Supabase 管理表。
6. 上述回执进入候选证据后，G1 E2E 必须达到 `12/12`、WBS 1.1–1.10 全部 `DONE`，并取得 Product Owner 运行验收。

## 当前机器判定

评估器以 fail-closed 方式报告未完成 WBS、人工资格/聚合判断、migration drift、双租户真实隔离门、100 次性能门、G1-12、视觉批准和最终运行批准。G1-12 只允许跨租户拒绝请求，成功业务写入必须为 `0`；任一 P0 失败都直接保持 `NO_GO`，不会被 `4,380` 条公开只读机会或其他通过项平均掩盖。

Phase 2 启动次数保持 `0`。G1 未通过前不得开始 Phase 2。
