# Task 47 贴墙像素与 DAY 参考：本轮验证证据

日期：2026-11-11。用户拒绝 job42 NIGHT，反馈“3D 招牌不真实，像浮在墙上”。未保存该候选。本文件仅为证据材料，任务状态以唯一台账为准。

## 已复现的两个边界

1. `OBSERVED`：DAY 合成将模型侧壁像素 `[105,100,40]` 淡化为 `[83,80,38]`；NIGHT Halo 的接触带则保留原像素。新增像素回归先失败。现保留窄的实体侧壁/接触内核，再羽化到原截止边界；未扩大 DAY 可修改的外围区域，未补画二维阴影或光，NIGHT Halo 既有路径不变。
2. `OBSERVED`：NIGHT CURRENT_RENDER 原来取未融合的 localDayImage，用户展示/保存的则为 mergedDay。新增测试故意在Provider patch外围加入被保护区域合成舍弃的像素，原实现的 NIGHT参考与已保存DAY同ROI像素hash不相等。现从最终存储DAY裁出同一ROI作为参考；新增回归转绿，Provider调用数仍2次。

最小可逆增量：[patch](./task47-contact-and-day-reference-2026-11-11.patch)。对当前工作树 `git apply --check --reverse` 退出0。它依赖进入本轮前已有的夜间源图/ROI实现，不能直接当作HEAD上的完整实现。

## 当前工作树验证

- `pnpm --dir apps/web exec vitest run src/lib/projects/mockup-generation-worker.test.ts src/lib/projects/mockup-night-sign-region.test.ts --reporter=dot`：退出0，2文件52/52，16:47，13.64s；主代理日志 `/private/tmp/signflow-20261111-root-delta/task47-vitest-final.log`。
- `pnpm --dir apps/web typecheck`：主代理退出0。限定本轮代码/测试的 ESLint与Prettier退出0，目标 `git diff --check` 退出0；没有新增依赖、Schema或模型供应商，没有真实模型调用。
- 证据三方核对：Vuely视频基线第10/16项只观察到材质、安装、日夜和refine；仓库 `docs/templates/mockup-pipeline-spec.md` 要求几何确定性、同源与受保护建筑线；本轮用实际像素/hash回归验证接触带、远处不变和最终DAY参考。未将实现推断写成Vuely内部算法事实。

## 尚未证明与下一动作

`INFERRED`：所附实图中绿色字面过均匀、接触关系弱、红光呈轮廓，仍有模型自身生成扁平几何的风险。没有job42原始Provider patch，不能认定上述两处就是全部根因。自动像素QA与参考图不是几何锁，不能代替真实感接受。

`OBSERVED`：当前spec没有挤出深度、离墙距离、墙平面/相机或表面粗糙度；accepted DAY scene 为环境底图，仍会重新生成DAY招牌，未冻结负责人已接受的job37实体。因此本轮不继续同路径付费重试、不修改三色来掩盖问题。

Owner：Codex/Imaging；下一验证先用可追溯的同一几何/安装输入形成局部样例，再验证不漂浮的侧壁、接触遮挡、材质受光和墙面反射；无可靠尺寸保持VISUAL_ONLY。需要引入新渲染依赖时按仓库ADR/许可/成本门评估。job42不保存；新实图验收未完成。

源文件与历史未提交功能交织，未混合暂存；最小补丁及证据可回溯，不将证据提交表述为源码已完整提交。
