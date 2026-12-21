# #55 扩展回归四项失败只读归因

日期：2026-11-14。Owner：Codex。范围：只读比对旧 E2E、正式恢复/上传/Composition 契约与 #55 前后源码；只新增本证据，不改正式代码、旧 fixture 或唯一任务台账。

## 结论与证据边界

- **OBSERVED / 已观察：**原扩展回归日志保留 42 passed、4 failed，文件为 `task55-photo-loading-2026-11-14/expanded-regression.log.gz`。本轮未重跑该扩展浏览器批次，四项失败未改写为通过。
- **OBSERVED / 已观察：**以下相关正式函数在指定 #55 baseline 与当前源码间逐字相同。四项旧测试与当前已有契约存在明确冲突/缺失；本次未发现需要放宽正式恢复或上传完整性校验的理由。
- **INFERRED / 实现推断：**这些旧 fixture 不足以证明 #55 引入了恢复、参数串图或上传回归。尤其上传项的原日志未记录 generation GET 响应，不能把推断写成已观察的具体 HTTP 状态码。
- **OUR DESIGN / 我们的设计：**保留正式校验；优先使用已有完整成对恢复 fixture 做定向验证。旧 fixture 的后续对齐独立处理，不以降低断言、跳过失败或自动接受确认来制造通过。
- 本轮无云端读写、真实账号浏览器会话、付费生成或依赖变更。以下单元验证不替代真实账号恢复、五视口 UI 验收或 #55 一秒性能门。

## 来源与前后比对

当前编辑器：`apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx`。

指定 baseline：`/private/tmp/signflow-task55-baseline/5`；文件映射位于同目录 `paths.json`。使用 TypeScript AST 的 `FunctionDeclaration.getText(sourceFile)` 提取完整函数并计算 UTF-8 SHA-256；避免用下一个函数名截断而把函数外代码计入指纹。行号为本轮读取时当前文件位置。

| 函数 | 当前行 | 字节数 | baseline = current SHA-256 |
| --- | ---: | ---: | --- |
| `uploadArtworkWithCurrentGenerationGuard` | 176 | 1176 | `ebf06f55d37c76bbe72a503ab864e3c9adb83e53b139f9189739b20d872566a8` |
| `inspectPhotoMockupForArtworkReplacement` | 216 | 547 | `b0deaf533e430937d295c311054b775ebe4ee8ac7d2e99bbe3e1bedaef4aff24` |
| `MockupCompositionPanel` | 809 | 24145 | `1d3da93b41acfba1c3337361b0a36b44ea06b12b92b752e351c3358bad590585` |
| `MockupNightViewCard` | 1481 | 2620 | `e619018bb285c642d45d9042d0f39da9c82a08e6b22631248a742cf5a9a51c6a` |
| `savedCompositionForPhoto` | 1776 | 593 | `1e0f05957d813d72c8a5dbccc7e5d88033391fa33c0804ec6cc02e73cf27d323` |
| `restoreArchivedMockup` | 2944 | 5545 | `6e4933190e0387f1671ccf509f6744d95edac49f0efcbfff757657474971ec8e` |
| `generateMockup` | 3225 | 10085 | `71268a1a6fbbdeb30a5d586454f742087456b9252b79f59dede0f1e46ec4dd8f` |

这只证明上述函数未在指定性能 diff 中改变，不证明整个编辑器、依赖或真实业务端到端无回归。`readSavedMockupGeneration` 的 #55 改动仍包含按当前授权摘要复用显示 URL，不能用上述函数指纹掩盖该变化。

## 1. archived restore：首个失败发生在 PUT 之前

原测试：`tests/e2e/cleanup-image-loading.spec.ts:1507`，失败断言位于 1615，期望恢复 `7…7` 图，实际保持 `c…c` clean plate。

**OBSERVED / 已观察：**旧 fixture 的 `savedJob` 只有 id/status/cleanup/day/night/error，缺 `artworkVersionId`。正式 `restoreArchivedMockup` 在发出 PUT 前检查归档 job 的关联 Artwork；缺失时明确拒绝，报“cannot be restored as a matched pair”。因此该 fixture 在首个边界就不能进入恢复 HTTP 请求。

