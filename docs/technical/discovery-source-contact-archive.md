# 固定来源与联系人证据数据库

OUR DESIGN；2026-12-05；状态 IN_REVIEW。延续 Discover 第一阶段，用户已明确要求数据库表与 Supabase 前滚部署。本轮不改 UI、不启动 Follow-ups、不发送消息。

## 表与列

全部为 `private.discovery_*`，服务端专用，非 Data API；显式拒绝 PUBLIC/anon/authenticated，强制 RLS。此处保存跨地域公开来源研究档案，不是租户 CRM；没有创建假 organization、Client 或 Project。实际租户采用仍走原有公开应用服务及 org/actor/idempotency/suppression 合同。现有 `app.contacts` 依赖 client，不拿它存未转客户的线索。

| 表后缀               | 关键列 / 职责                                                                                                                                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| regions              | region_key、parent_id、region_type、state_code、name、official_url、coverage_status/notes、checked_at；国家→州→城市/县                                                                                                                                                            |
| source_catalog       | source_key＋source_version、source_kind/channel_key、platform、source_url/api_endpoint、access_method、publication_stage、update_frequency、verification/status、permission、sample_readable、early_lead_ready、configuration；配置版本不可变，路由取同 source_key 最新已核验版本 |
| region_source_routes | region_id、source_id、purpose、priority、coverage_scope；固定地域路由，州级优先仅适用于真实覆盖的辖区                                                                                                                                                                             |
| field_mappings       | source_id、source_field、canonical_field、data_type、semantics；跨来源统一表头，未知字段留 raw_payload，不能自动 ALTER                                                                                                                                                            |
| records              | source_id/record_id/url、observed_at、raw_hash、permission、applied_on/issued_on、source_status、地址/unit、source_time_text、raw_payload；原始证据不可变                                                                                                                         |
| leads                | lead_key、region_id、renovation_record_id、business/entity_name、identity_record/status、地址/unit、planned_use、applied_on、sign_check_status/time/evidence、supplier_selection/record、qualification_version                                                                    |
| contact_candidates   | candidate_key、lead_id、PERSON/BUSINESS_CHANNEL、name/business/role、channel/value、identity/evidence、buyer_authority/evidence、reachability/evidence、confidence、permission、suppression                                                                                       |
| contact_evidence     | candidate_id、record_id、claim_type、first_party、independence_key、rationale；每个联系方式可有多条独立证据                                                                                                                                                                       |
| contact_searches     | search_key、lead_id、source_id、outcome、checked_at、evidence_record_id、result_count、notes；未查不是零结果，FOUND 必须有证据                                                                                                                                                    |

所有表有 system actor_key 和创建时间，稳定 key 支持幂等插入；租户写入尚未增加，不能把 system actor 当作租户成员。日期使用 date 保存来源名义日期，观察时间用 UTC timestamptz；来源无时区时保留原文，不能虚构精确 UTC 事件时刻。

`private.discovery_region_channel_results` 为 security_invoker 视图，按每条 lead/source 最新尝试计算搜索分母/FOUND/不可用数。FOUND 是找到结果，并不等于验证了采购人；自动学习排序须另结合角色、当前门店和联系方式验证，样本不足不得产生虚构成功率。

## 最薄链路

查询地区 → 固定来源/版本 → 近期真实装修申请 → 店铺用途审核 → 同址同单元招牌排查 → 主体/租户资料 → 官网/社媒佐证 → 候选联系人及具体出处。缺口保留 UNKNOWN/AMBIGUOUS；招牌未匹配不是供应商未定证明。公开联系信息也不是外联同意。

首轮 51 州级辖区来源研究表是导航和覆盖缺口登记，不是完整全国城市接入。技术样本可读与早期申请适用/许可/时效分别记录。本轮不启用定时全国采集；滚动任务须只读 ACTIVE 且有许可的固定路由。共同平台保留 provider_platform，后续复用 connector，不逐城编写独立爬虫。

