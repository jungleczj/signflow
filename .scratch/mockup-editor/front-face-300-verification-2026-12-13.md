# 原始正面形状与尺寸验证证据

2026-12-13，范围为用户 #300；状态只在唯一任务台账维护。

- OUR DESIGN：生成允许增加侧壁、厚度、材质、日光与投影；正面轮廓、圆角/孔洞、位置、宽高和比例使用用户确认的 2D 几何，禁止生成器自行缩放或改形。
- OBSERVED（当前代码）：`packages/vertical-signage/src/mockup-prompt.ts` 的普通及组合 DAY/NIGHT 模板均携带前述约束；七项验收包含独立 `frontFaceShape`，其失败反馈必须带原因和修复指令。
- 当前快照：`27381de` 的形状尺寸约束、`b18e12c` 的七项审核；未回退这些已存在的实现。
- 当前 diff 定向命令：在 `packages/vertical-signage` 执行 `pnpm exec vitest run src/mockup-prompt.test.ts`，退出 0，70/70；日志 `/private/tmp/signflow-latency.C9oYhp/task300-prompt20.log`。
- 当前 diff 数据合同：根目录执行 `node --test scripts/db/mockup-front-face-shape-review-contract.test.mjs scripts/db/cleanup-latest-background-contract.test.mjs`，退出 0，7/7；日志 `/private/tmp/signflow-latency.C9oYhp/task300-304-sql20.log`。
- 真实付费出图尚未重新验证；不据模板测试声称模型必然保形或每次 90 秒完成。Owner Mockup/Codex，解除条件：部署后用已确认圆角与尺寸的冻结母版实测 DAY/NIGHT，并读回七项审核。