旧 fixture 另有四处后续不满足项，即使仅补首字段仍不足：

1. 未处理正式 `window.confirm`；同仓正确测试显式 `page.once("dialog", dialog => dialog.accept())`。不得删除产品确认以迁就测试。
2. PUT 成功响应缺 `artworkVersionId`，正式 lifecycle client/HTTP 成功契约均要求它是有效正整数 ID。
3. `installSavedCleanupFixture` 的 workspace 永远没有 `generatedMockups`，PUT 只更改 generation GET 的 `currentJob`，不能满足恢复后 workspace 的 `currentJobId === archivedJob.id` 读回校验。
4. 末尾请求断言只含 sign/photo/job，漏掉正式请求必含的 `expectedCurrentGenerationId` 与排序去重的 `expectedCurrentArtworkVersionIds`。本 fixture 当前 Artwork 为 `13`，因此正确 guard 应为 `null` 与 `["13"]`。

**最薄验证方向 / OUR DESIGN：**先跑已有 `tests/e2e/task42-artwork-restore-reference.spec.ts` 的上传/裁切成对恢复测试。该 fixture 已包含关联 Artwork `13`、确认 accept、PUT result、动态 workspace 的当前 job/Artwork 回读，以及无额外写操作断言。若之后修旧测试，应让其动态 workspace 与 generation 共同转移到保存状态，断言确认前无 PUT、确认后一次 PUT、恢复图正确、恢复按钮消失、归档 key 清除、未触发生成。不得跳过 readback 或忽略 Artwork 配对。

**最薄红测方向 / OUR DESIGN：**保留合法 Artwork/job fixture，在确认前断言无 PUT；接受后让正式请求经过 lifecycle handler，断言带两项 expected guard。另测缺关联 Artwork/错误 Artwork result/读回当前 job 不匹配时不得呈现“成功恢复”。现有旧 fixture 仍保留失败原状。

## 2. active Composition：旧测试要求参数跨照片传播

原测试：`tests/e2e/cleanup-image-loading.spec.ts:922`；1063 在切至照片 2 后仍要求 `Cabinet/Lightbox Sign` 按钮可见。

**OBSERVED / 已观察：**fixture 只把 Artwork `13` 分配到照片 `72`；照片 `73` 和另一 Sign 的照片均无 Artwork、无保存 Composition spec。正式组件仅为当前照片的有效 Artwork（或保存 spec）显示对应卡片与下拉框。测试却要求照片 A 选择的 Sign type/Night View 在 B、另一 Sign C 中继续可见且相同。

**OBSERVED / 已观察：**正式组件按 `composition:${signId}:${photoId}` 重挂载，`useMockupCompositionPreferences(projectId, {}, {signId, photoVersionId})` 用照片 key；`mockup-composition-preferences.test.ts` 已明确覆盖照片独立草稿与 A→B→A 恢复。相关组件 baseline/current 指纹相同。

**最薄验证方向 / OUR DESIGN：**原测试应区分“Composition 展开状态继续保留”和“每张照片自己的内容/参数”。先在 A 编辑并记住位置与参数；切至无 Artwork 的 B 时断言无 A 卡片/预览；回 A 后断言 A 参数及位置恢复，刷新仍一致。如需测 B 下拉框，应给 B 自己的 Artwork 与不同参数，断言两者各自恢复，不能恢复跨照片共享设置。此方向不要求改正式 UI。

## 3. replacement upload：fixture 未拦截必需的生成状态预检

原测试：`tests/e2e/cleanup-image-loading.spec.ts:1124`；1162 只观察 upload POST 是否发生，5 秒后为 false。

**OBSERVED / 已观察：**测试及其共用 fixture 拦截了项目 workspace、Mockup workspace、资产、cleanup-session 与 project-assets POST，未拦截 `/api/projects/42/mockup/generation?...` GET。fixture 使用假 session，仅用于隔离请求；不能视作正式授权 generation GET 的有效凭据。

