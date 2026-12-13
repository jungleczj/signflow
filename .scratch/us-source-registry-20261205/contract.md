# 来源注册表与 Austin 实证合同

## 2026-12-07 任务155：列表联系方式与商机导出

- Owner：Codex；状态：IN_PROGRESS。本条是155唯一状态记录，延续现有Discover阶段。
- 核心动作：在Discover列表卡片右侧直接查看该商机已有的姓名/角色、电话、邮箱或社媒；同一批筛选商机导出CSV时包含同样联系方式及出处。未找到时明确显示，未登录沿用现有权限提示，禁止公开投影新增联系人。
- OUR DESIGN UI合同：仅列表视图增加紧凑右侧联系区，移动端顺排；地图卡片、详情和应用壳层不变。沿用现有颜色/字体/焦点语言。联系方式只取现有readOpportunityContacts合法投影，排除SUPPRESSED、跨商机/跨组织及无匹配证据的数据；未验证候选不得标成采购人或已验证。
- 并行预检：主代理拥有card/export及独占局部CSS/测试；150只在scripts/contacts与原有私有证据路径推进，无共享云端写入。本轮三个子代理仍为额度错误，独立检查通过并发工具执行，不能声明代理并行完成。
- 验收：列表电话/邮箱/社媒及来源可达、无嵌套交互元素；缺失/权限/禁止联系行为正确；CSV同商机多联系人不丢失、保留来源和候选状态、公式注入转义；五视口0横向溢出、0console/page error、键盘焦点与Reduced Motion；定向测试、类型检查与diff审查。
- 下一动作：先补显示/导出的失败断言，最小实现后验证；UI保持IN_REVIEW等待负责人验收。本轮不改数据库、付费AI、通知或外联。
- 2026-12-07验收回写：155实现完成待负责人验收，状态IN_REVIEW。RED真实4失败/11通过（旧列表/导出缺字段），GREEN定向15通过；相关页面及联系人读模型22文件/220测试通过、tsc与定向ESLint退出0。组件虚构测试五视口/CSV下载/权限缺失/地图不变通过；真实匿名页面API未mock，11条/0联系人，五视口0溢出、0console/page error、键盘详情/焦点恢复及真实CSV下载通过，0业务写。第二轮脚本曾在字体/布局稳定前采样误报溢出，保留失败，待字体和布局稳定后严格同断言通过，未调整产品CSS消除失败。证据 .scratch/task155-contact-list/{ui-result,live-result}.json 及五视口截图；未取得真实登录浏览器，成员联系人实读仍待负责人验收，不能伪称登录链路已验证。商机CSV附联系人来源/hash/许可/attribution及状态，保留多条、排除SUPPRESSED/跨机会/混租户；地图卡片不变。
- 三方核对：OBSERVED参考为Vuely视频03批次01第1页的紧凑列表/共享壳层；联系区本身是OUR DESIGN，按用户截图限定仅卡片右侧。仓库既有规则为docs/FRONTEND.md、SECURITY.md及readOpportunityContacts证据/租户边界；当前diff以两组五视口、真实匿名CSV和定向安全断言验证。未闭合项owner为Product Owner/主代理，影响为真实成员联系人展示尚待人工读回，解除条件为已登录页面查看已有联系人并验收。
- 独立本地提交：`3bf84a796ac5aa041eba6e675c0d9dcfde0aaaa4`，只含155代码/测试/证据与本节，未混入150或生产域名修复；状态继续IN_REVIEW。

状态：IN_PROGRESS；Owner：Codex；日期：2026-12-05。

本轮延续 Discover 第一阶段，不启动 Follow-ups，不改可见 UI。用户已明确要求数据库建表并推送 Supabase。核心输入：已核验的州/城市来源及两条 Austin PR；输出：固定来源、原始证据、门店和联系人关联的数据库结构及实际读回。Excel 不再是事实源。

并行预检：州来源三包只写各自 JSON，两个联系人核验包只写私有证据文件；主代理拥有 schema、migration、导入、AGENTS 与集成。联系人代理本轮遇 usage limit，主代理接续；不把中断算验证完成。云端写入仅主代理串行。禁止假租户、自动建 Project、外联和付费源。

编号需求唯一状态（来自用户联系人发现机制 1/2/3）：

| 编号      | 内容                               | Owner | 状态    | 验收 / 下一动作                                                                                                  |
| --------- | ---------------------------------- | ----- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| CONTACT-1 | 既定多渠道清单，逐渠道记录查找结果 | Codex | BLOCKED | 当前两线索验证：4410本次经营主体仍缺公开关联；取得Business/Tenant名或新登记后沿固定渠道继续，NOT_RUN不改成无结果 |
| CONTACT-2 | 汇总去重结果，评估独立证据置信度   | Codex | BLOCKED | Muse双身份/双号码出处通过；4410无新租户关联，需新增直接身份材料后再比较，不以物业/同址餐车替代                   |
| CONTACT-3 | 高置信联系人与商机关联             | Codex | BLOCKED | Muse一条真实读回/表格/导出通过；4410仍0条。缺本次租户证据不能完成两条关联或标DONE                                |

## 任务150：遍历各州入口及全部已登记代表城市

- 用户原文：150、把各州入口＋代表城市 所有的城市去遍历发现商机，按照muse咖啡测通的逻辑路径去发现商机线索以及挖掘和验证联系人信息。
- Owner Codex；状态IN_PROGRESS；本条为150唯一状态，主台账仅索引。范围为现有51州级辖区及其全部已登记城市/县代表路由，不把先前DEFERRED的全美所有市县静默纳入；按当前实际地区清单计算分母。
- 核心输入：固定来源目录/版本/地域路由＋真实公开近期申请；输出：每个地区及来源的真实尝试状态、合格实体店装修申请、同址同单元招牌核验、经营主体/联系人多源证据及范围化数据库归档。无可用申请源、只有issued、访问被拒、没有结果、未知租户分别记录，不能全部折成0商机。
- 硬门：近30个来源名义日、排除非店铺和非商业装修；同址/单元招牌查询有范围/完整性/时效，负匹配不证明供应商未选；实体先于人物；两个独立身份/联系方式、镜像去重、合格唯一最高、permission/suppression；不绕过技术控制、不付费、不外联、不建Project。保留所有可追溯源URL/hash/观察时刻，不把临时网页摘要冒充原始快照。
- 并行预检：root拥有统一合同/云端写/连接器整合及当前转换错误；来源核验包按不同私有目录并行只读，不与root改同一文件；共享数据库串行限定写。若代理额度不可用，记录事实，主代理用独立工具调用并发读取。全套地区运行可恢复并且有明确请求/行数上限，来源未核实不自动启用ACTIVE。
- 先验缺口：现有connector主要限Austin；有州入口不等于有全州完整申请API；schema156把任意Socrata agency显示Austin，在导入其他城市前须前滚修正；现有raw/lead/contact表可复用，先不增加治理/调度基础设施。
- 验收：现有地区分母逐个有attempt/outcome、来源权限与申请/已发证语义核验；真实数据经过统一规则→精确DB入库→读回；每个可发布联系人有独立出处与最高唯一决策；记录未实现/不可访问项及owner/解除条件，不以正例数量代替覆盖分母。完成后定向检查/diff审查/台账回写，150单独本地commit，不push、不混入旧未提交内容。
- 下一动作：读取完整地区与来源清单，划分可复用平台、立即跑通可直接验证的申请源并记录其余缺口；并行定位用户报错Trace 7dc98633-9e5f-480a-aef6-38bb0b5cdc7e（未编号，不新开任务项），避免归档线索被错误送进未确认的租户Project转换命令。

执行门：schema 事实源 → 机械生成 migration → 定向检查 → 生产 history 核对 / remote dry-run → 单条前滚 → 范围化幂等入库 → 去敏计数和权限/不可变读回。只读插件连到另一项目，拒绝使用；以仓库与 ADR-0005 一致的 cqgahycxekkmjgowwldo 为唯一目标。

采集覆盖不是全国市级覆盖：51 州级辖区入口只是导航，样本 API 可读不等于可启用的早期应用来源。两条 PR 也不证明供应商未定。实体先行：许可/税务/DBA/租户资料 → 店名/主体/人名 → 官网社媒。

2026-12-05 续记：本轮9表1视图已前滚，固定来源/两条线索/一条租户电话候选实际读回并通过不可变/权限/无依据采购确认拒绝路径。CONTACT-1/2/3仍IN_PROGRESS：仅6条已归档搜索尝试，46条NOT_RUN，尚无全渠道自动运行及产品人工验收。当前交付不等同于两个买方均已找到；4410只到物业/同址经营者候选，未绑定联系人。下一动作沿同一固定渠道补经营主体证据，前端/租户采用须保留授权合同。

2026-12-05 当前续轮合同：用户明确当前Discover继续，与独立采购调研并行。并行所有权：archive_read_contract仅schema150/SQL合同；archive_client_projection仅archive-model及test；Muse核验agent仅独占私有社媒核验文件/去敏summary；主代理拥有HTTP/RPC接入、必要的既有Contacts证据白名单、当前Workspace读取及集成验证。schema149与已部署migration禁止修改。共享云端仅主代理审查、dry-run、前滚。

用户追加实联系人硬门：多个渠道汇总候选并比较，独立身份/联系方式均有充分交叉证据、无冲突、最高唯一才发布真实联系人。当前Muse同一TDLR三字段不算三源，官网店址不算个人或号码验证。实际候选保留，不因为单源identity_status=VERIFIED就进入真实Contacts。多源门与分数分开，0个合格则0真实联系人。

2026-12-05 交叉验证续记（用户"两步都做+补4410+前端数据库加载"）：

- 交付1：docs/technical/discovery-contact-cross-verification.md 新增五环节规范（找主体→门店匹配→多渠道逐项→证据去重→四维判定），OUR DESIGN/IN_REVIEW，prettier与diff-check通过。
- 交付2：Muse 28条社媒核验中 instagram/merchant-linktree 两条 robots 实测 NOT_ALLOWED，由 NOT_RUN 幂等前滚回填（cross-verification-backfill.local.sql），回读 outcome 分布 AMBIGUOUS1/FOUND2/NOT_ALLOWED2/NOT_FOUND2/NOT_RUN44/UNAVAILABLE1，总数52不变、无凭空FOUND。目录站结果保留在私有JSON，不新增平台渠道、不伪装身份证据。WhatNow 采访直连字节 curl 仍取不到（仅渲染正文可读），维持 UNAVAILABLE，不编造raw hash。
- 交付3：4410 补充私有证据 cannon-cross-verification-20261205.json：Honduras Food Dos 是2020/2022旧同址餐饮（一条2024已停业），无独立证据关联2026-12-02新餐厅PR；本次Comptroller实时读取403记为UNAVAILABLE，不覆盖既有归档。新租户/买方/采购权限仍UNKNOWN，未绑定联系人。
- 结论：Muse唯一候选仍只有1个IDENTITY+1个CONTACT_VALUE源，未过 read_discovery_archive 多源硬门，前端投影仍为0真实联系人——这是硬门正确行为，不是缺陷。
- 前端"全部接通"：成员商机已从app.opportunities+归档RPC读、联系人主数据已来自商机contacts字段（即时查找只是追加）；把商机替换为只读discovery归档会破坏assign/review/suppress/next-action/转Project P0写合同，公开免登录页读归档RPC会绕过auth+active membership授权。已书面请求决定，Owner先授权两项、后在回退取舍中选B（按字面全量替换，接受公开页约201条降到2条、写能力需先采用为租户商机）。执行合同 docs/exec-plans/active/2026-12-05-database-backed-discovery-contract.md（PR 34f4104）。
- B的合规实现不是纯前端改数据源，而是新阶段：①新增免登录只读投影migration（PUBLIC_READ字段限定+跨租户拒绝测试）；②新建"归档商机采用为租户商机"写功能（org/actor/idempotency/suppression+active membership+RLS，转换仍幂等），否则assign/review/suppress/next-action/转Project会因discovery:ID非durable tenant ID而失效。按AGENTS.md"每个新阶段必须在新的Codex会话执行"，本会话完成前置证据/合同/回读后停止，不静默实现新写链路。下一步在新的Codex会话按执行合同施工。

