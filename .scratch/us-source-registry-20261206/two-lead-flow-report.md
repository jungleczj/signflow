# 两条 Austin 线索与页面字段穿测 · 2026-12-06

状态 **IN_REVIEW**，Owner Codex；OBSERVED 为实际来源/数据库/浏览器结果，OUR DESIGN 为确定性筛选与联系人发布规则。本报告汇总本轮最终快照，不替代唯一任务台账（20261205/contract.md），不代表已找到两名确定的招牌采购人。

## 当前实际结果

| 环节       | 4410 E William Cannon           | Muse Coffee / 1212 E 7th Unit 101                                           |
| ---------- | ------------------------------- | --------------------------------------------------------------------------- |
| 原始申请   | 2026-156125 PR，12/2，In Review | 2026-147857 PR，11/10，Prerequisite Review Approved                         |
| 商铺用途   | 办公室改1152sf餐厅              | 原办公用途空间改约1300sf咖啡店                                              |
| 招牌排查   | 两个所查公开源无同址/单元匹配   | 两个所查公开源无同址/单元匹配                                               |
| 本次经营者 | 未知；不绑定旧同址税务经营者    | 官方具名TENANT＋独立开店采访同名owner＋官网新店地址                         |
| 号码核验   | 没有可确认的本次经营者电话      | 政府原始电话与独立目录唯一tel链接同号；属于品牌公开业务电话，不宣称个人直线 |
| 候选比较   | 0候选                           | 个人候选唯一合格最高；官网品牌邮箱仍是未核验BUSINESS_CHANNEL候选            |
| 页面事实   | 官方坐标、78744、许可/行业/范围 | 官方坐标、官网、报道开业预期；邮编冲突保留空值和说明                        |
| 未证实事项 | 新租户、采购权限、供应商选择    | 电话可达、招牌采购权限、供应商选择                                          |

所查招牌源为8wgz-z8nv与3syk-w9eu；本轮限定地址/单元的结果均未触及500条上限。未匹配只表示当前查询范围的负向结果，不能证明从未申请或供应商未选。许可申请日是来源日期，不用采集/更新时间把旧信号变新。

## 可复核公开源

