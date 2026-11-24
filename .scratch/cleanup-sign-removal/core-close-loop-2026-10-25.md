# Cleanup 核心闭环核对（2026-10-25）

**核心动作**：用户点 Cleanup 后识别当前照片的招牌、生成擦除图、保存为该照片的当前版本并直接展示；切到同一招牌的另一张照片再切回，仍显示已擦除图。下拉修正以当前版本为输入，比较图始终以原始照片为前图。

## 当前证据

- **OBSERVED（真实 3000 页面）**：项目 11 的一次检测任务 27 从 `07:46:23Z` 开始，于 `07:46:34Z` 写回 `DETECTED`；对应去敏事件见本地忽略文件 `runtime-events.local.jsonl`。它证明识别服务和检测结果写回可用，不证明擦除图已生成。
- **OBSERVED（真实 Chrome 页面）**：在 Sign 4／照片 19 取消旧任务 26 后点击一次 Cleanup，任务 28 完成 `DETECTED`；页面显示自动选择的 remove/keep 区域，随即任务 29 为 `GENERATE/RUNNING`，但没有 provider.started 日志或保存版本。云端只读 RPC 存在性检查返回 `PGRST202`：`api.cleanup_job_correction_text` 尚未部署。该缺失发生在 claim 将任务设为 RUNNING 之后，解释了无限等待。
- **OBSERVED（当前 diff）**：请求侧现将已校验的修正文本直接传给同进程异步 worker，初始生成及下拉修正不再依赖未部署的文本读取 RPC；独立 worker 若读取失败，会用已有完成接口将任务标记 FAILED，避免留下新的无限 RUNNING。任务 29 在修复前已卡住，需要取消后才能重试。
- **OBSERVED（真实 3000 状态）**：先前生成任务 26 持续 `RUNNING`，`cleanupVersionId` 和 session `activeCleanupVersionId` 均为空；它没有可展示的擦除图。不能把它当作完成。
- **OBSERVED（当前 diff）**：HTTP 命令现将图像任务安排在请求完成后执行，浏览器拿到 `202` 后可以继续轮询；任务阶段只记录 trace/job/status/耗时等去敏字段。成功 `complete_cleanup_job` 的新前滚迁移将版本插入与 `active_cleanup_version_id` 更新放在同一事务。
- **OBSERVED（当前 diff）**：自动擦除意图在点击识别成功排队时写入当前标签页的 `sessionStorage`。刷新后仅当同一项目、招牌、照片、会话及修订号匹配，且检测有候选、尚无生成任务时恢复；提交生成前删除标记，防止刷新触发旧检测的意外付费生成。
- **OBSERVED（本地模拟 Playwright）**：`E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test tests/e2e/cleanup-automatic-journey.spec.ts --workers=1`，1/1 通过，覆盖自动识别→保存展示、同招牌 A→B→A、刷新、下拉修正，无额外 APPLY 命令。此测试拦截后端请求，不能替代真实 Gemini 和数据库验收。
- **OBSERVED（2026-10-26 真实 Chrome）**：负责人授权后已取消任务 29 并点击一次 Cleanup。新任务 30 的 DETECT 模型调用于 `00:36:45Z` 返回，随后 `complete_cleanup_job` 写回未确认成功；去敏日志记录 `CLEANUP_FINALIZATION_FAILED`。登录态状态接口显示 session 仍为 `DETECTING`、revision 31、任务 30 未成为 `DETECTED`，因此本轮没有进入生成或得到擦除图。不能再次点击并把该任务视为已完成。
- **OBSERVED（当前 diff）**：完成 RPC 失败现仅在后台记录安全的数据库错误码或 SQLSTATE，不记录图片、提示词、密钥及数据库原始详情。若写回响应丢失，以完全相同结果重放一次；云端完成函数对相同结果幂等。定向测试 14/14、TypeScript、ESLint 检查和 `git diff --check` 均退出 0。此改动不能追溯取得任务 30 失败时被丢弃的原始错误。
- **OBSERVED（当前 diff）**：真实 Playwright 修复了 OAuth 误判（只有回到本地项目路径才算登录完成），将两次纠正的 DETECT→REFINE 等待扩到 300 秒，运行前拒绝已有 `QUEUED/RUNNING` 任务，并在第二次纠正后再次执行 A→B→A 与 reload。纠正检测在切图/刷新后也可由同标签页保存的显式意图继续，但只有当 source version 仍是当前 active version 时才恢复。
- **OBSERVED（2026-10-26 本地 Playwright）**：`E2E_BASE_URL=http://localhost:3000 pnpm exec playwright test tests/e2e/cleanup-automatic-journey.spec.ts --workers=1` 在沙箱外退出 0，1/1 通过，耗时约 5.4 秒。该用例拦截后端请求，证明正常点击、A→B→A/刷新和下拉纠正的前端状态链，不证明真实 Gemini 或云端持久化。
- **OBSERVED（2026-10-26 真实 3000 状态）**：任务 31 DETECT 与 32 GENERATE 成功，版本 1 被保存并成为活动版本；任务 33→34 与 36→37 两轮下拉修正成功，版本 2、3 依次以此前活动版本为输入保存，当前 `activeCleanupVersionId` 为 `3`。后续任务失败并未覆盖或删除版本 3；登录态状态接口仍返回三条持久版本，证明失败修正保持“当前照片不变”。
- **OBSERVED（失败边界）**：任务 39 在 Gemini 调用前被 `CLEANUP_INHERITED_QA_REJECTED` 拒绝，原因是旧规则只按上一次 mask 复核，却没有把用户本轮新授权的接缝/纹理修补区域计入；任务 41 的 Gemini 检测已返回，但自交轮廓到 worker 才被 `CLEANUP_DETECTION_INVALID` 拒绝。当前 diff 已改为按累计授权 mask 复核，并在 provider 边界清理闭合重复点、按同一组检测点安全重排自交 remove contour；keep contour 不扩大，remove+keep 合计仍限制 32，worker 仍复核几何和 45% 覆盖上限。
- **OBSERVED（提示词与 UI）**：schema 78 的初次 Cleanup prompt 明确要求单次同时完成 `Remove remaining sign parts`、`Repair the wall texture`、`Repair the edge seam` 三项目标，并加入材质纹理、透视、光照、噪声、接缝、阴影和残影约束。Chrome 页面实测下拉列表仍完整显示三项。Product Owner 后续确认 migration 75–79 已发布并完成只读后检；代理未执行云端 migration。
- **OBSERVED（自动视觉验收）**：真实 Playwright 用例现在会下载原始图和首轮/两轮修正后的持久版本，复用生产 `scoreErase` 计算边缘跳变、色调台阶和纹理连续性，并把每轮指标附到测试报告；任一轮超阈值会失败。测试同时要求同一招牌 A→B→A、reload、两次 DETECT→REFINE、source version 链和活动版本覆盖。
- **OBSERVED（当前定向验证）**：provider/worker/geometry/UI 共 193/193 测试通过；TypeScript、schema 78 合同 2/2、migration validator、限定 `git diff --check` 均退出 0；本地 mock Playwright 1/1 通过。真实 Playwright 只完成测试发现，未在未发布提示词和缺少同招牌第二张照片时触发新付费请求。
- **OBSERVED（2026-10-26 已登录 Chrome / Playwright API）**：真实页面读取的 `After cleanup` 在 Sign 4→Sign 3→Sign 4 切换前后均为持久资产 `ee1141…da6d`，两次目标按钮的 `aria-pressed` 均切换为 `true`，结果 `persisted=true`；随后 reload 后仍返回同一资产，`persistedAfterReload=true`，Cleanup 按钮可用。该证据证明跨照片切换和刷新不会丢失 Sign 4 当前版本 3；它不能替代缺失的同一 sign 双照片 A→B→A 证据。
- **OBSERVED（测试数据盘点）**：登录态 GET 逐一检查项目 3、6、7、8、9、10、11 的 Mockup read model；除项目 11 的 Sign 1／3／4 各一张外，其他现有 sign 没有可读照片，当前生产数据中不存在同一 sign 的双照片 fixture。核查期间只做 GET 与 UI 切图，没有数据库写入或 Gemini 调用。

