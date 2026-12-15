# Build Proposal 的价格与逐卡尺寸

2026-12-15，Proposal / Codex。编号状态和依赖只在现有 Mockup 台账维护。

## 证据与范围

- OBSERVED 用户截图和 [上轮左侧卡片核对](proposal-cards-310-verification-2026-12-14.md) 已确定左侧概念、规格开关、价格页和 PDF 预览的位置。沿用现有页面及模板，不推断 Vuely 的计价实现。核对合同包括 [报价](../../docs/templates/quote-and-proposal-spec.md) 和 [PDF 页面](../../docs/templates/proposal-pdf-page-spec.md)。
- OBSERVED 只读核对生产项目 19 的任务 116。授权投影返回可用的 MANUAL_REVIEW、同照片原稿、一个核心参考、宽度比例和组织价目表，缺高度比例与逐卡归档，该任务没有已存预算。按照片查询的只读事务退出 0。旧任务按原稿比例和标尺换算，保留 CALIBRATION_REVIEW_REQUIRED。在内存中运行同一生产读取合同的尺寸和计价函数，宽高及预算均为正数。未输出金额、原图、客户信息或凭据，未生成、扣费、保存、签署或迁移。
- OBSERVED 生产旧流程只恢复了图片，读取规格仍跳过待复核版本，设计详情还写死待核实。价格只读精确任务的旧预算，Mockup 端又禁止可见候选计算。首次定向单测 4 失败，Chrome 预览显示空价格和尺寸。迭代中还复现过快速刷新丢开关、读取预算循环中止、双卡共用一个尺寸图。原始本地日志为 price-unit-red110、price-red110、price-diag112、price-diag114、price-green115。
- OUR DESIGN 每个概念按当前可见 job、照片和 Cleanup 版本取同一组规格，优先冻结的单卡尺寸，排除尚未生成的图层。无标尺仍为 VISUAL_ONLY。按已有开关在新 PDF 输出各卡的表格、正视和剖面。预算按当前选中概念计算，不累加不同备选概念。打开页面只读，明确 Calculate 后才存。保存记录必须与本次输入、价目表版本、金额明细一致。预估价不能充当已保存金额发布或签署。仅支持价目表已有的 Channel Letters / Channel Shape，同一估价的照明和安装方式需一致。
- OUR DESIGN 页面打开与刷新不再将草稿自动上传至旧签署链接。签署冻结前等待当前页面和图纸，已存在原件、已签名或已有签署归档时拒绝覆盖。旧测试要求删除 SIGNED.pdf，违反已签文件不可变合同，改用实际存在的签署件验证 409 和零删除，并保留缺失文件修复测试。保护回归的红测在 price-unit-red118.log。

## 当前改动验证

本机临时日志目录为 /private/tmp/signflow-latency.C9oYhp/。以下均为退出 0 的结果。

| 验证 | 结果 |
| --- | --- |
| node proposal-real116.mjs（只读、内存试算） | 真实项目已有输入能得到非零预算，未读写浏览器登录态，未保存计算结果 |
| node run-price121.mjs → apps/web 下 pnpm exec vitest run，price-full-files120.json 选取 109 文件 | price-full121.log，1,587 通过，2 项已有云端测试跳过 |
| pnpm exec tsc --noEmit --incremental false，pnpm exec eslint --max-warnings=0 | price-types120.log、lint120.log，14 个应用改动文件 |
| python3 price-build120.py，隔离副本 Next 生产构建 | price-build120.log，仅排除用户环境生成的 next-env.d.ts 后，864 个受比对文件哈希一致 |
| Playwright 指定 Google Chrome，tests/e2e/proposal-details-integration.spec.ts 的 10 条定向用例 | price-final121.log，10 通过。计算→保存→刷新→Build Proposal、追加未生成设计、双卡、Refine、无标尺、预算查询次数、五视口 1440/1280/768/390/360、键盘、Reduced Motion、无横向溢出及控制台错误 |
| python3 price-evidence121.py，pdftotext、pdftoppm，git diff --check | 两份 Google Chrome 样例 PDF 的第 5 页规格和第 8 页金额均可读取，页内双卡无裁切。测试价目表按同一个 60 英寸 Raceway 计价，含 300 美元槽体费用。双卡合计 4,599.50，单卡 2,107.50，均为样例金额 |

[两张卡的 PDF](evaluation/proposal-price-size-310-2026-12-15/two-cards.pdf) · [旧任务样例 PDF](evaluation/proposal-price-size-310-2026-12-15/legacy.pdf) · [规格截图](evaluation/proposal-price-size-310-2026-12-15/two-cards.png) · [价格截图](evaluation/proposal-price-size-310-2026-12-15/budget.png)

Chrome 网络使用隔离样例。未验证生产浏览器导出、签名发送或付费新图。Owner 为 Proposal / Mockup。正式发布后应使用登录的 Chrome 回读任务 116，核对真实报价、逐卡规格、手动 Refine 后新 PDF 以及已签归档不变。本次修复无新增迁移，整体发布仍依赖先前的数据库前滚门。