2026-12-05 续记（用户"前端并没有加载出来"→澄清=商机要改成数据库2条）：

- 根因（OBSERVED）：浏览器实测公开页本就正常加载190条实时抓取商机；真正缺的是数据库归档未接。云端只读确认 schema 150 read_discovery_archive 从未部署（云端最新migration仅到20261205090000/schema149建表），归档库仅2条线索（PR13812621=4410 2026-12-02、PR13803182=Muse 2026-11-10），均在30天窗口内、renovation record均PUBLIC_READ有效，能投影。
- 决策收敛：用户明确选择"商机改成数据库2条"，接受公开页190→2。本轮只落地①公开只读投影+公开页数据源切换（只读，不碰写合同），未做"采用为租户商机"写功能（成员商机写合同保持现状）。B的②写功能仍待后续新阶段，不因本轮静默改变。
- 云端前滚（均dry-run确认仅单条待推送后推送、唯一ref cqgahycxekkmjgowwldo）：151(20261205100000)建api.read_public_discovery_snapshot；152(20261205101000)改public schema——失败：anon对api schema无USAGE(42501)；153(20261205102000)前滚修正：grant usage on schema api to anon + 重建api入口 + 清理public入口。anon可执行api函数仍仅3个（2签名+本投影），授权面未扩大。
- 公开RPC只返回展示字段：店名/地址/用途/申请日/招牌核验/provenance，contacts恒空、organizationId='public'、无raw_payload/owner/租户字段/写函数。PostgREST anon key实测返回2条、contacts=0。
- 前端：新增 public-archive-loader（复用projectDiscoveryArchive投影成OpportunityRecord）、public-archive（anon client）、改/api/public-opportunities/route.ts数据源从实时抓取切到归档RPC；前端workspace零改动（scope=catalog契约不变）。typecheck通过，69测试通过（含新增2条loader测试）。
- 浏览器实测：/opportunities 200，显示4410+Muse Coffee两条数据库商机，骨架残留0，console error 0；联系人显示"Contact not yet found"（多源硬门投影0，正确行为）。
- 云端合同复核 archive_contract=PASS、raw_hashes_valid=true、auto_active_sources=0、NOT_RUN=44未变。
- 提交 d1bda6e。schema151/152/153与各自migration内容一致（事实源对齐）。

## 2026-12-06 范围收敛与后续待办

用户明确：先完成“各州入口＋代表城市”的首轮抽样；美国每州所有城市/县的全量官方名录、逐辖区许可入口和全量数据接入放后期。后续待办 DISCOVERY-FULL-JURISDICTIONS：Owner Codex；状态 DEFERRED；解除条件为本轮两条Austin证据链/页面读取完成验证并由负责人安排后续范围；验收为完整官方辖区基数、每条固定许可来源/实际权限机构、未知项明确、逐层覆盖数，而非以URL条数冒充覆盖率。此条仅在本合同维护，主台账仅链接。

当前核心：两条真实PR重新读取与招牌负向匹配→经营主体/联系人证据复核→数据库快照/多源发布硬门→实际公开UI/成员授权拒绝/导出。只做当前阶段读取穿测，不启动采用为租户商机、外联或新Project写功能。并行预检：现有agent额度限制，本轮主代理继续推进；独立网络读取/云端只读/本地定向检查可通过工具并发，所有可能云写仍串行审查。仓库已有d1bda6e公开DB快照接入及01230f3成员读取RPC提交，按当前代码验证，不重复实现。

2026-12-06 穿测回写：实际官方PR与两个招牌数据源重新读取，两条仍为明确餐厅/咖啡店装修且所查范围无同址同单元招牌匹配。UI真实业务API无mock穿测两卡片/详情源链接/CSV2行/5视口无溢出与0console错误通过；成员RPC实际现有跨组织拒绝通过，168定向测试通过。新增原始query响应、采访转载独立组及官网品牌邮箱候选已范围化幂等入库；2 leads/2 candidates/9证据关联/14raw，0有效联系人、供应商与采购权限UNKNOWN。Muse个人70分但电话号码仅1来源；品牌邮箱50分且非个人采购直邮。最高仍不达多源发布门，未升级。8个原先仅URL的代表城市补官方指南核验并新增配置版本，50州各有代表入口内容核验；依旧不代表真实应用API全部可用。完整证据见 `.scratch/us-source-registry-20261206/two-lead-flow-report.md`。CONTACT-1/2/3保留IN_PROGRESS；未启动租户采用/外联阶段。

2026-12-06 已授权字段补全合同：用户明确“DB加载商机后前端很多字段没有，请补全”。核心输入为两条已验证PR的业务字段与有出处的品牌/报道事实；输出为DB规范化事实→公开/成员RPC→现有卡片/地图/详情真实展示。无依据店名/联系方式/开业日不补假值。并行所有权：来源代理仅私有field-enrichment目录与去敏summary；UI代理仅discovery-details及test；root仅新的规范化事实schema/前滚、RPC字段透出、共享投影/地图坐标/现有policy接线与集成。未经迁移不改已部署149/150/153。原始快照不可变，另存带record FK的规范化事实；云端写仅root串行审查/remote dry-run/精确key导入。沿用原布局与组件，不更改落地页/壳层，不启动租户采用/外联。新UI仍IN_REVIEW待负责人验收。

2026-12-06 字段补全与联系人核验汇合：实际前滚156/157，当前两条DB商机→许可详情/来源/范围/行业/坐标→两地图点/详情/CSV穿测通过；Muse官网与报道开业预期有独立记录，ZIP冲突保留说明。候选比较采用ADR-0015/contact-multisource-v2，政府原始TENANT电话＋独立品牌目录同号、政府与采访同名身份；转载/镜像均去重。实际候选2/合格最高唯一1/现有成员返回1、匿名0；品牌邮箱仍候选，4410经营者未知。采购权限、可达性和供应商状态未升级。2 leads/2 candidates/10证据/20raw，hash全有效。真实SQL单源/镜像/可信主来源/冲突/同分/跨组织拒绝通过；web274文件2582测试通过，4个既有显式cloud/temp门未开启，typecheck/定向eslint/五视口键盘焦点Reduced Motion通过。代理额度不可用，root接管已释放文件，独立只读/本地检查用工具并发，云写串行。证据唯一汇总 `.scratch/us-source-registry-20261206/two-lead-flow-report.md`。CONTACT-1/2/3仍IN_PROGRESS，阶段IN_REVIEW待人工验收；没有因一个正例或UI补字段宣布买方发现目标完成。当前用户消息无编号，不新增任务台账项或套用按任务提交。全国全量城市继续DEFERRED。

2026-12-06 目标续轮：上一轮归类PROGRESS（实际字段前滚/联系人正例）；本轮并行预检确认代理额度仍不可用，由root并发只读研究与本地验证、串行限定DB归档。真实成员RPC DTO→production mapper→Contacts读取暴露Postgres微秒/+00:00不符合旧Contact时间合同，导致DB有1条、表格0条；已先写失败回归，再仅在归档联系人证据边界规范化UTC毫秒（原始DB证据不变）。真实DTO→同一表格组件文字渲染与CSV穿测现1条，未保存含PII的HTML/CSV；不是浏览器OAuth旅程。web274文件2583测试通过，4既有显式门未开启；typecheck/eslint/公开五视口业务API回归通过。

CONTACT-1/2/3保持IN_PROGRESS：4410新增食品检查/排污许可/食品许可关联环保名录三个固定官方来源，其中两个所查范围无记录、一个同址Mobile Food仅AMBIGUOUS；ABC详情返回Incapsula防护，路径PAUSED/NOT_ALLOWED，不绕过。四来源＋八lead×source查找已精确归档回读（含Muse四条NOT_RUN，未冒充执行），raw23/hash全有效、Cannon候选0/身份UNKNOWN，未绑定同址旧商户。实际源与字段/查找范围在official-identity-manifest/readback.json。剩余核心阻断为本次餐厅与具体经营主体的公开证据缺失、官方申请文件受访问防护；本轮已异步请求负责人若能正常查看则提供Business/Tenant商户名（非权限/账号请求），未以时间流逝当答复。当前未达blocked连续三轮门，也未达两条联系人完成门；goal保持active，未将CONTACT或阶段标DONE。

2026-12-06 当前续轮与阻断审计：上一轮为PROGRESS（修复真实Contacts时间合同并归档三个官方身份查询）；本轮为PROGRESS（独立公开GIS方法/过滤/正例控制核验改变了来源选择，未改产品或云端数据）。公开Geocortex元数据能读但AmandaFolder未配置查询参数，未执行无界搜索；Shared/ReviewCases/15按两已知PR、Cannon物业号、准确街址均0，Shared/SearchTables/2按两已知PR也0，公开DataLinks为空。不能把不覆盖已知正例的数据源的空结果当没有许可。邮寄表仅物业业主邮寄资料，无tenant或商务电话字段，未检索其内容。此探索未形成可用的当前联系人来源，不加入自动路由。去敏证据 `.scratch/us-source-registry-20261206/geocortex-public-path-audit.json`。

同一核心阻断已在连续三轮持续存在：①字段/v2核验轮4410仍UNKNOWN；②真实Contacts修复与四官方路径轮仍无本次新租户；③本轮公开GIS替代路径核验仍无直接关联。当前所有已知且获准的现成路径未给出新租户，受防护ABC不绕过、未授权外联不执行、同址/物业不冒充买方。已请求可正常浏览官方详情者提供本次Business/Tenant商户名，尚无答复或新公开材料。Owner Codex/数据负责人；影响：无法诚实完成第二条联系人多源绑定；解除条件：本次申请中具名经营主体或可信的新租户登记/公告；下一验证：沿该主体复用官网/社媒/官方登记交叉渠道，保留独立性和最高唯一门。当前完成审计证明仅一条而非两条，CONTACT-1/2/3当前范围标BLOCKED，不标DONE；goal将按已满足的三轮审计标blocked。阶段仍IN_REVIEW，未新建任务、提交或扩大到Follow-ups。

## 2026-12-06 任务150与确认报错续记（OBSERVED）

