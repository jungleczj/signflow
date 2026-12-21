# Cleanup v2 与当前 3000 实现对照（2026-10-25）

状态：`IN_PROGRESS`。证据仅来自本地源码、昨晚 v2 的验证记录和当前进程目录；本轮没有调用 Gemini 或执行云端写入。

## 运行基线

- `OBSERVED`：3000 的 Node 进程工作目录是主检出 `.../Documents/ChatGPT/totti/apps/web`；3001 的进程工作目录是 `.../.codex/worktrees/cleanup-sign-removal/totti/apps/web`。
- `OBSERVED`：可核对的 v2 实现在 `.../Documents/ChatGPT/totti-cleanup/apps/web/src/lib/projects/cleanup-v2/`，验证记录为该工作树 `.scratch/cleanup-v2/verification.md` §9–14，记录日期始于 2026-10-20。记录包含 Project 11、Sign 38、Photo 19 的真实 clean/refine 结果及零掩码外像素改动；它没有证明当前 3000 代码也成功。用户所称“昨晚”的精确提交尚未从 Git 历史确认，不把记录日期当作昨晚。

## 可直接借鉴的核心做法

1. `OBSERVED`：v2 的 `http.ts:detectBestOutline` 并行检测三次，在各自通过候选检查的结果中选覆盖面积最大的轮廓；`pixels.ts:maskMarginPx` 将区域向外扩约短边的 2%，处理背板边缘、支架和投影。当前 3000 的 `cleanup-automatic-flow.ts` 在多个或 ambiguous 候选时返回 `choose`，页面继续显示候选按钮，故用户必须在红蓝框之间人工挑选。
2. `OBSERVED`：v2 将模型检测超时从无法区分的“找不到招牌”分离出来；同一真实照片上，慢模型检测曾耗时 126–171 秒并超过原 120 秒期限，较快检测模型约 4–10 秒。当前 3000 的持久路由由 Registry 决定模型与 180 秒上限，不能从 v2 的耗时推出当前任务已成功或失败。
3. `OBSERVED`：v2 修正流程引用前次保存的目标几何和当前已处理图片，扩展遮罩，并将目标、用户备注与固定擦除提示词拼接再送模型。当前 3000 的修正文字已进入命令回执和生成 prompt，但 `cleanup-controls-session.tsx` 的 DETECT payload 没有加入修正文字，`cleanup-session-provider.ts` 的 detect prompt 也没有读取它；用户说“清除红色框”不会影响重新识别。
4. `OBSERVED`：v2 的直接处理路径在一次服务端请求中完成检测、擦除、合成和持久化，UI 可等待一个有上限的请求。当前 3000 把检测与生成拆为数据库任务，由独立 worker 领取；页面 `busy` 取决于 pending job，状态读取最多 120 次后暂停，但遮罩仍随 pending job 持续显示。这解释了用户看到超过两分钟的等待，却不能单凭前端判断 worker 是未启动、模型调用耗时还是任务失败。

## 当前修复方向与验收

- `OUR DESIGN`：在当前持久 Cleanup 链路中复用 v2 的目标排序、遮罩扩边、修正提示词和有限等待。所有实际生成结果必须保存并成为当前照片最新版本；对比基线仍是最初原图。避免把 v2 的本地临时预览当作持久版本。
- `OUR DESIGN`：Playwright 覆盖主按钮自动擦除、A→B→A 加刷新后的保存状态、下拉修正后的最新版本替换、原图与最新图对比。需同时验证真实任务状态和页面显示；仅 mock 测试不能证明付费模型与数据库闭环。
- `INFERRED`：v2 的较快检测模型与并行三次检测有成本和 Registry 路由差异，迁入前须确认当前服务端的费用、超时与当前模型配置；不得直接硬编码覆盖云端 Registry。

## 本轮实现与验证

