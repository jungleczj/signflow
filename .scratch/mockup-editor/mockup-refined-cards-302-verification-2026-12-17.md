# 追加卡片再 Refine 的逐卡归档

OBSERVED · [已有双栏规格与价格合同](proposal-price-size-310-verification-2026-12-15.md)明确展示已生成卡的各自尺寸。沿用现有规格、预算与页面布局。无新 UI，无真实模型调用。

INFERRED · Refine 会携带上一版整图和图层，但不再携带新增卡指令。旧 worker 以最后一张卡重建图层时丢失早期卡的尺寸，即使模型还画出了那块招牌，Proposal 仍可能少计金额。

OUR DESIGN · 按卡类型、ID 和素材版本核对冻结规格与尺寸。DAY 恢复选中卡底图后只合并本次区域，保留其余卡片的像素、区域与规格。NIGHT 使用模型完整输出，保留两块卡的元数据。只生成夜景时不重建白天。已有卡参与独立审核，使用已校验的上一版画面作为局部比对，避免重复传完整图片。来源不符保留旧图。

以下为 7a1e994 加本轮四个文件的实测，日志在 `/private/tmp/signflow-latency.C9oYhp/`。

| 验证 | 实测结果 |
| --- | --- |
| apps/web 下 pnpm exec vitest run src/lib/projects/mockup-generation-worker.test.ts -t 'runs one paid Refine' | layers-red143.log 退出 1，双景和只改夜景均失败。中途发现 RGB 与 RGBA 比较通道不同，统一按 RGBA 比较所有像素。layers-green144.log 退出 0，10 项含错误素材版本均通过 |
| 评审组件测试 | paired-review-red.log 退出 1，paired-review-green-final.log 退出 0，39 项通过 |
| node run-check145.mjs 运行 109 文件，web 下 pnpm exec tsc --noEmit --incremental false 与 eslint --max-warnings=0 | 均退出 0，price-full145.log 记录 1615 通过，2 项云端跳过，layers-check145.json |
| python3 price-build145.py 和 price-build146.py | 均退出 0。前者正式入口隔离构建 870 个源码哈希相符，后者仅副本编辑入口使用 Owner 样例，均排除原工作区的 next-env.d.ts |
| python3 check-chrome146.py，Playwright 指定 Google Chrome，本地样例 | checked-chrome146.log 退出 1，32/33 通过。规格、三元素 CAD、10 个 Proposal、Cleanup、优化与恢复均通过。唯一差异为单卡测试的初始位置，详见唯一任务台账。没有跳过该失败项 |
| pdftotext 对 checked-chrome146 下 two-cards.pdf 的第 5、8 页读取 | 两组尺寸 42×15 和 20×8 英寸，合计 4599.50 美元。与[既有双卡样例](evaluation/proposal-price-size-310-2026-12-15/two-cards.pdf)相符。仅样例金额 |

Owner 为 Mockup / Proposal。须在 202 等前置迁移、应用发布后经授权用真实日夜图与 Refine 回读验证。此改动保护后续输出，无法凭空找回旧记录已经丢失的卡。
