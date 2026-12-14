# #150 原件批次回补与 Little Rock 固定路径

OUR DESIGN / 2026-12-14。核心动作仍为逐个已登记地区读取近期真实门店装修申请，核同店招牌范围，再优先提取本次原件角色/联系方式；全部51州级辖区＋50城/县的可重复闭环尚未完成。本轮未改可见UI、租户数据、Auth、来源权限、数据库Schema或发布。

## 当前数据库输入与真实读取

OBSERVED：唯一生产项目的只读私有快照包含48条共享研究线索、222来源版本。原件批次规划器消费实际DB最新来源/精确地区路由和不可变父记录，不套30天联系人截断，结果为：4条可执行，6条原父地址为空待核，35条缺原件读取配方，3条当前源权限/状态待核。另1份TDLR附加原件与父地址不满足精确规范化相等，未借用或放宽地址。缺配方、受限、未读不解释为原件无联系人。

最终规划器增加地区路由、缺地址和重复身份标签门后，实际48条重算与执行前计划相等。[最终计划](primary-batch-20261214.final-plan.json)；[批次准备程序](primary-batch-20261214.prepare.py)。规划输出包含原件和地址信息，只存私有目录；每个manifest复用完整当前来源注册表。

4条真实读取以不同origin并行、同origin顺序执行，共8HTTP（含各自robots）：纽约lead39/40/50各3个原姓名/角色、0电话邮箱；Fargo lead32为既有2个原件渠道（承包商电话/邮箱）。这些不是采购人确认，也不是新增联系方式。[真实读取](primary-batch-20261214.actual.json)；[执行程序](primary-batch-20261214.execute.py)。纽约所读结构化字段不代表详情、Contacts、附件都已查完，三surface继续NOT_RUN。

## 原件重复归档的真实边界

OBSERVED：独立审查在写入前发现既有归档器的不可变原件键为source＋record＋rawHash；相同内容的新观察时间/actor会触发漂移拒绝。精确DB预检证实纽约3份新响应分别已经归档为记录154/157/188，具有绑定的FOUND回执，各3个原角色。拟新增归档SQL全部停止，**没有执行**，没有覆盖旧原件或制造重复记录。

OUR DESIGN：新增 `primary_existing_receipt.py` 在原始bytes/hash、当前来源版本/配方/权限、父记录/地址/单元、原角色、structuredRow证明及真实DB回执均一致后，调用既有runner离线重算fingerprint，再产生可供本次runner使用的已提交回执。单独的成功flag不被接受；缺DB证据保持待核。没有修改原renderer或数据库去重约束。

OBSERVED：[真实回放](primary-existing-20261214.actual.json)以数据库三份原件和真实回执逐条验证，3/3返回UNCHANGED_ARCHIVED，重复归档命令0，旧观察时间/actor保持。后续相同内容应复用此路径；本轮新读取原bytes仍私有保存。[可重复回放](primary-existing-20261214.replay.py)。本轮数据库写入0、新商机0、新电话邮箱0；不能把FOUND原角色当新增销售直联。

## Little Rock 当前申请、同号归并与原件

OBSERVED：注册source9/v1的[官方Open Permits图层](https://maps.littlerock.gov/server/rest/services/Permits/MapServer/0)及[匿名许可查询](https://permitpayment.littlerock.gov/ips_PD/Views/CDR/CDRLookUpMain.aspx)本轮可读。API字段 `AppDate` 是字符串申请时间；`PermitIssueDate` 和 `LastModifiedDate` 分别保留，不能替代它。

最终固定CLI使用当前DB来源和精确地区路由，显式REVIEW模式，读取robots→元数据→全源最新AppDate→半开30天申请窗口；500行一页，最多6页，完整后才按许可号跨页归并。只是相同OBJECTID不同的完全相同原事实才折叠；其它原字段冲突保留待核。参数可滚动，不把12/14硬编码到生产程序；不激活来源或自动发布。

OBSERVED：[最终CLI实际结果](little-rock-cli-20261214.actual.json)为6HTTP、3页完整、1137行、329许可。最新源申请日2026-12-04，距本次窗口末日10天，不能称实时最新全城。所读21字段包含原件专属承包商/工种/许可证，按原角色保存，没有电话邮箱字段；这类角色不能提升成老板。原先仅18字段的探测为8条待核；加入真实承包商字段后发现额外6组同号原字段差异，最终为14条待核、315条排除，没有确认可发布的新门店商机。完整原件和全部原角色保留私有；不把329个许可叫329个联系人或商机。

另从一条餐饮相关原申请的真实许可号，执行匿名只读搜索→唯一结果→详情，4HTTP均成功。原号和原完整地址（街道＋城市＋州＋ZIP）精确一致；详情仍是restroom相关工程，不能推断新店或招牌需求。查询中的申请号不写进源码。[原链离线核验](little-rock-detail-20261214.actual.json)记录详情REVIEW、没有映射的电话邮箱字段；同店招牌和附件仍NOT_RUN。另一次精确3许可角色读取为6行，原承包商/工种/许可证均有内容，来源仍不证明采购权。

## 并行来源与剩余验收

OBSERVED：Jacksonville入口及官方指南本日DNS失败，HTTP0；Minneapolis复用已归档284项官方目录，新增两指南200、robots404（仅截取错误体，未冒称完整robots文本），未重复请求历史403数据origin。目录描述没有证实申请日期；ProjectDox指南描述邮件申请后发链接，不是已观察的匿名列表。参见[Jacksonville](jacksonville-current-20261214.md)、[Minneapolis](minneapolis-current-20261214.md)。均不计作0商机或新增接通城市。

三方核对：Vuely可见对标不适用于本轮纯后台、UI无diff；既有AGENTS与档案表合同要求真实AppDate、原件优先、角色分离、未读不算无结果、原快照不可变，已在本轮反例与真实回放验证；当前diff的具体命令/退出码见同前缀contacts-final-v2、workspace-final日志及实际JSON。最终726项联系人程序测试、workspace和差异检查通过，不能以局部测试宣称全地区完成。

OBSERVED / 最终角色归并：真实新读取发现同许可可能有不同承包商。修复仅保留首行角色的边界后，所有不同原角色按原字段精确去重，每个角色保留来源行ID与原行hash；冲突仍待核，不能因角色冲突抹掉原记载。[最终CLI离线重放](little-rock-cli-20261214.replay.json)复用同6份真实HTTP原件、网络请求0，329许可共保留335原角色；该计数含已排除的住宅/维修申请，**不是335个目标门店联系人**，不发布到销售联系人清单。分类仍14待核、315排除，无新phone/email。原live输出329是修复前的提取计数，原文件保留，不能拿它代表最终代码。

仍未闭合：Root负责6条旧父地址的原字段派生证明、35条缺配方来源、受限城市替代路径、同店招牌/许可适用性、原件详情/Contacts/附件覆盖、外部渠道补充及全国实际重复执行。条件是各来源实际读通、原件精确绑定、符合门店用途且保留未知状态，不能靠目录/CLI存在关闭。下一步先沿已有可读原来源补齐这些绑定，再推进剩余已登记地区。任务150维持IN_PROGRESS，目标范围不变。
