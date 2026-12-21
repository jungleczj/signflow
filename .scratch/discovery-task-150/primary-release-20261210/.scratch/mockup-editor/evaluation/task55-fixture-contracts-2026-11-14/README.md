# 四项旧 Mockup fixture 合同修正证据

2026-11-14，Owner：Codex。仅修改 `tests/e2e/cleanup-image-loading.spec.ts` 的四个指定测试、它们使用的 API 隔离兜底，以及共用 fixture 的可选动态保存结果读取。未改运行时代码、共享台账或 Git index。此前只读审计另补主代理已运行的 Task 42 两项恢复观察。

## 基线与交付

- **OBSERVED：**修改前文件已含用户/其它任务 WIP，完整复制为 `baseline.spec.ts.txt`，SHA-256 为 `395ebe3e82d6622cc647f7c97eb30499c6cf9c527dc0ff6febe8f97b4391aa04`，71039 bytes。未覆盖、暂存或提交既有 WIP。
- **OBSERVED：**本任务精确增量为 `task.patch`。最终文件 SHA-256 为 `62b18fc65b1f41ae98b364cbb078e5553971f943d844ee33b5bd8946ca2b5d47`，79007 bytes；完整元数据见 `final-sha256.json`。
- **OBSERVED：**将基线复制到 `/private/tmp/signflow-task55-fixture-replay-20261114/tests/e2e/cleanup-image-loading.spec.ts`，在该临时目录执行 `git apply --check <task.patch绝对路径>`、`git apply <task.patch绝对路径>`，退出 0；重放后 SHA 与最终文件完全相同。以上命令未操作仓库 index。
- 19 个原有测试全部保留，无新增 skip/only/fixme，无删除测试。

## 验收合同与对应修正

| 场景 | 原 fixture 问题 | 最终验证的真实产品边界 |
| --- | --- | --- |
| 照片参数隔离 | A 的 Sign type/Night 被期待传播到无 Artwork 的 B/C | A 的下拉参数、Night 与位置在切图/刷新后恢复；无 Artwork 的 B/C 不冒用 A 卡片；B 独立 Night=false、C 保持 true；Composition 展开状态仍检查 |
| 上传前状态读取 | 未拦截必需的 generation GET | 暂停照片 73 的授权读取时禁用上传且零 POST；明确放行合法 `{job:null}` 后仅一次 multipart，project/sign/photo/mode/空 current guard 和幂等头均检查 |
| DAY/NIGHT 调整 | Legacy false + 缺 spec/nightView 的 job，却期待 true | 提供完整冻结 NIGHT job、Artwork 13、不同于默认的 Aluminum/Raceway 参数；即使 legacy 项目偏好 false，仍恢复冻结 NIGHT；用户显式切 Day；修改位置仅一次生成，提交 spec/位置正确，双图/刷新恢复 |
| 成对恢复 | 缺 Artwork ID、确认处理、响应 Artwork、动态 current 回读及 expected guard | 真实 lifecycle HTTP handler 校验请求；取消确认零 PUT、保持 clean plate；接受后一次 PUT，带 null current 与 `["13"]` guard；动态 workspace/current/Artwork 读回，清归档 key，刷新仍保存图，零生成 |

**OUR DESIGN：**四项修改场景先安装全部 `/api/**` 兜底拒绝，显式 fixture 后注册并覆盖所需路径，未配置的请求不会落到真实 API。成功断言仍保留生产的预检、确认、关联 Artwork 与读回验证。其它历史测试不扩展修改。

## 本轮命令与结果

### 当前失败检查

```sh
E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --grep 'keeps the active composition state|includes the selected photo ID|committing a changed 3D sign adjustment|hides the 3D remove control' --workers=1 --output=.scratch/mockup-editor/evaluation/task55-fixture-contracts-2026-11-14/red-artifacts
```

**OBSERVED：**退出 1，4 failed。预先仅增加网络隔离兜底，其余旧输入/断言保持；失败分别为跨照片 Cabinet 选项缺失、零上传、NIGHT false/true 冲突、恢复仍 clean plate。日志 `red.log`、页面快照 `red-artifacts/`。首次受沙箱限制的 Chromium 启动失败另存 `red-browser-launch-failed.log`，该次不算业务红测；获执行环境允许后上述四项均进入真实断言失败。

### 中间结果与保留失败

- `green.log`：修正后首轮退出 1，3 passed / 1 failed。新增 multipart 断言误将“空 current guard”期待为缺字段/null；实际正式 client 明确编码 `expectedCurrentGenerationId=""`。核对 `mockup-client.ts:123` 后将期望改为精确空串，没有放宽正式校验。
- `full.log`：完整文件 19 项，退出 1，17 passed / 2 failed；本任务四项均通过。之后只加强指定 NIGHT 测试的非默认冻结材料/安装参数、一次请求计数及未声明写检查，再运行下述最终定向检查。没有把该中间完整文件结果声称为最终全绿。
- 两项额外失败原样保留：`generates on the saved clean plate and restores the latest mockup after A-B-A and reload` 的全局 `Generate Mockup` selector 缺 exact，新卡片按钮后匹配两元素；`keeps the photo inside a full-width dark card and drags comparison to both image edges` 第二次拖动后 slider 为 50，期待 100。产物位于 `full-artifacts/`。
- **OBSERVED：**上述两个完整测试块与基线逐字相同，SHA 分别为 `b5b81b590a853b01c06f844ebe0ef7eae04c3cec22470c039b58298d86e78a09`、`394dd49013803dbf0ec67b3d8507b39b31cad256ea5bd06bca29f2273c3dc747`。仅证明本包没修改它们，不据此证明整个当前运行时没有问题。

### 最终当前 diff 定向验证

```sh
E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/cleanup-image-loading.spec.ts --grep 'keeps the active composition state|includes the selected photo ID|committing a changed 3D sign adjustment|hides the 3D remove control' --workers=1 --output=.scratch/mockup-editor/evaluation/task55-fixture-contracts-2026-11-14/final-artifacts
pnpm exec prettier --check tests/e2e/cleanup-image-loading.spec.ts
pnpm exec eslint tests/e2e/cleanup-image-loading.spec.ts --max-warnings=0
git diff --check -- tests/e2e/cleanup-image-loading.spec.ts
```

**OBSERVED：**最终 Playwright 退出 0，4 passed（7.5s），日志 `final.log`。Prettier、ESLint、diff check 均退出 0；ESLint 有仓库既有 React detect / 根目录 pages 配置诊断文本，无 lint violation。当前未运行整个仓库 `pnpm test`，不声称仓库全量通过。

## 分割线额外失败的只读边界

**INFERRED：**旧测试将 `comparison-handle span` 的装饰位置当作下一次拖动起点，但正式 `dividerVisual` 是 `pointer-events:none`，`revealAnimated.left` 有 1100ms 过渡；第一次拖动后只等 input.value=50 就立即测装饰 boundingBox，可能未命中处于真实 50% 的原生 range thumb。缺少 pointer hit-test/事件记录，不能据此断言生产无缺陷。下一动作应先记录 `elementFromPoint` 与 range/装饰几何稳定性，再决定归属。本包不修改该额外场景。

本证据仅说明四项隔离测试已按既有正式合同修正，不替代真实账号生成/恢复验收、模型效果或 #55 一秒性能门。