- 150仍IN_PROGRESS。101地区=51州级辖区(50州+DC)+49CITY+1COUNTY；115固定许可入口逐个真实探测、18登记API元数据核验。入口HTTP200×74/403×22/404×1/503×1/网络17；仅SD一项有明确robots拒绝。HTML含captcha token只是CONTENT_GATE_UNCONFIRMED，不能把旧JSON的31个启发NOT_ALLOWED当31项权限拒绝。见source-matrix.md。入口可读不等于记录覆盖，未读record的地区保留NOT_RUN。
- Seattle实际10条关键词候选，Nashville补取完整23条后按用途/真实装修/非U&O-only/未签发初筛9条；近期Date_Entered是来源录入日，不伪造UTC申请事件。9址精确地址字符串对pending+issued全部可发布日期sign查询0匹配，仍需地块/单元核验，不认定供应商未定。新候选尚未入库，云端仍只有原两条Austin线索；不能用私有原始文件冒充数据库入库。
- Nashville三品牌Visionworks/Gus/Daddy逐源核验，12实际来源读取，0可发布新址联系人；官网现店异址不能顶替，新电话存在差异。最高唯一多源门未放宽。证据为nashville-contact-summary.json及私有0600原文，无外联、付费或个人名外发。
- 泛化task150-run-v2生成的329条使用anydate/宽泛用途，未经过门店/申请/招牌门，明确INVALID_FOR_QUALIFIED_LEAD_IMPORT；private/task150-scan-v2.local.sql不得部署。
- 当前用户确认错误为未编号缺陷，不新建150以外编号。云端真实Muse采用商机stage=CONFIRMED/version=3；前端已移除强制NEW，服务端回读实际state/version，复用既有NewProject表单；明确提交后采用、确认、调用统一createProject(OPPORTUNITY_CONVERSION)，来源失败不降级MANUAL。不同actor使用服务端派生的转换幂等key。
- 邮编现场纠正：12/6当前public RPC已返回Muse物理地址78702、postalStatus=VERIFIED（City地址记录29，保留TDLR登记邮编冲突备注）。旧快照的CONFLICT不能当当前事实；通用表单仍保留来源CONFLICT时不预填争议邮编的保护。
- 云端160完整性修复已准备、未推送。123条remote版本存在；3条历史SQL不同(20261128150000/20261205115000/20261206000000)，2条无statements(20261201070000/20261206130000)。没有改历史、没有冒称无漂移；已按AGENTS请求限定例外，答复前只读。依赖47和158的实际prosrc与各自事实源逐字一致。SQL当前失败基线=DISCOVERY_ADOPTION_ACL(退出1)，新SQL尚未云端PASS。
- 本轮UI实际公开预览五视口零overflow/console error、键盘与Reduced Motion通过；source/path与独立手工入口通过，真实登录写旅程UNVERIFIED，不持久创建Project。阶段仍IN_REVIEW，pending owner云端例外与产品验收。

2026-12-06 续记（150同址排除加强）：9个Nashville地块同时查pending+issued，实际返回10条sign记录，4个装修候选有同地块sign（精确地址查询原为0），转BUILDING_MATCH_NEEDS_UNIT_TENANT_REVIEW；其余5个只为NO_MATCH_IN_PUBLISHED_PARCEL_SCOPE。不得把9条都导为已排除招牌或供应商未选。新证据nashville-parcel-signs.json；根因编码方向为“规范地址＋地块/坐标并集，单元/租户复核”，并非只用字符串。

2026-12-06 当前diff验证：Web全套Vitest退出0=2599 passed/4既有显式云端gate skipped；tsc --noEmit --incremental false退出0；变更TS/TSX定向eslint退出0；db migration静态validator退出0；DB既有archive/field/contact Node合同4通过。浏览器check-archive-project-ui.mjs退出0，五视口0横向溢出/0console/0navigation偏移、键盘与Reduced Motion、公开预填/来源非法拒绝/独立手工入口通过，个人数据截图=0、真实write=0。云端160尚未运行remote dry-run或推送（历史例外待答复），SQL行为合同不冒称PASS；来源150未完成入库和所有record级遍历，仍IN_PROGRESS。当前两条生产线索/2候选/10证据/23raw哈希全有效；成员发布1/匿名0，采购权和供应商状态全UNKNOWN。

2026-12-06 续记（150 Seattle）：限定5个官方匿名GET，Trade c87v-5hwh实际55条Sign, Awning and Canopy类别记录；10个Building候选中9处范围内有记录、6处规范同街址、1处限定范围未匹配。没有parcel且所有候选单元缺失，绝不把1条作为完整招牌排除。7163828-CN同址既有近期7173300-SB issued，也有2023申请仍pending的6998375-SB，不能仅因申请旧就忽略待审；7162664-CN附近40m异街址不自动关联。类别字段permittype，permittypemapped恒Trade，后续connector必须固定实际字段。来源许可元数据PublicDomain、私有快照哈希有效；未新增云端lead/contact。证据seattle-sign-summary.json，本记录补充source-matrix中Trade记录NOT_RUN的旧快照。150仍IN_PROGRESS；剩余同单元/租户判断、来源接入/归档、地区record级遍历由Codex继续，云端160历史例外仍待Owner答复。

## 任务151：按地区与评分订阅线索邮件

- 用户原文：151、提供线索订阅能力，发送到用户邮箱，订阅维度是按州或者市、可以筛选评分等，设置订阅时间和发送周期。
- Owner Codex；状态IN_PROGRESS；本条是151唯一编号任务状态，不另建平行任务表。未编号的地区搜索、Create project按钮、全部预填与电话后的社媒核实是当前范围澄清。
- 核心用户动作：选择已登记州/市（州含下属已登记地区）、评分/机会类型、当地发送时间/时区及每日或每周周期，保存/暂停/取消当前用户的邮件订阅。输出是仅向当前用户已验证邮箱发的新增线索摘要，不是联系商家，不启动Follow-ups。
- 验收：真实完整地区目录与统一评分筛选；租户+active membership+actor与幂等；只能管理本人订阅，邮箱来自已验证账户不收密码；确定性时区/DST/周期计算；仅成功发送后推进watermark、周期幂等/失败可恢复、取消/退订硬拦截、无新增不发。真实发送依赖已配置的邮件提供方，未配置不得假报已发送；不可用项明确说明。
- 并行预检：151依赖当前150地区读取/筛选契约；UI订阅弹层与后端发送合同可独立，但同一web/schema/云写由root独占。3个既有来源agent均因usage limit终止，本轮不伪装并行完成。共享云端写串行；现有历史迁移差异的例外未获答复，不修改历史，不以通知功能绕过迁移门。
- 实现前合同：当前没有全地区前端目录，邮件供应商与调度需先核实已有能力。先接完整可搜索地区目录（数据库实际白名单及显式快照降级，不把目录当已覆盖），再做151设置→持久化→确定性到期任务→发给本人→读回/取消的最薄链路。新增依赖/供应商前必须记录ADR与许可/成本，不做付费调用或测试外联。
- 下一动作：核实已有邮件/调度实现；准备真实地区只读API和搜索UI，按151写规范/定向失败验证，再最小实现。完成151需独立本地commit，不混入150及旧未提交内容、不push。

2026-12-06 当前预填规则更新：用户明确找不到店铺名时用plannedUse（例如Office converted to restaurant）填Client Name；已不再让该字段空白。已知真实店名仍优先，原线索identity_status不变，不把用途当已验证商户名称。通过现有显式提交的统一createProject，来源归因保留。

2026-12-06 优先级调整：用户“继续优先推进150号任务”。150保持IN_PROGRESS，151当前让位为DEFERRED（Owner Codex；解除条件=150的固定源→规则→真实归档→前端读取核心切片可运行后再推进，或用户重新安排优先级）。151不删除、不新开平行台账，也不把goal置paused。当前地区目录搜索是150前端查询真实范围的一部分，继续；邮件供应商/订阅实现暂不占核心路径。核验架构事实：当前固定网站/平台目录＋确定性规则，长尾来源研究仍有开发代理手工辅助，尚非动态AI自动核查全部地区；不把人工研究脚本或硬编码两条验证ID当生产自动化完成。

2026-12-06 task150 authoritative progress (OBSERVED, after scope imports): Production cqgahycxekkmjgowwldo now5leads (Austin2+Nashville3), 31 immutable raw records with all byte hashes verified,2contactcandidates totalunchanged,3new contact_searches AMBIGUOUS/result0 with actual first-party evidence FKs. Nashville brandsVisionworks/MusicCityThrift/Daddy'sHotChicken are candidate merchant names fromofficialPurpose, not multi-source verified buyer identities; no contacts created or published for them. Hotelinternal two broadcandidates were excluded in the narrower new-tenantcohort. Rawsign exact-address0 plus parcel0 for these3only;4otherbuildingmatches held out. Source appv2/sign-issuedv1 are PAUSED afterlaterrobots403; captures are storedsnapshots, no continuednetwork/autoACTIVE. No schema/migration/history/Auth/tenant/Project/emailwrite. Scope import andcontactsearches were independently reviewed, preflight count0, SQLhashmanifest, CLIexit0, DBreadback(publicRows3,contacts0,agencycorrect), artifacts nashville-import-plan/result/readback and nashville-contact-import-plan/result/readback. Contact channels newfirstparty pages do not claim new-site buyer.

Task150 remainsIN_PROGRESS; not all50localities have record-level discovery. User requested multipleagents: activeownedpackages task150_dynamic_channels (Pythonregistry+tests only), task150_regions_qa(picker/CSS/QAonly), task150_more_regions(privatepublicresearchonly). Root owns cloud/contract/backend/collectors. Dynamic candidate sourcecode must read DBcatalogue instead offixedCHANNELS; repeat rawsources use canonicalURL/publisherdedupe. AI fallback onlyafterappropriate fixedchannels exhausted; no model self-verification, robots/suppression unchanged.

Current UI/data: complete DBdirectory snapshot102=COUNTRY1+51state/DC+49CITY+COUNTY1 fetched2026-12-06 and exposed throughread-only regionsAPI. Missing livecatalogRPC explicitly fallsbackmodeSNAPSHOT withvisibledate; permission/transport failures do notfakeempty. Regionselection state includesregistereddescendants, public/member RPC scopes preserve actualregionIDs. Nashville canread3, USall5; anonymouscontacts0. Pickerkeyboard/history/fiveviewportQA still inprogress withagent; no declarationDONE. Newrootincremental/151reuse rules in docs/technical/discovery-incremental-search.md (design, notdeployedincrementalworker). 151DEFERREDwhile150priority.

UnnumberedProjectformsteeringimplemented: primaryCTA“Create project”; sourceaware link auto-prefills knownclient/address/coords/approvedcontacts/contextURLs; sourceunknownname fallsbackplannedUse peruser (“Office converted to restaurant”), notpromotedasrealmerchantidentity. ActualcurrentmemberDB DTO→productionmapper→form→ProjectDetailsUpdateInput preservesMusecontactname+phone (counts-onlyscriptPASS); browserwrites/OAuthstillUNVERIFIED.

2026-12-06续轮并行预检（150，IN_PROGRESS）：上一轮只读规则核对不算核心交付完成。本轮独立包立即开工：dynamic_channels独占saved-page提取器/测试/CLI；more_regions独占Raleigh研究；regions_qa独占Boston/NYC研究；root独占DB/目录export/合同与集成。无共享云写，所有DB写由root预检、审查和回读；无UI扩展、Follow-ups、外联、付费。既有Supabase MCP只读被permission拒绝，复用已授权CLI成功，不扩大权限。实际只读回读确认5leads/31raw/2contactcandidates、Facebook版本2、全局与Nashville共2路由、autoACTIVE0；前次注册已提交，不能再报仅prepared。下一门为saved原文→精确record→proposal→DB幂等复用；其它城市须独立证明申请阶段/门店/招牌范围。

2026-12-06 用户评分澄清（150续轮，未新增编号任务）：同店已申请招牌必须保留并降分，不得因申请而一律排除。先验证实际门店装修/租户改造与招牌工作需求，日期越近优先级越高；招牌申请存在只说明供应商可能介入，状态仍UNKNOWN。Root撤回上一轮口头“已申请直接排除”的扩大解释，尚未实施该排除，无需回滚DB。实施合同：确定性phase1-v3，需求40/时效30/匹配15/可联系10/佐证5；TI40、Sign15；确认同店Sign扣25，缺核查/歧义/过期扣10；TI时效只取TI申请日期，避免新Sign冲掉旧装修年龄；30天内逐日递减。明确无需招牌不因高装修分晋级，评分与资格独立；未完成需求/当地豁免核验的当前5条仍是候选。先RED覆盖以上比较再最小实现、真实API/前端数值回读；不修改联系人评分、数据库历史评分/已发布项目、其它UI和Follow-ups。三个agents因quota终止已核实，root串行接手，不伪称并行完成。既有UIentry实测PASS：默认5条/用途标题/原址预填/登录next/五视口/零写零console，Chunk200；真实成员提交与云端160仍未验证，历史例外待答复。

