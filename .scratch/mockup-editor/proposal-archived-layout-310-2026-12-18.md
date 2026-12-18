# 追加招牌后的尺寸表与预算

2026-12-18 · Proposal / Codex

## 范围与依据

- OBSERVED 用户反馈生成后的 Proposal 没有尺寸和价格。[原界面核对](proposal-cards-310-verification-2026-12-14.md)记录了左侧选项，[原项目只读复核](proposal-price-size-310-verification-2026-12-15.md)记录了旧图的测量与预算来源。未推断 Vuely 的计价方式。
- OBSERVED Chrome 的双卡用例追加后从 4,599.50 美元变成 4,399.50 美元。旧图和新卡混用时会丢失预算。40 件测试中第 5 页超出纸张，分页后还发现 131 个制作单元会触发原 100 单元总限制。缺位置的两块已确认卡片即便有现场测量，也可能把末件 20 英寸当成整组宽度。
- INFERRED 单卡编辑的任务位置只覆盖本次修改。用它计算整组安装槽会漏算卡片间距。屏幕有行内容也不能保证固定纸张完整输出。
- OUR DESIGN 沿用[计价合同](../../docs/templates/quote-and-proposal-spec.md)与[页面合同](../../docs/templates/proposal-pdf-page-spec.md)。逐卡读取确认尺寸，优先用可见正面位置，历史卡可用同照片参考线与位置。按轴求跨度，计入间隔且不重复计算重叠。缺共同标尺或位置时不猜测安装槽长度，独立安装可按已有的单件测量预估。沿用原价格表和整数分，匹配编辑器 20 幅图、20 行文字及单行 200 字上限，整组只收一次共用费用。超出安全整数或预算接口范围时不显示误导金额。
- 新草稿默认显示逐件尺寸，保留旧草稿保存的开关。图纸与表格共用分页和页码。预算取当前选中方案，只有匹配的已保存预算可用于发布或签署。未改已发 Proposal、签名或历史存档。

## 验证

完整临时日志在 /private/tmp/signflow-latency.C9oYhp/。构建使用 0cbacc0 和本项文件，隔离同时开发的计费、法务及环境生成文件。使用既有依赖。Chrome 以本地 HTTP 测试数据及色块验收，未接入收费服务。

- 失败证据包括 span-red151.log、checked-chrome150.log、show-red156.log、legacy-red159.log、legacy-red160.log、checked-chrome160.log、checked-chrome164.log、absent-red164.log、cap-red164.log，退出 1。并发构建时 price-full163.log 两个 worker 测试超时。未改测试时限，分开运行后通过。
- pnpm --dir apps/web exec vitest run 指定 proposal-details-data、proposal-price-calculation、proposal-price-client、proposal-budget-persistence、proposal-editor-model 测试退出 0，cap-green165.log 记录 61 项。node run-check168.mjs 对 109 个目标文件运行 Vitest，退出 0，price-full168.log 记录 1,633 通过，2 个已有云端测试跳过。
- pnpm --dir apps/web exec tsc --noEmit --incremental false、pnpm exec eslint --max-warnings=0 指定八个文件，退出 0。见 price-tsc168.log、lint168.log、lint169.log，根目录有 Next pages 路径和 React 探测提示。python3 price-build166.py 和 price-build167.py 分别运行隔离生产构建与本地 Owner 构建，均退出 0。两份清单比对 11 个相关文件及浏览器运行的测试源码，哈希一致。
- python3 check-chrome168.py 和加强断言后的 check-chrome169.py 以 Google Chrome 执行 Playwright，均退出 0，各 39 项。覆盖 Cleanup 刷新、单卡和全部生成、已有 3D 追加、首图加载与终止、最多 3 次自动优化、取消和恢复、尺寸开关保留、预算与更优图片同步。宽度 1440、1280、768、390、360 均保留左卡、键盘焦点和减少动态效果，未检测到横向溢出及控制台错误。
- pdftotext -layout 逐页检查编号与金额，pdftoppm 核对实际版面，退出 0。[双卡 PDF](evaluation/proposal-price-size-310-2026-12-17/appended-best-pair.pdf) 共 9 页，第 5 页有 42 × 15 和 20 × 8 英寸及两组图纸，第 8 页为 4,599.50 美元。[40 件 PDF](evaluation/proposal-price-size-310-2026-12-17/full-set.pdf) 共 11 页，第 5 至 7 页各行只出现一次，第 10 页为 83,073.00 美元。启用两类图纸后在捕获模式验证 22 页无纵向裁切。缺安装槽依据的对照 PDF 保留两件尺寸，价格不可用。

待 Proposal / Codex 在获准发布后复核真实项目的图、比例尺及价格表，确认导出和手动 Refine 后的草稿同步，交负责人验收。这些本机数据不能证明生产生成质量、耗时或发布。