**OBSERVED / 已观察：**正式 `uploadArtworkWithCurrentGenerationGuard` 先 await `inspectCurrentGeneration`。页面回调经过 `inspectPhotoMockupForArtworkReplacement` / `readSavedMockupGeneration` 发起授权 generation GET；读取失败会进入“Could not verify… No artwork was uploaded”，不进入 `onUpload`。背景预览读取吞掉错误不意味着写前预检可以跳过。两项 guard 函数在 baseline/current 中相同。

**INFERRED / 实现推断：**未拦截的必需预检足以解释没有上传；原扩展日志没有网络响应证据，具体 HTTP 状态未验证。本轮不把空 SVG 或确认弹窗认作已证实根因：fixture 没有当前保存 job/Artwork，正常合法 `{job:null}` 预检不应要求替换确认。

**最薄验证方向 / OUR DESIGN：**fixture 增加只读 generation GET handler，校验查询 sign `8`、photo `73`，返回合法 `{job:null}`；再断言一次上传 multipart 带 photo `73`。另用拒绝/无效响应 fixture 断言无上传及可见预检错误。保持真实 guard，阻断任何未声明的写请求。当前没有修改旧 fixture 或执行真实上传。

## 4. changed 3D placement：明确 DAY-only 输入与双图期待冲突

原测试：`tests/e2e/cleanup-image-loading.spec.ts:1317`；1450 期望 `nightView:true`，实际 false。

**OBSERVED / 已观察：**该测试自己初始化 legacy 项目偏好 `{nightView:false}`；`firstJob` / `latestJob` 又缺 `spec` 与 `nightView`。`savedCompositionForPhoto` 要求 job 有 spec 才能恢复冻结参数，因此这组数据只提供旧的 DAY-only 偏好，不能提供应覆盖它的保存 NIGHT 选择。

**OBSERVED / 已观察：**正式 `generationNightViewForPhoto` 优先尊重明确的 boolean，即使保存有 NIGHT URL，`false` 仍是 false；已有单元“honors explicit DAY-only generation while preserving legacy NIGHT when unset”验证该合同。`generateMockup` 与 `savedCompositionForPhoto` baseline/current 相同。

**最薄验证方向 / OUR DESIGN：**如果测试目标是拖动后重新生成 DAY/NIGHT，提供冻结 spec、正确 Artwork ID 与明确 `nightView:true` 的保存 job，并让本照片偏好/用户开关同意 NIGHT；需要 DAY 比较时显式选 Day。若测试目标是尊重用户 DAY-only，则保留 false 并校验 DAY-only 请求。不得把生产规则改为“有旧 NIGHT 图就强制忽略用户 false”。

## 当前 diff 定向验证

以下命令于本轮当前工作树运行；均未读取生产数据。

```sh
pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockup-composition-preferences.test.ts' 'app/projects/[projectId]/mockups/new/mockup-generation-input.test.ts' 'src/lib/projects/mockup-generation-lifecycle-client.test.ts' 'src/lib/projects/mockup-generation-lifecycle-http.test.ts'
```

**OBSERVED：**退出 0，4 files / 30 tests passed（18:46:56，本地时间）；覆盖照片草稿隔离、明确 DAY-only、生命周期请求/响应及错误映射。

```sh
pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx'
```

**OBSERVED：**退出 0，1 file / 26 tests passed（18:47:26，本地时间）；包含取消/生成中阻止上传、确认后携带捕获 generation ID、首次上传与当前 job 预检合同。较早一次同文件定向 name-pattern 运行的 8 项也通过，其余 18 项仅被该次选择器过滤；随后上述完整 26 项已运行，不据过滤结果声称整文件通过。

**下一验证动作：**由主代理运行现有正确 Task 42 隔离 E2E 并把命令、退出状态和产物补充到对应证据。四项旧扩展失败继续保留；本证据本身不关闭 #55、恢复业务或真实账号验收。


## 已有成对恢复 E2E 的补充观察

**OBSERVED / 已观察（主代理运行并回传）：**`E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/task42-artwork-restore-reference.spec.ts --workers=1` 退出 0，2 passed（4.6s）。现有完整 fixture 的上传、裁切关联 Artwork + 保存 Mockup 成对恢复均通过。该结果不把本文件所审计的旧四项失败改写为通过；旧测试的后续修正另留新基线、红测与验证证据。