2026-12-06评分实现与验收续记（150仍IN_PROGRESS）：用户再次明确“只是降分不是排除”，实际代码没有加入MATCH_FOUND排除，新增回归验证matched档案仍返回1条且同条件低25分、采购状态UNKNOWN。phase1-v3采用40+30+15+10+5；近30天每日递减，TI日期不被新Sign刷新；未做/失败/歧义/过期核查扣10、招牌需求/当地许可未证扣15，明确无需招牌不晋级。现有5条真实API全部保留，分数63/63/54/49/41，采购未知，未把所有装修当必需许可。联系人v2与已保存Project/Signal评分历史未改。定向RED10fail→GREEN，core58tests、web2621passed/4既有云门skip、Python55、web/core tsc和scoped ESLint通过。五视口当前真实API entryUI PASS、chunk200/console0/横溢出0/写0；首轮一个未分类console失败日志保留，代码冻结后重测0，并未放宽断言。真实成员提交仍UNVERIFIED，160云迁移仍未推送。

2026-12-06实际来源核验入库（150，OBSERVED）：New Orleans固定Socrata CC0源实读5次：近期675行均有issuedate，全公开数据unissued count0；不能将其当早期pending来源。审查后仅新增source v2、1 DIRECTORY路由、4字段映射、2不可变聚合响应证据（script/plan/CLI exit0+readback），无lead/contact/Project/Auth/schema写。实际回读5leads/2候选/33raw，全raw哈希有效，autoACTIVE0；不能把NewOrleans0候选推为全市无商机。Louisville两次请求无HTTP状态/空bytes，明确UNAVAILABLE不是0商机。NYC167/217仍缺50条、11初筛待租户/双系统招牌核验，Raleigh2强fitout待许可/同址适用证据。user评分修正未新建编号；150未达DONE，不提前commit或启动151。当前汇合证据verification-current-20261206.json。

2026-12-06续轮合同（150，IN_PROGRESS）：用户“仅降分而非排除”已在phase1-v3和保留回归核对，不再改评分。实际Music City Thrift公开门店查询与独立目录同店址同号，均robots允许且原始字节已私有保存；这是BUSINESS_CHANNEL，不是具名采购人。新证据暴露归档mapper/Contacts仅认可Muse首批四来源的硬编码，故新增来源虽可过DB v2仍会在页面丢失。核心切片为固定公开页→明确开放的门店查询→独立目录→限定归档→现有v2唯一最高→成员Contacts/导出/Project预填；不改UI布局、不猜个人信息、不外联、不改schema/160。Root独占这两个读取模型、对应测试、限定DB归档；代理quota不可用，独立本地检查并发、云写串行。先RED验证动态来源原始key/claim/independence/permission链路，再最小实现；动态来源必须DB v2完整claim元数据、双身份与双联系方式独立组、可信主来源、无冲突、组织suppression，不以宽泛URL替代。DB写前核对唯一ref、两来源版本/最多四raw/一BUSINESS_CHANNEL/六证据/两查找，幂等intent与回读；无新PERSON、采购权/可达性/供应商仍UNKNOWN。所有未完成全国record级覆盖与Cannon主体缺口保留，不因一个商家电话标DONE。

2026-12-06新渠道真实穿测与入库（150仍IN_PROGRESS，OBSERVED）：Music City Thrift的公开第一方store_search匿名GET与ThriftStores.net独立目录同址同号；只归档BUSINESS_CHANNEL，display_name=NULL、ROLE0、不冒充个人/采购人。已核对唯一ref、v1/新目录0/目标候选0后，执行限定幂等DML（SQL sha256 f57b320404014e7abff975769215bbf95ef6b6ee83670dc45624e40b4d463b63）：2来源版本、4不可变raw、1商务候选、6证据、2 FOUND；新目录DISCOVERED，autoACTIVE0，无schema/Auth/租户/Project/外联。真实DB v2得90、身份2组/联系方式2组/第一方主源/无冲突、该lead唯一合格最高；现有成员Nashville返回1、匿名0。全库5leads/3候选/37raw、hash全有效，采购权/可达/供应商全UNKNOWN；不是两名决策人已确认。

读取代码去掉对Muse首批四站点的唯一依赖：新contact目录源仅在DB v2且claim/原始key/独立组/许可/hash完整时接入；镜像/地址佐证冒充电话/无主源/缺claim/异域许可/非v2拒绝。真实两地区RPC→production mapper→Contacts表格文字/CSV2行→Project字段与命令投影保留1人物+1门店电话；无姓名商务渠道用商家名(business contact)，notes说明采购权未知并保留来源。修复前回归分别复现动态来源被丢弃与商务电话预填丢弃；测试fixture使用实际public archive合同。Root审查，未改UI布局。五视口公开业务API浏览器PASS、0overflow/console/写、键盘ReducedMotion通过；最初沙箱MachPort启动受阻，正常获准启动后通过，未放宽断言。Web2630passed/4既有云门skip、web tsc、5文件ESLint退出0；完整命令/结果见music-city-verification-20261206.json。成员OAuth浏览器与真实Project提交仍UNVERIFIED，160仍未推送。Cannon新经营者/采购人仍缺、其余代表城市record级覆盖未完成，未标150 DONE或提前提交；151继续DEFERRED。下一核心为固定源记录级覆盖及新增候选主体交叉，不把目录/入口HTTP成功当线索或买方覆盖。

2026-12-06目标续轮预检（150，IN_PROGRESS）：上一轮PROGRESS=MusicCity商务渠道真实入库、动态来源读取/导出/预填通过；没有缩减原两Austin＋101地区目标。当前agent tree实查3子代理仍usage-limit终止，本轮不重启额度失败；root对独立只读来源查询并发、统一SQL与台账独占。核心先补NYC固定源记录读取/官方使用条款/双系统招牌范围，再沿当前经营者而非物业owner找联系人；并行查未建立record API的代表城市官方开放数据替代入口。旧NYC offset100连续500/503已停止，不重复全量分页；本轮改为初始GC装修的有界cohort，保留旧167/217不完整证据，不猜补50行。Sign同店只降25、不排除；楼栋/旧租户为AMBIGUOUS，不强作同店匹配。没有新UI、151、外联、付费或schema写；新DML仍须项目ref/范围/幂等/读取许可/回读门。

2026-12-06纽约入库后真实穿测发现（150核心，OBSERVED）：限定SQL已退出0，DB已7leads/46raw且所有hash有效，纽约公开RPC2/contacts0、identityUNKNOWN、NO_MATCH_IN_SCOPE与AMBIGUOUS各1；全库联系人候选仍3。实际匿名浏览器失败于默认API返回5而预期7，现场nyc-entry-ui-result/log保留。已定位discoveryReadRegionKeys用目录快照archivedLeadCount>0裁掉新城市：快照NYC0导致US/NY都不查询纽约，直接city选取可读2。当前修复合同为目录统计不能作为查询资格门；只按已登记地区及真实父子关系取范围，并以最多8并发读取，避免一次102请求。root独占directory helper/test、public loader与成员route，共用既有org/权限/RPC合同；先RED复现NYC零统计漏读，再最小实现、现有测试/真实API/五视口。不是重新改UI或用刷新目录静态计数掩盖增量缺陷。

2026-12-06纽约两条归档与读取汇合（150仍IN_PROGRESS，OBSERVED）：唯一ref cqgahycxekkmjgowwldo预检5leads/37raw/3候选、NYC0；严格门店规则从57个初始GC源记录中选2：B01493325-I1新餐厅（12/3，三类公开BIN范围无匹配），M01454872-I1店面更换（11/10，同商场楼栋32行含历史/潜在重复，当前店/单元未证，AMBIGUOUS保留而非排除）。同店Sign只降分规则未改。普通已签发装修不等于完工，审批/签发和供应商选择保持分离；signageNeed与经营主体/采购人均UNKNOWN，不称已确认购买机会。

实际审查DML sha256 fe317fff4d01995fcc862a14e20eab738412a653b710c8d19ea020d3c198e392，actor/idempotency固定，新增4来源版本/5路由/17映射/9不可变raw/2leads/2身份查询，退出0；新NYC DOHMH身份渠道DISCOVERED非ACTIVE。健康名录5801范围无记录、200Vesey5个现有商家电话无单元关联，NOT_FOUND/AMBIGUOUS各1，新增联系人0。第二条精确GET503保留，用成功57行原始响应+显式array selection佐证该行，原始bytes/hash与真实请求URL不造假；source status Approved真实透出。数据事实来源与官方OpenData条款/一般条款/隐私政策字节hash保留，不称PublicDomain/外联许可。没有schema、160、Auth、租户、Project、外联写入。

实际回读7leads/46raw，全hash有效，候选仍3/成员发布2（1人物+1商务渠道）、匿名contacts0，采购权/可达/供应商未知。修复目录旧零计数漏读后，真实业务API/浏览器默认7，NY州/市2，TX/Austin2、TN/Nashville3保持；五视口0横溢出/console/写，键盘ReducedMotion与三种来源预填通过。初次浏览器5vs7失败和中间目录顺序断言失败均保留；最终web2632passed/4既有云门skip、tsc/scoped ESLint/Prettier退出0；Python62通过，新NYC规则7例覆盖初始日期、店面/非店面、审批非完成、同记录Sign保留。真实三地区成员DTO→production mapper→Contacts表格文字/CSV2行→Project字段/命令投影7线索/2联系记录通过；仍无成员OAuth浏览器/真实Project提交证明。

本轮另实读LA3、Chicago11条近期shop关键词许可，但没有自动作为合格商机导入：非建筑/土方/单独电工分开；LA一家餐厅有早于申请的营业线索，不能把近期日期当未开店。芝加哥潜在餐厅仍缺当前经营者/单元/招牌核对。Phoenix官方4/27/2026后新商业申请转SHAPE PHX，旧PDD不假装完整；Philly只有新ArcGIS元数据，尚非record覆盖。本轮这些改变下一读取路径，未伪报全国接入。主证据nyc-v2-summary.json/md；全国101地区record级覆盖、Cannon新经营者及其多源买方联系人仍未完成；150不标DONE，不提前commit；151继续DEFERRED，160历史例外仍待Owner答复。下轮优先其余代表城市固定数据源的记录级路径及当前经营主体，不用目录可访问数替代覆盖。

2026-12-06续轮150并行预检：上一轮PROGRESS=NYC2实际入库/默认7与目录零统计门修复；完整目标保持Austin两条+101地区。agent tree实查仍3个usage-limit errored，不重启额度失败。Root本轮独占Chicago固定Socrata source读取/归档和合同；独立公开文档与元数据读取并发，所有云写串行。核心链路：近期真实餐厅装修→按精确地址/单元查官方Business Licenses→account_number关联Business Owners（所有名字仅私有证据）→用商号查官网/独立公开目录交叉，不把承包商、物业、旧商家或电话当本次采购人。副线只读其他代表城市公开record路径，不争用共享表。无UI重排、151、付费、外联、Auth/Project/schema写；新DML另过ref/范围/actor/idempotency/字节hash/回读门。

