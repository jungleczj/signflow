# 单景 Refine 读取与复核

2026-12-19。沿用[现行请求及审核合同](refine-dispatch-305-verification-2026-12-14.md)。范围仅服务端读取和回归测试，界面、数据库、计费和模型调用次数均未调整。

## OBSERVED · 已观察

在已有任务用例中加入逐景下载次数断言。只修日景、只修夜景、追加卡片只修夜景、夜景来源只修日景和缺夜景五种场景下，未修改的景别均被下载两次。首次读取校验 hash 后，审核前又读一次。增加断言后这五例均失败。

## OUR DESIGN · 实现

仅在同一轮中跳过未要求重新生成、且对象仍为该轮原始素材的重复下载。审核输入仍逐份校验 hash。编辑景即使输出像素完全相同，也必须先保存后回读。追加卡片沿用原始图，不把编辑底图交给审核。

## INFERRED · 边界

单景修复每轮减少一次下载。两景同时生成不变。读取与配置加载可以并行，实际节省的秒数取决于网络和配置响应，测试没有证明供应商耗时、实际达标率或逐轮产图。

## OBSERVED · 当前验证

本机证据在 `/private/tmp/signflow-latency.C9oYhp/`，应用源基线 f88995a，仅覆盖 worker 和对应测试。未带入其他工作区文件。

- `pnpm --dir apps/web exec vitest run src/lib/projects/mockup-generation-worker.test.ts -t 'runs one paid Refine'` 增加断言后退出 1，red194.log。修复后 worker 与 visual review provider 两套定向测试通过 213 项，green194.log。随后把测试的 findLast 改为兼容 ES2022 的 filter 和 at。
- `pnpm --dir apps/web exec tsc --noEmit --incremental false`、两文件 `pnpm exec eslint --max-warnings=0`、`git diff --check` 均退出 0。type194.log 和 eslint194.log。ESLint 有仓库根目录未发现 pages 的提示。
- `python3 real-build194.py` 隔离生产构建退出 0，price-build194.log 和 price-build-manifest194.json。启动前再次比对源文件摘要，排除自动生成的 next-env.d.ts。
- 基于 109 文件清单的 `node run-check194.mjs` 与构建并发时一条 changed prompt 测试超过 5 秒，退出 1，保留 price-full194.log。构建结束后相同清单和原超时配置 `node run-check194b.mjs` 退出 0，price-full194b.log 中 1,640 项通过，两个受云端开关约束的测试未运行。
