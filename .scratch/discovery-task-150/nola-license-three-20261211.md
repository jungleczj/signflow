# NOLA 固定营业执照渠道三地址核验

OBSERVED / 2026-12-11。本包只新增纯字段解析器与合成测试、专属证据族及私有捕获目录；未改待审 `nola_public_search`、共享程序、台账、Git、DB、来源状态或 UI。Root 负责集成、唯一台账和本地 commit。

## 实际检索与复用

固定来源是官方 Occupational Business Licenses，Socrata dataset `hjcd-grvu`。旧 metadata、robots 和原始查询响应均已存在；本轮先核原字节 hash，再比较既有 packet 中三条原件地址。旧原始响应4行已覆盖两个地址，因此不重复读取它们，也不把旧观察时间改成现在。

| 原件 recordId | 固定来源检查 | 许可历史记录 | 公开商务电话字段候选 |
|---|---|---:|---:|
| 1125714 | 新 exact address + 官方 streetnumber/streetname 查询均 HTTP200 空数组 | 0 | 0 |
| 1125686 | 复用原先已保存的同地址响应，原hash与观察时间保留 | 3 | 2 |
| 1127554 | 复用原先已保存的同地址响应，原hash与观察时间保留 | 1 | 1 |

OBSERVED：新请求实际3/5：当前 robots200、缺失地址精确查询200、官方街道字段补查200。查询 `$limit=100`，只选择必要字段，没有对主体/营业历史施加30天截断，也没有请求邮箱不存在字段。没有401/403/429、重定向、登录、验证码或重试；未使用 AI 搜索。三个查询响应都完整、hash可回读；空结果只表示这两个已记录查询中未匹配，不等于商家或执照不存在。

两个已覆盖地址的来源观察时间为2026-12-09，结果仍是历史快照。新 checkedAt 仅表示本轮核对时间；每条派生许可结果保留其原URL、HTTP、UTC、raw hash、原响应 `$[index]` selector 与 source license number。安全结果只输出计数、日期、状态与hash；所有名称、ownername和电话值仅在私有目录。

## 联系人与身份边界

OBSERVED：4个历史许可记录中有3个电话字段，去重后为3个不同号码值。该数量不是3个采购人，也不是3条已验证可联系关系。电话只来自固定 `phonenumber` 字段，绑定原许可的 BUSINESS_SUBJECT；不把该号码归属推给 `ownername` 记载的人，也不猜邮箱。

OUR DESIGN：官方许可的 businessname 作为来源记载的 BUSINESS_SUBJECT；ownername 仅保留 `SOURCE_LICENSE_OWNERNAME_ONLY`，不提升为本次装修业主、租户或采购角色。businessstartdate 原文与可解析日期均保留；历史日期或同址不足以证明本次入驻。当前3条机会的租户绑定、采购权限、可达性和供应商选择均 UNKNOWN。所有电话仍为 `EXTERNAL_MULTISOURCE / CANDIDATE_NOT_VERIFIED`，没有计算 confidence、清除suppression或发布。

原始查询没有选择的字段分别保留 `NOT_RUN_FIELD_NOT_SELECTED`；不能把 owner/suite/direction等未选择字段误称为空。源地址匹配也没有证明 unit，因此保留 `ADDRESS_MATCH_UNIT_NOT_PROVEN`，同址多租户与历史经营者仍待核。解析器对明确suite冲突标 UNIT_CONFLICT，阻止电话候选提升；来源本身未给明确单元不能静默选择商家。

目前全部4行和3电话仅属同一个官方许可发布者证据组；不能把多张历史license或同源数据重复计为独立佐证。尚未执行本次经营主体的独立当前门店/角色比较；WhatsApp、LinkedIn均 NOT_RUN，不构造wa.me，不宣称号码可达或账号存在。原 OneStop 附件仍为 NOT_RUN_INCOMPLETE_DOCUMENT，此不同固定渠道没有改变该状态或制造“原件/外部已穷尽”结论。

## 程序与验证

新增 `scripts/contacts/nola_license_fields.py` 为纯解析器；`parse_nola_license` 只读取已核 metadata 固定字段，保留原电话格式、姓名角色出处、历史时间与不确定状态。没有网络、DB、分数、外联或模型调用。

OBSERVED：6项合成测试实现前因缺能力失败（10个含subtest的断言），实现后全部通过；覆盖历史日期不截断、电话不冒充owner号码、suite冲突、异址不提升、任意phone/email键不读取、占位和错误identity。当前完整 contacts suite 通过，精确数量/退出状态见[定向日志](./nola-license-three-20261211.targeted.txt)、[完整日志](./nola-license-three-20261211.contacts.txt)及[验证JSON](./nola-license-three-20261211.verification.json)。本地复跑命令：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nola-license-three-20261211.verify.py`。

OBSERVED：3个新响应byte hash、原4行hash与selector、真实值不进入源码/安全证据、Python语法/尾空白与私有文件0600门通过。私有结果 `private/discovery-contact-review-20261205/task150-nola-license-three-20261211/result.private.json`。在线harness存在目录即拒绝重开，不为演示再次发请求；本轮许可渠道未用的2次额度不扩展为新来源或反复尝试。

未闭合 owner Root / Discovery identity owner：先核这3个号码所对应的许可商家是否与本次实际装修经营者有关，再按既有固定渠道逐项查官网/社媒和独立证据；WhatsApp须商家公示、LinkedIn角色和电话归属分开核验。未通过独立来源比较、唯一候选与组织suppression门前不发布联系人，不把许可原件直接当本次许可申请的 PRIMARY_APPLICATION_RECORD。本包未执行DB、Git、分支、push、外联或付费调用。
