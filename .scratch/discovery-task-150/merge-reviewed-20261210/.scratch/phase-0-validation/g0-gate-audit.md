# G0 阶段门审计——基线 1.2——2026-08-31

**决策：** `GO`  
**复合门就绪度：** `2 / 2`  
**签核时间：** `2026-08-31T06:41:27Z`  
**规则：** 两个复合门的每个 P0 子检查都必须通过；禁止使用平均值掩盖失败。

| 复合门 | 已通过的自动化 P0 子检查 | 责任人签核 | 结果 |
|---|---|---|---|
| `OPPORTUNITY_BASELINE_READY` | Vuely 19/19；Opportunity UI 证据 100%；4 个来源 × 每源 20 条样本；provenance 100%；两个各 100 条的候选集；300 对实体审核候选；人工标签冒充数 0；Austin/单一招牌类型范围 | 产品负责人于 `2026-08-31T06:41:27Z` 接受 | `PASS` |
| `DELIVERY_BASELINE_READY` | Core→vertical 依赖边 0；Signage/Pickleball fixture 100%；五种 UI 视口；控制台错误 0；键盘/Reduced Motion；毛利 76.3/70.9/64.8%；延后实验全部归属；合成图片计作现场证据数 0 | 技术负责人于 `2026-08-31T06:41:27Z` 接受 | `PASS` |

## CR-003 调整后的阶段归属

| 证据/实验 | 所属阶段门 | G0 状态 |
|---|---|---|
| 300 对人工标注实体样本 + 200 条机会质量标签 | G3 | 不阻塞 G0 |
| 真实门店采集 + iOS/Android 弱网矩阵 | G4 | 不阻塞 G0 |
| 几何、清理、同门店白天/夜晚/多角度回归 | G5 | 不阻塞 G0 |
| 历史报价、Proposal 渲染和生产级双方签署 | G6 | 不阻塞 G0 |

合成图片保持 `SYNTHETIC_SPIKE_ONLY`，不得满足真实现场阶段门。同门店结构一致性规则由 `AGENTS.md` 强制执行，并随合成资产集记录。

## 当前自动化证据

- Phase 0 Node 测试：`20/20 PASS`
- 落地页浏览器交互合同：`PASS`
- 五种视口：横向溢出 `0`、控制台/页面错误 `0`、键盘路径 `PASS`
- Reduced Motion：`PASS`
- 签核记录：`docs/project-management/stage-gates/G0-baseline-1.2-signoff.md`

## 验证命令

```bash
node --test .scratch/phase-0-validation/*.test.cjs
node .scratch/landing-review/contract.cjs
node .scratch/phase-0-validation/ui-viewport-contract.cjs
git diff --check
```

G0 已达到 `GO`；允许开始第一阶段任务 1。G1 通过并取得产品负责人验收前，不得进入第二阶段。