## 待闭合

1. **真实同招牌两照片**：项目 11 页面当前只有 Sign 1／3／4 各一张照片，尚无同一个 sign 的 Photo A 与 Photo B；因此真实 A→B→A Playwright 前置条件未满足。负责人需在一个 sign 下提供第二张真实照片，且 Photo A 最好尚无 Cleanup 版本，以分别证明首次 GENERATE 和返回后持久化。
2. **真实 Playwright 终验**：同招牌双照片和 Playwright 登录态就绪后，运行一次有偿用例，要求首轮、两轮下拉修正的视觉指标均通过，并保留三张截图和三份质量 JSON。单一照片只证明该样本；“始终无缝”需要砖墙、灰泥、饰面板、混凝土等固定样本矩阵。

## 定向命令

- `pnpm --dir apps/web exec vitest run src/lib/projects/cleanup-session-http.test.ts src/lib/projects/cleanup-session-runtime.test.ts src/lib/projects/cleanup-session-worker.test.ts`：90/90，退出 0。
- `pnpm --dir apps/web typecheck`：退出 0。
- `pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockups/new/cleanup-controls-session.test.tsx' 'app/projects/[projectId]/mockups/new/cleanup-automatic-flow.test.ts'`：9/9，退出 0。
- `node --test scripts/db/cleanup-conversation-schema-contract.test.mjs scripts/db/cleanup-auto-apply-schema-contract.test.mjs`：6/6，退出 0。
- `pnpm db:validate`、`git diff --check`：退出 0。

