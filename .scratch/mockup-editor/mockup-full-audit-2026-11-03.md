# Mockup 全链路只读审计（2026-11-03）

## 范围与证据边界

本报告按当前工作树审计照片切换、2D Artwork、尺寸/位置、Generate、HTTP/start RPC、后台 worker/Gemini、结果保存与回读、Day/Night、Original、未 Cleanup 生成、任务状态和已有测试。

- **已读取的规范：**根目录 `AGENTS.md`、`CONTEXT.md`、`docs/PRODUCT_SENSE.md`、`ARCHITECTURE.md`、`docs/FRONTEND.md`、`docs/SECURITY.md`、`docs/RELIABILITY.md`、`docs/QUALITY_SCORE.md`、产品/设计索引、`docs/PLANS.md`、`docs/exec-plans/index.md`、Mockup pipeline spec、Mockup 任务台账及任务 22/26/29/31/35/38/40/41/42/43 合同。
- **已观察（代码）：**下文标 `OBSERVED` 的事实来自文件与对应行号。`INFERRED` 表示从实现推导的风险，不是云端或真实 Gemini 的观察结果。`OUR DESIGN` 是建议的修复/验收合同。
- **只读边界：**审计代理未修改源代码、schema、migration 或既有台账；未运行云端 SQL、浏览器写操作、Generate 或 Gemini。仅新增本报告。主任务另行移除 prompt 上限并已在 commit `c783e6e` 提交；与本报告审计隔离。现有目录含大量未提交变更，本报告不判断其归属。
- **验证边界：**测试通过情况引用任务台账中的历史记录，没有在本轮重跑。报告不把 mock/fixture 测试视为真实生产图片或云端迁移验收。

## 端到端链路（OBSERVED）