2026-12-07目标续轮预检（150，IN_PROGRESS）：上一续轮为PROGRESS（Chicago经营者/待发证公告反查范围形成原始证据；Accela两个免登录搜索入口与实际字段已核验）。本轮实查三代理仍usage-limit终止，不重启额度失败。Root独占Accela只读搜索/共同字段解析与限定归档，Chicago只读身份路径可独立并发；所有DB写与台账串行。Chicago34条BACP公开通知、30地址与近期许可全类型交叉实际0，仅为所查范围无连接，不冒充城市无线索；旧营业执照不绑定当前租户。新核心先用正常公开UI按30天查询Atlanta商业改造/Birmingham Building Permit，保留实际POST响应与筛选字段；不登录、不重放token、不绕过控制，不把DOM快照伪作原HTTP。申请日期语义、当前店面/新租户和招牌范围逐项验证后才考虑入库；同店招牌只降分不排除。未启动151/UI重排/付费/外联/Project/160 migration。

2026-12-07追加用户规则与发布范围（150仍IN_PROGRESS）：用户要求以坐标核对街道方向，实取US Census公开地理编码South/West各1结果，South点距原许可14m、两个字面地址839m，West也是实有建筑，不把方向差异机械合并。Census为街道地址范围插值，不改原许可坐标、不证明租户/人。Kindling新项目文字未附坐标；招聘预览South与许可一致，可留经营集团候选，不能把官网West段落中人员直接绑定。集团官网明确给LinkedIn/Facebook/Instagram官方链接；两网站同一集团只计一独立组，未探测WhatsApp账户；未查社媒是NOT_RUN，checked_at/result_count/evidence均null。

用户已明确答复“允许，仅加来源声明”，授权范围限Chicago Evidence免责声明与商机CSV对应行的来源声明，无布局/其他UI改动。先做chicago-source-preview.html、实际City Data Terms/网站免责声明200原文核对；2组件21定向测试先真实RED3失败再GREEN，web当前2634通过/4个既有显式门skip，Python70通过，tsc退出0，正在实际API/五视口/CSV穿测。不把来源声明当商机或联系人验证。

云端已核对唯一ref与范围，6固定来源版本/7路由/20映射/11完整原始快照限定幂等归档，SQL hash fdc5b27e094b3172c1a5597c01a2a7b444f956f9703017e0d40d285fb44e8862，回读全57raw hash有效、来源176、autoACTIVE0。新增联系人/身份来源均DISCOVERED。初次发布事务因NOT_RUN写检查日期/零计数触发既有DB约束被完整回退，已只读证实lead/candidate/evidence/search均0；保留原SQL/错误，不改已部署约束。新v2 SQL hash 6852493a4a06ae00a2f77e76d470aa3e9e75f9a444139053e31283c25ad85193修正为真实未执行空值后，实际新增1 Chicago线索（101089416，11/12新租户首层餐厅装修、11/16签发不等于完工）、1个CONFLICT商务候选/3证据/8查找；目前8leads/4候选/57raw，匿名Chicago1/contact0，采购权/可达/供应商全UNKNOWN。2条2017/2019历史招牌不当本次同店匹配；pending招牌覆盖未证，AMBIGUOUS保留、降分不排除。

自动审批拒绝本轮原拟“任选首个active成员＋模拟JWT读取四地区”的检查，理由为未指定organization存在跨租户敏感读取风险，该脚本未执行。已切换不含Auth/JWT/成员/组织/租户表的共享公开档案聚合＋匿名API检查，获准且成功；没有通过间接路径重复原受拒检查。本轮成员授权旅程UNVERIFIED，后续仅使用明确已核验organization和实际授权上下文；不要求负责人为了继续公开研究提供凭据。160 migration仍未推送，151继续DEFERRED，全国101地区record级与Cannon当前经营者/多源买方仍未闭合，150不标DONE、不作完成提交。

2026-12-07本轮汇合（150 IN_PROGRESS / phase IN_REVIEW）：新v2发布回读8leads/4候选/57raw，全部hash有效；Chicago匿名1/contacts0，CONFLICT候选不发布，8搜索为AMBIGUOUS3/NOT_FOUND2/NOT_RUN3且未执行字段全空。真实API/五视口/导出通过，默认8、Illinois/Chicago1、其他地区2/3/2不变；0overflow/console/写、键盘焦点/固定导航/ReducedMotion通过，desktop/mobile截图已目视。Web2634通过/4既有门skip，Python70通过，tsc/正确工作目录scopedESLint/Prettier/diff check退出0。pnpm wrapper起初误触依赖状态安装检查并被ignored-build/network拒绝，package/lock未改变；改用已安装本地二进制定向RED/GREEN与完整suite，无新依赖或放宽build gate。详细原始路径/SQLhash/失败与回读/成员态UNVERIFIED见chicago-reviewed-verification.json和chicago-reviewed-summary.md；本轮为PROGRESS，不缩减两Austin＋101地区完整目标。未完成150，不做完成提交；151仍DEFERRED，160未推。

2026-12-07下一续轮预检（150 IN_PROGRESS）：上一轮PROGRESS=Chicago真实新线索＋11快照/6源归档、默认8、来源声明与五视口穿测；目标仍是两Austin多源＋101登记地区。实查代理仍3个usage-limit errored，不重启。Root本轮独占SLC近期申请/新店当前经营者关键路径，并发只读NJ州级登记API与其他已登记城市数据合同；不扩到未登记SF或全美全量城市。所有DB写仍root串行、限定reviewIntent/source版本/actor与读回，无任意成员/JWT、租户、外联或schema/160写。先按已有robots/官方元数据核实日期语义/范围及全部已捕获行，再按店面用途与新租户筛；同店招牌只降分。

2026-12-07本轮当前证据（150）：NJ官方聚合实读2756725行计数，原最大年份2925、最小1113不能当有效时效；限定2000..当前日统计2696435条、最新有效许可/处理均2026-10-19，近30日0，未来日25条。官方明确无地址/坐标/owner/工程描述，仅多数市按月上报，不具备近期店面/联系人判断字段，须来源版本记录缺口而非声称州无线索。SLC地图robots本地URLError、公开query工具也无法读；未将网络失败记0，官网月报只是部门统计并非当前逐笔替代。

Seattle三条精确官方申请200，仍ReviewsInProcess2/CorrectionsRequired1，无签发/完工日；具名Dahlia Press在83Columbia首层办公室转印刷/办公/retail，第三方网站误标Completed不采用。新Seattle确定性规则8测试RED/GREEN，全Python当前81通过（含新区域bounds3测试）。官网创始人完整姓名与OhSoBeautifulPaper原访谈匹配，官网business phone已取；TownHub虽同号但其terms禁止scrape/copy/distribute，立即停止并不计有效第二联系方式、不将目录电话归档/发布。GCA/Briar/Nicely已实读但无匹配的可用人物电话字段，不凑分；既有OSM提供方robots拒绝该API，未执行查询。

现有Overture隔离Python/已签名httpfs目录确已缺失，原.env两个路径不存在。第一次读取启动自动审批超时（未执行、非unsafe判定），按工具允许重试一次获准后实际失败于Python文件不存在（无外网查询）。正在依据用户此前“安装”及ADR0013恢复同一固定DuckDB1.4.3+官方HTTPS签名httpfs，仅/private/tmp隔离环境，不修改app依赖/lock/.env，完成后仅一次小Seattle范围具名商家/返回ID读取。函数source_bounds可在原默认外接受有界区域，参数校验/SQL绑定，未宣称前端自动全国联系人查询已实现。DB目前仍8leads/4候选/57raw，本轮尚未写云。

2026-12-07 Dahlia共享研究限定授权：自动审批初次拒绝organization=null，不执行原DML。负责人已明确答复“允许这次共享研究档案例外”；仅本次private.discovery_*：3source、3route、8mapping、5raw、3candidate、14evidence、3search，及Dahlia单条品牌/官网补全。organization不适用仅因共享公开reference，actor与幂等intent仍必须；不得扩为租户/Auth/任意成员读取、迁移或其他共享写授权。待执行SQL hash804e3dabd4e07823943acf2344cf75ce344e68882816a5dd90e1d97b52462f6e；未把拒绝伪称运行失败或通过间接执行绕过。

2026-12-07 Seattle+Dahlia实际汇合（150 IN_PROGRESS）：限定Seattle/NJ/SLC事务已执行exit0，来源新增4版本/4route/14mapping/8raw/Seattle3lead，现共有11lead。后续Dahlia事务在负责人明确共享研究organization不适用例外后按原hash804e3dabd4e07823943acf2344cf75ce344e68882816a5dd90e1d97b52462f6e实际执行exit0；安全回读11lead/7candidate/70raw/183source版本，全raw字节hash有效。新增3来源/3route/8mapping/5raw/3候选/14证据/3search、仅1lead品牌与官网补全，autoACTIVE0。Dahlia人物身份2family+电话2family+Founder角色1family=100，商务电话90，Facebook70仅1联系方式family不合格，唯一最高人物；business line不是个人直拨/采购决策权，buyer/reachability/supplier仍UNKNOWN。Overture原始为选定字段JSON快照而非HTTP/parquet字节，版本2026-11-18.0、GERS与原S3file/Meta CDLA许可保留；derived confidence/status不凑独立源。HTTP Instagram原链接只留原文，不伪造https。

生产mapper修复两个真实边界：许可归属原文STORE_MATCH只接受与父reno完全相同sourceKey/recordId/URL/time/hash/permission且firstParty=false，留在Opportunity evidence，不当人名/电话证据；Overture仅精确官方S3 release/Places路径允许跨origin官方attribution。不放宽未知目录权限。两轮RED真实各1fail→GREEN；最终web2646passed/4既有门skip，Python81，tsc/scopedESLint/Prettier退出0。私有真实公开证据→production mapper→Contacts纯本地重放PASS1，原名/business phone/100分保留；使用LOCAL_EVIDENCE_REPLAY_ONLY本地上下文，DB/network0、无Auth/JWT/真实组织。不以此宣称成员授权旅程通过。五视口真实API/CSV实测PASS（default11/Seattle3/其他2,3,2,1/匿名contacts0/零overflow console write）在最后parent-evidence修复之前；最终diff浏览器尚未复跑。

Portland独立官方portland.gov robots/guide/PDF各200，3页75申请队列、74近30天；缺工作用途/商业类别/经营者，不造75商机；已pdftotext+三页render目视。PortlandMaps仍URLError不是零申请。KC固定官方SODA元数据3+聚合/68行已取：旧CPD最新2025-05-09、新CityIssuedPermits实际包括Pending/InReview，不能用标题推全issued；68商业New/Renovation/ChangeOfOccupancy中43无projectname，只有2标题具名店面，需要用途/同项目/Sign复核。2地块范围count135已取，超100预算未下载。收窄sign+精确地址脚本已准备但尚未运行。KC条款要求来源声明，尚未擅改UI/入库新线索。

2026-12-07下一续轮预检：上一轮PROGRESS=Seattle3lead/Dahlia真实多源证据入库及mapper修复。当前独立本地证据核对与全国源路径研究可并发，root独占文件/云写、代理仍资源不可用，不伪称并行启动。自动审批于10:16因usage limit失败，KC后续GET未执行，同批浏览器最终复测因前调用异常未启动；明确非unsafe判定，不重试或换通道执行同一受拒动作。可继续saved evidence/local checks/独立官方资料，150保持IN_PROGRESS、151 DEFERRED、160未推，无任务完成commit。全库diffcheck另有无关settings文件EOF空行失败，保留未改，本范围diffcheck0。

2026-12-07当前续轮汇合（150仍IN_PROGRESS）：联系人真实公开证据纯本地重放扩展到实际ContactsPanel SSR、现有contactsToCsv、opportunityProjectFields：PASS1人物，姓名/business line保留，CSV1行含公式注入前缀及UNCONFIRMED，Project草稿自动预填品牌/原新址/人名/电话/未知邮箱；无Project实际创建、无Auth/JWT/组织读取或外网调用。首两次重放因验证脚本把既有UI两段文案误当连续句而失败，保留失败日志；对照组件真实文案修正断言后PASS，无放宽业务门。最终2646web/81Python/tsc/lint证据不因脚本更新外推为真实成员OAuth通过。

