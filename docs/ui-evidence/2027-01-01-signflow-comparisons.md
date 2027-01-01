# 招牌软件对比页

**OUR DESIGN · IN_REVIEW**　面向美国招牌店选型者。读者从公开资源导航进入对比目录，按工作类型选择厂商，核对双方公开能力，用同一份样单验证差异，并可继续阅读、使用工具或试用。保留[原获客页面合同](2026-12-29-search-acquisition.md)与冻结首页。复用 /solutions 单段子路径，保留现有同意、首访、试用、身份归因和数据库路径边界。无新供应商、远程写入或正式发布。

**验收**　目录与六篇英文对比须有独立正文、标题、规范地址、内部链接和可核实的一手来源。核对站点地图、目录清单与面包屑、无效路径、授权前后归因、试用入口、五视口键盘与真实 HTTP。复用[已验收的资源页样式](../../.scratch/search-acquisition/preview/story-360.png)。不改已发布指南的数量或 RSS。

**分工**　预检已拆分官网证据、访问统计、路由审查与页面集成。三个并行代理均遇到额度限制，主代理接回，合并验证只用本轮文件和已提交基线。

## 对标与页面

**OBSERVED**　[Vuely 选型文章](https://vuely.co/blog/best-signage-software-for-sign-companies-2026-guide)按工作类型区分软件。[SignBrain](https://www.signbrain.com/compare/)与 [Signexa](https://www.meetsignexa.com/compare)提供对比入口。以下能力来自厂商公开页面，核对日期为 2027-01-01。未登录竞品、未作付费试用或性能评测。

| 厂商资料及核对内容 | SignFlow 原创选型样单与本地预览 |
| --- | --- |
| [Vuely](https://vuely.co/) 现场与虚拟勘测、立面标尺、昼夜效果及报价 | [发光字第一次审稿后移动位置](../../.scratch/search-acquisition/comparisons/signflow-vs-vuely-1440.png) |
| [shopVOX](https://shopvox.com/pricing/) 在线校样、订单管理及财务软件集成 | [标签复印与门头安装分批交付](../../.scratch/search-acquisition/comparisons/signflow-vs-shopvox-1280.png) |
| [CoreBridge](https://www.corebridge.net/) 估价、生产看板、发票 | [两个招牌中暂缓一项](../../.scratch/search-acquisition/comparisons/signflow-vs-corebridge-1280.png) |
| [SignTracker](https://support.sign-tracker.com/hc/en-us/articles/46723978085915-What-is-SignTracker) 任务指派、文件和项目协作 | [另一支现场小组补测西门](../../.scratch/search-acquisition/comparisons/signflow-vs-signtracker-1280.png) |
| [SignAgent](https://signagent.com/) 导视项目、安装、设施资产维护 | [诊所更名后找出受影响的标识](../../.scratch/search-acquisition/comparisons/signflow-vs-signagent-1280.png) |
| [Cyrious Control](https://www.cyrious.com/products/control/) 计价规则、用料表及工单 | [同面积面板增加一次安装出车](../../.scratch/search-acquisition/comparisons/signflow-vs-cyrious-control-1280.png) |

**INFERRED**　商家可能用产品名称结合 alternative、vs 或工序检索选型信息。[关键词表](../research/2026-12-30-signflow-keywords.csv)最后七行是待验证假设，未取得关键词搜索量，不能从竞品页面推导流量或排名。

**OUR DESIGN**　公开资源导航的 Compare 指向 [对比目录](../../.scratch/search-acquisition/comparisons/compare-1280.png)，六个详情页从工作场景、双方流程、演示样单引向相关指南、专题、工具和试用。SignFlow 依据现有勘测、设计、估价和提案合同，未承诺对接竞品或直接替换财务系统。每个详情披露发布方、官方资料和复核日期。无虚构评分或价格。首页通过既有资源入口抵达目录。

## 本轮验收

**OBSERVED**　基线 a970959。在隔离构建副本叠加本轮文件，保留根 ESLint 配置，不复制本地环境文件。应用、测试和构建校验脚本与工作区逐文件 cmp 一致。以下日志根目录为 `/private/tmp/signflow-remote-build.GRQ08j/`，临时服务使用 127.0.0.1:3388，验证后停止。

| 检查 | 退出结果与证据 |
| --- | --- |
| 定向 Vitest 基线 | 1，compare-red.log 中 138 通过、2 失败，旧站点地图缺少新增网址 |
| 首次生产构建与 lint | 1，compare-build.log 与 compare-lint.log，有两处硬编码目录链接触发 Next 规则。目录路径改由同一条目生成，和现有资源导航一致。整页加载以便授权脚本读取新文档的 canonical。没有关闭规则 |
| `pnpm --filter @signflow/web build` 与 `node scripts/verify-search-build.mjs` | 0，compare-build2.log。73 个静态页面构建成功，站点地图 52 个公开 URL，从首页可达 52 个、标题和描述各 52 个、内链 621 条、RSS 30 项 |
| `pnpm --filter @signflow/web typecheck`、`pnpm --filter @signflow/web lint`、补充目录与面包屑检查后的 `node scripts/verify-search-build.mjs` | 0，compare-final-checks.log。工作区另用相同产物运行 `pnpm seo:verify` 退出 0。定向 Prettier、git diff --check 和冻结首页比对均退出 0 |
| 下方 Vitest 命令 | 0，compare-final-vitest.log，13 个文件 143 项通过，包含授权前后、GA4 事件、确认注册路径和拒绝伪造地址。回调使用本地 RPC 替身 |
| 下方离线 Playwright | 0，compare-browser.log，22 项通过。目录与全部六篇详情在 1440×900、1280×720、768×1024、390×844、360×800 验证，无横向溢出、无控制台错误。启用 Reduced Motion，覆盖键盘焦点、回车、对比锚点、来源、相关资源、试用链接和回到目录 |
| 下方真实 Next HTTP Playwright | 0，compare-http.log，5 项通过。覆盖 52 个规范地址、未知竞品 404、试用 307、跳转后授权首访、隐私撤回和手机六页。当前工作区 3001 服务另以 curl 验证七个网址，均为 200，标题和规范地址匹配 |

```sh
# 在构建副本 apps/web 运行
../../node_modules/.bin/vitest run 'app/(marketing)' app/marketing.test.ts app/marketing-analytics.test.ts app/marketing-consent.test.tsx app/seo-metadata.test.ts app/route.test.ts app/legal-pages.test.tsx middleware.test.ts app/free-trial/route.test.ts src/lib/attribution --no-cache --maxWorkers=2 --minWorkers=1

# 在工作区根目录运行，第二项使用已启动的本地生产构建
NEXT_DIST_DIR=/private/tmp/signflow-remote-build.GRQ08j/source/apps/web/.next node_modules/.bin/playwright test tests/e2e/search-acquisition.spec.ts tests/e2e/marketing-consent.spec.ts --workers=2 --output=/private/tmp/signflow-remote-build.GRQ08j/compare-browser
SEO_LOCAL_ORIGIN=http://127.0.0.1:3388 node_modules/.bin/playwright test tests/e2e/search-acquisition.spec.ts -g 'marketing links reach|Next HTTP|comparison navigation|directory referral|comparison directory and product workflows at 390' --workers=1 --output=/private/tmp/signflow-remote-build.GRQ08j/compare-http
```

**OUR DESIGN · IN_REVIEW**　[手机目录](../../.scratch/search-acquisition/comparisons/compare-360.png) · [手机详情](../../.scratch/search-acquisition/comparisons/signflow-vs-vuely-390.png) · [平板详情](../../.scratch/search-acquisition/comparisons/signflow-vs-cyrious-control-768.png)。产品负责人待复核页面和推荐口径。当前只在本地，无远程发布、数据库操作或真实 GA4 与付费回传验证。上线并启用统计后，增长负责人按新增规范路径查看 Search Console 的收录、展现、点击及查询词，核对获同意的试用点击与按首访分组的确认注册、首项目及付费组织。对照原有指南和专题的同期点击，检查是否仅发生站内流量转移。
