# 已存日夜图的授权读取回归

2026-12-15 · Mockup / Codex

## 合同和边界

- OBSERVED 对照[当前方案](current-release-305-verification-2026-12-14.md)、[用户界面与价格规格](proposal-price-size-310-verification-2026-12-15.md)，同一已保存候选供编辑器和新 Proposal 读取。本次只修服务端读取，不调整界面、验收、扣费或自动次数。
- OBSERVED 模拟签发临时链接失败后，两个已存候选类型返回空图。同组织错误项目的工作区仍可能通过兼容检查。这是受控测试的结果，未观察到实际跨项目泄露。
- OUR DESIGN 保留原 SUCCEEDED 通路。只有有日景的 MANUAL_REVIEW 最优候选和 Refine 保留版本在签发失败时返回同项目素材下载地址。签发和下载沿用原组织、成员、资产哈希和文件类型校验，工作区回退还必须匹配项目。诊断图、临时预览和单独夜景不新增通道。文件或存储服务本身缺失仍可能读不出图。

## 实测

以下临时日志均位于 `/private/tmp/signflow-latency.C9oYhp/`。样例接口无业务写入。未连接生产库、调用付费模型或执行迁移。

| 操作 | 退出与观察 |
| --- | --- |
| apps/web 下 pnpm exec vitest run，先测 mockup-generation-server 和 project-asset-read，再加 mockup-generation-client、mockup-generation-http、mockup-read-model | price-read-red122.log 退出 1，3 失败 90 通过。price-read-green123.log 退出 0，200 通过。实际串联 readJob、HTTP 与浏览器解析。项目或组织不匹配时 404 且不发起下载 |
| node run-price124.mjs，按 price-full-files120.json 跑 109 个 Vitest 文件 | price-full124.json 和 price-full124.log 退出 0，1,595 通过，2 个已有云端开关跳过 |
| pnpm exec tsc --noEmit --incremental false、pnpm exec eslint --max-warnings=0 四个改动文件、git diff --check | price-types126.log、price-lint128.log 和 diff 检查均退出 0 |
| python3 price-build126.py、Playwright 指定 Google Chrome 执行 mockup-three-auto-refinements.spec.ts 和 proposal-details-integration.spec.ts 中 14 个定向场景 | 旧示例构建缺 PUBLISHABLE_KEY，在中间件返回 500，price-read-chrome125.log 退出 1。补示例配置后构建退出 0，排除自动生成的 next-env.d.ts 后 864 个文件与工作区哈希相同。price-read-chrome126.log 退出 1，13 通过，10 个 Proposal 场景全部通过。取消一项超时，浏览器页面明示没有生成权限，模拟接口却接受了 Refine |
| python3 price-build128.py 及相同的 14 条 Google Chrome 用例 | 仅隔离样例入口 mockups/new/page.tsx 复用既有 Owner 组件测试页，核对其余 864 项源文件相同。price-read-chrome128.log 退出 0，14 通过。首轮通过、优化后通过即停、三次上限与日夜图加载后取消保留审核、预算、逐卡规格、五视口和 Refine 后新 PDF 同步均覆盖。未改产品角色校验 |
| python3 price-evidence126.py 与 price-evidence128.py，在各自的 Chrome 测试结束后复核 PDF | 均退出 0，pdftotext 与 pdftoppm 复核双卡与旧任务样例的第 5 页图纸、第 8 页金额。样例见[规格与价格核对](proposal-price-size-310-verification-2026-12-15.md) |

INFERRED 只读角色的取消入口不应显示，模拟请求成功不代表服务器允许无权限操作。真实角色仍需项目级验证，尤其在同一账号有多个组织角色时。Owner 为 Mockup / Codex。正式前滚、发布后用获授权的登录 Chrome 核对真实任务图片、价格尺寸及取消，另确认只读角色不会发起无效的自动请求。未把样例计为真实生产验收。