用户新增授权“完成当前某个完整任务后推送一个可用版本到远端”：适用于完成且验证的交付，不授权混入其它未完成任务。实查当前branch codex/priority-90-plus-20261124、HEAD34c6611，git remote -v确为空，根README/CONTEXT/package与issue文档亦无远端地址；已向负责人请求仓库URL/owner-repo，地址待答复。未创建远端、未提交半成品、未push；不改其它billing/settings/artwork/landing等既有dirty内容。当前工作是普通checkout非linked worktree，未创建worktree或改依赖。

新增独立官方路径核验（仅公开文本研究，非记录读取/新增云覆盖）：DC DOB permit-resources确认Scout按ApplicationID/address查询当前Accela处理申请、eRecords含许可/申请/图纸；2026GIS layer18仅ISSUE_DATE与系统CREATED_DATE/LASTMODIFIEDDATE，不能将它们当申请日，缺申请日不造30天早期机会。maps2 robots工具不可用、记录未查询。SiouxFalls官方BuildingInspections明确未注册可查CommercialBuilding Plans及Sign Permits，支持结果CSV最多1000，不等于已建立匿名分页契约；BuildingServices明确另一个旧WebApps列表为issued不能替代pending。Fargo原Dashboard公开report需WebForms事件，本轮正文只证明CommercialPlanReviews存在未读records。Boise官方Maps链接DevelopmentTracker，旧PDS/reports工具不可用，第三方声称完整pending与只覆盖HighImpact互相矛盾，不能据第三方计数宣布接入。以上仅改变下一固定路径，尚无原始record/hash或云端写。

2026-12-07增量续轮预检与真实修复（150 IN_PROGRESS）：实查三agent仍12/10usage-limit errored，未重启。上一轮PROGRESS为Dahlia真实公开证据→Contacts SSR/CSV/Project草稿重放，不把它当成员Auth旅程。本轮root继续所有云副作用串行；KC追加GET与浏览器仍因审批quota未运行，不用其它通道执行同一动作。独立本地增量核对发现实际缺陷：只有scope绑定时旧已提交回执可推动新scan截止，字符串false/数字1也被当布尔成功，未来resume/fullscan时间未拒绝。11测试含子场景真实RED13fail；最小修复要求实际持久回执scan_through同plan、严格布尔/正归档ID列表/幂等键，拒绝未来检查点，GREEN增量11/全Python86。修正文档旧“同店Sign排除”为匹配后只降分，不更改已部署数据/schema或UI。该模块仍为离线规划器，未宣称自动增量worker/数据库checkpoint/151发送已上线。证据/private/tmp/task150-incremental-{receipt-red,receipt-green,full-python}.log，当前范围diffcheck0。

2026-12-07远端可运行快照门：负责人已指定https://github.com/jungleczj/signflow.git，已添加origin并只读确认远端无HEAD/分支/tag返回；未覆盖远端历史。审批已恢复，原KC收窄查询与最终浏览器复测获准并实际完成。KC按2地块/精确地址原count135未下载，限量收窄69条全取含9sign；8380NBooth餐厅当前年两条New建筑记录同地址/完全相同project名，7/1申请7/15已签发，11/24新Pending不能当全新筹备，master关系未知不自动merge；UPS已有旧门店/装修，缺本次新租户/招牌需求证据，两条均不直接新增为高置信机会。

推送前先以HEAD34c6611+显式Discovery文件导出至/private/tmp/signflow-discovery-release-audit-20261207，workspace依赖解析到导出内部，无其它dirtySettings/Artwork/Billing/壳层翻译。实际生产build exit0、Web2645pass/4既有云门skip、4包429pass、Python86pass、DB静态合同4pass、core tsc0；首次漏带本任务的returnTo静态断言导致1fail，复制原任务测试后通过，未放宽断言。实际最终diff五视口API/CSV PASS：默认11/Seattle3/各城2,3,2,1、匿名contacts0、零overflow/console/write/键盘焦点正确；成员OAuth与真实Project仍UNVERIFIED。已审3157reachable文本blob+发布清单222文件的具体凭据模式检查0命中，不据此宣称全部PII自动检测；private原始证据/凭据不提交，无>50MiB reachable blob。源代码快照为可运行读取交付，阶段保持IN_REVIEW；150仍IN_PROGRESS、151DEFERRED、159/160未部署。当前只准备独立codex/discovery-reviewed-20261207分支提交，不触发仅手动的生产迁移/应用发布。

2026-12-07指定远端推送完成（OBSERVED）：已为审查后的Discovery读取交付创建独立提交 a84316118bd6ca14f02fefde911e37a0ca5850aa（feat(discovery): deliver reviewed archive leads and contact views），推送至负责人指定 https://github.com/jungleczj/signflow.git 的 codex/discovery-reviewed-20261207。随后git ls-remote --heads实际退出0，远端完整hash与本地一致；upstream已设置，无force。未提交其它Settings/Artwork/Billing/壳层翻译及private研究快照，未触发应用发布、数据库迁移、外联或Project创建。150仍IN_PROGRESS，阶段IN_REVIEW，151DEFERRED；成员OAuth和真实Project提交仍UNVERIFIED。读回记录 .scratch/discovery-task-150/release-remote-result.json。

2026-12-07推送后续轮预检（150 IN_PROGRESS）：上一goal turn为PROGRESS，审查快照a843161已推指定远端且hash一致。本轮继续原两条Austin与101登记辖区记录级核验，不新开阶段、不接151。实查3来源agent仍12/10usage-limit errored，主代理承接可做工作；本地保存原文核对与独立公开来源读取可并行，所有共享云写仍root独占串行。Raleigh Building现有111条记录中Vinnie具名vacant-shell fitout、Capital3501为既有餐厅扩张；不把keyword10当10合格商机，需核对source长文本截断/独立Sign typed feed/主体。Cannon同址历史商家依然不能冒用。范围为只读证据、固定路径与最小collector验证，不改变UI/历史schema/外联。

2026-12-07负责人补充最终验收（150，IN_PROGRESS）：两条Austin完整链与联系人多源验证继续；51州级辖区＋50已登记代表城市/县必须将所有登记城市固化为可重复运行，目录登记/一次手工研究不算完成。每路径须具精确固定source、日期语义/分页/30天商业门店筛选/同店Sign/主体与联系人逐源证据和重跑结果；权限/源缺失保留真实限制，不用弱信号凑数。Vercel安装修复按未编号插入事项并行，不更改150目标或151DEFERRED状态。

2026-12-07 Raleigh真实原文与可重复规则进展（150 IN_PROGRESS）：独立官方OtherThanBuildings来源item2fd2dee085ee466489ee4b63382b86b4/ownerOpenData_ral实读7次HTTP200；描述写issued但真实typedSign有11未issued，原始SIGN/Zoning SignPermit/Electrical SignWork不能只靠mappedType=Building识别。2地块count8，8条完整读取均3505CAPITAL历史2003-2007，其它单元无本次品牌匹配；未把它当全部pending覆盖或未申请证明。新raleigh_storefront.py固定UTC Applied epoch、非住宅建筑、首次vacant-shell门店fitout、100字符截断提示、身份/招牌需求/采购/供应商未知；sameSign不排除。RED缺模块→GREEN7、全Python93，实际111条全范围原文重放1候选/8typedSign/0联系人/0云写。Vinnie仅许可单源品牌，不能绑定其它地址同名餐厅；source许可仍REVIEW_REQUIRED、新源不ACTIVE、不是城市全链路已可重复运行。Wake.gov工具明确robots拒绝，已停止，不换工具读取。下一步是获许可的精确主体来源与线上runner，不将本地分类器替代自动采集。证据verification-raleigh-20261207.json。

2026-12-07可重复采集续轮预检（150 IN_PROGRESS）：上一轮PROGRESS为Vercel安全补丁Ready及真实公开API11条验证，不等于全国城市重复采集。目标保持两Austin多源＋101登记辖区全部代表城市固化。Root独占 scripts/contacts/fixed_source_scan.py/test_fixed_source_scan.py 与固定source配置提案，网络/DB副作用串行；DNS只读独立并发。实查三agent仍12/10额度错误，不重启或虚称运行。实现前合同：复用数据库source_catalog.configuration.scanRecipe，不新增平行事实源；Socrata/ArcGIS同一有界keyset分页器，默认仅ACTIVE且许可通过，研究模式只允许VERIFIED+公开许可，缺recipe/权限不假成功。窗口按来源申请字段且固定from/through；Sign不套30天。原始响应每页先私有保存，分页不完整或来源错误不得声明成功/推进checkpoint；保留source/version/region/window/hash/URL。离线重放与实际网络两次重复运行分别验证，不能将local receipts冒充DB持久归档。先RED再最小实现；不改UI/旧schema/被拒绝Auth配置，151DEFERRED。

2026-12-07 Task150复用采集实测：共用Socrata/ArcGIS keyset采集器scripts/contacts/fixed_source_scan.py新增9项合同测试通过，contacts全套102通过。Seattle官方源在当前robots允许后实际连跑两次，每次完整读取近30天67条商业装修申请，统一规则各筛3条，原文集合hash两次相同，合计3个请求（含robots）；私有原文先存、公共产物只计数/hash。候选数与既有3条一致，不能虚增3条新商机；未再次写库。配置仍是LOCAL_REVIEW_PROPOSAL，尚未版本化到DB、未ACTIVE、未接增量生产worker，checkpoint未推进。证据 .scratch/discovery-task-150/seattle-repeatable-review-result.json，150保持IN_PROGRESS；下一动作审查recipe版本入册并把其余可读城市接到同一有界入口，权限未过者继续明确STOPPED。

2026-12-07 Task150新增两地预检与实际结果：Root包A独占LA申请源/身份路径和私有原文，包B独占Seattle固定recipe配置/范围化SQL，Columbus仅只读并发。代理额度仍不可用，跨城市只读工具实际并发，云写串行。新找到官方data.gov→LA gwh9-jnip Submitted源，robots200允许，近30天2007申请/305已签发，分类聚合100行截断不能据其求完整商业总数。随后通用keyset完整3页读取260条商业装修，保守新租户/改用途规则筛17候选，6项RED→GREEN，Python总108通过；source最新提交11/28、商业队列最新11/25，必须标DELAYED。LA只查该17候选地块历史sign count435超有界上限停止原行查询，改精确原始地址聚合1处1条，地块/街址不等于同门店或单元，所有sign最终仍UNKNOWN，不排除候选。新财政局CC0 active-business官方源6rrh-rzua元数据已核，按门牌前缀查200条触顶，身份读取TRUNCATED，零命中不能报NOT_FOUND，未认证任何人。候选与来源尚未入库，商机仍11，不把17升成已发布真实买方。Columbus GIS robots522停止不探记录，不报0商机。原12请求上限已记账，不能重置伪装新预算或自动重试拒绝。
Seattle配置包拟仅在唯一cqgahycxekkmjgowwldo的private共享公开研究表新版本归档：保持VERIFIED/PUBLIC_READ与autoRefresh=false，不提升ACTIVE/不改权限。先核Seattle当前v2/config/区域路由/fieldMappings及总数，再准备actor/idempotency限定的1来源v3/1路由/6映射/1原文记录；不更新既有版本、不写lead/contact/Auth/tenant、不推进增量checkpoint。评审和云前置回读完成后才执行，失败前滚/停止，不涉及schema或迁移。