| 环节                  | 当前实现                                                                                                                                                         | 代码位置                                                                                                                                                                                                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 加载工作区            | 页面请求当前 Project 的 Mockup workspace；照片、Artwork、Cleanup、尺寸与生成摘要从读模型解析。                                                                   | [`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1213)、[`mockup-read-model.ts`](../../apps/web/src/lib/projects/mockup-read-model.ts#L132)                                                                                                      |
| 选照片 / 展示 Artwork | `selectedSign + selectedPhoto` 决定当前照片；只把 assignment photo id 匹配的 Artwork 纳入当前 Composition。                                                      | [`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1300)、[`photo-artwork-selection.ts`](../../apps/web/app/projects/%5BprojectId%5D/photo-artwork-selection.ts)                                                                                   |
| 上传 / 替换           | Artwork 上传携带 `projectId/signId/photoVersionId/mode`；数据库 RPC 按照片记录关系、幂等，并在当前照片已有 3D 时按 expected job 做并发校验。                     | [`project-assets.ts`](../../apps/web/src/lib/projects/project-assets.ts#L128)、[`90_mockup_artwork_replacement.sql`](../../supabase/schemas/90_mockup_artwork_replacement.sql#L35)                                                                                                               |
| 2D 摆放与尺寸         | 2D placement/尺寸按项目、照片、Artwork key 存在浏览器 `localStorage`；修改尺寸按比例更新 2D 图层；下一次 Generate 读取 placement。                               | [`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L156)、[`35-survey-core-measurements.md`](./35-survey-core-measurements.md)                                                                                                                      |
| Generate 输入         | 要求当前照片恰好一个选中 Artwork，按该照片读取 Cleanup id（可以为 `null`）、Artwork、用户属性、placement 和是否生成 NIGHT，生成幂等键。                          | [`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1581)、[`mockup-generation-input.ts`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-generation-input.ts#L44)                                                                   |
| HTTP / 数据库启动     | 前端 POST 当前照片 ID、Artwork ID、spec 和 placement；服务端验证认证、字段并构造 DAY/NIGHT prompt，然后调用 `start_mockup_generation`。                          | [`mockup-generation-client.ts`](../../apps/web/src/lib/projects/mockup-generation-client.ts#L64)、[`mockup-generation-http.ts`](../../apps/web/src/lib/projects/mockup-generation-http.ts#L82)、[`mockup-generation-server.ts`](../../apps/web/src/lib/projects/mockup-generation-server.ts#L62) |
| Worker / Gemini       | worker claim job 后读取并校验 Clean Plate 与 Artwork 内容 hash，制作 placement reference；先生成 DAY，若请求 NIGHT 则以 DAY 作为 `CURRENT_RENDER` 再生成 NIGHT。 | [`mockup-generation-worker.ts`](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L75)、[`mockup-generation-provider.ts`](../../apps/web/src/lib/projects/mockup-generation-provider.ts#L25)                                                                                           |
| 保存 / 当前指针       | DAY/NIGHT blob 先按 SHA-256 内容寻址上传，随后 `complete_mockup_generation` 原子写结果并将成功 job 指到该照片 current pointer；失败不会替换旧成功图。            | [`mockup-generation-worker.ts`](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L175)、[`89_mockup_generation_without_cleanup.sql`](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L240)                                                                            |
| 结果读取 / 切换       | 页面按当前 `project/sign/photo/cleanup` key 读取 current job；生成中的 job ID 放在 `sessionStorage`，定时 GET 状态；DAY/NIGHT 读取同一 job 的两张图。            | [`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1331)、[`mockup-generation-server.ts`](../../apps/web/src/lib/projects/mockup-generation-server.ts#L105)                                                                                        |

**无 Cleanup 路径（OBSERVED）：**本地 Task 40 合同和 worker 测试覆盖 `cleanupVersionId: null`，claim 会将所选 Survey 原图交给模型；本地用像素相等断言确认背景确为所选原图。云端 schema 89 还负责这一分支，线上迁移状态根据当前任务台账仍未确认。

## 发现（按优先级）

### P0 — 已观察到启动阻断；12,000 字符限制是最可能根因但尚未证实

- **状态：**本地已有前滚草案；云端移除结果未验证。
- **OBSERVED：**schema 89 的启动函数对 DAY/NIGHT prompt 执行 `1..12000` 检查，超限返回 `MOCKUP_COMMAND_INVALID`（[`schema 89`](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L66)）；底表还由旧约束 `mockup_gen_prompt_check` 限制长度（[`schema 81`](../../supabase/schemas/81_mockup_image_generation.sql#L61)）。当前本地草案 schema 91 改为只校验非空（[`schema 91`](../../supabase/schemas/91_mockup_prompt_limit_removal.sql#L1)）。
- **OBSERVED：**当前问题的本地服务日志曾记录 `start_rpc` 失败、`MOCKUP_COMMAND_INVALID`、无 jobId；任务 26 诊断记录了这条日志。此前对代表性属性组合构造出的 NIGHT prompt 为 13,200 字符，但日志未携带实际请求 prompt 长度，因此“此次正是 NIGHT 超限”属于**INFERRED**，不是已证实的请求体事实。
- **另一条 OBSERVED 代码路径：**schema 82 的旧 start RPC 会在 `p_cleanup_version_id is null` 时也返回相同的 `MOCKUP_COMMAND_INVALID`；Task 40 的 schema 89 才放行无 Cleanup 生成（[`schema 82`](../../supabase/schemas/82_mockup_candidate_execution.sql#L21)、[`schema 89`](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L66)）。日志没有记录本次 `cleanupVersionId`，云端 89 未经 postcheck，所以“Sign 1 未做 Cleanup 是否命中旧函数”同样未确认。
- **影响：**启动 RPC 在 job 创建前拒绝请求，worker/Gemini 都不会运行；用户只看到“无法启动”。若 89 尚未部署，单独应用 91 也不能完成无 Cleanup 生成。
- **OUR DESIGN / 最小修复：**保持提示词原样；负责人先核对并按 Task 40 rollout 前滚 89（若尚未部署），再应用 schema 91。后检同时确认 Cleanup 列可空、无 Cleanup source helper 与函数存在、prompt 非空但无上限，并保留权限/照片/Artwork/幂等校验。避免为诊断重复付费。
- **验收：**本地 provider stub 确认超过 12,000 字符的 prompt 原样传出，数据库 source contract 确认旧上限已删除；负责人云端后检分别确认 89 与 91 的定义。在不调用 Gemini 的启动 RPC 合同中验证无 Cleanup 与长 prompt 都可创建 job；之后仅在负责人授权的一次真实 Generate 中检查任务进入 provider 阶段。

### P1 — Original 仍把“撤销 3D”与“恢复原图”合并为同一 Cleanup RESTORE

- **状态：**Task 38 目前登记为分析未实施。
- **OBSERVED：**Cleanup 工具栏 `Original` 调用 `command("RESTORE")`；Restore 清除当前 Cleanup 版本，并把显示图切到 Survey baseline（[`cleanup-controls-session.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/cleanup-controls-session.tsx#L1089)、[`cleanup-ui-model.ts`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/cleanup-ui-model.ts#L118)）。生成图又按 `cleanupVersionId === cleanPlateId` 决定是否为当前可显示结果（[`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1346)）。
- **影响：**有 3D 时点 Original 也会清掉擦除底图身份，最终显示可能回到带招牌的 Survey 原图；它不只是隐藏 3D。
- **OUR DESIGN / 最小修复：**把动作分为两个明确状态转移：存在当前 3D 时只归档/解除当前照片的生成指针并保持 Cleanup clean plate；无 3D 且有 Cleanup 时才调用 Cleanup RESTORE 回到 Survey 原图。确保旧 3D 可按其 Artwork/底图输入恢复。
- **验收：**在相同照片分别覆盖“raw 无 3D”“clean plate 无 3D”“clean plate 有 3D”三态，Original 结果与 Task 38 合同一致；刷新及 A→B→A 后仍一致；不调用 Gemini。

### P1 — DAY/NIGHT 的严格招牌属性、位置与尺寸一致性只由提示词主张，QA 没有逐字/逐像素验证

- **状态：**真实效果仍待视觉验收。
- **OBSERVED：**worker 生成 DAY 后将该结果作为 NIGHT 的参考，这有助于降低漂移（[`mockup-generation-worker.ts`](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L175)）。QA 检查输出纵横比、周边结构边缘，以及 NIGHT 的暗场/局部亮度启发式；结构检查固定缩放到 384×384 并排除 sign placement bounds（[`worker.ts`](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L491)、[`worker.ts`](../../apps/web/src/lib/projects/mockup-generation-worker.ts#L550)）。颜色/几何 prompt 断言仅证明文字已传入，不证明图片按其执行。
- **INFERRED：**当前检查可能接受招牌面颜色分区错误、return 溢到 face、位置或比例轻微变化、斜墙透视未贴合等结果；也不能证明夜间光源衰减自然或 DAY 无灯光溢出。
- **影响：**代码可以将视觉上不满足用户硬性一致要求的图片保存为 `SUCCEEDED` 并展示。
- **OUR DESIGN / 最小修复：**先用固定的已保存真实图片对 DAY/NIGHT/2D 作同图对齐核验，报告可量化区域：Logo bounding box/轮廓、face/return 色区、放置中心/尺度和非招牌结构；对无法确定的语义指标保留人工验收，不将提示词测试当输出 QA。
- **验收：**针对一张有 face/return 对比色的倾斜墙面及一张已保存普通墙面 DAY/NIGHT，逐张对齐同一照片；实测 2D/DAY/NIGHT bounding box 中心及宽高误差在批准阈值内，颜色分区一致、DAY 无光晕、NIGHT 环境约 8pm 且光线从招牌向外衰减；原非招牌对象保持。不能用重新生成的合成样例替代当前保存图。

### P1 — 已保存后图冷读时会先清空页面状态，再异步 GET/RPC/签名 URL，存在原图闪现和长等待

- **状态：**性能目标未达到。
- **OBSERVED：**切换 photo key 时 effect 立即设置 `saved: null`，然后再调用 `loadCurrentMockupGeneration()`（[`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1377)）；GET current result 取到 hash 后还要创建 600 秒 signed URL（[`mockup-generation-server.ts`](../../apps/web/src/lib/projects/mockup-generation-server.ts#L138)）。当前页面使用的旧数据路径没有把 `dayAsset/nightAsset` 直接作为首次可渲染的 URL。
- **OBSERVED（历史真实页面采样，取自当前任务台账）：**冷加载两图由 8.52 秒降到 6.35 秒；workspace API 约 2.0–2.8 秒；Storage 图片传输 1.1–4.8 秒，部分约 1.8 MB；均超过 #9/#15 的 1.5 秒目标。该采样只代表当时照片与网络条件，不是本轮重测。
- **影响：**A→B→A 时首先短暂显示原图/旧底图，再等 current mockup GET、签名和图片解码；用户体验与“已保存就立即显示后图”相反。
- **OUR DESIGN / 最小修复：**workspace/photo projection 首帧直接携带当前 job 的签名/可读取 URL 或适用的已缓存显示版本；读取刷新时保留同 key 的上一份有效图，只有确认该照片确实无有效生成版本后才回退原图。先测分段耗时，再确定服务端读模型还是图片传输瓶颈。
- **验收：**在当前 Project 11 实际已保存图上，三次冷读中位数 ≤1.5 秒；A→B→A 热切换 ≤250ms；无黑屏/原图闪回；同时分别记录 workspace、current job、签名 URL、下载、解码时间与图片字节。不得为加载验收调用 Gemini。

### P1 — Night View 关闭后，更新既有 Night 结果仍会强制重新生成 NIGHT

- **状态：**从当前逻辑推断，缺少针对“已有 NIGHT + switch off + Update”的测试。
- **OBSERVED：**生成入参 `nightView` 是“project preference 不是 false **或** 当前已保存 job 有 nightUrl”（[`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1603)）。因此偏好已关闭但旧 job 含 nightUrl 时，draft 仍为 true，DAY 更新会继续提交 NIGHT。
- **影响：**`Night View — Also generate an illuminated night version` 开关不能在既有 NIGHT 情况下停止额外夜间生成，重复增加图像模型成本和等待时间。
- **OUR DESIGN / 最小修复：**请求只按用户当前开关决定本次需要的变体；不要用旧输出是否存在覆盖当前明确偏好。若成功只生成 DAY，要明确旧 NIGHT 是否随版本原子失效，不能把旧 NIGHT 与新 DAY 拼成同一版本。
- **验收：**当前已有 DAY+NIGHT、将 Night View 关掉再 Update，只提交一次 DAY，状态读回没有混配旧 NIGHT；打开时提交配对 DAY+NIGHT。使用 fetch/RPC stub，不调用 Gemini。

### P1 — 照片范围与“无 Cleanup 生成”实现有本地合同，但云端部署/持久回读尚未闭环

- **状态：**按主台账均为 `IN_PROGRESS/IN_REVIEW`；云端只读后检、真实上传和切图仍开放。
- **OBSERVED：**Task 40 依赖 schema 88/89 的照片投影、分配和无 Cleanup start/claim；Task 42 依赖 schema 90 上传替换时清除当前照片的 3D 指针。当前任务台账标记相关云端后检及真实页面验收未完成（[`current-task-status`](./current-task-status-2026-11-01.md#L55)、[`Task 42 rollout`](./owner-task42-artwork-replacement-rollout-2026-11-03.md)）。
- **影响：**本地单测不能证明真实用户项目的上传、A→B→A、跨刷新 current pointer、确认替换后只失效当前照片等数据库行为；旧 schema 会让用户见到不同版本或上传报错。
- **OUR DESIGN / 最小修复：**由负责人按现有 rollout 顺序手动审查并前滚相关 migration，返回只读 postcheck；之后只做读/上传验收，不重复付费生成。云端 migration 禁止代理执行。
- **验收：**后检确认 migrations 88–91 和 RPC 当前版本；真实登录态下对既有 A/B 素材读取、A 上传覆盖、B 不变、A 返回后状态一致；已有生成替换弹窗的确认/取消保持事务一致。真实 Gemini 仅在独立授权后运行一次。

### P1 — 模型 Registry 允许 `PENDING_EVALUATION` 承担正式生成，与当前仓库可靠性硬约束不一致

- **状态：**策略/代码冲突需明确记录，不是本次实际 HTTP 阻断的已证根因。
- **OBSERVED：**schema 89 的 `start_mockup_generation` 与 worker claim 都把 `APPROVED` 和 `PENDING_EVALUATION` 视为可用；provider adapter 也接受这两种状态（[`schema 89`](../../supabase/schemas/89_mockup_generation_without_cleanup.sql#L89)、[`provider`](../../apps/web/src/lib/projects/mockup-generation-provider.ts#L17)）。但根目录 AGENTS 与 `docs/RELIABILITY.md` 写明未通过固定评测集的模型不得成为 primary/fallback。
- **影响：**即使按钮可用，也存在运行实现与现行研发/AI可靠性规则不一致的生产风险。早前产品讨论要求候选模型直接承担正式生成；该要求与仓库硬约束之间缺少显式版本化例外/决策记录。
- **OUR DESIGN / 最小修复：**不在本次审计中擅自改路由。由 Product Owner/Tech Lead 将模型候选直接正式使用写成适用的 ADR/Change Request 或恢复固定评测门，再让数据库/代码合同一致。
- **验收：**启动 RPC、worker、provider 三处对同一 model status 给出同一结论；仓库规则、决策记录、云端 registry 后检相互一致。无需发起付费请求即可通过拒绝路径合同测试。

### P2 — 编辑数据是浏览器级持久化，并不等同云端“自动保存”

- **状态：**目前满足同一浏览器 A→B→A；跨设备/清浏览器后未保证。
- **OBSERVED：**Composition preference 以 `signflow:mockup-composition:${projectId}` 写入 `localStorage`；Artwork placement/Survey 尺寸同样是项目/照片/素材维度的浏览器 key（[`mockup-composition-preferences.ts`](../../apps/web/app/projects/%5BprojectId%5D/mockup-composition-preferences.ts#L98)、[`Task 35`](./35-survey-core-measurements.md)）。模型生成 job 保存了已提交的 placement 和 spec 快照，但生成前草稿属性并不在服务端持久化。
- **影响：**换浏览器或清站点数据后，尚未生成的属性、2D 位置/尺寸无法恢复；在同一用户多端协作时 state 不会自动同步。
- **OUR DESIGN / 最小修复：**如果产品要求仅限同机照片切换，按当前范围可接受并明确称为本地草稿；若要求跨设备自动保存，则新增独立的照片级服务器 draft task，不把浏览器 localStorage 误称持久化数据库保存。
- **验收：**确认范围后分别覆盖同浏览器重载/A→B→A，或跨浏览器读回；任何用户可见的“已保存”措辞必须与真实持久层一致。

### P2 — 生成入口明确限制一张照片单次只送一个 Artwork；Add Another 不是联合招牌输入

- **状态：**当前实现合同已明确，可能与多 Artwork 直觉不符。
- **OBSERVED：**`generateMockup()` 在当前照片不是恰好一个 active Artwork 时直接显示错误；请求只带一个 `artworkVersionId`（[`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L1591)、[`mockup-generation-client.ts`](../../apps/web/src/lib/projects/mockup-generation-client.ts#L15)）。Task 40 也明确多素材联合生成未被验证。
- **影响：**当前照片追加第二个 Artwork 后，用户需要只选择其中一个才能 Generate；同一张新店招由多个独立 Artwork 构成时，其他素材不会交给 Gemini。
- **OUR DESIGN / 最小修复：**保持单 Artwork 行为时，在验收中明确“选中一个生成”；若产品要求一张图多个 Logo 一次生成，应先把多素材的顺序/叠放/尺寸/位置合同做成单次 request，再扩展接口，不要由模型猜其它素材。
- **验收：**单素材按当前选择生成；多素材时 UI 与接口行为明确，测试确认没有静默漏传或意外多次付费请求。

### P2 — Crop 的“移除背景”是边缘连通近似纯色 flood-fill，不是通用语义抠图

- **状态：**本地确定性实现；真实多样素材质量尚未验。
- **OBSERVED：**移除逻辑先从 artwork 外边框取量化后的主颜色，再只删除与该色 RGB 距离小于容差、且四向边缘连通的像素（[`artwork-image-processing.ts`](../../apps/web/src/lib/projects/artwork-image-processing.ts#L78)）。Crop 对选区做 8MP 限制；移除结果在浏览器 canvas 输出 PNG 后经当前照片 Artwork 替换流程保存（[`artwork-crop-dialog.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/artwork-crop-dialog.tsx#L160)、[`Task 43`](./43-artwork-crop-and-background-removal.md)）。
- **影响：**白底/平色外框是适用样例；渐变/压缩噪声/复杂背景边缘、连到主体的同色区域可能残留或误删；封闭孔洞内背景不会被删除。这个名称不应被理解为全场景 AI 抠图。
- **OUR DESIGN / 最小修复：**先用透明 PNG、白底 JPG、复杂渐变/多色边框和主体触边四类 artwork 做静态 fixture/真实页面验收；对算法不适用素材返回清晰结果，不调用模型作为隐藏 fallback。
- **验收：**裁切、拖动/缩放、重置、移除背景、保存当前照片、确认替换 3D/取消、错误重试等动作覆盖；复杂样例误删/残留面积可测，不能用单色 fixture 宣称通用完成。

### P2 — 八个缩略图下动作按钮目前是启用外观的无 handler UI

- **状态：**按 Task 41 当前合同刻意如此，不是后台动作实现。
- **OBSERVED：**Download、Close Deal、Share、Edit Proposal、Hide Editor、Refine、New Mockup、Delete 都是按钮元素但未绑定 `onClick`（[`mockup-editor.tsx`](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/mockup-editor.tsx#L380)）。Task 41 明确禁止给未定义动作增添业务副作用。
- **影响：**可访问性上显示为可操作按钮，但当前点击没有业务动作，用户可能误以为功能已经可用。
- **OUR DESIGN / 最小修复：**不在本次审计中擅自增加路由、下载、删除或提案动作；由 PO 为各动作定义范围后逐个接入，或维持 Task 41 明确的视觉占位合同。
- **验收：**每个已接入动作有清晰目标/成功与失败行为；未定义动作不伪装成已完成能力。避免扩大到未授权页面。

## 当前已有用例覆盖与缺口

**从仓库与当前任务台账观察到的覆盖：**

- `mockup-generation-input`：用户属性、颜色 source、Artwork 尺寸/位置、单照片幂等键及用户参数变化生成新键。
- `mockup-generation-http`：请求参数、无 Cleanup `null`、认证/校验、启动 RPC 与错误码。
- `mockup-generation-worker`：原始照片 no-Cleanup、clean plate/Artwork/reference 输入、DAY→NIGHT 参考、失败不重复付费调用、结构变化和夜景亮度合成样例。
- DB contracts：无 Cleanup、photo-scope、生命周期、艺术品替换等静态 schema/migration 合同。
- Task35/41/43 Playwright：本地 fixture 覆盖 2D 编辑/照片切换、尺寸条、toolbar 和 Crop 弹窗交互。台账中 Task43 本轮真实浏览器启动受 macOS 限制，未运行 E2E 断言。

**关键缺口：**没有当前云端迁移版本/真实用户上传/当前照片 A→B→A/冷加载 <1.5s 的同一轮证据；没有已保存真实生成图对三个 geometry/color layers 的自动量化验收；没有 Original 三态回滚 E2E；没有 `nightView=false` 且原 job 有 NIGHT 图的更新合同；没有多 Artwork 组合输入合同；Crop removal 没有渐变背景和主体连边质量门。任务台账里历史测试数仅说明当时本地代码满足对应断言，不能替代以上证据。

## 未核查边界

1. **云端状态：**没有执行 Supabase 查询；schema/migration/RPC/registry 当前部署版本、Task40 88/89 与 Task42 90、Task prompt limit 91 是否生效均未知。用户先前报告过部分迁移已执行，但报告只以此刻仓库 ledger 和已返回数据为准。
2. **真实用户 UI：**没有登录 Chrome 检查当前 Sign 1/Sign 5，也没有验证真实照片 ID 与 UI 状态的对应。
3. **真实 Gemini：**没有付费调用；不能结论性判断当前模型生成图质量是否满足各硬性视觉要求。
4. **清晰基线：**工作树存在其他任务未提交改动，审计结论是对当前可见工作树快照，不代表这些改动均已进入正式部署或共同提交。

## 建议推进顺序

1. 先由负责人完成 prompt limit 91 的 dry-run/push/postcheck；这是现有启动失败中最具体、最短的无模型修复路径。
2. 实现并对 Original 三态回滚做本地 E2E，不触发 Gemini。
3. 用当前已保存的真实 DAY/NIGHT 图验证位置、尺寸、面色/return 和环境一致性；只补 QA 能稳定判定的指标，其余人工验收。
4. 先修已保存后图冷读投影/缓存，采集 3 次真实冷读分段时延达到 #9/#15 标准。
5. 补测 Night View 关闭后的 update 不产生 NIGHT，也不混用旧 NIGHT；对照片 Artwork scope、Task42 替换继续走 owner 云端后检。
6. 依据 PO 对范围的决定，再处理跨设备草稿、多 Artwork 联合生成、Crop 复杂背景与 Task41 八个动作；这些不能替代核心生成闭环。

**总体结论：**主功能的本地链路已具备真实图片请求、无 Cleanup 原图输入、任务保存/回读及照片范围的实现；但从当前证据看，至少 prompt 超限启动阻断尚待云端前滚，Original 条件回滚不符合已确认需求，冷加载目标未达到，昼夜视觉一致性缺少严格验收，云端 photo-scope 与真实用户/模型闭环仍未封口。不能据本地单测把 Mockup 全链路判为 `DONE`。
