# 追加失败后恢复与 Proposal 相同的画布

2026-12-19，Mockup / Codex。沿用[单卡追加](mockup-position-301-verification-2026-12-17.md)和[既有双栏规格、预算和报价页](proposal-price-size-310-verification-2026-12-15.md)的交互与展示合同。没有改布局、状态文案、签发文件或计费命令。

## 故障与边界

- OBSERVED · 使用隔离的 Google Chrome 数据，照片 72 的 88 已通过、91 是可展示的待复核结果、92 失败。初始测试读回旧图 88。修复首屏后人为使 91 的详情晚返回 350 毫秒，观察到预算请求先取 88 再取 91。另一次从浏览器存储接续 92 时，失败提示可见，但画布回退到 88。
- INFERRED · 项目和 Proposal 用 visibleMockupGeneration 取同照片同 Cleanup 的可用图。编辑器依赖最新任务状态和 Refine 资格，容易忽略两者之间已经存档的版本。普通生成失败还清除了原来显示的候选和切图恢复用的编号。单卡提交前会再次按照片获取底图，不能由预览错位推断后端用了错误底图。
- OUR DESIGN · 复用同一可见版本选择规则，先展示有权限的图，平行读取细节与已通过的备选版本。等选中的版本解析完成再确定预算。失败时保留同源可用图、详情和失败提示。仅在读取不可用时回退既有审批版本。未将待复核标成通过。重载不会额外提交生成。
- 以 d532e4b 为构建基线。并行计费提交已包含新增测试的第一版，本次未改写该提交。本次独立增加时序、503 和恢复中失败的检查及编辑器修复。

## 验证记录

下列脚本及日志位于 /private/tmp/signflow-latency.C9oYhp/。Chrome 使用无真实凭据的本地页面，网络用例使用受控 HTTP 数据。两个构建都从 Git 基线只覆盖本次编辑器代码。浏览器构建在临时目录用本机 Owner 页面作为入口，生产构建使用原入口。

- 修改前 python3 check-chrome174.py 退出 1。中间版本 python3 check-chrome178.py 退出 1，日志 checked-chrome175.log 记录两个预算版本。python3 check-chrome182.py 退出 1，checked-chrome182.log 记录失败后仍回到旧图。
- python3 photo-build183.py 与 python3 photo-build184.py 的 next build 均退出 0。price-build-manifest183.json 与 price-build-manifest184.json 用于核对源码。python3 check-chrome183.py 退出 0，三条定向场景全过。样例 91 的规格为 42 × 15 英寸，Proposal 显示 2,017.50 美元。切换 72 → 73 → 72、刷新、错误后恢复均校验图片，断言业务写入为零。
- node run-check185.mjs 调用 pnpm exec vitest run，price-full185.log 记录 109 个文件共 1,640 项通过、2 项既有云端用例跳过。pnpm --dir apps/web exec tsc --noEmit --incremental false、pnpm exec eslint --max-warnings=0 两个变更源码文件均退出 0。ESLint 有根目录 pages 路径探测提示。node --test scripts/db 下中断恢复、提示词归档、流程前滚、浏览器加载、项目状态及迁移组成 8 个合同文件，photo-sql185.log 记录 35 项通过，退出 0。
- python3 check-chrome185.py 退出 0，checked-chrome185.log 为 42/42。覆盖三条恢复场景、同图多卡、文字、Cleanup、首次和三次自动审核、取消、回到页面、价格和五视口的 Proposal 卡片。pdftotext -layout 读回本次 checked-chrome185 目录中 appended-best-pair.pdf 第 5 页两组尺寸及第 8 页 4,599.50，full-set.pdf 第 10 页 83,073，legacy.pdf 第 8 页 2,107.50。金额来自样例。git diff --check 限这次修改，退出 0。

OBSERVED · 生产只读查询与本地验证分开。node release149.mjs、node review-dry185.mjs 退出 0，151 项历史仍至 20261214153200，dry-run 仅 201–206，历史 3 项不同、12 项无原文。node check-scope185.mjs 退出 0，既有任务 116 仍有日夜结果，但同一照片已有后续任务。旧脚本要求当前最新，不得绕过。没有执行事务预演、正式迁移、付费生成或发布。Mockup / Codex 需在获准的数据库和应用版本就绪后用真实授权角色复核，确认待复核版本、草稿及已签文件的边界。此次浏览器回归不证明真实模型响应、验收通过率或耗时。