- [4410官方PR](https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13812621)、[Muse官方PR](https://data.austintexas.gov/resource/n8ck-xkda.json?folderrsn=13803182)。完整实际原始请求、hash和观察时刻保存在受限快照与去敏manifest。
- [Muse TDLR TABS2027003554](https://www.tdlr.texas.gov/TABS/Projects/TABS2027003554)：同单元、用途、具名TENANT与电话；OWNER不冒充经营者。
- [品牌官网](https://www.brewedatmuse.com/)：新店地址；[报道转载](https://www.whatsopening.com/opening/muse-coffee-austin-tx)引用原始经营者采访，预期late February or early March 2027。开业预期不是确定日期，也不是TDLR施工完成日。
- [原始采访](https://whatnow.com/austin/restaurants/muse-coffee-plans-first-brick-and-mortar-cafe/)直连HTTP403，仅索引可读；没有伪造原始HTML归档。原采访和转载按同一个WHATNOW:ORIGINAL-INTERVIEW独立组计数。
- [Roadtrippers商家页](https://maps.roadtrippers.com/us/austin-tx/food-drink/muse-coffee-truck)：HTTP200，唯一电话链接、品牌域名、现有truck地点交叉一致。Yelp衍生页与Yelp/Yahoo镜像算同一组。报道将旧truck与新店关联，不把二者地点混为一谈。
- Instagram与Linktree按robots记录NOT_ALLOWED，没有绕过。4410新餐厅不能用旧地址商家替代。

## 数据库、前端与核验规则

OBSERVED：已审查并remote dry-run后前滚20261206020000（schema156业务字段）与20261206030000（schema157联系人可信原始来源）。每次只包含本轮单条迁移，120条既有历史核对无漂移，五条无关本地迁移排除。唯一项目cqgahycxekkmjgowwldo。原快照不可变，字段按record FK归因；没有覆盖旧迁移、Auth/租户/Project写或外联。

字段：许可号/类型/work class/subtype/status/source agency、完整scope、行业、城市/州/ZIP及冲突说明、官方坐标、官网、带来源的报道开业预期。Muse父地址ZIP78702与TDLR单元78701冲突，规范化postal_code=NULL；不静默选值。优先级61/59来自已有phase1-v2，非联系人置信度或采购概率。未为未知可达性加分；距离仍未提供。浏览器使用单独scoring公开入口，已修复根入口带入Node crypto造成的客户端编译问题。

OUR DESIGN/contact-multisource-v2：至少2独立身份＋2独立联系方式，无冲突，可信原始联系方式，合格候选唯一最高，再过组织suppression。可信主证据为商户第一方或精确原始官方TENANT电话，参见ADR-0015；不把政府写成商户第一方。Muse个人2身份/2联系方式/1角色、证据充分度100（非概率）；品牌邮箱1身份/1联系方式、50且未通过。人工源资格审查只从UNASSESSED升级，无已禁止标记被清除；组织禁止联系仍每次读取生效。

最新去敏读回contact-final-readback.json：2 leads、2 candidates、10证据关联、23原始records，rawHashesValid=true；候选2/合格1/唯一最高1/withheld0，实际现有成员读取1联系人。匿名contacts=0保持既有公开授权边界。采购权限、可达性与供应商选择均未升级。

## 当前 diff 验证

| 命令或检查                                                    | 结果与产物                                                                                                    |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| node scripts/db/generate-schema-migration.mjs（两次机械生成） | 0；仅156/157各自前滚，已部署                                                                                  |
| supabase db push --dry-run / --linked --yes（分两次）         | 均0；field/contact-migration-preflight.json、contact-dry-run.txt、contact-migration-push.txt                  |
| 范围化字段/目录证据DML                                        | 0；私有SQL+hash manifest，仅两lead key/一候选；无租户或外联                                                   |
| supabase db query：discovery_storefront_fields.contract.sql   | PASS；storefront-fields-cloud-contract.json                                                                   |
| supabase db query：discovery_contact_authority.contract.sql   | PASS；实际部署CTE＋真实存量证据，单源、两种镜像、非权威原始、冲突和同分均拒绝；无fixture入库                  |
| supabase db query：discovery_archive_read.contract.sql        | PASS；member-v2-cloud-contract.json，检查了现有未授权组织、无登录及直接表拒绝；不是浏览器OAuth验收            |
| ../../node_modules/.bin/vitest run（apps/web）                | 0；274文件/2582测试通过，4项既有显式cloud/temp门未启用，日志/private/tmp/signflow-discovery-fields-vitest.log |
| ../../node_modules/.bin/tsc --noEmit（apps/web）              | 0；曾发现verification.state类型未收窄，已修正后全量编译通过                                                   |
| 定向eslint / prettier / migration validator / Python编译      | 0；定向静态schema检查2项通过；最终格式与diff复核见本轮verification记录                                        |
| node check-storefront-fields-ui.mjs                           | 0；storefront-fields-ui.json：真实业务API无mock，两卡片、两地图点、详情来源、CSV2行                           |
| 五视口、键盘、焦点、Reduced Motion                            | 1440×900/1280×720/768×1024/390×844/360×800，无横向溢出/console/page error；桌面与手机图已人工查看             |

四项未启用测试为manual-cloud-isolation-gate.cloud、live-source-pipeline.cloud、mockup-real-verification.temp、mockup-review-recovery.temp；没有删除或放宽测试。真实联系人不进入截图、保留CSV、源码或fixture。

最终格式/归属审查见verification-final.json：两组schema机械组合与已部署migration逐字节一致，14个本轮文件无空白错误，定向Prettier与tracked diff检查通过。安全顾问只读检查退出0、0 ERROR、36 WARN；本轮既有公开只读snapshot的anon/authenticated SECURITY DEFINER提醒属于已明确授权的公开字段白名单入口，不在本轮扩大授权，匿名联系人/原始payload/租户数据拒绝测试已通过。其余既有函数及密码泄露防护提醒不在本轮改动范围，保留供Security Owner另审，不称全库零警告。本轮普通消息无编号，按AGENTS不新建任务项/本地任务提交，未push。

## 未闭合事项

- Owner Codex/数据负责人：4410本次新租户和有效业务联系方式；影响是该条没有采购联系人。解除条件为具名经营者＋多源同店/渠道证据；下一验证继续本次入驻官方资料，不重复绑定旧商家。
- Owner Codex/Product Owner：实际采购职责、号码可达及供应商窗口未确认；影响是不能称已确认买方或自动外联。需独立直接证据后再升级，当前无自动发送。
- Owner Product Owner：现有UI可见字段验收，当前最高IN_REVIEW；真实浏览器成员OAuth旅程未由本轮代替登录验证。成员数据库角色契约已通过。
- 全国全量城市覆盖DEFERRED，只在20261205/contract.md维护。当前50州＋DC入口、50州代表市/县内容核验、115许可相关入口、29联系人/身份路径（含地址参照），自动启用来源0；不是全国全量申请数据或自动采集。

当前只完成本轮字段链和一个联系人多源正例。CONTACT-1/2/3保持IN_PROGRESS，阶段IN_REVIEW，Follow-ups与采用为租户Opportunity写功能未启动。

## 继续穿测：真实联系人显示与4410补充来源

OBSERVED：真实成员RPC返回1条只是上一轮的数据库证明，继续运行生产Contacts投影时确实得到0条。根因是PostgreSQL observedAt为微秒/+00:00，而通用Contact契约只接受毫秒UTC Z。先新增失败回归，再仅在readContactProvenance边界规范化同一instant；原始DB快照和其精确时间/hash未改，其他安全校验未放宽。195项定向测试及随后全量2583项通过。原说明中的2582为上一轮快照，不代表这一缺陷当时已通过真实Contacts穿测。

node .scratch/us-source-registry-20261206/check-member-projection-live.cjs 退出0：实际私有捕获的RPC DTO→生产归档mapper→生产Contact reader→ContactsPanel文字渲染→contactsToCsv，2商机/1联系人/CSV1行，名称、电话与交叉核验标识保留。样式模块在此文本合同中仅返回类名，不用于证明布局；浏览器公开五视口另由真实API脚本验证。本机Typescript转译钩子无需新增依赖，首次临时Vite路径不可用已换成此直接合同；不是浏览器真实OAuth旅程，也没有假造用户会话。真实HTML/CSV不落盘，私有DTO目录0700、文件0600且gitignored。

4410补查三个官方身份来源：ecmv-9xxi食品检查和ux64-t7is工业用户名录在有界地址查询中无记录；vpcu-8r94食品许可关联环保合规名录查到同址Mobile Food，未关联本次2026餐厅，故AMBIGUOUS。ABC详情HTTP200实为Incapsula访问防护，不是许可内容，登记NOT_ALLOWED/PAUSED并停止，未绕过或假存为PUBLIC_READ。四个固定来源、三个可读查询的raw与八条lead×source状态已幂等归档（两个NOT_FOUND、一个AMBIGUOUS、一个NOT_ALLOWED、Muse四个NOT_RUN）。实际读回official-identity-readback.json：raw23/hash全有效、候选2/证据10、Cannon身份UNKNOWN/候选0。官方目录仅是经营身份补充，不当作新装修或实际采购人证据。

本轮命令：apps/web vitest run退出0（274文件/2583通过/4既有显式门未开启，日志/private/tmp/signflow-discovery-contacts-live-vitest.log）；tsc --noEmit及定向eslint退出0；Python归档脚本编译0，限定DML0，官方身份回读0；公开页面真实API/五视口回归0；定向Prettier0。连续两条有效买方链仍未完成，4410经营者缺失是当前核心阻断；若负责人能正常打开官方详情，已异步请求仅提供Business/Tenant商户名，尚无答复，不将等待时间视为答案。当前续轮有实际代码/数据/证据进展，goal仍active，未达到blocked连续三轮门。

## 最后续轮：公开GIS替代路径与阻断审计

OBSERVED：新增核对独立公开Geocortex/ArcGIS方法，未触碰受防护ABC或执行无界查询。AmandaFolder未声明过滤参数，未调用其无界search；ReviewCases/15已知两PR对照、物业号、街址均0；SearchTables/2同样未返回已知PR，且DataLinks为空。不能用该来源的空结果升级“没有申请”。公开邮寄联系人表仅业主邮寄资料，无本次tenant/商务电话字段，未查询。该路径未产生可用的新租户证据，不注册为工作联系人来源。完整URL/hash/时间与字段范围见geocortex-public-path-audit.json及受限原始文件。

当前云端只读回查仍2leads/2candidates/唯一最高1/成员联系人1，raw23全hash有效，采购权限/供应商状态未知。目标完成审计见goal-completion-blocked-audit.json：两条当前经营者与多源联系人要求未全满足，不能由Muse一条成功替代。4410同一身份缺口已连续三轮存在，替代公开路径也未提供直接证据；异步请求Business/Tenant商户名仍未收到。当前无可安全完成该真值关联的现成路径，需新公开材料或负责人能读取的本次经营者字段后继续。CONTACT-1/2/3当前验证范围标BLOCKED；不代表系统所有功能停止，也不表示所有互联网来源永久不可用。未宣布DONE，未使用物业/旧商家填假结果。
