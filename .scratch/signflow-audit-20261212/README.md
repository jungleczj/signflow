# SignFlow 代码、业务与 SEO 审计

2026-12-12 · 当前工作区 · 产品、技术与运营负责人评审稿

**建议暂缓正式收费、把签署文件当作最终合同交付，以及依据该文件放行生产。** 最需要保护的是已经签过的文件。当前编辑器能在已有签署链接上同步另一份 PDF，而下载链路可能把缺少客户签名的原件当作签署版。其次，年付选择没有传到结账，计费重试也存在部分写入后无法恢复的问题。公开获客、内部试用和无副作用的验证可以独立进行。

| 优先级 | 需要决定的事                         | 谁负责                 | 解除条件                                                           |
| ------ | ------------------------------------ | ---------------------- | ------------------------------------------------------------------ |
| P0     | 保全签署原件、校验授权及版本         | 签署服务、数据库负责人 | 历史文件不变，签名缺失时拒绝出签署版，内容变更必须重新双签         |
| P0     | 限制 PDF 渲染边界、统一组织上下文    | 平台安全、项目服务     | 可信模板、隔离渲染、按项目校验归属，双组织反向角色测试通过         |
| P0     | 统一收费周期、权益、回放和用量       | 产品负责人、计费服务   | 六个套餐周期组合可核，乱序、断点、并发测试收敛，同一用量只结算一次 |
| P0     | 保护单一生产库的发布门               | Tech Lead、发布工程    | 失败或清单不一致时绝不进入推送步骤，历史迁移与现行结构能分别解释   |
| P1     | 核对依赖、报价、线索、交接和搜索入口 | 各模块负责人           | 按下文的反例、端到端旅程和公开 URL 逐项验收                        |

优先级为本次建议。P0 表示应阻断受影响的正式能力，P1 表示在扩大试点或投放前处理。没有发现事件的线上发生率或损失金额，未据此计算商业损失。

## 证据口径