**阶段状态：IN_REVIEW。** Owner：Tech Lead / Product Owner。migration 75–79 人工发布与后检门已解除；剩余解除条件是同招牌双照片，以及真实 Playwright 的首轮 Cleanup、A→B→A、两轮下拉修正、reload 和三轮纹理/接缝指标全部通过。

## 2026-10-26 direct full-image Cleanup

- **OUR DESIGN**：主链路改为当前整图 + 通用系统提示词直接调用 Gemini 图像模型。模型自行识别主要招牌并完成去除、残留清理、纹理修复和接缝融合；页面不再启动 DETECT、展示候选或绘制红蓝 polygon。历史 DETECT/mask 任务只保留可读兼容。
- **OUR DESIGN**：GENERATE/REFINE 成功写入不可变版本并在同一事务切换 `active_cleanup_version_id`。REFINE 的输入严格是当前 active 版本；比较前图始终是首次 Cleanup 前原图，后图始终是最新 active 版本。
- **OBSERVED（本地）**：direct contract/provider/worker/runtime/UI 聚焦测试、schema contract、migration validation、TypeScript、ESLint 通过；mock Playwright 证明直接 GENERATE、自动保存、A→B→A、reload、直接 REFINE 与原图对最新版本。
- **OBSERVED（Product Owner 回传）**：Product Owner 于 2026-10-26 确认已一次性 forward push migration 75–79，并完成 `owner-direct-image-model-postcheck-2026-10-26.sql` 只读后检；代理未执行云端 Supabase 写入。当前 checkout 未配置 Supabase link，代理运行 `npx supabase migration list --linked` 得到 `LegacyProjectNotLinkedError`，因此云端迁移状态以负责人回传为证据，真实 Gemini 结果和纹理质量仍由登录态 Playwright 验收。
- **OBSERVED（direct 质量门）**：direct 全图结果不再携带旧式 remove mask。真实 E2E 现从最初原图与最新结果的像素差中提取最大局部连通修改区，忽略轻微全图模型噪声和孤立像素，拒绝整图重写，再沿实际修改边界复用 `scoreErase` 测量接缝、色差与纹理连续性。局部编辑、无变化、全局漂移和离群点四个纯测试均通过。
- **OBSERVED（2026-10-26 回归）**：完整 Web Vitest `122 passed / 2 skipped`、`875 passed / 2 skipped`；TypeScript、全 Web ESLint、schema 79 contract、migration validation、secret-prefix scan 与 `git diff --check` 均退出 0。模拟 Playwright 在沙箱外以实际 Chromium 操作页面，`1/1` 通过，覆盖直接 GENERATE、自动保存、A→B→A、reload、下拉 `REPAIR_TEXTURE` 与原图/最新版本对比。
- **OBSERVED（真实 E2E 合同）**：真实 Playwright 已改为在 direct 版本无 mask 时使用像素差质量门；切到 Photo B 时验证画布确实显示 B；两轮下拉修正分别选择并断言 `REPAIR_TEXTURE` 与 `REPAIR_SEAM`，且每轮 source version 必须指向上一活动版本。该用例已成功发现但尚未运行付费步骤。

## 2026-10-26 saved-result first paint