2026-12-07 Seattle固定配置已实际落库并读回：已审查sql163ebf2f...以actor system:task150:seattle-fixed-recipe:20261207 /intent task150:seattle-fixed-recipe-v3:20261207插入9行（source v3=1/route=1/mapping=6/raw=1），CLI执行exit0。新source读回VERIFIED/PUBLIC_READ、autoRefresh=false；catalog183→184，带scanRecipe的source0→1，未激活/未改lead/contact/Auth/tenant。旧版本与原始记录未覆盖；原文67行hash816271...对应实际HTTP字节。新增registered_source严格按最新source版本＋精确地区route＋来源字段mapping读取，三项RED→GREEN，新总111测试通过；正在使用刚导出的数据库v3配置做两次真实网络读回，不从本地提案代替DB。
LA 17候选的源scope无电话/邮箱或“contact person/applicant name/owner name/architect name”提示；原许可与identity源仍只筛非个人商业事实，不搬运200条截断身份结果中的个人名称/联系字段。官方data.lacity.org/terms-of-use已找到：公共数据API可读及User Content许可范围可核，但PII收集限制保留，未基于City数据自动认证任何人或购买权限。

2026-12-07 Task150 LA入库合同预检：新源提供真实submitted_date、明确商业装修和新店用途的17条，计划以UNKNOWN identity/supplier/buyer与AMBIGUOUS sign保留，不认证采购窗口或必然需要招牌。来源读取依据官方data.gov public与LA公开数据使用条款；APP元数据无licenseId保持原事实，APPROVED只作既有投影的读取权限标签，不称Public Domain；政府商业事实之外不搬运个人信息或200条截断登记数据。采用现有UI字段/来源追溯，描述加真实11/28刷新范围；不改布局/功能。Root独占限量SQL：4来源/4路由/14映射/18原始选择记录/17研究线索及LA地区PARTIAL更新1条（总58行），新联系人0，租户/Auth/项目/外联/ACTIVE0。Columbus的522仅PAUSED目录条目，无原记录、不假0。执行前须核当前唯一项目ref、目标keys不存在、LA地区id/现状、actor/idempotency、精确快照hash/选择索引；经审查再写并按字段/计数/匿名边界回读。原12请求预算不扩、不重置，17新增原始选择直接复用已捕获有界260队列中的17条、逐页hash验证；不再读Finance个人条目。

2026-12-07 Seattle DB配置实跑已通过：读取真实数据库最新v3＋精确Seattle route＋6字段映射后，现场两次完整读取67行，各筛3，集合hash两次相同；sourceRecipes真实0→1，不再用本地提案冒充来源配置，证据seattle-repeatable-db-result.json。执行仍为明确REVIEW，不开启ACTIVE/定时任务，网络后续快照只私有保存；先前67行原文已实际入库，当前复跑结果archiveCommitted=false不会冒充新持久收据。112项Python合同通过，LA套件7项含裸单元后缀保留。

2026-12-07 LA云端实读验收（OBSERVED）：唯一cqgahycxekkmjgowwldo按sql9f469bcd...执行exit0。DB source188/raw89/leads28/contact7；LA17行identity UNKNOWN/business_name NULL/supplier UNKNOWN/sign AMBIGUOUS，0缺失关联、0原文hash失败。APP/SIGN/登记源VERIFIED+PUBLIC_READ但autoRefresh=false，Columbus PAUSED+REVIEW_REQUIRED。localhost真实API读回total28/LA17、全部industry与来源机构正确、17条描述带11/28延迟，匿名联系人0；未新增真实采购人或假公司名。原始快照按页保真选择且未覆盖；sourceRecipes现2。整体150仍IN_PROGRESS，任务完成条件仍所有50代表城市可重复，不因新增17或112测试通过缩范围。

2026-12-07 Task150续轮预检：上一轮为真实进展（LA17候选入库/API28/五视口、SeattleDBrecipe反复读取），不把网络排障或状态复述计作商机进展。当前Root包A scripts/contacts/source_dispatch.py及test/统一私有raw transport，包B Austin规则与NYC已评测recipe（独占不同脚本/私有目录），包C只读两Austin联系人已归档证据差距；数据库source版本归档由Root串行。三旧agent实际仍usage limit到12/10，资源不可用，不重启也不声称并行；独立读取/验证工具并发。所有101地区运行入口必须按DB最新版本和精确route，不用静态city_sources，也不能将缺recipe/权限/不可用变成0结果。先RED→最小实现→真实多个source两次验证，保持来源无ACTIVE、增量checkpoint无durable receipt不推进。

2026-12-07统一入口配置前置：128项Python通过，含Austin负例先3失败再修复、Socrata numeric JSON字符串9→10游标错误先RED再修复，source_dispatch全部101地区计划实际ready仅1（LA缺candidateRule），其余缺recipe/permission/route明确保留。不把planner当完整城市接通。准备3个immutable新source版本：Austin1→2（metadata真实USGOV_WORKS，不误标PUBLIC_DOMAIN；只取非个人申请字段）、NYC2→3、LA1→2，复制精确地区route/字段mapping，添加已测试ruleId/scanRecipe。初次生成器因误假设Austinlicense PUBLIC_DOMAIN触发断言停止、未写库，现按实际USGOV_WORKS纠正且不推断市数据属联邦作品。范围仅source3/route3/mapping23，携actor/intent；不激活、无lead/contact/Auth/tenant/schema写入。完成当前版本只读/精确SQLhash审查后才执行，再真实读取两次。

2026-12-07 统一入口真实重复运行汇合（150 IN_PROGRESS，OBSERVED）：3来源新版本限定SQL e6d97351...先前已执行exit0；实际数据库导出191source versions读回4个配置（Austinv2/NYCv3/LAv2/Seattlev3），保持VERIFIED、公开读取许可和autoRefresh=false。统一run_discovery入口对101登记辖区计划，只有4个READY，缺路由/recipe/权限保持原因，不作0商机。两次实读中Austin190行→9候选、Seattle67→3、LA260→17均完整，candidate-facts原文hash两次完全一致；这些候选与原档案有重叠，未新增DB lead/contact。NYC首轮窗口0行，第二轮HTTP503即STOPPED，不声称该城无商机或可稳定重复，下一步核对固定cohort与来源可靠性。没有ACTIVE、云写或checkpoint推进。证据unified-runtime-first/repeat/unified-repeat-comparison-20261207.json；当前Python130项全部通过。联系人后台bounds已向隔离Overture子进程和ATP地理过滤传递，并有Seattle/Austin隔离回归，但运行入口仍未完整按城市路由，不把构造器参数修复冒充全国联系人接通。三agent仍额度终止，根代理独占云写/台账，可独立只读和验证工具并发。临时插入用户未编号的onboarding/local auth缺陷修复已单独隔离，不混入150提交，不缩减两Austin联系人和全部50代表城市可重复目标；151仍DEFERRED。

2026-12-07 150续轮合同/并行预检（IN_PROGRESS）：上一轮为PROGRESS（3城固定源重复hash一致、191版本读回、紧急登录修复独立发布f0d6353），不作为150完成。实查三agent仍quota errored；Root包A独占directory_worker.py/地区协议与测试、后续私有批次入口；包B独占纽约固定查询对照原文和新诊断目录；包C独占Raleigh已保存条款/字段证据核对。三包无共享云写，可并发读取；所有目录/原始记录入库仍Root精确范围预检后串行。代码发现Contacts页的archive路径根本不运行legacy实时查找，故不扩改前端、匿名权限或把历史lookup当作后台入库。后台协议需显式地区bbox并隔离缓存，非Austin缺地区立即SOURCE_REGION_REQUIRED；旧Austin调用保持兼容，非法/跨域scope不发源请求。原CONTACT_PYTHON/EXTENSION_DIR均已失效且对应tmp目录不存在，缺运行时只能UNAVAILABLE，不能算没有联系人。现有requirements锁定duckdb1.4.3；如恢复运行时，限已声明依赖与官方签名扩展，先审精确路径、许可/签名和成本，不开启unsigned/autoload或绕过拒绝。纽约新0行与保存的57行明显矛盾，要先校验固定同字段cohort，503/权限失败停止且保留，不凭猜测修改DB配置。Raleigh只采用已保存及官方开放政策的事实，不把无license字段当公有领域。


2026-12-07 150后台联系人地区协议进展（IN_PROGRESS，非全国完成）：RegionalDirectories现在按显式bbox隔离缓存，非Austin缺地区拒绝；新增directory_review只从DB版本/地区CONTACT路由构造有界后台候选，不改archive Contacts匿名权限、不自动认证/写库。固定来源读取、私有派生Parquet投影格式、精确地址/单元/品牌冲突门及公开计数报告已实现；两项真实RED先复现已永久关店仍可入候选/缺状态被隐去，最小修复后GREEN11，当前全Python145通过，原始日志/private/tmp/task150-regional-current-python.log。UNKNOWN不等于营业；单Overture仍必须跨独立来源佐证，不认定采购权。
原运行时临时目录缺失：已按原锁定DuckDB1.4.3/MIT校验wheel并恢复隔离venv，官方签名httpfs HTTPS下载403即停，无换源/unsigned/环境变量改写。NYC已知锚点控制503停止；Raleigh当前robots403停止、不将旧111行当当前成功。官方Explorer另一个公开支持的下载UI实读200/robots404，实际原许可点用于确认bbox，第一次图层标签断言Place/Places差异在确认下载前停止；第二次harness出现未处理待下载Promise，未获可靠下载/网络结果，标UNVERIFIED、不声称已取联系人，原失败保留。harness错误捕获修正未再次运行，不用本地错误扩展来源重试预算。现阶段云写/激活/checkpoint均0；Muse既有v2证据不变，Cannon新经营者仍UNKNOWN。详细命令/hash/限制见regional-directory-verification-20261207.json；尚未满足全部50代表城市可重复验收，不提前提交150，151继续DEFERRED。

2026-12-07 150续轮预检：上一goal轮只复核已知目录/测试/状态，未新增实现或外部事实，按NO_PROGRESS处理；本轮不重复等待。Root独占Portland正常公开Reports读取与固定HTML/JSON合同，官方city原受理PDF已有3页真实字节，但缺用途/工程说明，不能造商业门店候选。独立联系人后台过滤与当前私有registry审查可并发；所有云写仍串行。三现有agents实查仍12/10额度终止，不重启。PortlandMaps先前仅robots网络URLError、无HTTP拒绝；允许用当前正常获准proxy做一次有限读取，累计先前失败预算，不换站绕过拒绝。若官方Reports可读，按其公开商业intake日期/描述/分页固化；否则明确限制转其它登记城市，不拿PDF地址当商机或联系人。151DEFERRED，无UI/Auth/租户/外联/付费/schema动作。

2026-12-08 Fargo合同续轮（150 IN_PROGRESS）：上一轮PROGRESS=正常公开Download取得107952字节CSV（413个project起始，2条2025/2022历史description未正确CSV引用），随后View返回正常302被harness错误当失败；没有访问拒绝。已沿公开报告链接GET200取得465298字节完整HTML，固定endpoint Dashboard.aspx?report=permitReviewsPrmtTableDiv，非登录高级搜索。Root独占html_report_scan.py＋Fargo规则＋fixed_source_scan/run_discovery/source_dispatch接入及各测试；联系人渠道官方目录只读可并发，所有云写仍串行。标准库HTMLParser取完整真实表格，严格表头/列数/日期/唯一ID/无分页门，保留原文先存再解析，按Filed原始名义日期筛30天，不替换成更新时间；源只覆盖当前开放商业审查报告，不当历史完整性或已无招牌证明。咖啡店改母婴/储藏/洗衣房必须拒绝，空壳/住宅/门禁纯维修拒绝；当前完整样本若0合格则真实保留0，不降低门换线索。新两个suite先RED ModuleNotFoundError，最小实现后定向/全套及真实两次读取。拟在正常ref/范围/actor/幂等/回读门后登记新source版本/route/mapping，默认VERIFIED+autoRefresh=false，无UI/Auth/租户/外联/schema变化。

