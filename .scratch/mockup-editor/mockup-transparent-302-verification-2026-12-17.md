# 新增与追加招牌的可见尺寸

2026-12-17，Mockup / Codex。沿用[多卡存档的用户截图及规格验收](mockup-refined-cards-302-verification-2026-12-17.md)，未调整可见界面。

- OBSERVED 编辑器按可见边界量尺，透明度不高于 16 的像素不参与。worker 曾用包含透明留白的素材矩形归档。1000×500、5 px/in 合成照片中，宽比 0.3、中心实心 150×50 的 300×100 Logo，原归档 60×20 英寸，用户看到 30×10 英寸。
- OUR DESIGN 新存档复用编辑器的透明度边界和采样上限。按各自横纵标尺换算，保存 confirmedDimensions.visiblePlacement，供多卡归并。可见轮廓、画布和用于继续编辑的底图范围分开。197 的读取函数已返回整个 confirmedDimensions，服务端和浏览器共用只取允许字段的读取器。无标尺仍为 VISUAL_ONLY。Refine 保留冻结尺寸，明确移动后记录新位置。未更改模型图片和提示词。
- OBSERVED 首轮使用合成 RGBA、真实组合 SVG 和内存接口验证偏心透明 Logo、批量、无标尺。模型接收的单卡源稿未裁剪。形状、位置及尺寸归档是独立于模型画面质量的校验，不能证明真实模型完全保留 Logo。

临时日志目录为 /private/tmp/signflow-latency.C9oYhp/。

| 当前检查 | 退出状态与结果 |
| --- | --- |
| apps/web 下 pnpm exec vitest run src/lib/projects/mockup-generation-worker.test.ts | alpha-302-red.log 退出 1，三项失败。alpha-302-all.log 首轮移动位置断言失败，新用例要求两轴尺寸不变且中心落在移动后的像素。alpha-302-green.log 退出 0，167 项通过 |
| 同目录 mockup-generation-client.test.ts | client-red151.log 退出 1，丢失可见轮廓。client-green151.log 退出 0，31 项通过。窄于画布输入下限的可见面可读取，路径等私有字段仍过滤 |
| node run-check154.mjs，pnpm exec tsc --noEmit --incremental false，pnpm exec eslint --max-warnings=0 | price-full152.log 退出 1，同一处旧移动断言。更新后 price-full154.log 退出 0，109 文件 1625 项通过，2 项云端跳过。workspace-types154.log 和 alpha-302-lint-final.log 均退出 0，lint 有既有 pages 探测提示 |
| python3 price-build152.py 及 price-build153.py | 生产入口与本机 Owner 入口隔离构建均退出 0。仅叠加本次 worker、client、Proposal 读取器及其测试，6 个源码哈希与工作区一致，未带其他计费工作 |

Mockup / Codex 仍需在授权上线后用登录项目回读真实新卡存档、Refine 和 Proposal。已冻结历史不重写。缺少原始嵌入素材的旧组合、旧旋转输入无法精确恢复透明边界，沿用原有区域。
