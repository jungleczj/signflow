# Proposal 预览在读取失败后恢复规格和价格

2026-12-19，Proposal / Codex。沿用[既有左卡与五视口](proposal-cards-310-verification-2026-12-14.md)和[价格与规格](proposal-price-size-310-verification-2026-12-15.md)的展示约定，未改变控件、布局、单价、预算保存、签发及已发送文件。

- OBSERVED · Google Chrome 隔离数据中，读取工作区时发生一次 503 后，Concept A 的尺寸和预算都未出现。原逻辑对当前版本的生成详情、预算与价目表各读一次，失败也会结束加载。
- INFERRED · 单次临时读取错误可以引起用户看到的缺项。没有当时线上浏览器的请求记录，无法把每一次缺项归为同一原因。
- OUR DESIGN · 仅 Proposal 的预览 GET 对网络故障及 408、500、502、503、504 在 300 毫秒后至多补读一次。请求复用原地址、版本及取消信号。权限错误、重定向、指定 Retry-After、业务校验与写操作不重试。项目或工作区明确拒绝访问后清空旧内容。

核验目录为 /private/tmp/signflow-latency.C9oYhp/。python3 check-chrome186.py 退出 1，checked-chrome186.log 中恢复场景失败、拒绝访问场景通过。以 1790f22 为基线仅覆盖两份业务源码，python3 preview-build187.py 临时 Owner 入口与 preview-build188.py 正式入口构建退出 0。源码已对照构建清单。python3 check-chrome187.py 退出 0，4 项覆盖分段故障恢复、拒绝报价、撤销权限、持续错误限制与其他招牌独立显示，样例展示 42 × 15 英寸及 2,017.50 美元。python3 check-chrome189.py 退出 0，checked-chrome189.log 记录 Google Chrome Playwright 46/46，含五视口、逐件规格、预算、自动优化、PDF 和切图恢复。

node run-check189.mjs 运行 pnpm exec vitest run，price-full189.log 为 1,640 项通过、2 项既有云端用例跳过。pnpm --dir apps/web exec tsc --noEmit --incremental false、pnpm exec eslint --max-warnings=0 指定三份变更文件、git diff --check 均退出 0。根目录 ESLint 输出 pages 探测提示。以上结果基于本地接口样例。仍需发布后使用真实角色验证，持续不可读时不能伪造报价或测量值。
