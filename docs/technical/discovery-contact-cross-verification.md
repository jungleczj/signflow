# 联系人交叉验证环节规范

OUR DESIGN；2026-12-05；状态 IN_REVIEW。把 `AGENTS.md`「商机与联系人发现规则」「如何确认联系人」落成可逐条验收的五环节流程。本规范不改变产品 UI、资格代码或数据库 schema，也不授权外联、付费或绕过访问控制。

## 适用范围与事实源

- 规则来源：`AGENTS.md` 第 55–67 行；表合同 `docs/technical/discovery-source-contact-archive.md`；四层证据链 `docs/research/2026-12-04-opportunity-contact-evidence-chain.md`；来源可行性 `docs/research/2026-12-04-contact-discovery-source-research.md`、社媒边界 `docs/research/2026-12-04-contact-discovery-social-research.md`。
- 事实源是 `private.discovery_*` 表（服务端专用、非 Data API、强制 RLS）。Excel/CSV 仅为导出。
- 证据标签保持原义：`OBSERVED/已观察`、`INFERRED/实现推断`、`OUR DESIGN/我们的设计`。不得把推断写成已观察事实，不得用分数替代事实。

## 核心原则

1. **先主体后人物**：许可租户/营业地点/销售税/DBA/企业登记 → 店名、经营公司或姓名 → 官网与社媒。物业业主、注册代理、设计师、RAS、总包、既有同址商家不得自动当作本次租户或采购人。
2. **四维独立判定**：身份可信、电话可达、采购权限、供应商是否已选分别判定；任一维未知保持 `UNKNOWN`，高分不能替代事实。
3. **逐源留痕**：每个 lead×渠道组合逐次保留 `FOUND/NOT_FOUND/UNAVAILABLE/NOT_ALLOWED/NOT_RUN/AMBIGUOUS`；未查不是零结果，`FOUND` 必须挂证据记录且结果数大于零。
4. **独立证据才计数**：镜像/转载不算独立佐证；同一 TDLR 页的三字段是一个来源；官网店址不是个人电话验证。
5. **不越界**：不猜邮箱、不把平台 HTML 示例号码当联系人、不外联、不付费、不绕过登录/robots/验证码/速率限制；公开商务总机与个人直联分开。

## 五个环节

| 环节               | 动作                                                              | 必留证据                                                                                     | 通过条件                                                      |
| ------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1 找主体           | 沿固定渠道锁定本次经营实体；主体检索不受装修信号 30 天截断限制    | 来源记录 ID、URL、UTC 观察时间、内容 hash、许可                                              | 有可追溯的经营实体名与角色；历史注册/同址单独出现不算本次入驻 |
| 2 门店匹配         | 校验店名/门牌/街道/城市/邮编/单元一致；多候选与单元冲突保留待核验 | 匹配字段与来源原文；冲突说明                                                                 | 主体与门店指向同一地点；模糊或冲突不得放宽成确定联系人        |
| 3 多渠道逐项查找   | 按既定目录逐渠道查找，逐次记录真实结果                            | `contact_searches`：search_key、outcome、checked_at、result_count、notes、evidence_record_id | 每个渠道有真实 outcome；`FOUND` 挂证据；失败分列原因          |
| 4 证据去重与独立性 | 汇总去重，按门店匹配、身份/角色、渠道出处、独立性评估             | `contact_evidence`：claim_type、first_party、independence_key、rationale                     | 独立来源才叠加置信度；镜像/示例值剔除；冲突保留               |
| 5 四维判定与绑定   | 身份、可达、采购权限、供应商状态分别判定后绑定商机                | `contact_candidates` 各状态字段与对应 record 引用                                            | 无充分交叉证据不发布真实联系人；suppression 硬拦截            |

## 数据合同映射

| 环节 | 表                             | 关键字段                                                                                                                                                       |
| ---- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3    | `discovery_contact_searches`   | outcome 枚举、checked_at、`FOUND` 需 evidence_record_id 且 result_count>0                                                                                      |
| 4    | `discovery_contact_evidence`   | unique(candidate_id, record_id, claim_type)；independence_key 标识独立来源                                                                                     |
| 5    | `discovery_contact_candidates` | identity_status / reachability / authority_status / buyer_authority / confidence_level；无记录不得标 VERIFIED；`buyer_authority = authority_status` 为库级约束 |