- **OBSERVED / 已观察** 指仓库直接可读的行为、当前工作区的本地复现或明确标注日期的历史记录。**INFERRED / 实现推断** 表示在特定条件下可能发生的后果。**OUR DESIGN / 我们的设计** 表示下文修复与验收建议。
- Vuely 对标只支持其[流程画面与交互](../../docs/research/vuely-video-evidence-matrix.md#L25)。[项目工作台合同](../../docs/ui-evidence/phase-2-project-dual-entry-workspace.md)、[商机页面合同](../../docs/ui-evidence/2026-12-03-discovery-contacts-rollout.md)和[主计划成功标准](../../docs/project-management/product-delivery-master-plan.md#L26)定义 SignFlow 要交付的结果。双签存证、权限、计费、商机筛选和 SEO 均按本项目合同评估，未把这些后端设计归因于 Vuely。
- 审计起点是 `4dcf262` 加未提交工作，复核时 HEAD 为 `99657c1`。其间其他工作更新了提交。已逐文件比对隔离构建与工作区 Web 的 app、src、public，并对变动期间的根测试、类型、格式和联系人测试复跑。以[输入摘要](evidence/inputs.sha256)为准，单个提交不能还原全部输入。
- [检查记录和复现方法](evidence/README.md) · [签署、计费、商机与校准反例](evidence/results.txt) · [桌面和移动浏览器观测](evidence/landing-browser.json) · [匿名 HTTP 响应摘要](evidence/seo-summary.json) · [生产依赖公告](evidence/dependency-summary.json)

## 一、代码和数据完整性

### P0　同一份签署记录能对应两份内容

**已观察**　[编辑器](../../apps/web/app/projects/%5BprojectId%5D/proposal/proposal-editor-screen.tsx#L906)恢复链接后会后台同步当前 PDF，手动同步也没有用 COMPLETED 禁用。[刷新处理](../../apps/web/src/lib/signatures/signature-http.ts#L151)上传到同一个 ORIGINAL.pdf 路径，[存储实现](../../apps/web/src/lib/signatures/server-signature-dependencies.ts#L241)设置 `upsert: true`。[数据库](../../supabase/schemas/139_signature_ceremonies.sql#L501)会拒绝哈希冲突，应用层却会忽略这个错误并请求删除 SIGNED.pdf。[原单测](../../apps/web/src/lib/signatures/signature-http-document.test.ts#L187)甚至预期删除发生。

**本地复现**　向已完成的合成签署记录同步不同 PDF，存证接口模拟返回哈希冲突。处理函数依次请求写原件、删除签署版，仍返回 HTTP 200。旧签名与替换后文件被重新组合的风险由此产生。测试没有调用真实存储。

**处置与验收**　签署团队先保护已发送和已签版本。仅允许从相同哈希的可信副本恢复丢失文件。改价格、条款、图片、方案或正文都应新建版本，旧记录可审计，新版本重新签。以[双签合同](../../docs/templates/quote-and-proposal-spec.md#L251)为门，覆盖自动同步、手动同步、网络重试及双端并发。

### P0　未能取得签名时仍能拿到“签署版”

**已观察**　[下载路径](../../apps/web/src/lib/signatures/signature-http.ts#L411)读签名失败后转为空值。缺客户签名时跳过盖签步骤，随后仍上传、返回原件。[客户签署响应](../../apps/web/src/lib/signatures/signature-http.ts#L347)提前宣称 `hasSignedPdf: true`。本地模拟已完成、无归档、签名对象暂时无法读取，实得 200、返回字节与原件相同，并尝试写 SIGNED.pdf。

**处置与验收**　签署服务应把“已收双签”和“已验签并归档”分开。没有完整证据且无已核验归档时，返回可重试错误，禁止生成、缓存、下载或交接签署版。已有归档也需校验文件摘要。恢复后仅生成一个可追溯版本。

**存量保全建议**　由数据负责人在授权范围内只读核对原件、签署版、签名对象与证据表的哈希，按组织汇总不存在、哈希不符、原件与签署版相同的数量。保留原始对象和版本历史，异常交由双方核实。不要覆盖、自动重盖或用新哈希追认旧内容。本次未执行生产盘点。

### P0　签署权限和报价依据没有绑定到同一份冻结版本

**已观察**　[签署人查询](../../apps/web/src/lib/signatures/server-signature-dependencies.ts#L106)和[创建仪式的 SQL](../../supabase/schemas/139_signature_ceremonies.sql#L150)检查活跃成员、项目归属及输入一致性。[角色定义](../../apps/web/src/lib/auth/role-capabilities.ts#L15)把签署列为任意活跃成员能力。未见独立 SELLER 授权依据。[快照](../../apps/web/src/lib/signatures/signature-snapshot.ts#L3)使用项目版本、可读名称等，未见服务端从冻结 QuoteVersion、ConceptVersion、条款和 PDF 字节重新核算完整绑定。[里程碑同步](../../supabase/schemas/142_signature_agreement_status.sql#L45)检查项目阶段，未比较当前已发布提案与签署快照版本。

**实现推断**　普通成员权限、同项目的不同提案、过期版本和有效授权可能被混同。现有两方签名记录不足以单独证明双方确认了当前报价。没有对真实账户做越权验证。

**处置与验收**　由产品负责人明确谁有权代表公司签字，服务端按组织、角色授权、客户收件人及冻结版本校验。拒绝无授权成员、过期或撤销链接、旧报价和不一致摘要。相同提交重试只保留一次证据。避免[长期在浏览器保存完整签署链接、姓名和签名图](../../apps/web/app/projects/%5BprojectId%5D/proposal/proposal-editor-screen.tsx#L790)，改用受控服务端读回，验证换账号与退出后的清理。[OWASP 浏览器存储建议](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)

### P0　PDF 渲染服务承接了过多输入与权限

**已观察**　[打印接口](../../apps/web/app/api/proposal-pdf/print/route.ts#L8)验证登录身份，解析客户端 HTML 后检查字符数。[渲染器](../../apps/web/src/lib/proposal-pdf/server-print.ts#L9)在 Web 请求中启动禁用沙箱的 Chromium，装载该 HTML 并等待外部资源。未在这段路径看到项目归属、模板来源、网络访问范围或组织并发预算的校验。

**实现推断与验收**　后台渲染的网络访问和资源开销可能超出单个项目的授权范围。部署层是否另有限制尚未验证。平台团队应让接口只接收已授权版本标识，用可信模板和核准资产在隔离 worker 渲染，限制网络、超时、内存和并发。验收覆盖无成员、异组织、失效资源和超时，要求失败时不产出正式文件。[Playwright 隔离说明](https://playwright.dev/docs/docker) · [OWASP 出站访问防护](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)

### P0　同一用户的工作空间选择存在分歧

[组织成员唯一约束](../../supabase/schemas/01_identity.sql#L48)允许一个人加入多个组织。[页面角色](../../apps/web/src/lib/auth/server-workspace-access.ts#L91)和[购买](../../apps/web/app/api/billing/checkout-intent/route.ts#L36)按组织 ID 排序取首条。[建项目](../../apps/web/src/lib/projects/server-project-dependencies.ts#L98)、签署、[AI 配额预检](../../apps/web/src/lib/projects/mockup-generation-server.ts#L253)等直接取首条。[PostgreSQL 对 LIMIT 的说明](https://www.postgresql.org/docs/17/queries-limit.html)指出缺少唯一排序无法保证结果顺序。

风险是合法的多组织成员在不同步骤用了不同组织。未观察到跨租户数据泄露。统一从服务端当前工作空间或项目归属解析组织，再验证该组织的 active membership 和角色。用同一人在甲为 owner、乙为 viewer 的案例，验证列表、项目、签署、订阅和扣量始终落在同一组织。

### P0　生产迁移的预检失败可能被流水线掩盖

[生产工作流](../../.github/workflows/deploy-production-database.yml#L31)是手动触发，已有固定项目校验。但 dry-run 输出经 `tee` 写文件，该步骤未显式启用管道失败检查，也未将清单与批准的迁移及历史基线比对。推送前的 smoke 步骤只检查脚本存在，真正执行在推送之后。按 [GitHub Actions 的 shell 规则](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)，本地模拟上游失败，默认脚本返回 0，启用 pipefail 后返回 1。

Tech Lead 应让预检错误、历史漂移、多出或缺少迁移都阻断推送。固定项目、提交、迁移文件哈希和待推清单，在执行前再次比对。先用无数据库连接的失败样例验证流程。没有触发远程工作流、dry-run 或推送。

### P1　生产依赖与工程质量

**生产依赖**　`pnpm audit --prod` 命中 **14 条公开公告**，涉及 5 个包。严重 1、高危 11、中危 2。统计的是锁文件命中，实际影响还取决于调用路径、构建和部署环境。下列版本下限只覆盖本轮公告，升级前仍需核对兼容性并重扫。

| 生产依赖                                                           | 当前版本 | 本轮公告合并修复下限 | 建议                                                                                             |
| ------------------------------------------------------------------ | -------- | -------------------- | ------------------------------------------------------------------------------------------------ |
| [jsPDF](https://github.com/advisories/GHSA-wfv2-pwc8-crg5)         | 4.1.0    | 4.2.1                | 1 严重、4 高危。核实旧签署文档生成器是否仍交付，未用则移除，有用则升级。当前签章实现另用 pdf-lib |
| [sharp](https://github.com/advisories/GHSA-wq5f-xc86-pv6w)         | 0.34.5   | 0.35.5               | 3 高危。签名、现场照片、清理与生成均直接使用，优先回归上传和像素结果                             |
| [Playwright](https://github.com/advisories/GHSA-7mvr-c777-76hp)    | 1.55.0   | 1.55.1               | 1 高危。核对生产打印与 CI 浏览器安装链路                                                         |
| [PostCSS](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp)       | 8.4.31   | 8.5.23               | 2 高危、2 中危。由 Next 引入，先验证兼容的上游版本                                               |
| [source-map-js](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | 1.2.1    | 1.2.2                | 1 高危。核对传递依赖的实际解析版本                                                               |

工程负责人复验时应同时检查锁文件、实际部署包、图片与 PDF 回归，以及[完整公告清单](evidence/dependency-summary.json)。本次未安装更新。

**现有质量门**　[根测试](../../package.json#L13)在 384 项中失败 6 项。失败会让串联的工作区测试停止。三项与落地页冻结哈希、镜像不一致及图标合同冲突有关，另三项是 Project 双入口、Mockup 清理投影、无需清理的生成流程的历史迁移与当前声明不再逐字一致。

- 前端负责人需核对获批原稿、运行镜像及品牌变更。[旧合同](../../prototypes/signflow-landing-page/landing-app-integration.test.mjs#L26)需要 icon.svg，[新合同](../../apps/web/app/route.test.ts#L65)要求其不存在。运行时[读取 public 副本](../../apps/web/app/route.ts#L20)，与原稿有差异。明确获批例外并自动生成同源镜像，保留可见构图、品牌与入口回归。
- 数据库负责人需区分已部署历史快照与演进后的目标结构。核对当时的输入哈希、后续前滚链和最终结构，缺失变更用新迁移补齐。禁止回改历史或简单刷新预期值。静态校验通过不能证明生产已漂移或没有漂移。
- `pnpm format:check` 报 326 个文件，与功能失败分开治理。[CI](../../.github/workflows/ci.yml#L25)未包含本次独立跑的联系人 Python 测试。应加入该套件并保留快速失败步骤之后的独立诊断结果。

## 二、业务审计

### P0　收费周期与实际权益没有统一

[官网套餐](../../apps/web/public/landing/index.html#L3140)、[服务端权益](../../apps/web/src/lib/billing/plan-entitlements.ts#L43)和[早期商业建议](../../docs/business/saas-pricing-and-unit-economics.md#L7)存在差异。历史建议仅是参考，需由产品负责人确认最终合同。

| 套餐    | 运行首页月付 / 年付折合每月 | 官网 AI 额度 / 服务端 | 官网活跃项目 / 服务端每月新建 |
| ------- | --------------------------- | --------------------- | ----------------------------- |
| Starter | $249 / $224                 | 40 / 50               | 10 / 10                       |
| Growth  | $649 / $584                 | 160 / 200             | 50 / 50                       |
| Scale   | $1,499 / $1,349             | 500 / 600             | 200 / 200                     |

- **浏览器复现**　390 和 1440 像素宽下，切换周期改变价格，Starter 两次提交均只有 `{"plan":"starter"}`。[前端](../../apps/web/app/route.ts#L240)和[结账意图](../../apps/web/app/api/billing/checkout-intent/route.ts#L55)未传递周期，[价目表](../../supabase/schemas/161_billing_plan_catalog.sql#L11)一条记录只有一个 Paddle price ID。不能据此推断实际发生了金额错误。请求在浏览器中被拦截。
- **发布边界**　当前代码[只读 sandbox 配置](../../apps/web/src/lib/billing/paddle-config.ts#L29)。[Free trial](../../apps/web/app/free-trial/route.ts#L12)负责登录和回跳，单凭它不能证明试用已生效。电子签署列入 Growth 及以上，但创建签署仪式的路径未见该功能的订阅校验。试点放行政策与正式收费策略必须明确区分。
- **验收**　产品与计费团队确认存量项目是否占用次月额度、试用时间和结束规则、退款或取消后的只读范围。服务端按环境、套餐、周期和生效版本确定价格，登录回跳保留周期。用三个套餐各月付和年付六组用例核对展示、订单周期、实际应付总额、回调、权益和用量。任何冻结页面可见改动先经书面确认。

### P0　付款成功后中断，再投递可能无法补齐权益

[Webhook](../../apps/web/app/api/billing/webhook/route.ts#L28)先验签再解析，这是已有保护。风险在之后的多步写入。[更新购买意图](../../apps/web/app/api/billing/webhook/route.ts#L124)、写权益、写订阅、最后记事件并非同一事务。合成“意图已完成、事件尚未提交”后，[决策函数](../../apps/web/src/lib/billing/paddle-projection.ts#L203)返回 IGNORE，HTTP 层会确认收件。另一个问题是回调记录了 occurred_at，但[更新订阅](../../apps/web/app/api/billing/webhook/route.ts#L207)未先按事件时间判断新旧，[读权益](../../apps/web/src/lib/billing/entitlements-server.ts#L12)分别取最近完成意图、按事件 ID 排序的订阅，两者可能属于不同购买。

计费团队应以环境、组织和订阅为范围，原子提交事件和投影，或持久记录可继续的处理进度。用 [Paddle 的事件时间及乱序规则](https://developer.paddle.com/webhooks/about/respond-to-webhooks/)判断新旧，歧义转对账。逐个写入点注入失败，重放后权益应完整且唯一。按正序、逆序和重复顺序回放续订、取消、退款，最终状态应与 Paddle 一致。[ADR-0003](../../docs/adr/0003-adopt-paddle-billing.md#L13)

### P0　配额检查、预留和结算之间存在空档

- [用量逻辑](../../apps/web/src/lib/billing/access-control.ts#L75)先 RESERVE 再 SETTLE，遇到已有预留便退出。本地模拟结算暂时失败后原键重试，结果为已用 0、预留 1。缺少恢复时，余额会持续失真。
- [项目服务](../../apps/web/src/lib/projects/project-http.ts#L132)先查额度再创建，成功后尽力记账。[生成任务](../../apps/web/src/lib/projects/mockup-generation-server.ts#L253)只拦截特定超额原因，异常时仍可继续，[完成后](../../apps/web/src/lib/projects/mockup-generation-server.ts#L892)记账失败只告警，成本固定填 24 cents。并发超额、漏记和不准确的成本核算均需验证。
- [默认策略](../../apps/web/src/lib/billing/access-control-server.ts#L4)保留无订阅用户继续使用的过渡行为。取消后合成额度检查得到 `allowed=true` 与 `NO_ENTITLEMENT`。这是当前策略的直接观测，未证明模型实际被调用。更改环境模式也需要检查每个调用方是否正确处理拒绝结果。

计费与 AI 负责人应在业务执行前原子预留，保存并通过 QA 后结算，失败释放，重试补全未完成事件。最后一个额度并发申请只能成功一次。取消、过期、账本中断和任务重试均需验证，费用以实际模型、重试、worker 与失败成本核算。

### P0　从测量到报价的证据可能被高估

[提案模型](../../apps/web/app/projects/%5BprojectId%5D/proposal/proposal-editor-model.ts#L134)将 `CALIBRATION_REVIEW_REQUIRED` 映射成 `FIELD_CALIBRATED`，隔离测试复现。[另一条详情路径](../../apps/web/app/projects/%5BprojectId%5D/mockups/new/proposal-details-data.ts#L61)仍保留待复核状态。不能据此断定每个页面都展示了精确尺寸。

[保存提案](../../apps/web/app/projects/%5BprojectId%5D/proposal/proposal-editor-screen.tsx#L464)能用描述文本补 Survey、用方案名称推进 Concept，再提交金额和 published 标记。[工作流 SQL](../../supabase/schemas/34_project_workflow_commands.sql#L88)检查阶段、非空文本和正金额，未在该路径绑定可复核的量尺、具体方案和不可变报价版本。

项目与报价团队应在服务端按照片、参考线、真实尺寸、校准审查和方案版本重算资格。无参考时保留 VISUAL_ONLY，待复核不能升级为已校准。证据不足只允许预算，不能进入正式报价和可执行签署。换图、换参考线、换概念后需回算进度，已有发送版本保持原样。[阶段 6 验收门](../../docs/project-management/product-delivery-master-plan.md#L258)

### P1　商机覆盖和结果完整性需分开衡量

**已观察**　[公开 SQL](../../supabase/schemas/156_discovery_storefront_fields.sql#L584)和[会员 SQL](../../supabase/schemas/162_discovery_primary_application_contacts.sql#L130)均有限量，并返回 matchingLeadCount 和 itemsTruncated。[投影](../../apps/web/src/lib/opportunities/discovery-archive-model.ts#L145)未消费这两个信号。[公开加载器](../../apps/web/src/lib/sources/public-archive-loader.ts#L26)以地区数填来源数、全部标为已完成，且不返回下一游标。输入一个地区匹配 201 条、首批 200 条且已截断，实得 200 条、1 个完成来源、0 个降级来源、无游标。未验证真实城市是否已超限。

- [全国范围加载](../../apps/web/src/lib/opportunities/discovery-regions.ts#L105)按每批 8 个请求读地区。当前 102 个目录节点意味着 13 批，单批异常可能拖累整组。公开加载器最多接受 102 个地区，目录增加后可能导致全国入口报错。[界面](../../apps/web/app/opportunities/opportunity-workspace.tsx#L392)还用历史归档条数推断接通情况。应把注册、可读、最近成功扫描、完整性、有效候选和可发布联系人分开记录。
- [12 月 10 日的队列记录](../discovery-task-150/city-readiness-20261210.md)中，101 个州级及市县辖区对应 169 项工作，其中 5 项可扫描、98 项仍需寻找真实申请来源。这里统计的是作业数，不能用 5 除以 101 计算覆盖率，更不能当作今天的线上覆盖。[12 月 12 日的原件核验](../../docs/technical/discovery-source-contact-archive.md#L176)也说明，读取了原件并不保证取得联系字段。
- [12 月 9 日去重审计](../discovery-task-150/contact-yield-audit-20261209.md)在当时样本中得到 3 条唯一最高候选，已确认采购权和已验证可达均为 0。样本小、日期早，不能据此外推全美。建议按地区、日期和来源逐级统计申请总量、合格门店、完成同店招牌核验、原件具名角色、外部通过验证、可联系与人工确认转项目的分母。未执行、受限、无结果分别统计，不因留资率低放松验证。

**验收**　商机团队按地区稳定分页，缺页时明确降级并阻止误报全量导出。验证 0、200、201 条、单区失败、新增第 103 个节点、镜像重复和多租户同址。列表、地图、导出和总数一致，公开页无联系人值，会员导出仍遵守禁止联系规则。外联属[后续阶段](../../docs/exec-plans/active/2026-12-03-discovery-contacts-rollout.md)，未列为现有缺陷。

### P1　项目入口、可移植性与生产交接仍有验收缺口

| 核心动作                | 现有证据和缺口                                                                                                                                                                                                                                                                                                         | 负责人及下一验证动作                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 手工、商机和 CRM 建项目 | [客户端](../../apps/web/src/lib/projects/project-client.ts#L56)及[统一服务](../../packages/workflow-core/src/create-project.ts#L7)已有 CRM_IMPORT 合同，未找到产品运行路径调用该导入助手。商机有[确认和稳定键](../../apps/web/src/lib/projects/opportunity-conversion.ts#L19)                                          | 项目负责人用同一个外部引用重复导入、并发转换，确认只建一个项目，三种入口都能继续 Survey。未验证独立 CRM 系统已连通                           |
| 工作流可移植            | [命令类型](../../packages/workflow-core/src/project-types.ts#L11)限定 SIGNAGE，[服务](../../packages/workflow-core/src/create-project.ts#L33)拒绝其他场景。与[架构约束](../../ARCHITECTURE.md#L22)有冲突                                                                                                               | 架构负责人将行业校验交给场景包。先测通招牌主路径，再用匹克球 fixture 跑同一契约；不扩大客户产品范围                                          |
| 双签到生产交接          | [列表](../../apps/web/app/projects/project-list-model.ts#L191)把执行协议视作 Deal Won。[SQL](../../supabase/schemas/34_project_workflow_commands.sql#L180)会写交接里程碑及 payload，未见生成和核验不可变制作包的完整旅程。主计划 [7.1–7.2](../../docs/project-management/product-delivery-master-plan.md#L275)仍未启动 | 产品负责人先确认是否仍保留原交接范围。若保留，执行后必须能下载绑定双签、报价、方案和资产哈希的包，新版不能覆盖旧包。未验收前不计入端到端成功 |

## 三、SEO 与获客转化

### 公开页面实测

以下均为 **本地 Next.js 生产模式构建的匿名响应**。官网从本环境访问时连接被重置，外部读取工具也未能访问。没有验证真实域名的 HTTP 状态、Googlebot 可达性、索引量、真实流量或排名，不据此判断官网宕机。

| URL                               | 实测                                                                                                 | 建议                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `/`                               | 200，英文 title、描述、H1、canonical、index、OG、Twitter、Organization 和 SoftwareApplication 均存在 | 保留已验收首页，先修结构化数据、加载和链接                                                                                   |
| `/opportunities`                  | 200，有 H1，继承 noindex, nofollow，无独立 canonical，OG URL 指向首页。robots 允许，sitemap 提交     | 优先让个性化工作台维持 noindex，从 sitemap 移除。若决定让该 URL 获客，先提供稳定的匿名正文、独立元数据与权限隔离，再允许收录 |
| `/login`、`/projects`             | 200，noindex，robots 也禁止抓取                                                                      | 保留私有数据的鉴权与 RLS。检查公开可访问的壳页面是否已被收录，避免仅靠 robots 隐藏 URL                                       |
| `/landing`、`/landing/index.html` | 307 到首页                                                                                           | 长期固定的历史地址经确认后改永久重定向，保留参数处理并验证单跳                                                               |
| `/free-trial`                     | 匿名访问 307 到登录并回到 dashboard                                                                  | 保留基于会话的临时跳转。单独验证试用是否真正开始，不能只看登录成功                                                           |

[根布局](../../apps/web/app/layout.tsx#L6)与[站点地图](../../apps/web/app/sitemap.ts#L9)的目标不一致。[已有 SEO 测试](../../apps/web/app/seo-metadata.test.ts#L8)分别断言两者存在，没有抓取最终 HTML 比对。Google 需要能抓取页面才能读取 [noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)。[站点地图](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)只应包含希望展示的规范 URL，lastmod 用有意义的内容变更时间，无法确定时省略。当前两个时间跟随构建生成。Google 忽略 priority 和 changefreq。[永久与临时跳转的区别](https://developers.google.com/search/docs/crawling-indexing/301-redirects)

### 建议执行顺序

**先校准技术信号，不改首页可见构图。**

- Web 团队增加构建后检查。逐条读取 sitemap，要求匿名 200、允许抓取、无 noindex、自指 canonical、标题与正文匹配。另查域名变体、HTTPS、参数页、签署链接与租户页面，索引清单不得包含敏感数据。禁止通过全局开启 index 解决工作台冲突。
- [软件结构化数据](../../apps/web/app/landing-seo.ts#L36)固定给出 0 美元并描述试用，页面主要展示收费套餐。先确认是否确实存在无需付款即可使用的版本、试用时长和后续价格，按可见事实标注，无法证实时省略不确定的 Offer。当前没有真实评价字段，未满足 [Google 软件应用富结果要求](https://developers.google.com/search/docs/appearance/structured-data/software-app)。保留真实组织资料，不补造评分。
- 桌面和移动首次加载均请求了同样的 4 张 PNG，去重后的响应体长度合计 **8,395,259 字节，约 8.01 MiB**。这是本地资源观测，未计外部地图、字体和缓存收益。给图片提供适配宽度的 WebP/AVIF、尺寸和回退，屏下延迟加载，首屏关键图保持优先。评估[首页每请求读文件、查目录且 no-store](../../apps/web/app/route.ts#L19)带来的延迟，价格缓存需可失效，付款仍由服务端核价。以真实移动和桌面第 75 百分位的 [Core Web Vitals](https://web.dev/articles/vitals) 验收，LCP ≤ 2.5 秒、INP ≤ 200 毫秒、CLS ≤ 0.1。当前没有现场指标，不能宣称已超标。

**再把现有访客引向能完成的动作。**

- [三张 Guides 卡片](../../apps/web/public/landing/index.html#L3422)都指向 `#`。现有 Explore opportunities 打开登录对话框，匿名 HTML 无指向 `/opportunities` 的普通链接。由产品负责人确认入口意图，保留现有 CTA 与页脚布局，指南有真实内容后再接[可抓取链接](https://developers.google.com/search/docs/crawling-indexing/links-crawlable)。未改动冻结首页。
- 第一批英文内容沿用三张卡片的主题。搜索意图 **sign permit leads** 对应讲清申请日期、同址核验和未匹配边界的示例。**sign site survey checklist** 对应可打印的现场尺寸与拍摄清单。**sign mockup approval** 对应匿名审批示例和版本复核清单。三页分别量化进入机会预览、创建项目、完成首份提案的转化。关键词仅为待验证假设，未声称有特定搜索量。
- 只为真实稳定覆盖的市场做独立页面，给出范围、最近核查时间、来源延迟和独立案例。不要用 101 个登记地区批量生成近似页面。禁止公开客户、签名、联系人、受限证据或租户项目。不把未核验供应商状态写成可销售承诺。

**最后根据市场数据决定域名和投入。**

- 目标是美国招牌公司，当前 canonical、OG 和 sitemap 都使用 `signflow.cn`。[Google 将 .cn 视为强地域信号](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites)。它不能单独解释美国流量。先由运营核对 Search Console 的美国展现、品牌与非品牌词、点击、CTR、索引原因、站外引用和不同网络的可访问性，再评估是否采用已掌控的通用域名。若迁移，单独审查 301/308、canonical、站点地图、登录回跳、计费回跳和所有既有签署链接。
- 每周按来源、市场和设备追踪匿名访问 → 预览或试用 → 首个项目 → 首份可核验提案 → 双签 → 交接。行为事件仅记录去标识的必要信息，不记录客户信息、签署链接或查询原文。先建立基线再评估内容投入，不用访问量代替真实成交。

## 建议的放行顺序

Mockup 的[颜色来源互斥与灯光联动修改计划](../../docs/superpowers/plans/2026-10-29-realistic-3d-sign-mockup.md#fabrication-颜色来源互斥与灯光联动2026-12-12)已补入实施计划，交互方案待确认。

先保全已签文件、限制渲染和锁定组织，再校正提案及结账版本。并行修复发布门、依赖和可独立处理的 SEO 信号。随后用授权数据验证手工与商机两条路径都能从建项目走到可核验交接，再补 CRM 回放。只有通过负向测试、真实权限和数据读回、产品负责人验收后，才把对应能力视为可正式交付。本次仅提供审计证据，不改变阶段状态。