2026-12-08负责人质疑414条零候选后的纠正（150 IN_PROGRESS）：实查DBv2首跑原文414条，其中402条Filed早于本次30天窗、近30天12条。不能把当前规则0称为414条无商机。Fargo v1分类器只接受REN+新租户装修，自动漏掉NEWC且已明确经营用途的潜在新门店；2612-0165-NEWC(12/7)源写Pickup USA Fitness/会员篮球场，应作为明确用途新建实体经营候选进一步核实，尚不能认定有招牌采购或联系人。其余两栋NEWC缺经营用途继续UNKNOWN，不自动作为有效商机；咖啡店改母婴储藏洗衣、住宅deck、门禁维修、纯道路/停车场、仓库办公室及暂缓排污项目保持排除。先做逐条false-negative审计/第一方开业与当地sign适用性核对，再用版本化新规则处理，不为凑数放宽许可、买方和联系人发布门。原v2配置/0结果保持不可变，变更另加v3，不覆盖原证据。

2026-12-08 Fargo规则纠正实际验收（150 IN_PROGRESS）：负责人追问后没有用0结果辩护。逐项复核414总记录/402过窗/12近30日，发现只接受REN的v1确实漏掉明确用途新建门店2612-0165-NEWC；官方报告12/7、5600 14 Ave N、Pickup USA Fitness，官网locations同址、Fargo页Coming soon两次HTTP200私有原始字节核验（同官网只计一独立组）。v2补明确客户经营用途NEWC，同时部门Denied不当整项目撤回，Generic shell/住宅/纯维修/咖啡区改非经营用途仍拒绝；新增真实RED3与否定用途RED1，GREEN全161。旧v1函数与source版本保留，不能用新规则偷偷重跑旧配置。
唯一cqgah项目先实际前置191sources/28leads/7contacts/89raw，Fargov1id76；审查f79483...精确12行来源/路由/10映射v2后，纠正规则另审9da7d2...精确12行v3(id334)，均exit0且读回，autoRefresh=false，不改旧版本、无lead/contact/raw/Auth/租户/schema写。DB真实最新193版本配置经统一run_discovery两次网络完整读取，各12近期记录→1候选，candidate-facts hash完全相同；allRegionsRunnable=true仅限所选Fargo范围，不冒充101辖区。原v2零候选产物保留，0不可再表述为整报告无商机。总体登记101地区现5个application recipes，尚未全国完成。
这条尚缺同址pendingSign/具体招牌需要和采购人，未发布为已验证商机、联系人0，也不宣称供应商尚未定。原两Austin仍Muse既有验证/Cannon身份缺口。新的商会入口已在官方guide发现内链，但尚未动态入库，不能报告渠道扩充完成。详细命令/哈希/失败/DB回读见fargo-v3-verification-20261208.json。150保持IN_PROGRESS、151DEFERRED，不做完成commit；下一动作该明确品牌的招牌/主体/免费联系渠道验证及其它登记城市固定路径。

2026-12-08负责人询问当前分数后的实际诊断（150范围澄清、未新编号）：未改phase1-v3评分，只改Fargo候选规则。真实本地匿名API200当前返回20条，范围31–52；12/3样本52=需求40+时效25+匹配10+联系0+佐证2−25。−25为当前招牌需求UNKNOWN−15及查询未核/歧义/过期−10的组合，不得误称已申请招牌。mapper当前硬编码signageNeed UNKNOWN、单一TENANT_IMPROVEMENT signal、multiLocation=false、radius=false、corroboration最多2；官网/开业佐证未完整参与机会评分。故它混合机会价值与证据完整度，不能把低分等同无价值。已向用户解释；未擅自改公式、加总分或新增UI。下一验证动作是按真实独立机会证据补齐评分输入并回归，仍不将同网站两页/联系人证据当额外独立装修信号。证据current-score-readback-20261208.json。


2026-12-08 150目标续轮预检（IN_PROGRESS）：上一goal轮新增评分实时诊断与纽约重复ID回归证据，但未使全国执行/两Austin链路闭合，不当完成。本轮Root独占纽约分日真实30天读取与必要的新来源版本审查、所有云写/台账；并行包A只审Cannon当前经营主体/联系方式来源（新私有目录），包B只推进另一个已登记城市的固定来源真实查询/候选规则（独立文件），包C只审Fargo新建经营场所到归档合同的缺口（只读，无共同文件修改）。禁止重试已403来源、复用被拒个人名外发查询、租户/Auth/外联/schema写；各包预算独立且保留同源累计，不将未执行记0。纽约先用LOCAL_REVIEW_PROPOSAL同谓词分日读取；完整成功后才考虑版本化入库，失败不扩大重试/推进水位。Fargo上轮浏览器请求统计把被阻止的请求算成发出，需按allowed/blocked分开审查，原失败产物不覆盖；该查询仍NOT_CHECKED。汇合验收仍为真实记录/日期/店面用途/同店招牌/主体/多源联系人/原始证据及可重复执行，未满足保持候选。151 DEFERRED，无UI重排。


2026-12-09 150续轮及未编号联系人获取率研究：上一轮PROGRESS=真实DB去标识聚合确认28leads/7candidate/4lead，3严门最高；纽约分日proposal在第三天503实际停止4请求，不固化未成功v4/不进水位。两agent资料已留当前Cannon12请求全预算（新TABC现/拟议地址路径、县DBA403、无当前主体）；NOLA7请求已有真实56应用/3人工候选，原应用dataset说明仅列建设类型，不能将其sign空查询称全城无招牌。三agent后续均usage-limit终止，本轮不重启额度失败；Root接手已有产物、代码/归档集成并继续独立工具并行。
联系人研究实际补去重并核对已部署private函数CTE与157完全一致；7原始行去重6含冲突，公开无冲突但不交叉6行/5目的地/3店，单去多源门5行/3店、唯一最高仍3。28中19无已归档执行记录、23未有店名；78搜索NOT_RUN50/FOUND9/AMBIGUOUS8/NOT_FOUND7/NOT_ALLOWED3/UNAVAILABLE1。不能将3条称已核采购人：权/可达全UNKNOWN，不是当前拦截原因。研究报告contact-yield-audit-20261209.md/json完成，验证门未改；主150仍IN_PROGRESS，151DEFERRED。

2026-12-09 NOLA最小实现合同（150 IN_PROGRESS）：Root独占new_orleans_storefront.py及test、source_dispatch/run_discovery最小注册，agent均已quota终止无并发写。固定aib5-en5t/application_submitted而非旧issued rcm3；保留56行真实快照与原3条人工预选，逐项审计发现明确office→retail可能漏选，不能照搬3条当完全集。分类器只接受Building+Business Use+Renovation、有效原始申请日期与活跃状态、明确新门店转换；旧餐厅纯修复、咖啡店雨篷/设备、无租户white-box、住宅/办公室/仓库目标拒绝。先RED再实现，真实全窗固定读取两次；新版本只在当前权限/完整读取/来源与映射门后审查登记，不推定sign absent或当前租户。无UI/租户/Auth/外联/schema变更。

2026-12-09 NOLA本轮汇合（150 IN_PROGRESS / phase IN_REVIEW）：真实新申请aib5源不是旧issued源；新规则与dispatch新增RED实测后全181 PASS，复核原56行人工预选漏掉明确office→retail，确定性结果4而非3，原证据保留。完整30天11/10..12/10两次真实读取各56→4且候选ID/facts hash一致；第二次从真实DB194配置读回，额外HTTP硬cap2，未替换响应/解析/规则。source335版本1/route1/maps17/raw3经精确审查hash257b3136...云端apply/readback exit0；总194sources/92raw/28leads/7contacts，old issued两版未改，autoRefresh=false/earlyLeadReady=false。policy406确为Accept MIME错误，原响应保留，同URL/UA只修Accept再1次200及实际PDF条款核验，总研究预算14/14。新4候选尚未写lead/contact，不宣称前端新增或无sign：源描述本身不覆盖Sign类型，需另查pending/issued及具体需求。全球101地区当前6个配置recipe，NYC仍失败，不作全国完成。Fargo浏览器预算审计另留原报告，实际attempt30/blocked5/allowed25，原85计数是含blocked错误，不是发送85；上界80，sign仍NOT_CHECKED。联系人研究报告已完成，根继续执行流水线缺口；3agent quota终止不重启。下一轮以当前经营主体和新联系人路径归档/所有已登记城市固定重复为核心，不启动151、不做完成提交或发布。证据nola-fixed-source-verification-20261209.md/json。

2026-12-09 150下一目标轮并行预检：上一轮PROGRESS=NOLA固定申请版本335真实入库且DB重复56→4/hash一致、联系人漏斗审计完成；全目标未变。当前clock07:22UTC已晚于agents上次报的12/9 01:27可重试时间，本轮只尝试一次恢复并行；若仍usage-limit立即由root接手、不重复重启。Root独占LA17商机经营主体固定来源批量查询/后续所有云写和台账；包A独占Fargo NEWC archive mapper/test最小真实类型修正；包B独占NOLA4候选身份及独立sign范围只读新证据；包C只读Cannon已完成12请求，准备新TABC/DBA来源和执行记录动态归档方案（不新增网络/不云写）。共享DB全部root串行。原多源发布门不改，不重复403来源，原query预算与STOP状态保留；注册/研究与运行状态分开。

2026-12-09负责人更新150目标（继续IN_PROGRESS）：明确要求回补此前所有城市已拉取记录的原始申请详情、联系人栏、公开附件；原件已有联系信息直接按原文/角色入库、不测置信度，只有缺失再外部寻找并比较。已更新AGENTS对应分支，不再对primary一律套2source/最高分门；采购权/可达/供应商未知仍未知。本轮重新并行预检：Root独占primary程序合同/runner、来源配置/云写/台账；将分派原件解析、NOLA正常公开详情读取、原件与external数据/读取合同独立包，具体文件所有权通过消息固定。现有LA1478→17 attempts(FOUND1/AMB4/NOTFOUND12)作为缺失时fallback候选不发布，本轮不再用它替代原始申请检查。Cannon A14raw已真实入库/hash回读；B2source2route8attempt已审待Root串行执行，保留历史实际执行顺序，不伪称先primary。所有已有原始快照不可变，新配置只前滚；不绕过受限的Austin ABC/AdvancedSearch等登录，受限记不可用而非无联系人。原两Austin＋101地区完整可重复目标不缩小，151仍DEFERRED。

2026-12-09 primary程序Root接手预检：两parser agent quota终止且scripts/contacts无primary文件，未创建成功；nyc只读原source metadata包可独立执行，Root独占primary_application_fields.py/test + primary_backfill.py/test及新私有replay。新的source证据已改变下一动作：Fargo真实PrmtView主field table中ContactName/Type/Phone/Email非placeholder，phone10digits，type映射GC，非政府支持邮箱。按用户规则可直接归档为总包原件联系，不需多源评分，不等于店主/采购人。TDLR已保存Muse原件有TENANT/OWNER/RAS/DESIGNER，NOLA当前Description与License主体有角色但无phone/email。先解析/来源绑定/去重/增量+私有写计划TDD，随后限定DB写回；外部兜底必须由具体缺字段触发，附件NOT_RUN/无入口/拒绝分开。B待执行SQL仍hash ef69a854，所有云写root串行。