`FOUND` 与 `NOT_FOUND` 只表示在所查来源内的结果，附带观察时间、查询范围与延迟；不等于未申请、未选供应商。

## 四维判定规则（OUR DESIGN）

- **身份可信**：具名主体 + 当前门店/角色证据 + 独立来源。单一来源即使 `identity_status=VERIFIED` 也不进入真实 Contacts。
- **电话可达**：仅有公示号码不升级；需可达性证据，否则 `UNKNOWN`。总机不等于本人直线。
- **采购权限**：须本人或授权公司明确确认对本次招牌采购负责；无直接证据保持 `UNKNOWN`。
- **供应商是否已选**：须公开有效询价/招标或对方确认；刚申请许可、缺联系人、分数高均不足。

## 发布硬门

多个渠道汇总候选并比较，独立身份与联系方式均有充分交叉证据、无冲突、最高唯一才发布真实联系人。0 个合格则 0 个真实联系人。人工接受前不标 DONE。公开档案不授权真实外联、自动建项目或客户数据访问；租户采用须走现有 org/actor/idempotency、active membership、RLS 与 suppression 合同。

## 验收条目

1. 每个 lead×渠道有真实 outcome；`NOT_RUN` 数与实际执行记录一致，未被伪装成零结果。
2. 每个 `FOUND` 有 evidence_record_id、result_count>0、原页 URL 与内容 hash。
3. 每条联系方式有多条独立证据；镜像/转载/示例号码不计入独立佐证。
4. 四维状态分别判定；无证据维保持 UNKNOWN；库级约束（buyer_authority=authority_status、VERIFIED 需 record）未被绕过。
5. 采购权限与供应商状态无证据时全部 UNKNOWN；无外联、付费、登录绕过或 PII 进入源码/fixture/日志。
6. 定向验证在当前 diff 上记录命令、退出状态与产物路径；未完成项保留 owner、影响、解除条件与下一验证动作。

## 当前实例状态（OBSERVED，2026-12-05）

- Austin 两条早期线索：Muse Coffee（1212 E 7th Unit 101，TABS2027003554）与 4410 William Cannon（2026-156125 PR）。两条均为「所查公开源内未匹配到招牌记录」，不是供应商未定的证明。
- Muse 已归档：TDLR TENANT具名租户（政府源）与开店采访中同名owner（独立新闻源），官网佐证新店地址；身份交叉成立，采购权限、电话可达与供应商选择仍UNKNOWN。
- 4410 旧同址销售税经营者（Genesis Car Sales、Honduras Food Dos 等）与 2026 新餐厅无独立关联，未绑定本次租户或联系人。
- 数据库实测：2 leads、27 contact 路径、52 次查找（46 NOT_RUN / 6 已查）、1 候选、4 证据。本规范与逐源回填的进展见 `private/discovery-contact-review-20261205/` 与来源注册表合同 `.scratch/us-source-registry-20261205/contract.md`。

阶段最高 IN_REVIEW；逐源执行器与租户/页面接入未在本轮完成，不宣称自动多渠道覆盖或真实联系人已发布。

## 2026-12-06 续轮实测与规则版本

上述12/5状态为历史快照。当前[ADR-0015](../adr/0015-authoritative-contact-cross-verification.md)定义contact-multisource-v2：两组独立身份＋两组独立联系方式，无冲突、可信原始主来源、合格候选最高唯一，再过组织suppression。可信主来源可以是商户第一方或精确官方原始TENANT电话；物业OWNER、RAS、设计师不替代经营者。分数是证据充分程度排序，非成功率、可达性或采购概率。

OBSERVED：Muse电话在TDLR具名租户与Roadtrippers/Yelp衍生品牌商家页同号；独立原采访确认同名经营者，并把现有truck与新店关联。采访原文与其转载只算一组；各Yelp镜像也只算一组，目录不是个人专线证据。数据库实际2候选比较后，个人候选为唯一合格最高，现有成员RPC返回1联系人；官网品牌邮箱仍为候选，非人物直邮。电话可达、招牌采购权限与供应商选择全部未知；不称已确认买方。4410仍未锁定本次新餐厅经营者，不能冒用旧同址商家。