- `OBSERVED`：3000 当前代码已改为从同一 DETECT job 的有效候选自动选择：置信度在最高候选 0.05 内时优先覆盖面积较大的完整招牌；页面不再显示红蓝候选按钮。修正文字现在同时进入 correction DETECT 与 REFINE 的命令/固定提示词。
- `OBSERVED`：Playwright 首次运行发现更关键的旧 revision 竞态：DETECT 提交后的旧 workspace 先于新状态运行自动 effect，`nextAutomaticCleanupStep` 返回 `stop`，使用户的点击意图被提前清掉，识别完成后不再发送 GENERATE。现在旧 revision 返回 `wait`，只在匹配的 DETECT job 到达 `DETECTED` 后继续。
- `OBSERVED`：本地 Playwright 路由模拟下，`DETECT → GENERATE → APPLY`、A→B→A、刷新、下拉修正的 `DETECT → REFINE → APPLY` 和原图对最新结果均通过。命令为 `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/cleanup-automatic-journey.spec.ts --reporter=line`，退出 0，1 passed。这个测试验证页面状态机，不证明真实 Gemini/云端持久化。
- `OBSERVED`：定向 Vitest 5 文件 / 117 项通过，`pnpm --dir apps/web typecheck`、定向 ESLint、`git diff --check` 退出 0。遮罩在连续等待 120 秒后移除，并在图片下方显示长等待和 Refresh/Cancel；后台 job 仍按实际状态保留。
- `OBSERVED`：只读 `ps` 检查当前机器没有 `run-worker.mjs` 进程。3000 页面和 3001 页面各有 Next.js 进程，但它们不会自动消费 Cleanup 队列。这是当前真实点击可能停在等待的重要运行条件；本轮没有启动 worker 或处理云端队列。真实闭环仍需 Product Owner 按仓库云端权限规则手动运行已审查的 worker，并在登录态页面以真实照片验证版本保存。
- `OBSERVED`：登录态 Chrome 的 3000 项目 11 编辑页当前显示 Sign 4 的 Cleanup 任务仍在等待；主按钮与下拉均因 `view.pendingJobId` 参与 `busy` 而禁用。经过 120 秒，遮罩退去，图片下方出现 Refresh status 与 Cancel，但待处理任务仍使按钮不可点击。当前页面读取没有给出 job ID 或服务端状态，故不能仅凭 UI 断言其为 QUEUED、RUNNING 或已失去 worker。
- `OBSERVED`：v2 识别直接调用 `v1beta/models/{model}:generateContent`，在同一真实照片中从 120 秒误报超时切到 `gemini-3.5-flash-lite` 后约 4–10 秒识别；当前队列 DETECT 使用 Registry 指向的 `/v1beta/interactions`，与旧 v2 不是相同模型传输。当前接口设置不能仅凭 v2 成功记录认定可用，需要独立的真实结果与费用核对。

## 2026-10-25 当前登录态只读诊断

- `OBSERVED`：3000 的 Project 11、Sign 38、Photo 19 只读 Cleanup workspace 返回 session 2/revision 23/status `GENERATING`；job 23、22 为 `DETECTED`，job 24 为 `GENERATE/RUNNING`，没有 active Cleanup version。capability、detect、refine 和 writesApproved 都是 `AVAILABLE/true`。当前按钮变灰的直接原因是 job 24 正在被视作运行中，而非模型或预算门。
- `OBSERVED`：本机 `lsof` 没有找到打开 `run-worker.mjs` 的进程；这只证明本机当前未见该进程，不证明 job 24 的 provider 请求一定失败，也不能推断其租约已到期。
- `OUR DESIGN`：job 24 的 `started_at` / `lease_expires_at` 需负责人运行 [只读 SQL](./owner-job24-lease-readonly-2026-10-25.sql) 核对。若租约过期，现有 claim SQL 将其转为 `MANUAL_REVIEW/CLEANUP_LEASE_EXPIRED_AMBIGUOUS`，不重复提交可能已付费的请求。只有明确结果/恢复状态后，才能启动新的真实 Playwright 擦除；不要仅凭前端等待时间再次发起付费生成。
- `OBSERVED`：本轮本地回归：`pnpm --dir apps/web typecheck` exit 0；`node --test scripts/cleanup/run-worker.test.mjs` 22/22 pass；`pnpm exec playwright test tests/e2e/cleanup-real-journeys.spec.ts --list` exit 0；`E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/cleanup-automatic-journey.spec.ts --reporter=line` 1/1 pass（macOS 需在允许启动 Chromium 的环境运行）；`git diff --check` exit 0。真实 Playwright 用例仍未运行，不能用模拟通过替代三项真实验收。
