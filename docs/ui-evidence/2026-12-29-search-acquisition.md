# SignFlow 搜索获客与统计授权

2026-12-29 至 2026-12-30 · IN_REVIEW · 基线 `9ed3c6b`。产品负责人已书面批准范围和实施，界面预览仍需单独验收。未编号，沿用当前分支。无域名迁移、购买、外联或发布。

## 对标与本轮合同

- OBSERVED · [Vuely 软件选购](https://vuely.co/sign-business-software)讨论经营投入，[门店测量](https://vuely.co/blog/how-to-measure-a-storefront-for-a-sign)按现场操作组织正文并引向[勘测清单](https://vuely.co/blog/signage-site-survey-checklist)及估价软件。[法规页](https://vuely.co/sign-code-checker)的演示入口通向[预约](https://vuely.co/book-demo)。[Sign Customiser](https://www.signcustomiser.com/resources/sign-letter-height-calculator/)在公开计算器旁给出示例和产品入口。无法据此确定流量、转化、技术栈或 Vuely 的完整站点地图。
- INFERRED · 先帮现场员工解决一次测量，再给出合适的产品入口，有望减少无关注册。按落地页分别观察访问、工具完成、注册、首次创建项目与首付，不能把汇总关键词归给单个客户。
- OUR DESIGN · [首页证据](2026-12-23-signflow-landing.md)及 [PRD](../vuely-benchmark-mvp-prd.md)约束下，保留首页原件、构图、登录、价格和演示入口，仅在服务端接入必要内链和获批的底部授权条。访客由指南进入免费清单或面积计算器，结果无需登录。六个专题、三十篇指南与两个工具使用英文和本站素材。工具、内容、授权及后端归因分开负责，主线合并验收，云端写入与外部采集保持关闭。
- OUR DESIGN · 仅公开稳定页面进入站点地图。按 [Google 内链](https://developers.google.com/search/docs/crawling-indexing/links-crawlable)、[站点地图](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)及[同意模式](https://developers.google.com/tag-platform/security/concepts/consent-mode)检查规范 URL、可抓取正文、可信价格、有效日期、授权前零分析请求、拒绝和撤回。手工新建项目和商机转换仍走现有流程。真实统计和数据归属遵守 [SECURITY](../SECURITY.md)。

## 2026-12-30 合并验证

[本地离线审阅页](../../.scratch/search-acquisition/preview/index.html)包含八张截图、全部三十篇指南与六个专题正文，可按英文关键词筛选。[勘测清单样张](../../.scratch/search-acquisition/preview/checklist.pdf)来自页面打印。原始运行产物位于本机 `/private/tmp/signflow-seo-1229/`。以下路径以该目录为基准。预览仅保存在本地，未开共享、未推送、未触及云端。

| 对标证据 | 仓库约束和 OUR DESIGN | 本轮 OBSERVED 结果 |
| --- | --- | --- |
| [53 项选题](../research/2026-12-29-vuely-blog.md)与现场操作文章 | 只迁移搜索意图，首次十篇扩至三十篇原创内容，保留题目差距。英文页面、A-06、自有图像。 | 六组主题，三目录、六专题、三十篇文章、两工具。检查正文唯一性、相关路径及工具可达。[41 页关键词与下一步](../research/2026-12-30-signflow-keywords.csv)逐条核对真实 HTML 链接。 |
| [站外渠道与内容策略](../research/2026-12-30-vuely-acquisition.md) | 产品负责人批准的首页范围仅挂接入口与授权条。保持价格、登录、地图、勘测、提案演示。 | 原型与应用镜像 cmp 一致，相对 9ed3c6b 无变更。服务器加入目录链接和文内导航。三条卡片底部动作仍指向原演示。[外部分发草稿](../research/2026-12-30-signflow-channel-copy.md)的路径及参数已核验，未外发。 |
| 计算器、文章和产品分流 | 不要求登录，几何计算由本地确定性代码完成。缺尺寸或参考线时无精确测量承诺。 | 12 ft 6 in × 3 ft = 37.5 ft² = 5,400 in²。无效输入、清空、键盘、清单勾选及重置均实测。Letter 单页样张含全部 12 项和网址。 |
| 站点发现、标题与分享 | 首页仅服务端改 head 与必要链接。产品屏默认 noindex，公开机会页继续可访问。不给试用标虚假零元订阅。 | 45/45 从首页沿链接可达，标题和描述各 45 个，去重站内路径边 491 条。含首页与三个法律页。每页一个 H1、自指 canonical、可索引 robots 与 og:url。公开内容有结构化数据，指南带 Article，目录有 ItemList，RSS 30 条。/blog 在构建路由表中 308 至 /guides。未用构建时间伪造修改日期。 |
| 来源与试用归因 | [ADR-0018](../adr/0018-search-and-consented-attribution.md)明确来源、数据最小化和失败处理。授权、内容和后端分别开发并在本轮汇合。 | 拒绝、撤回、跨标签页、脚本延迟、重试和匿名路径均在离线条件验证。工具完成、page_view 和 free_trial_click 只发送明示事件。注册、组织、真实项目审计与两家验签付款有服务端代码和本地测试。未实测生产数据。 |

### 验证过程和复现方式

- 基线版本 9ed3c6b。原有认证、计费、首页、法律页和元数据等 231 项通过，类型检查与隔离构建通过。记录在 base.log、base-ts.log、baseline/build.log。
- 先后复现首页假零价、入口缺失、旧 sitemap、不存在的面积函数、未支持的来源组合、法律页继承首页分享 URL、断网撤回后误恢复授权。对应 red.log、tools-red.log、utm-red.log、ssr-red.log、retry-red.log。另见 attribution-red.log 与 attribution-prod-red.log。修复后合并验证如下。
- 为避免污染当前开发服务，将 app、public、src、middleware 和 Next 配置复制到 release/apps/web，链接现有依赖与 packages，不复制 .env 文件。仅占位公开 Supabase 参数、关闭 Next 遥测运行 `node_modules/.bin/next build` 退出 0，见 release/build.log。逐字节核对本轮涉及的 41 份应用代码与构建副本，无差异。页面使用静态生成、响应式图片和本地字体，首页增加字体预载及非首屏图片延迟加载。无实站 Core Web Vitals 数值。
- 本机 127.0.0.1 监听曾被沙箱拒绝，自动审批因额度未完成。改用无端口验证，直接调用构建后的 GET 读取首页及用 Next 生成的 HTML、CSS 和 JS 做离线浏览器测试。jsDelivr 的既有实时价格脚本、演示 iframe 与 GA 脚本使用离线响应，图片使用本地原图，未实测线上优化器、真实标签或认证付款。首次测试误选 Next 的 route announcer、漏接法律页预取，已限定表单的错误提示并补实际 RSC 资源，未屏蔽页面异常。
- 从 apps/web 运行下方 Vitest 命令和 `../../node_modules/.bin/tsc --noEmit --incremental false`，均退出 0。44 个文件共 310 项通过，见 release-vit.log、release-ts.log。定向 ESLint --max-warnings=0 与 git diff --check 退出 0，release-lint.log 有既有 Pages 目录定位提示。SQL 报表本地 SQLite 适配检查不等同于验证 PostgreSQL 或 RLS。

```sh
../../node_modules/.bin/vitest run 'app/(marketing)' app/marketing.test.ts app/marketing-analytics.test.ts app/marketing-consent.test.tsx app/seo-metadata.test.ts app/route.test.ts app/legal-pages.test.tsx app/free-trial/route.test.ts app/api/billing/webhook/route.test.ts app/auth/callback/route.test.ts src/lib/auth src/lib/billing src/lib/attribution --no-cache --maxWorkers=3 --minWorkers=1
```

以下在仓库根目录执行，退出均为 0。release-crawl.log 记录离线爬取；另用 ElementTree 解析站点地图与 RSS，分别 45 和 30 条。release-browser 为 14/14 的 Playwright 截图和打印产物。db-selected.log 为 13/13 的数据库及工作区合同测试。schema 与迁移比对一致。

```sh
NEXT_DIST_DIR=/private/tmp/signflow-seo-1229/release/apps/web/.next node scripts/verify-search-build.mjs
NEXT_DIST_DIR=/private/tmp/signflow-seo-1229/release/apps/web/.next node_modules/.bin/playwright test tests/e2e/search-acquisition.spec.ts tests/e2e/marketing-consent.spec.ts --output=/private/tmp/signflow-seo-1229/release-browser --workers=2
node scripts/db/validate-migrations.mjs
cmp supabase/schemas/220_seo_attribution.sql supabase/migrations/20261229080000_seo_attribution.sql
node --test scripts/db/validate-migrations.test.mjs scripts/db/data-api-schema-contract.test.mjs scripts/verify-workspace.test.mjs
```

五视口为 1440×900、1280×720、768×1024、390×844、360×800。新增旅程测试在 Reduced Motion 下逐页检查横向溢出和 console error，均为零。核验跳过导航、焦点可见、页内跳转、计算器回车、空格勾选、隐私页撤回、Escape 返回焦点、深色及打印。读者可直接在本地打开 [桌面指南](../../.scratch/search-acquisition/preview/guides-1440.png)、[商机页](../../.scratch/search-acquisition/preview/leads-1280.png)、[平板深色](../../.scratch/search-acquisition/preview/dark-768.png)、[首页授权](../../.scratch/search-acquisition/preview/home-390.png)和[手机文章](../../.scratch/search-acquisition/preview/story-360.png)。

### 2026-12-30 当前 SignFlow 项目接入复验

**OUR DESIGN**　继续使用同一应用和 signflow.cn。以开发服务和真实 Next 构建验证匿名访客从首页到文章、工具、试用入口的访问。站外研究与项目路由只读并行核对，主线负责中间件、渠道枚举、工具、构建命令与汇合验证。对标来源见[引荐证据](../research/2026-12-30-vuely-acquisition.md)和[渠道用法](../research/2026-12-30-signflow-channel-copy.md)。不修改冻结原件，不在本轮向目录投稿或启用生产归因。

**OBSERVED**　接入前根命令 `pnpm seo:verify` 不存在。补测后 23 项失败，包含匿名公开页面仍初始化会话、目录渠道被归为 other。修复后，匿名公开页的 GET 与 HEAD 无需启动认证客户端。已有 Supabase 会话、非公开页面、写请求和业务接口仍走原流程。根 `pnpm build` 及调用它的 CI 都执行编译产物检查。GA4 公开 ID 参与构建缓存键。

**OBSERVED**　首次真实 HTTP 验证发现测试把域名根路径的两种等价写法当作差异，改用 URL 解析后比对完整地址。慢网下还复现了勘测清单先勾选再加载脚本时丢失输入，以及快速勾完未触发完成事件。原生复选框保留输入，挂载时读取当前进度，完成通知监听最后一次勾选。延迟 Next 脚本的两条用例分别验证保留首项和完成通知只出现一次。接受之前的操作不回放。失败记录见 integrate-red.log、integrate-live.log、integrate-slow-red.log、workspace-final.log 和 checklist-event-red.log。

以下产物以 `/private/tmp/signflow-seo-1229/` 为基准。最终复验均退出 0，另列既有失败。

| 验证 | 结果和产物 |
| --- | --- |
| 根 `pnpm build`，另从当前仓库运行 `NEXT_DIST_DIR=/private/tmp/signflow-seo-1229/integrated-final/apps/web/.next pnpm seo:verify` | 隔离副本使用当前源码、本机已装依赖和占位配置，未复制本地环境文件。副本中关闭 pnpm 启动前自动重装，未改仓库安装策略。6/6 构建成功，45/45 公开网址可达，491 条去重链接，30 项 RSS。integrated-final/build-verified.log 和 applied-verify.log |
| `SEO_LOCAL_ORIGIN='http://[::1]:3000' node_modules/.bin/playwright test tests/e2e/search-acquisition.spec.ts --workers=2` | 当前工作区 Next 开发服务 9/9。验证全部规范地址、RSS、robots、博客 308、三类无效地址 404、试用 307、登录 noindex。用测试来源参数验证授权前不记录、跨页保留首次来源和隐私页撤回。五视口均无横向溢出及控制台错误。applied-http.log 和 applied-http/ |
| `NEXT_DIST_DIR=/private/tmp/signflow-seo-1229/integrated-final/apps/web/.next node_modules/.bin/playwright test tests/e2e/search-acquisition.spec.ts tests/e2e/marketing-consent.spec.ts --workers=2` | 最终构建离线回归 16/16。applied-offline.log 和 applied-offline/。启动额外 3387 端口最终构建的审批因额度失败，真实 HTTP 验证采用已运行的当前项目。外部脚本和业务 iframe 隔离，无真实 GA 或付款请求。 |
| 上方 Vitest 命令加入 `middleware.test.ts`，另跑 `tsc --noEmit --incremental false`、定向 Prettier、ESLint、工作区校验、冻结文件 cmp 和 git diff --check | 45 文件 341 项通过。applied-vit.log、applied-ts.log、applied-lint.log、applied-verify.log。ESLint 仍提示既有 Pages 目录定位。 |
| 上方数据库三条校验命令 | 13/13。integrate-db.log。仅改动本轮未部署的私有来源约束并从 schema 重新生成同内容迁移，未连生产库。 |

另跑 `node --test prototypes/signflow-landing-page/landing-app-integration.test.mjs`，退出 1，6/8。applied-landing.log 仍为原件 hash 与图标两项基线差异。旧测试、原件、图标保持原样。下方风险门仍有效。

### 2026-12-31 Vercel 构建修复

**OBSERVED**　[部署记录](https://vercel.com/signflow2/signflow/CJ3MhYDtZvedL18gZCXTNvDHLELr)对应 `c5dd969`。Vercel 报告 `@next/next/no-html-link-for-pages` 共 5 处。先前隔离副本遗漏根目录 `eslint.config.mjs`，在仓库根运行的定向 ESLint 也没找到 Web 路由。上次本地构建结果不能证明远程检查通过。本次对照使用同一提交、同一锁文件，在保留根配置并从 Web 包运行时重现全部 5 处错误。

**OUR DESIGN**　原有品牌、导航、页脚、面包屑和专题定价入口使用 Next Link。首页由 HTML 路由处理，关闭这五处的预取，保留原地址、可见内容和样式。未调整 ESLint 规则。复验使用包含根配置的 Git 导出，明确包含工作区包及测试读取的迁移文件。测试不访问生产数据。

本轮本机日志位于 `/private/tmp/signflow-remote-build.GRQ08j/`。

| 命令或检查 | OBSERVED |
| --- | --- |
| `pnpm install --offline --frozen-lockfile`，`pnpm --filter @signflow/web build` | 安装退出 0。原提交构建退出 1，修复后退出 0，生成 66 个静态页面。见 install.log、remote-red.log、remote-green.log |
| `pnpm --filter @signflow/web lint`，`node scripts/verify-search-build.mjs` | 均退出 0，45 个可索引地址均从首页可达，30 项 RSS。见 web-lint.log、remote-green.log |
| 在 apps/web 运行 Vitest，覆盖营销、元数据、首页、法律页、授权、中间件和试用路由 | 隔离副本首次缺两个计费迁移文件，补齐同提交的 supabase/migrations 后 119/119 通过，退出 0。见 seo-vitest-complete.log |
| Playwright 的 search-acquisition 与 marketing-consent，另运行本机 next start 下的链接与 HTTP 检查 | 离线 17/17，HTTP 2/2，均退出 0。新增测试逐一点击五个链接，并检查两个定价入口的目标区出现在视口内。见 browser.log 和 http.log |

### 仍待验收

- Product Owner 需验收新增页面、原首页链接和提示条。当前为 IN_REVIEW，未开启真实用户采集或进行发布。
- 站点负责人在获准发布后复测线上 HTTP 状态、移动渲染、图片优化、真实 sitemap 和错误地址的 404。按 [Google 地域说明](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites)，.cn 是面向中国的强地域信号。继续采用 signflow.cn，保留美国英文检索意图、当地单位和行业语境，按国家核对美国展现和点击。未开展其他域名查询。
- 数据负责人按 ADR 和 apps/web/.env.example 连接 GSC、GA4，逐项验证拒绝和真实网络载荷，核验业务报表与交易事实。当前本地配置未发现统计参数。上线前必须完成唯一项目和角色核验、远端 dry-run、无历史漂移审查、新迁移前滚与回读；核对 Paddle transaction.completed、CREEM checkout.completed 和 subscription.paid 订阅范围、漏数、过期清理及撤回。未验证实际收录、排名、付费率或获客收益。
- [既有问题单](../../.scratch/search-acquisition/baseline.md)保留各 owner、影响与下一步。原型接入 6/8、原首页视觉 6/7、数据库和工作区全量 409/414，均退出 1。两个首页原件断言、1280 地图可见性与五个迁移组合差异都已独立在基线上复现。未改旧测试或历史迁移。