实际部署规则的只读合同验证双源正例、去掉目录后单源拒绝、镜像两种去重、无可信主来源拒绝、冲突拒绝、最高同分拒绝；成员认证与跨组织拒绝保持通过。匿名页面contacts恒空。完整当前计数和证据见 `.scratch/us-source-registry-20261206/contact-final-readback.json`、`two-lead-flow-report.md`；状态IN_REVIEW，CONTACT-1/2/3未因单个正例标DONE。没有付费、外联或自动全国来源执行器。

继续穿测修正（OBSERVED）：真实Postgres DTO中的observedAt含微秒与+00:00，归档mapper原可接受，但下游Contacts仅接受毫秒Z，曾导致实际表格投影0条。已在联系人证据边界规范化同一UTC instant，原始records保持精确值/hash；失败回归→通过。真实DTO经production mapper、Contacts读取、表格文本渲染和CSV现均1条（member-projection-live.json），没有把真实值复制入fixture或保存HTML/CSV。仅有SQL返回一条不足以声称用户侧链路通过，此回归覆盖该边界。

4410又按三个官方固定身份源查询：食品检查、工业排污permittee、食品许可关联环保合规名录。前两者所查范围无记录，第三者同址Mobile Food属于歧义线索，未建立2026餐厅关联，不认定新租户。ABC公开详情被Incapsula访问防护拦截，登记NOT_ALLOWED/PAUSED且不读取附件。新四来源/八查找状态实际入库；raw23全部hash有效。仍缺4410的新经营者与其多源联系人，未把来源数量增长等同买方验证完成。

## 新目录渠道的读取合同

OUR DESIGN：通过数据库 `contact-multisource-v2` 的新渠道不需要逐网站修改前端白名单。归档读取保留原始source key、claim type、first-party、source family、independence key、URL、观察时间、hash和读取许可；`archive.catalog_source`只是内部投影分类。缺失这些字段、非v2、无可信联系方式主来源、两组身份/联系方式不成立、同一上游镜像或许可来源域不一致，仍拒绝投影。组织suppression与匿名不返回contacts的数据库门保持原样。

BUSINESS_CHANNEL没有人物姓名时，Contacts保持`name=null`；不得把店名当个人名或把门店电话叫本人直线。Project预填使用“商家名 (business contact)”并在现有notes说明采购权限未确认，保存原始联系方式与来源URL；不自动建立Project或发送消息。

现有已部署RPC没有输出`candidate_kind`，因此本次商务候选保存`display_name=null`，与既有DTO推断合同一致；不能把非空商家展示名冒充人物。更完整的类型透出需要独立审查的前滚schema，不因本轮读取修复绕过迁移门。

OBSERVED（2026-12-06）：Music City Thrift、3780 Nolensville Pike的[官方门店查询](https://buythrift.com/stores/)与[独立商家目录](https://www.thriftstores.net/store/9573/music-city-thrift/)公示同址同号。官方页发布的无需凭据/nonce的公开门店查询GET实读后归档；未调用Google地图key、登录接口或探测WhatsApp账户。两组IDENTITY、两组CONTACT_VALUE、第一方主来源，ROLE为0，实际数据库v2得90分并为该lead唯一合格最高。新目录渠道进入catalog为DISCOVERED，未自动ACTIVE。原始四份响应与两次FOUND查询保存在私有档案；仅发布商务门店渠道，人物、采购权限、电话可达性与供应商选择没有因此升级。

真实两地区成员DTO→production mapper→Contacts文字渲染/CSV→Project字段/命令投影保留1名人物与1个商务渠道。证据：`.scratch/discovery-task-150/music-city-contact-readback.json`、`music-city-member-projection-live.json`；没有保存含真实联系方式的HTML/CSV、没有浏览器OAuth/真实Project写入证明。上述旧日期计数保留为历史观察，不作为最新总数。