- **OBSERVED（问题边界）**：开发服务器日志显示，页面先读取 Mockup workspace，客户端挂载后再读取 Cleanup session，图片资源接口随后又重建完整 Mockup workspace 才签发 Storage URL；单次 Cleanup session 和资源授权曾分别耗时约 `4.5s` 与 `4.2s`。刷新和照片切换期间组件因此先回退到原始 Survey 图。该链路没有再次调用 Gemini，但会延迟已保存结果。
- **OUR DESIGN**：首次 Mockup workspace 已携带每张照片的 `cleanupSessionId`、`activeCleanupVersionId` 和对应 Cleanup 版本资源。编辑器按照片级指针立即预载最新已保存后图；前后两图都使用高网络优先级并行预取。后图完成加载前显示中性英文占位，完成后原子显示。原始图仍作为比较底图，滑块初始为 `0%`，向右拖动时逐步显示原图。
- **OUR DESIGN**：`api.project_asset_readable` 的前滚定义纳入成功 Cleanup 版本 hash，并增加局部索引。资源接口先执行轻量授权 RPC；命中后跳过完整 Mockup workspace 重建，RPC 未部署、返回 false 或暂时失败时仍走原安全回退。代理未执行任何云端 Supabase 写操作。
- **OBSERVED（本地确定性回归）**：模拟 Playwright 在 A→B→A 和 reload 两处主动阻塞 Cleanup session 响应，并在响应释放前确认后图已使用最新保存 hash、比较滑块为 `0`；因此测试不会再把“几秒后最终正确”误判为首屏正确。
- **OBSERVED（当前 diff 验证）**：首屏/比较/资源读取定向 Vitest `20/20`，完整 Web Vitest `881 passed / 2 skipped`，模拟 Playwright `1/1`，schema 79 contract `2/2`，数据库 migration validator、TypeScript、全 Web ESLint、Next production build、secret-prefix scan 和 `git diff --check` 均退出 `0`。Playwright 未调用真实 Gemini，也没有云端写入。

## 2026-10-26 background continuity, illuminated signs and image loading

- **OUR DESIGN**：照片切换只卸载当前页面的只读观察器，不暂停、取消或重新提交后台任务。切回时首个 Cleanup session read 决定 UI：`QUEUED/RUNNING` 立即恢复整图遮罩并继续轮询；已经完成则不显示遮罩，直接显示已保存的活动版本；确认失败才在图片下方显示可关闭错误。
- **OBSERVED（当前 diff）**：pending 状态的瞬时读取失败会静默重试，不再把单次 HTML/JSON/网络错误回显为 `Cleanup status could not be refreshed`；达到有限轮询上限或初始读取连续失败时仍保留明确、去敏的最终错误。组件卸载没有任何写命令。
- **OBSERVED（当前 diff）**：任务在离开照片期间完成后，返回照片的 APPLIED read 会把新的活动资源同步回父级 Mockup workspace；随后再次 A→B→A，即使 Cleanup session read 被阻塞，仍能从照片级持久指针首屏显示后图。确定性 Playwright 同时覆盖“切回仍 pending”和“离开期间已完成”两条分支，且没有重复 GENERATE/REFINE。
- **OBSERVED（当前 diff）**：下拉对话框始终渲染提交按钮；可用时直接提交对当前活动版本的 REFINE，暂时不可用时保留禁用按钮和简短提示。已登录 Chrome 的项目 11 / Sign 5 页面实际显示 `Repair automatically` 提交按钮。
- **OUR DESIGN**：schema 80 将通用提示词扩展到发光招牌，要求删除硬件以及招牌直接造成的前光、背光、光晕、LED/霓虹 bloom、溢光、色偏、反射光和阴影完整范围，同时保留时间、曝光和无关环境光。它是 75–79 之后的单一前滚迁移，代理未执行云端写入。
- **OUR DESIGN**：点击 `Original` 时遮罩显示 `Restoring the original photo…`；普通生成和修正仍显示 `Removing the sign… This usually takes about 1–2 minutes.`。模拟 Playwright 已验证 Restore 遮罩文案及完成后撤除。
- **OUR DESIGN**：最初原图和最新后图同时设置高网络优先级，不再对原图使用 lazy loading。授权成功的资源重定向仍执行现有项目成员校验，但签名有效期提高到 10 分钟，并在当前浏览器私有缓存 5 分钟；重复拖动、切图和返回不再重复创建签名。图片仍直接由已保存的 Storage 资源提供，不触发 Gemini 或图像重处理。
- **OBSERVED（2026-10-26 回归）**：完整 Web Vitest `122 passed / 2 skipped`、`884 passed / 2 skipped`；TypeScript、ESLint、Next production build、schema 78–80 Cleanup 合同 `6/6`、migration validator 与 `git diff --check` 均退出 `0`。模拟 Playwright `--repeat-each=2` 为 `2/2`，新增 Restore 文案后单跑 `1/1`。已登录 Chrome 验证 Sign 5 的 Before/After 均加载、对比条可拖动、下拉提交按钮存在；没有为本轮验证触发新的付费 Gemini 请求。