实体优先实例：Austin PR `2026-147857` → 1212 E 7th Unit101 咖啡店 → [TDLR TABS2027003554](https://www.tdlr.texas.gov/TABS/Projects/TABS2027003554) 明确 Muse Coffee、同单元、租户 → [开店采访](https://whatnow.com/austin/restaurants/muse-coffee-plans-first-brick-and-mortar-cafe/) 与 [品牌官网](https://www.brewedatmuse.com/) 佐证经营品牌。TDLR OWNER 是物业，TENANT 才是本案经营者线索。电话可达和招牌采购权限仍 UNKNOWN。另一条 4410 William Cannon 尚未锁定本次租户，不绑定旧同址商家为买方。

## 部署与风险

只新增 schema 文件149，机械生成单一前滚 migration。先查唯一 ref 与远端历史，无漂移后 remote dry-run；写入后按固定 key 读回。源快照以抓取原始响应字节的 SHA256 保存；摘要和人工结论不能冒充原始响应。新增来源失败时暂停路由、保留版本，不删除历史。失败只以新迁移前滚，无 reset/rollback。

验收/实际命令与缺口见 `.scratch/us-source-registry-20261205/verification.md`。阶段最高 IN_REVIEW；前端与租户采用未在本轮接入，不能宣称用户页面已显示这些新增档案。

## 2026-12-05 实测状态

- 已实际部署9表、1视图；来源目录51州级辖区、115个许可相关入口，另26种联系人/身份查找路径。来源默认未自动启用，不把参考目录当已实现连接器。
- 两条Austin装修线索、Muse一条公示租户电话候选已入库。Muse的官网佐证门店；采访可经搜索索引读到，但直接HTTP403，数据库将该路径记UNAVAILABLE，不冒充全文抓取。
- 完整4410 PR确实含source owner/other字段，已私有归档；与同址税务经营者未匹配，仍不认定为新餐厅买方。
- Travis DBA规范网址通过官方核验后新增v2，保留初始未核验v1；2019-09-01起法人DBA不在县级办理，不能无差别只查县。
- 本轮52条lead×channel路径中46条NOT_RUN。身份/渠道发现机制有存储与实证，尚无自动跑遍26来源的生产调度器，不能宣称多渠道覆盖已完成。

## 2026-12-06 字段补全合同（OUR DESIGN / IN_REVIEW）

用户明确授权补齐数据库商机页面缺失字段。新增schema156以既有private.discovery_leads的显式业务列保存许可编号、类型、work/subtype、完整scope、官方地点城市/州/邮编、坐标、行业、官网、报道开业预期；每组字段关联immutable discovery_records证据。联系人值不进这组字段。地图使用原许可Point坐标，无假坐标或付费地理编码；两源ZIP冲突保留CONFLICT与说明，不静默择一。官网/开业报道各有独立record FK，施工完成日期不当开业日期。

既有public/member RPC仅新增facts白名单结构，原auth/membership/suppression/多源唯一最高联系人发布门、匿名contacts恒空和原始payload隐藏保持原合同。原部署schema149/150/153及migration不修改，用新156事实源机械生成前滚。既有公开RPC的授权范围不扩大；归档仍非租户Opportunity、不自动建Project。

前端沿既有Overview/Contact & email/Evidence布局补真实值并移除产品主视图中的数据库key/rule内部槽。行业由实际restaurant/coffee scope标注；优先级复用phase1-v2规则与date-only时效，以OUR DESIGN按名义日计算，不为未通过的候选电话/邮箱加reachability分，也不表示采购概率。评分非联系人置信度。距离因缺seller服务中心继续null。

## 2026-12-06 实际字段与核验读回（OBSERVED）

schema156已机械生成前滚20261206020000并部署；字段均带records FK，两条许可各有真实Point坐标。4410 ZIP为官方地址参照78744；Muse父地址78702与TDLR单元78701冲突，邮编留空并在详情显示原因。Muse官网和采访报道的开业预期已入库；报道预期不是正式开业日期。前端真实DB API穿测详情、两地图点、CSV两行、五视口/键盘/焦点/Reduced Motion通过，未使用业务mock。评分61/59来自既有phase1-v2，未为候选联系人添加可达性分。评分专用浏览器入口避免把Node crypto导入客户端。

schema157及前滚20261206030000按[ADR-0015](../adr/0015-authoritative-contact-cross-verification.md)升级成员联系人读取规则：原始官方TENANT联系方式可作为可信主证据，仍需第二独立联系方式及两组身份、无冲突、唯一最高和组织suppression。Roadtrippers的Yelp衍生商家目录中唯一电话链接与TDLR同号，明确为同品牌现有truck的业务电话；原采访链接旧经营点与新店，不把两个地址混成同一门店。该目录与其他Yelp镜像只计一组。原始HTML字节及hash已归档，未把号码写入源码/fixture/本报告。

最终回读：2 leads、2 candidates、10证据关联、20 raw records，全部hash有效。Muse个人候选为唯一合格最高；实际现有成员读取1条，品牌邮箱不发布。匿名contacts仍为0，采购权限/号码可达/供应商选择仍UNKNOWN。只读云端合同实测包括单源拒绝、同family与同原始组镜像拒绝、非权威主来源拒绝、冲突拒绝、同分拒绝、无登录及跨组织拒绝。没有创建Auth/租户/Project或外联。固定许可来源115，联系人/身份来源路径29（包含新地址参照），自动启用来源0；目录不等同持续自动采集。

## 2026-12-10 原件直接归档与前端读取修复

OUR DESIGN：负责人追加的原件优先规则取代上文 schema157 对原件联系人也要求第二外部来源的旧规则。原始申请、详情、联系人栏和公开附件明确记载的联系方式，使用 `PRIMARY_APPLICATION_RECORD`，不计算联系人分数；外部补充继续使用 `EXTERNAL_MULTISOURCE` 的交叉验证及无冲突唯一最高门。原件角色、采购权限、可达性与禁止联系状态分别保存，不能从原件权威性推出老板身份、可达性或外联许可。

OBSERVED：schema162 / migration20261209105432 的 SHA256 为 `8b351745a5d872edb26ea24e8bca91bb7e3fda8800d623e2516a4b4684e876e0`，在唯一项目 `cqgahycxekkmjgowwldo` 完成限定 remote dry-run、前滚及读回；未带上其他七条待审 migration，未修改部署历史。私有证明核对原始字节 hash、申请/lead 关系、字段 selector、联系方式值、来源权限及角色；原件分数为 null。成员鉴权、组织 suppression、匿名 contacts 恒空仍保留。

OBSERVED：Fargo 新建健身营业场所申请已归档为 lead32；原件两条联系方式均属于 CONTRACTOR，采购权限与可达性 UNKNOWN。归档共29 leads/9 contact candidate rows/108 raw records/197 source versions，不等于29条有效销售机会或9位采购人。Fargo两条原件的 archive suppression 仍为 UNASSESSED，成员读取继续隐藏；需要有依据的限定评估与真实成员回读，不能无依据改 CLEAR。

OBSERVED：生产旧部署 `dpl_Fk4Ye8WHrcgwDLWV6hDjDHgZn2Sv` 的公开 API 全国返回23条、Fargo返回0；当前本地实际数据库 API 返回24条、Fargo1条。原因是旧 mapper 未接受已核验的 Fargo NEWC 分类。另新增回归修复未识别主体时父记录 plannedUse 展示名与原件 contact.businessName 不一致导致联系人二次读取被丢弃；merchantName 与业务身份 UNKNOWN 保持，不将用途名伪造成店名。

发布合同：只在当前生产 commit `f0d6353a230b0706f7e287bef0e2ee8a1fa3ee26` 上叠加四个读取模型/测试文件，排除后续两项 billing/落地页变动及工作区未提交 UI。生产基线隔离副本243项定向、2718项 Web 回归通过，4项既有云测试门跳过；类型、lint、格式通过。本地真实页面五视口、零溢出/console error、键盘及 Reduced Motion 通过，无业务 mock 或写请求。生产发布后的实际回读另存 `frontend-data-production-20261210/result.json`；未生成该通过证据前，不视为线上修复完成。真实成员会话联系人视图仍未验，任务150总体未完成。

状态IN_REVIEW，实际命令/退出状态与验收证据以[本轮报告](../../.scratch/us-source-registry-20261206/two-lead-flow-report.md)为准。Owner Codex；未闭合项为4410新租户、实际采购职责及负责人UI验收；下一动作继续本次入驻主体证据核验，不能将旧同址商家替代。

OBSERVED / 2026-12-10 发布读回：隔离源已构建并推广为 `dpl_ErGQeKdUf4CYXQkQKjguV7tn2A2U`，CLI确认signflow.cn绑定，正式GET API全国24条、Fargo1条且包含lead32，匿名contacts0。本地五视口PASS；正式五视口均有新记录且零溢出/console error，但完整harness因未分类POST失败。自动审批拒绝再次加载，已请求一次方法/路径诊断的批准，未绕过。故已证实生产数据加载修复，不宣称所有浏览器门、成员联系人或#150通过。证据见[发布读回](../../.scratch/discovery-task-150/frontend-data-release-20261210.json)。

## 2026-12-10 可重复来源队列与原件回补实测

OUR DESIGN：`scripts/contacts/city_readiness.py` 从数据库目录的 source ID/version、地区路由及真实父州覆盖生成可执行或补缺队列；`run_discovery.py` 复用共同平台扫描器。`primary_row_dispatch.py` 以固定字段处理已捕获结构化原件，`primary_document_runner.py` 与 `run_primary_contacts.py` 读取已绑定原件/联系人栏/可见附件；`primary_archive_sql.py` 只生成受审、受限的私有归档命令。无原件电话邮箱时仍保存原角色姓名；未读、受限和字段为空分别保存，未读附件不算外部来源穷尽。新来源配置追加版本或复用当前版本，不每条记录自动升级配置；不自动外联或改组织禁止联系。

OBSERVED：当前目录回读102节点（COUNTRY1/STATE51/CITY49/COUNTY1），配置快照07:49版本197；对应101地区169动作，仅5个来源满足当前执行门。NOLA source335/v1实际队列驱动2GET，56申请、3规则候选、分页完整。它们尚未完成同址招牌/经营主体/联系人验收，不能当三条已确认采购。其余缺入口/访问/日期/规则是待完成工作，不能当零商机。

OBSERVED：Muse原件重新正常读取HTTP200，rawHash与12月5日相同，原观察时间分别保留。限定归档在唯一生产ref追加TDLR source339/v2、1Austin CONTACT route、3原始响应；精确升级旧租户候选id1并保留其CLEAR、旧confidence枚举及7旧证据，仅新增物业/RAS/设计师3条UNASSESSED。原件保存5角色（申请人只有姓名）和4电话/12新证据，4exact primary proofs，无联系人分数，无采购或可达性提升。重复完全相同SQL及幂等键后，全部source/raw/candidate/evidence增量0且原件/旧证据不变。共29leads/12candidates/111raw/198source版本，12不是有效买方数。

原件直接归档证明来自[真实首次与重跑读回](../../.scratch/discovery-task-150/muse-primary-idempotency-result-20261210.json)。真实成员API/浏览器尚未验；新增UNASSESSED角色继续隐藏。296项本地联系人测试通过不能替代全城市实际读取或真实成员权限验收。所有登记城市的发现及联系人完整闭环仍未达到目标，任务150保持IN_PROGRESS。

OBSERVED / 后续集成：通用CLI从DB实际source339/v2读取2GET，原件4联系方式与已归档record119/receipt150逐字段、hash、parent28和recipe完全匹配；使用该真实回执再跑，返回UNCHANGED_ARCHIVED与0重复归档命令。去除未声明certifi依赖后，系统严格TLS与python -S下真实复跑同样通过，无新依赖。

OUR DESIGN：姓名原件可保存subjects且不虚构phone/email；该分支的receipt.result_count计原角色字段数，不是人数或可联系渠道数。robot文件实际404原样保存，不伪造200；已有原件联系方式不得从归档tuple遗漏。仅在固定允许来源实际查完后才考虑AI新候选，NOT_ALLOWED/UNAVAILABLE不作为穷尽证明。新增分支已单测；姓名-only真实云端样本尚未新增，不能宣称该实测完成。

[本轮程序/实际证据/剩余门](../../.scratch/discovery-task-150/primary-repeatable-delivery-20261210.json)记录全国仍未完成；截至08:29元数据199来源版本/101地区170动作/5可执行申请源。Kansas新候选来源已入目录，因陈旧继续禁用。Omaha仅匿名search可读，detail403，不能通过cookie/参数重试绕过。

## 2026-12-11 通用扫描归档与原件联系人检查

OUR DESIGN：`discovery_archive_packet.py` 对数据库精确 source ID/version、路由、原始 manifest/hash/UTC/URL/分页及当前确定性规则逐项重放；默认比较保存的私有候选事实，旧城市调度未保存该文件时，只能显式 `RECOMPUTE_FROM_CAPTURE`，不补写历史文件。`city_readiness.py` 已修复为以后每次真实扫描保存0600的 candidate-facts。`discovery_archive_sql.py` 只生成限定、插入式受审SQL，稳定线索键使用 source key＋region key＋原记录号，跨来源版本不重复建线索；已有记录的新观测进入待审，不覆盖旧原件。来源、配置hash、字段映射与权限漂移均拒绝。它不是完整的持久增量调度器。

OBSERVED：New Orleans source335/v1 的真实56条申请重放出3条候选，已归档lead33/34/35、raw126/127/128；同SQL/actor/幂等键实际第二次新增均0。原行业字段遗漏使评分为空，固定规则行业前滚仅补3列值、其它字段逐项不变，重复补全0修改；公开API已显示3条，分数48/40/32。NYC source331/v3此前503在新日一次恢复读取成功：2请求、95条、3候选，其中1条已有，新增lead39/40两条，实际重跑新增均0；公开API读到两条，因原规则缺独立行业字段保持UNSCORED。两地均只证明近期门店工程候选，招牌需求、同店招牌检查、采购权限及供应商选择仍UNKNOWN/NOT_CHECKED。

OBSERVED：LA当前332/v2历史抓取260条/17候选精确重放，当前30天范围14条均在旧326/v1下已归档，新增0；不改标捕获版本，也不把12月8日至12日未扫描尾部说成已覆盖。Philadelphia新增Carto角色补充源341/v1、CONTACT路由1、映射15及4份非个人研究快照，真实入库/重放/回读保持DISCOVERED/REVIEW_REQUIRED；完整48字段没有申请日、电话或邮箱，不能用permitissuedate冒充早期装修申请。

OBSERVED：`nashville_primary_fields.py` 和结构化dispatcher已支持原件明确POC标签与字段字符位置；23历史行提取4电话，源PAUSED/缺HTTP状态且不是当前3条lead，未伪造归档。`nola_public_search.py` 固化正常公开搜索及实际发布跳转/Contacts/附件控件；24次预算内3详情精确绑定、仅2原CONTRACTOR主体、显式电话/邮箱0。隐藏state不落盘，脱敏字节与原响应hash分列，rawProofReady=false。1公开附件读取不完整、最后下载失败，继续NOT_RUN_INCOMPLETE_DOCUMENT，不称原件已查完。

OBSERVED：`nola_license_fields.py` 固定营业执照字段补主体，复用两地址4份历史执照，得到3个商务电话研究候选；第三地址两种正常查询均未匹配。源记录同址/历史开业日不证明本次租户，3号码未获当前门店、多源、采购或可达性核验，未发布。地址不匹配或suite冲突不生成目标联系方式候选；原件直接提取与此EXTERNAL_MULTISOURCE补充方法继续分开。

证据：[NOLA真实幂等](../../.scratch/discovery-task-150/nola-common-idempotency-20261211.json)、[NYC真实幂等](../../.scratch/discovery-task-150/nyc-common-idempotency-20261211.json)、[公开NOLA读取](../../.scratch/discovery-task-150/nola-common-public-api-20261211.after-cache.json)、[公开NYC读取](../../.scratch/discovery-task-150/nyc-common-public-api-20261211.json)、[NOLA许可原件门](../../.scratch/discovery-task-150/nola-primary-three-20261210.verification.json)、[外部历史电话地址门](../../.scratch/discovery-task-150/nola-license-address-gate-20261211.actual.json)。这些局部证据不代表所有51州级＋50城/县均已跑通；持久增量checkpoint、其余城市固定配方/权限/原件及有效联系人仍是完整任务150的未闭合门，状态IN_PROGRESS。

OBSERVED / 固定渠道目录：New Orleans官方营业执照补充源343/v1已实际归档1CONTACT路由、15映射和1份robots原快照，复跑保持1/1/15/1；完整31列schema明确为DERIVED_SCHEMA_PROJECTION，原metadata的22列个人缓存未复制。它保持DISCOVERED/REVIEW_REQUIRED且自动执行关闭；未来读该源补出的联系人仍走EXTERNAL_MULTISOURCE，不因政府来源或同址而提升为本次租户。核验见[NOLA固定渠道回读](../../.scratch/discovery-task-150/nola-license-catalog-20261211.applied.json)。

## 2026-12-11 持久增量实际接线（OUR DESIGN / OBSERVED）

OUR DESIGN：`run_incremental_discovery.py` 从数据库已提交检查点快照选择精确来源/版本/地区，复用既有正常公开扫描器；无revision字段的来源采用七天重叠窗口、每周三十天复核，不声称完整变更流。`discovery_checkpoint.py` 只生成受审SQL；原始页完整、当前候选全部已归档且与原件行等价后才能前移。真实零候选仍归档完整查询页；失败、分页不全、候选缺绑定均不前移。CLI失败或部分结果退出2，完成退出0。来源配置版本不变；本轮无定时器启用或用户外联。

OBSERVED：schema176与migration20261211032459的共同SHA256为`4ce0fecccff36d69ee8b5aca1b6a40be1dac4530a137963ddc5486c245fed92d`，经唯一项目限定remote dry-run仅一条后已前滚，新增private检查点与不可变回执，service_role范围与anon/auth拒绝已验证。实际NOLA source335/v1/region37基线页146、3已有候选绑定，首次新增1页/1检查点，同SQL重跑0/0；错误幂等、anon/auth读取、错页、缺回执五个真实拒绝门均通过。见[基线幂等](../../.scratch/discovery-task-150/checkpoint-nola-baseline-20261211.idempotency.json)、[拒绝合同](../../.scratch/discovery-task-150/checkpoint-negative-contracts-20261211.json)。

OBSERVED：实际已提交基线驱动2026-12-05至12-12不含的DELTA查询，2GET读取14申请、0规则候选、分页完整；页147与第二不可变回执真实写入，检查点推进revision2，last_full_scan仍为2026-12-10T07:52:37.739157Z。原样重放DELTA新增0/0，之后重放旧基线也新增0/0并返回历史revision1回执，数据库当前点仍revision2，未回退。云端查询会话显式设UTC输出，不改变全局时区或数据。[增量实际回读](../../.scratch/discovery-task-150/nola-incremental-20261211.idempotency.json)。没有新增商机/联系人，不把本窗口零候选扩大为全城零商机。

未闭合：其余登记地区的固定来源、申请日期语义、原件/Contacts/公开附件及买方身份仍需逐项验证；NYC新39/40首次扫描未请求原姓名字段，补读数据请求本轮URLError，不能标原件无联系人。Wichita/Sioux Falls本轮robots传输不可用、Phoenix robots返回维护HTML，均在读取记录前停止，不计零商机或已接通。独立运行时审查和450项合成回归不是全国真实验收，#150保持IN_PROGRESS。[运行时审查](../../.scratch/discovery-task-150/incremental-runtime-review-20261211.json)。

## 2026-12-11 NYC 结构化原件姓名归档（OBSERVED / OUR DESIGN）

OUR DESIGN：`primary_archive_sql.py` 增加NYC固定JSON原件分支，通过既有`primary_row_dispatch`重放原字节、唯一job ID、行位置、地址/单元和原角色字段，再生成受审命令。新版本追加必须精确继承原DISCOVER路由和字段映射，先核对来源快照再复制并验目标；不为不可变来源表增加UPDATE授权或使用其行锁。原件具名角色不计算联系人置信度，缺电话邮箱不虚构候选。

OBSERVED：真实service_role归档lead8/9，source331/v3追加345/v4后第二条复用v4；4份原快照（2 ORIGINAL＋ROBOTS＋POLICY）、2回执，共5原角色，phone/email/联系人候选新增0。原capture308/v2、parent48/49及hash保持，三surface仍NOT_RUN。两SQL原样重放exit0，第二条首次/重复元数据及计数完全一致；新DB快照经既有扫描器选中v4，1DISCOVER路由＋6映射逐字段与前版相等。[实际归档和重复比对](../../.scratch/discovery-task-150/nyc-original-name-backfill-20261211.idempotency.json)、[扫描连续性](../../.scratch/discovery-task-150/nyc-v4-continuity-20261211.json)、[独立审查](../../.scratch/discovery-task-150/nyc-original-archive-review-20261211.json)。本轮只打通结构化原件归档，HTML实时runner尚不支持该JSON配方，新39/40补读未成功，不宣称所有联系人自动化或#150完成。

## 2026-12-11 NYC 固定原件实时入口（OUR DESIGN / OBSERVED）

OUR DESIGN：`run_primary_contacts.py`现在依据当前数据库配方选择NYC JSON路径或既有HTML路径。`primary_structured_runner.py`只请求当前父申请ID的23个固定原字段，`$limit=2`用于拒绝重复ID，不套装修30天窗口；记录/街道/行政区/单元逐项验证。新私有捕获在入库前`recordId=null`，父记录ID单独保存；捕获回执和hash必须精确匹配，不借父ID冒充新原件。NYC新归档地址的“街道＋原行政区”与旧街道格式均按原字段精确核对，不接受不同行政区。CLI不可用/不完整结果退出2，真实已查空字段可单独表示；不把字段读取当Details/Contacts/附件已查完。

OUR DESIGN：`structured_primary_archive.py`将真实运行结果、原字节、权限快照和当前source/lead预检重放为既有受审SQL输入；复用当前来源版本，0自动云写。`receipt_from_readback`核对实际数据库原件/父hash、角色数、来源配置、actor及幂等回执，再给下次读取使用；本地SQL或捕获本身不能成为已提交回执。准备命令的文件皆为私有，真实姓名不得复制到安全报告/源码/fixture。

OBSERVED：source345/v4实际2GET分别读取lead39/40，各3具名原角色、电话邮箱0。lead39首次因数据库展示地址带原行政区而被拒绝；增加明确NYC行政区合同后重放同份保存字节成功，无重取/放宽错址门。真实service_role归档新增4raw/2receipt，原source/route/maps与父140/141保持；两SQL原样重跑exit0，首次/重复元数据与计数完全相等。实际DB回执通过程序核验后，再正常2GET读取lead40，返回`UNCHANGED_ARCHIVED`和0归档命令。实际证据见[实时读取/归档/再读](../../.scratch/discovery-task-150/nyc-live-primary-20261211.actual.json)。6原角色不是6个采购人，没有新增可拨打/发邮件渠道；三种详情面仍NOT_RUN，外部/AI未触发。

本轮独立复审因子代理usage limit未能启动，不称独审通过；Root完成代码/SQL边界、当前全contacts回归、隔离版本验证与真实读写重放。OKC三次官方组织目录查询permit/building/construction（27/50/15，均终端页）未识别建筑申请集，只是所查目录范围NOT_FOUND；Salt Lake City robots TLS EOF未读记录。全51州级＋50登记城县的固定路径、原件/公开附件与有效买方联系人仍不完整，#150保持IN_PROGRESS。

## 2026-12-11 芝加哥固定原件字段接线（OBSERVED / OUR DESIGN）

OUR DESIGN：共同JSON原件runner与受审归档器已显式支持Chicago的36个固定字段：原permit ID、街道组成、申请/签发日期及15组原角色/姓名。字段只按原文抽取，无电话邮箱列不猜测渠道；Details/Contacts/附件仍NOT_RUN。其政策在官方www.chicago.gov、数据在data.cityofchicago.org，跨域仅接受固定已审政策URL，不把任意外域授权为数据读取或外联依据。共同程序保留数据端robots、当前source/version与精确ID/地址/单元门。

OBSERVED：source312/v2、lead11/parent57当前绑定已核。正常2GET读取7原角色后，实际service_role受审归档追加source346/v3、3raw/1receipt，精确复制原DISCOVER＋SIGN_EXCLUSION两路由与6映射、再加1CONTACT；同SQL实际重复exit0，完整元数据/计数首尾相等。原parent57/hash及capture312/v2、首次观察时刻保持，source_kind仍ISSUED_PERMIT，不升为pending/早期覆盖。7角色中1个原OWNER，其余保留原sourceRoleLabel并按既有固定规则归类；电话邮箱/候选新增0，没有新增采购人。

OBSERVED：真实最新DB配方驱动统一run_primary_contacts CLI正常2GET，再次读取7角色；程序从真实归档回读验证首次追加版本的namespace、原件/父hash、角色数及幂等notes，再2GET实读返回UNCHANGED_ARCHIVED、0重复命令。版本追加复用保存的是原capture312/v2证据，没有将旧字节重新标成346/v3捕获。[实际全链路证据](../../.scratch/discovery-task-150/chicago-primary-20261211.actual.json)。Source自动刷新保持关闭，无UI/租户/Auth/Project/外联写入。独立复审资源仍因usage limit不可用，Root执行范围审查、合成回归、隔离包与实际service_role重放，不声称独审。

全51州级＋50登记城县的申请来源/原件各面/有效买方联系方式仍未全部跑通；此次芝加哥只是原件字段路径，不增加一个完整早期申请扫描城市，#150继续IN_PROGRESS。

## 2026-12-11 Little Rock历史身份CSV补充（OBSERVED / OUR DESIGN）

OBSERVED：source347/v1已在唯一项目归档为IDENTITY/DISCOVERED/REVIEW_REQUIRED，Little Rock地区9一条CONTACT路由、11字段映射和一份robots原快照，原样重复SQL回读相同。14751行执照本体只保留private；其原始hash、UTC及非敏感字段投影入配置，没有新增lead或contact candidate。账户日期最晚2026-04-29，不能刷新装修申请；许可号120组重复，不按许可号吞并。

OUR DESIGN：`little_rock_license_fields.py`与`run_little_rock_license_review.py`固化完整捕获重放和门牌/城市/单元查询；真实CLI两次产生相同私有候选结果。CONTACT NAME是外部执照原标签，继续EXTERNAL_MULTISOURCE且当前租户/采购权限UNKNOWN，没有电话邮箱、未启用线上刷新或发布。源robots401/403/429硬拒绝现在与正文拒绝一致返回NOT_ALLOWED；跳转仍不自动跟随，原件失败不计零联系人。

证据与准确边界：[程序、真实DML及未闭合门](../../.scratch/discovery-task-150/little-rock-license-program-20261211.md)。全国登记地区的可重复申请/原件/外部联系人全目标仍未通过，不用该局部身份源增加申请覆盖数。

## 2026-12-12 原件与固定来源补查接线

OUR DESIGN：`run_primary_contacts.py` 在同一命令内读取原许可，再按数据库版本、CONTACT 路由、精确 lead scope 和真实地点调用 `primary_external_research.py`。原件读取完整度与固定来源候选研究分别保存；未读详情、联系人栏或附件不变成“没有联系人”，不允许 AI 兜底或自动发布。原件与外部投影使用分开的私有 capture，外部 JSON 明确不是原 HTTP/Parquet 字节。普通执行仅接受 ACTIVE 固定源，显式 review 只读获准候选，不激活来源。

OBSERVED：Seattle source350/v4 增加固定三字段原件配方，Overture source349/v2 将原有单条命名商机研究范围绑定到机器可读 lead key；原权限、状态、路由、映射、装修日期及旧原件均不改。真实 service_role 写入及同 SQL 原样重放已核，首次/重复回读完全相同。DB 配方驱动真实 CLI 两次 GET，精确记录原字段为空；之后默认固定 reader 被自动调用一次并返回 UNAVAILABLE，没有候选或有效联系人新增。原件详情三面仍 NOT_RUN；本轮没有将空字段原响应另存为 DB 原角色记录。

未闭合：固定来源尚未成功实读，安全异常分类未证明唯一故障原因；本地已装 DuckDB 1.4.3，但签名 HTTPFS 扩展缺失，安装恢复被自动审批拒绝，未执行。部分失败的 CLI 退出码已补定向回归，不能将先前真实运行的旧退出码冒充修复后实测。全登记地区的申请/原件/有效联系人仍未完成，150 保持 IN_PROGRESS。见[真实读回与边界](../../.scratch/discovery-task-150/seattle-consumer-20261212.actual.json)。

## 2026-12-12 原件空字段归档与当前许可引用

OUR DESIGN：成功精确绑定的结构化原件即使映射角色字段为空，也生成归档命令；未返回记录、错址/单元、受限或结构不明仍不生成空结果。新原件保留 `EMPTY_MAPPED_FIELDS`、原字节及三面 NOT_RUN，限定回执为 NOT_FOUND/0，不把它当作整个许可或外部渠道已查完。此前非空原件 payload 保持原样，防止重跑与不可变历史冲突。

OUR DESIGN：REUSE_CURRENT_VERSION 可精确引用当前 PUBLIC_READ 来源的 ID/version/PG configuration hash/permission URL，并保留真实 robots 与原件；不重复下载政策页面、不新增权限。新来源或追加版本仍要求政策原件；错引用、旧配置、非 PUBLIC_READ 或把引用用于新版本均拒绝。本次已登记政策地址实际 302 后停止，没有跟随或冒充政策正文。归档和回执适配器与实际 CLI 一样，可以由精确数据库配方补齐未填写的 URL，不修改输入；错误的显式 URL 仍拒绝。

OBSERVED：Seattle 当前全部 3 条已归档线索（12/13/14）经共同 CLI 实读固定字段，均无角色/电话/邮箱字面值。唯一生产项目新增 6 份真实原快照、3 条限定零结果回执；同 SQL 原样重跑及元数据回读相同，来源 350/v4、原父记录、路由/映射与 12 条既有联系人候选不变。三个实际 DB 回执均由程序核验；lead14 再正常两次 GET 返回 UNCHANGED_ARCHIVED/0 命令，12/13 未再作带回执的线上读取。详情/联系人栏/附件仍 NOT_RUN，未新增有效联系人，所有登记地区的完整流程未完成。见[本次真实归档](../../.scratch/discovery-task-150/empty-original-20261212.actual.json)。

### 2026-12-12 Austin 原申请、同地块地址与电话

OUR DESIGN：发现页的共享候选在 `private.discovery_leads`，原件在 `private.discovery_records`，人员渠道、证据和逐源回执分别在 `private.discovery_contact_candidates`、`private.discovery_contact_evidence`、`private.discovery_contact_searches`。公开读取走 `api.read_public_discovery_snapshot`，只有公司采纳后才通过现有业务入口生成 `app.opportunities` 和归因。缺少商务使用依据的原申请号码保留为 `PRIMARY_APPLICATION_RECORD`、`REVIEW_REQUIRED`、`UNASSESSED`。同一个申请人的同一个号码在两个栏目重复时保留两条字段定位和原始角色，只计一次电话。不同许可复用相同号码时不合并门店。

复跑使用工作区私有目录、只读登记快照和当前申请包。以下命令中的 SHA 均从单独核实的原件清单传入。每批不超过 50 个不同申请，基于本轮申请包可只取增量。回补历史申请时增加 `--archive "$scope" --archive-hash "$scope_hash"`，生成两个计划时同时指定 `--include-archived`。每步使用新输出路径。地址源只用于历史地块和完整地址核验，缺楼栋、单元不符或坐标冲突均不创建新商机。有明确完整地址和同地块但历史坐标为空时，保留缺失状态，使用本次 PR 的原始点位。

```sh
python3 scripts/contacts/review_permit_cohort.py --registry "$registry" --packet "$packet" --packet-hash "$packet_hash" --output "$original"
python3 scripts/contacts/austin_site_review.py --registry "$registry" --originals "$original" --original-hash "$original_response_hash" --output "$parcel"
args=(--registry "$registry" --packet "$packet" --packet-hash "$packet_hash" --scope "$scope" --scope-hash "$scope_hash" --original "$original" --original-hash "$original_manifest_hash" --parcel "$parcel" --parcel-hash "$parcel_manifest_hash")
python3 scripts/contacts/austin_pr_archive.py sites "${args[@]}" --output "$site_sql"
# After reviewing and applying the site plan, read fresh parent IDs from the official scope.
python3 scripts/contacts/austin_pr_archive.py roles "${args[@]}" --parents "$parents" --parents-hash "$parents_hash" --output "$role_sql"
```

这两个计划只生成本机私有 SQL。申请范围和关联前置读取分别用 [scope](../../.scratch/discovery-task-150/refresh-cohort-20261212.austin-scope.sql) 和 [parents](../../.scratch/discovery-task-150/refresh-cohort-20261212.check.sql)。执行前核对唯一项目、版本/配置、既有记录、actor、幂等键和预计增量，再逐项独立回读。未完成 portal 原件三面的申请不得借此开启外部补充或自动外联。

OBSERVED：[真实回读与重放证据](../../.scratch/discovery-task-150/refresh-cohort-20261212.actual.json) 记录本次源 330 的 10 份原件、地址核验源 353、6 个新增候选、7 条电话绑定与重复增量为零。2 个单位地址未完整匹配，只留原件。申请人是否能决定供应商、号码是否可达、招牌是否已申请仍待核对。匿名接口能读取新增候选，电话不对匿名用户公开。[原始字段目录](https://data.austintexas.gov/d/n8ck-xkda) 和 [历史签发地址字段](https://data.austintexas.gov/d/3syk-w9eu) 分别对应两个输入。

### 2026-12-12 Austin 招牌核验

OBSERVED：通过 [Austin 市招牌申请目录](https://data.austintexas.gov/d/8wgz-z8nv) 的登记版本 354 读取 8 条装修记录对应的门牌或 AMANDA 父编号。249 个宽筛结果中 9 个处于未完成或在审状态，全部缺父编号。结合街名、方向、楼栋、单元及位置后，3 条同址历史存在歧义，5 条在所查范围未匹配。这批查询未复查其他已签发许可表，也不能证明未选择供应商。旧证据保留在查询快照 213。[脱敏回读](../../.scratch/discovery-task-150/tx-sign-scope-20261212.actual.json) 包含公开接口与重复写入检查。

OUR DESIGN：先执行[限定读取](../../.scratch/discovery-task-150/tx-sign-scope-20261212.preflight.sql)，使用 `scripts/contacts/austin_sign_scope.py` 获取最多 25 条同城商机的招牌历史，再用 `scripts/contacts/austin_sign_archive.py` 按独立核准的快照和 HTTP 清单哈希生成私有 SQL。仅经范围和版本审查后执行。许可父编号、招牌类型、完整地址及可用坐标一致才能标记匹配。缺父编号的同址记录待核；已明确是不同单元的不计同店。结果过期、来源受限、截断、原始数据冲突或已匹配变成未匹配须重新审阅。本次结果只更新核验状态和证据，不更改装修申请日、供应商状态或删除商机。

### 2026-12-12 · 许可原件参考电话

OUR DESIGN：成员读取沿用原 RPC、活动成员校验和组织限制。除符合原规则的联系人，单列 `phoneReferences`，仅关联同一申请的原件电话、角色、来源和字段，不提供姓名或邮箱。Austin 的申请表号码按字段回查原始响应和门店，对外引用单条市政府详情页；Fargo 的许可详情和官网条款走精确域名配对。标记为 `REFERENCE_ONLY` 的电话在列表、详情和两类 CSV 按角色展示，不提升身份、采购权限、可达性或商机分，不进入项目预填或发信。原始许可字段的商务发布状态和库内禁止联系状态不改。对参考电话另按请求组织实际执行只读限制核查，明确禁止、未解限制、冲突、来源失效或无直接证据即隐藏。公开 RPC 不增加字段。若出现回归，使用新前滚迁移恢复 162 成员读取合同，保留档案和部署历史。

OBSERVED：近30天38条商机，研究数据在组织过滤前有2条商务电话与7条参考电话关联。后者为6条申请人、1条承包商，去重6个号码。使用脱敏重放和匿名读取分别核验，未模拟用户身份，真实成员的可见数仍取决于其组织限制。见[证据和测试范围](../../.scratch/discovery-task-150/phone-references-20261212.actual.json)。

## 2026-12-13 原件绑定与共同平台目录

OBSERVED：Fargo 当前原件 worker 已通过真实报表 Project 唯一 anchor → 固定详情 URL → 详情精确地址/unit 绑定；详情不重复 Project 编号时由两层重核的原报表证明支持，不放宽其它城市。当前原件中 GC 电话/邮箱复用既有候选，实际追加1原件、6证据、1搜索，重放0新增，不评分、不改 suppression/权限/采购状态。原Business Associated With字段保留在本次原件subjects中，不将其推断为经营方。见 [真实程序与回读](../../.scratch/discovery-task-150/fargo-primary-worker-20261213.md)。

OUR DESIGN：`hub_catalog_archive.py` 按登记父来源、地区、已审查官方root和原件manifest生成共同 ArcGIS Hub DCAT 目录及精确 DIRECTORY 路由。每个官方目录只注册1个 CATALOG，数据集引用不等于业务来源、联系人或新城市已接通；保持 DISCOVERED/REVIEW_REQUIRED。目录contactPoint不提取为门店联系人。读取遵守本次robots与真实间隔，403仍停止。

仅本目录元数据的大原始响应采用显式 `HTTP_RESPONSE_BODY_BASE64_GZIP_V1` JSONB：`body` 为 gzip 的 base64，`encoding=gzip`、`uncompressedBytes` 为原字节数，`rawHash/raw_hash` 均取未压缩HTTP原字节。`decode_record_body` 限制8MB、单成员/CRC/EOF/无尾随数据并核原hash。既有V1原件不改，业务原件解析器不将此目录记录当联系人；无新增物理列或迁移。后续观察只追加快照，目录配置不可变，需配置改变时新版本。

OBSERVED：source380/381 分别关联 Des Moines region31 和 Minneapolis region47，349项总目录元数据、6原快照和2路由均已写入并独立读回。6/6原hash，含2个gzip，初次各5行、原SQL和按DB身份恢复的刷新命令均零追加。商机总48不变、联系人新增0。见 [目录证据](../../.scratch/discovery-task-150/hub-catalog-20261213.md)。任务150全地区实际申请/门店/原件联系人链仍未完成。

## 2026-12-14 原件批次规划、既存回执与 Little Rock 研究入口

OUR DESIGN：`primary_batch_plan.py` 从当前DB来源/精确地区路由和不可变父绑定生成原件读取manifest；缺配方、权限或原地址证明分别待核，不套联系人30天截断。`primary_existing_receipt.py` 用真实已存原件、绑定查询回执及当前实际响应重新计算既有runner fingerprint；同bytes时保留旧actor/观察时间，避免重复归档漂移。没有改变原件唯一键或来源版本的不可变合同。

OBSERVED：实际48条输入为4可读、44条按原因待处理；4条实际读取成功，纽约3份与既存原件一致，真实回放均UNCHANGED_ARCHIVED/0重复命令，无新电话邮箱或数据库写入。Little Rock固定CLI从source9当前登记路由显式REVIEW读取，6HTTP/3页1137行、329许可；最终离线重放保留所有335原角色及行hash（包括被排除工程，不能视为目标门店联系人），14用途/字段待核。全源最新AppDate为12/4，未激活或接入ACTIVE扫描。详情链已精确绑定原号与完整地址，但餐饮卫生间工程不足以确认招牌需要；同店招牌/附件仍未读。此入口不是全国完成证明。程序、反例、真实DB前后相等及剩余门见[本轮证据](../../.scratch/discovery-task-150/primary-batch-little-rock-20261214.md)。

## 2026-12-20 原件地址证明与当前归档

OUR DESIGN：`primary_parent_site.py` 从不可变原body/hash、注册原版本、唯一记录号和固定原地址字段生成独立证明，不改父address列；批次及网络入口都验证完整父上下文和目标site/unit。新完整父元数据缺地址/unit键在联网前拒绝，旧minimal接口不视作DB证明。联系人不套30天窗口，未提供unit仍为NOT_PUBLISHED。

OBSERVED：当前48条计划中可执行原件读取4→10，6新增路径12HTTP均成功；NYC原5角色、Chicago原7角色、Seattle3条映射角色空，phone/email均0。NYC两份变更原件＋robots共4快照、2搜索已入库，raw218→222/search138→140；source222/lead48/candidate19及父/旧原件hash不变，重复SQL零追加。真实回执复用5条UNCHANGED_ARCHIVED；Chicago1条因旧capturedSource312/v2与当前346/v3须版本桥接，保留待核，不重写历史。原件详情/Contacts/附件仍未查完。Huntington/Missoula补查未建立商业装修扫描能力，不计新增覆盖。合同、真实读取/云回读/独立审查及剩余范围见[本轮证据](../../.scratch/discovery-task-150/parent-site-batch-20261220.md)。任务150全地区目标仍IN_PROGRESS。

## 2026-12-21 当前申请复扫

OBSERVED。当前注册表的 101 个目标地区只有 6 个具备 REVIEW 扫描配方，ACTIVE 为 0。按真实申请日 11/22–12/22 半开窗口，实际复扫 686 行、33 候选；LA 新增 6 条、NYC 新增 1 条及各自不可变申请快照，旧线索保留，原 SQL 重放零追加，匿名接口可读这 7 条。Austin 新申请的 2 个原角色和 2 个电话字段已作为同号原件归档，楼栋地址未核实，保持未绑定；NYC 新申请 3 原角色已直接归档，电话邮箱 0，不评分。NOLA 一条地址/坐标变化保留冲突，未推进检查点。原件详情、Contacts、附件及招牌/主体/外部补齐全链仍有缺口。实际范围、可重复程序及云端读回见[本轮证据](../../.scratch/discovery-task-150/current-candidates-20261221.md)。任务150保持 IN_PROGRESS。

## 2026-12-21 公开许可大附件归档

OBSERVED。New Orleans 线索 34 的公开申请附件原件 329 共 36 页、25.5 MB，完成内容地址化私有存储及 SHA-256 回读。实际追加 1 来源／1 路由／1 原件／2 工程师原字段电话／4 证据／1 回执，重复事务零增量。原字段沿 PRIMARY_APPLICATION_RECORD 直接归档，无置信度分。来源为市府公开 One Stop 详情页面明示附件。PDF 页码和原始角色可追溯，对外商务权限、可达性、采购权和 WhatsApp 同号仍待核。文件与电话值保留在私有后端。[完整证据](../../.scratch/discovery-task-150/nola-attachment-20261221.md)

## 2026-12-22 原图纸字段追加

OBSERVED。New Orleans 已归档完整原附件329在第一页标题栏另有(T)/(C)两个原文电话字段。本轮当前生产预检确认暂停前写入未执行后，独立复审并精确追加2候选、4证据、1回执，直接按PRIMARY_APPLICATION_RECORD归档，原件与父许可不变。值hash、候选键和页位置由独立回读逐字段核对，重复增量全0。仍保留专业标题栏原角色、UNKNOWN采购/可达与REVIEW_REQUIRED，未扩大成员或公开投影。纽约5候选的三源同BIN查询有2条历史命中，实际详情均为2017年且门牌不同，没有改为同店已申请。原始日期不随源刷新改变。固定脚本、真实云回读和剩余门见[本轮核验](../../.scratch/discovery-task-150/nola-primary-follow-20261222.md)。

## 2026-12-22 Wichita 固定原件查询入口

OBSERVED。来源38/v1报告恢复读取，但日期筛选是Issued between，首屏10条Received为空。新发现的MABCD官方公开查询路径复用DynamicPortal控件，历史BLD样本完成原号详情读取，实际申请日、完整地址、联系人栏与附件仍待核。用既有catalog端口将其登记为386/v1、CONTACT路由1和实际原字段映射4，DISCOVERED/REVIEW_REQUIRED、自动执行关闭；重复SQL零追加，候选55不变。固定原件路径、局限及可重复字节验证见[Wichita证据](../../.scratch/discovery-task-150/wichita-20261222.md)。同轮州级数据复核没有新增早期申请覆盖，见[州级边界](../../.scratch/discovery-task-150/state-source-20261222.md)。
