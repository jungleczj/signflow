# 已签发装修来源范围审查 — 2026-12-12

**结论：确有类型门，也有一个已充分实证的 Chicago 待核验例子；但不能据此把所有已签发来源接入早期申请流。** 当前代码拒绝 `ISSUED_PERMIT`，即使记录带申请事件日期和真实门店装修。仓库已有 Chicago 候选归档说明“已签发”并非产品层面的全面禁用条件。不过 Chicago 日期实际是开始审查申请，不能改称首次提交/Filed；若严格要求首次提交日，现有审查证据中没有同时满足全部条件的第二城市，也没有一个可无条件宣称完成的首次提交路径。

OBSERVED / 本包只读代码、所给数据库元数据快照和既有私有缓存。只写本报告及同名JSON；没有网络、数据库查询/写入、代码/台账/Git/来源类型修改。Root负责后续集成。没有为增加候选数放宽店铺、招牌或日期条件。

## 用户意图与现合同

[AGENTS.md:58](../../AGENTS.md#L58) 要求优先近30天真实装修申请、明确实体门店用途，排除住宅、纯维修、非店铺办公室及不明租户壳体。[相邻规则](../../AGENTS.md#L59) 明确：招牌需求未知可保留候选，明确无需招牌不能当有效招牌商机；同店已申请招牌只降分保留，不能推断供应商已选。申请年龄不能由新签发/抓取/更新时间刷新；同址同单元核查包含待审记录。

INFERRED / 这些规则没有禁止“真实近期申请、后来已签发”的装修证据作为**待核验候选**。签发施工许可不证明已完工、已开业、招牌已安装或供应商已选。它也不增加待审申请覆盖，更不能绕过具体招牌需求、适用性和豁免核验。本审查不新增数值降分规则；“较低优先级”是范围建议，不是已经实现的新评分。

OBSERVED / [数据库source-kind合同](../../supabase/schemas/149_discovery_source_contacts.sql) 区分 APPLICATION 与 ISSUED_PERMIT；既有 Chicago 归档保留后者。通用 APPLICATIONS 扫描/检查点则是更窄的实现合同。不能为了复用扫描器把 issued 来源改名为 APPLICATION，或把 issued 子集当成完整申请生命周期。

## 实际类型门，以及被它遮住的后续缺口

| 位置                                                | 当前行为                                                                         | 本次只读实际探针                                                       |
| --------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `fixed_source_scan.py:36–37` 的 `registered_source` | 最新来源必须 kind=APPLICATION，随后才查最新DISCOVER路由、scanRecipe和id/date映射 | Chicago312/v2、NOLA305/v2均抛 `SOURCE_REGISTRY_APPLICATION_REQUIRED`   |
| `city_readiness.py:132–133`                         | issued直接产生 `ISSUED_ONLY_SOURCE`，行动为 FIND_APPLICATION_SOURCE              | Chicago任务不可执行，显示理由仅此项；NOLA另有 DISCOVERY_ROUTE_REQUIRED |
| `source_dispatch.py:39`                             | issued直接拒绝                                                                   | Chicago现有纯分类器没有进入共同RULES                                   |
| `discovery_archive_packet.py:132`                   | 复用 `registered_source`                                                         | 通用重放归档包也继承这道门                                             |
| `fixed_source_scan.py:66`                           | 配方stream只接受APPLICATIONS                                                     | 不能直接给 issued 子集使用原申请检查点语义                             |

现有 `test_fixed_source_scan.py` 和 `test_city_readiness.py` 明确测试了这种拒绝，因此它是当前刻意的早期申请流保护门，不能仅凭本审查称为缺陷。

**不是“只改kind就可以运行”。** 所给快照的Chicago还有scanRecipe缺失、共同RULES未接线等后续门；NOLA没有DISCOVER路由，也没有该issued结构的店铺分类合同。类型门提前返回，当前队列并未列出所有后续缺口。本文没有绕过任何门或改代码。

## 最充分例子：Chicago，已有候选，不是新增覆盖

OBSERVED / 所给 `source-config-after-nyc-v4-20261211.json` 的最新Chicago记录为 **312/v2，ISSUED_PERMIT，PUBLIC_READ，VERIFIED**，已有DISCOVER和SIGN_EXCLUSION路由。其映射包含 `application_start_date → applied_on`、`issue_date → issued_on`、原始scope和permit ID。后续[原件交付证据](./chicago-primary-delivery-20261211.json) 记录追加346/v3，仍保留ISSUED_PERMIT；该后续版本不在本次指定快照中，不能把旧快照冒充最新云状态。

日期语义必须修正得足够精确：缓存官方schema的 `APPLICATION_START_DATE` 说明为**城市开始审查许可申请的日期**，不是明确的首次Submitted/Filed。`ISSUE_DATE` 对大多数许可还表示可签发但待缴费的日期，不能等同施工完成。现仓库接受的 `SOURCE_APPLICATION_START_DAY` 是这个原生申请事件标签；若准入要求首次提交的30天年龄，必须继续待核验，不能把开始审查日悄悄改成提交日。

本次离线实测只使用原字节，不读取联系人值到报告：

- 2026-12-06保存的店铺关键词查询，count=11、实际11行、limit100；count与原行hash均校验。它只对当时 `[2026-11-07,2026-12-07)` 的关键词范围完整，不是全城覆盖。
- 按本次30个名义日 `[2026-11-12,2026-12-12)` 重放**现有** `chicago-initial-storefront-v1`，仍得到1条原记录：申请审查开始日2026-11-12，签发字段日2026-11-16。原scope支持首层新餐厅租户内部改造，非仅关键词命中、纯维修或不明壳体。
- 这是已归档lead11，**新增候选/商机均0**。日期处于窗口下边界，后续不能靠重新抓取或签发更新时间延长资格。
- 2026-12-11一次既有合法HTTP200原件精确读取有1行；本次校验其raw hash、permit ID、申请/签发日期和地址组成与原11行一致。该精确读取不补齐12月7日至12日的城市查询尾部，也未重读完整scope/状态。
- 该原件保存7个角色字段事实，phone/email字段0；不等于7位采购人。本文没有输出姓名、电话、邮箱或业务联系值，也没有把原件读取误作Details/Contacts/附件完成。

已有允许访问证据包括312/v2的PUBLIC_READ、缓存City条款/免责声明审查、2026-12-11实际robots200和精确记录200。既有[Chicago交付报告](./chicago-reviewed-summary.md) 记录了仅为此来源通知获准的Evidence/CSV说明；本审查不赋予新许可或重试历史拒绝路径。

同店招牌仍待核验：已存同址issued-sign查询3行是历史楼栋记录，不能等同本租户；pending-sign覆盖未证明，保留AMBIGUOUS。即使未来确认本店已申请招牌，也只降分保留，不能排除。具体招牌需求、当地许可/豁免、现经营主体、精确单元、采购权限和供应商状态未因此解决。

## 为什么不凑第二城市

**NOLA305/v2：有最明确的提交日期，却缺店铺用途证据。** 官方缓存schema明确 `filingdate` 是向Safety & Permits提交申请的时间，区别于 `issuedate`；来源PUBLIC_READ/CC0，4项已登记映射包括提交日。保存的Business Use＋Renovation精确查询只有1行，本次hash回读正确，提交日2026-11-18、签发日2026-11-24。但其原scope没有本次门店/餐厅/零售或新租户用途证据，不能用Business Use＋装修类型代替实体门店。因而不列为第二个合格例子。另一个全published源未签发count=0，只描述该缓存feed，不能推断全城没有待审申请。现已有更合适的NOLA申请源335/v1，也没有理由用这个issued补充源替换它。

其他来源也不提升：Denver缓存是有截断的issued排序切片，DATE_RECEIVED的精确提交语义仍未确认，已有离线审查的31条近期received/25条Tenant Finish均缺店铺用途且origin后来robots403；Austin98/v1虽然有historical applieddate，但快照仍REVIEW_REQUIRED、DIRECTORY、无配方，本次未从其原行证明第二个严格例子；Philadelphia/DC完整schema没有申请日；NJ月度签发汇总没有初始提交日和精确门店地址。以上都不能靠issue/update或Commercial标签补齐。

## 审查建议与未闭合门

OUR DESIGN / 与现用户意图相符的最小方向，是在初始日期语义核准后，保留ISSUED_PERMIT身份和真实店铺证据，明确作为**已签发子集的待核验候选**研究，并复用已有Chicago记录避免重复；不能全面删除kind门、放宽用途、猜招牌需求或直接沿APPLICATIONS检查点扩覆盖。具体配方、原生日期标签、pending/sign覆盖和权限仍须逐源审查后由Root决定是否实现。

若“近期申请”严格要求首次Submitted/Filed，Chicago这条开始审查事件不能证明首次提交也在近30天；本次检查的issued原件中，**完整证明首次提交日＋明确门店改造的城市数为0**。这与“Chicago存在已接受、日期明确标记的待核验装修候选”可以同时成立，不能省略其中任何一层。

Owner Root / Discovery数据负责人。影响：不能把本结论计作新城市、有效招牌买方或全国早期申请流完成。解除条件：确认目标准入允许的原生申请事件语义；取得确切提交日或保留待核验；完成具体门店/单元、招牌需求/豁免、含pending的同店Sign范围及来源配方/许可门。下一动作优先审查已存在的Chicago最薄路径，不新增重复线索；无关目录不因类型门审查而自动激活。

## 本次验证

离线命令 `PYTHONDONTWRITEBYTECODE=1 python3 -` 执行当前registry的纯 `registered_source/build_queue` 探针、Chicago现有分类器重放、既有11行/count/metadata/robots/单行原件hash与ID日期地址比对、NOLA提交schema/原行/unissued聚合hash比对，**exit0**。没有调用HTTP读函数或数据库工具，没有新增测试或改动生产代码。

[结构化结论、精确缓存路径/hash、代码hash及运行计数](./issued-renovation-scope-review-20261212.json)。本报告仅记录事实与待核验边界，不输出个人或业务联系值。Vuely与五视口门不适用；没有UI变更。格式和最终文件完整性验证结果在同名JSON中记录。
