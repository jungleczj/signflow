# 夜景照明不均时的建筑结构检测

2026-12-19 · Mockup / Codex

- OBSERVED [旧版日夜旅程](refine-dispatch-305-verification-2026-12-14.md)里夜景多次未通过，不能从错误码断定原因。本次沿用[评审与停链验收条件](mockup-review-stop-305-verification-2026-12-17.md)、[结构保真要求](../../docs/RELIABILITY.md)，没有改动 Vuely 对标界面。
- OBSERVED 用原有 384 × 384 格栅立面生成同源亮度渐变，不改坐标。b8b924e 对横向、纵向亮度渐变都判结构变化。以同一测试图执行 worker，保留位置的夜景也报 MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT。
- INFERRED 基于全图亮度和中位对比度的两次检测都可能漏掉背光侧边缘，导致额外优化。
- OUR DESIGN 只在原有两次检测失败、属于日转夜且全部可测区域同位置梯度相关度均达到 0.90 时，按分区对比度复测暗侧。保留原最小边缘阈值 24、全局双向重叠 0.86、局部 0.55、位移检查、招牌区域边界、独立七项审核及额度规则。新增检测只恢复弱边缘，不移除已经找到的边缘。未改变日景和原生夜景的结构判定。

## 回归证据

临时命令和日志目录为 /private/tmp/signflow-latency.C9oYhp/。测试使用同源内存样例、模拟模型响应和存储，不调用真实模型。

- python3 light-old172.py 在 b8b924e 隔离副本只覆盖新测试。vitest run src/lib/projects/mockup-generation-worker.test.ts -t 'textured facade|under side lighting' 退出 1，light-red172.log 记录 3 失败、6 通过。当前实现同组 9 项通过，light-worker172.log 退出 0。保留原格栅的侧光样例仅发起两次图像请求，移动格栅仍拒收。独立样例移除格栅、新增竖线和非日转夜路径也未放行。
- node run-check173.mjs 调用 pnpm exec vitest run 检查 109 个文件，退出 0，price-full173.log 记录 1,640 通过，其中 worker 174 项，2 项已有云端测试跳过。pnpm --dir apps/web exec tsc --noEmit --incremental false 和同目录 eslint --max-warnings=0 检查 worker 和测试，均退出 0，见 light-types173b.log、light-lint173.log。
- python3 light-build173.py 在 b8b924e 仅覆盖本任务两个源码文件执行 Next 生产构建，price-build173.log 退出 0，文件与 price-build-manifest173.json 中记录的内容哈希一致。并行计费变动未纳入构建。

待 Mockup / Codex 获准发布后用真实日夜图核对建筑线、招牌正面及七项评审，对照逐轮耗时和不必要的 Refine。样例不能证明实际通过率或 1–2 分钟目标。
