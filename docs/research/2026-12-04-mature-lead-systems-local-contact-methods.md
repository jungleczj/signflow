# 成熟本地商机系统如何取得联系人

核验日期：2026-12-04。范围为 Shovels、ConstructConnect、BuildCentral / Construction Monitor、Data Axle / Salesgenie 的官方公开字段、资料生产和维护机制，服务于 [联系人来源计划](https://chatgpt.com/space/page_a79de0efea1c8191bdac3e8e731d6b98)。本轮只研究规划；没有开户、付费、联系供应商、采集个人记录、改产品或拨号核验。

**OBSERVED / 已观察**表示供应商官方资料确有此描述，不表示 SignFlow 独立验证了该能力或准确率。**INFERRED / 研究判断**表示机制解释；**OUR DESIGN / 我们的建议**仍是规划。

## 结论

**INFERRED：成熟系统把“发现项目”和“知道联系谁”分成不同的数据工作。** 它们使用已有联系人底库、公司/人物标识、人员与项目角色关系、多源补全、研究员补查和持续维护，而非只把一张许可表中的申请人显示出来。AI 可以辅助检索和整理；它不替代联系人事实源。

对 SignFlow 最关键的区别是：建筑项目的承包商、业主、建筑师是不同角色，均不天然等于当前门店的招牌采购人。成熟产品的联系人覆盖，也不能移作“每条招牌商机都有买方直线”的承诺。

## 四类产品的实际机制

| 产品                   | 官方可观察的来源与关联                                                                                                                                                                            | 人工/维护机制                                                                                                                                           | 对招牌门店场景的边界                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Shovels                | Contractor 名称/电话/邮箱可来自 jurisdiction，州执照是另一来源；Employee 电话字段明确写来自 B2B data provider。用 contractor ID / group ID / person ID 关联许可、公司与人物，另存来源与验证时间。 | primary phone/email 从最近一年许可中选频率较高的值；官方称许可每月两次更新，州执照每月刷新。没有证据说明每个员工电话都按此频率实际核验。                | 它将政府原始字段与外部人物补全区分。合同商员工属于施工方；即使电话真实，也可能是 Seller 的同行，而不是店铺买方。     |
| ConstructConnect       | 项目资料来自研究团队与 architects、plan holders、project owners 的日常联系；公司页有 Company ID、电话/官网，并把 Contacts 与相关 Projects 组织在同一公司记录下。                                  | 官方称研究团队每日维护、项目日更。公司联系人和项目阶段分开；没有公开每条联系人固定的刷新 SLA 或完整去重算法。                                           | 找到项目 owner/architect/contractor 与找到租户采购人不是同一成果；项目角色与实际采购职责还需对应。                   |
| BuildCentral           | 官方报告说明为内部研究团队＋大量自动来源聚合核验。报告包含 Role、Company、Contact、Phone/Email、Relationships 与建设计划，而不是一列无角色电话号码。                                              | News & Notes 记录项目后续变动；缺信息可 Custom Q&A 向研究团队补问，官方写通常一个工作日响应。没有公开其完整身份匹配规则。                               | “decision-maker”是供应商产品角色描述，不自动证明该人有权选择招牌供应商。应看其所属公司和项目责任。                   |
| Construction Monitor   | 官方手册按 contractor / architect / owner 等 contact type 搜索；明确许可报送姓名有不同写法，建议前缀搜索。                                                                                        | 周刊、许可日期与实时线索入口有区分。公开手册年代较早，可用于理解角色与来源模型，不据此承诺2026年全部刷新能力。                                          | 对政府许可本身的角色/缺失有承认。Owner 可能指物业，不是当前店主；申请人可能是代办。                                  |
| Data Axle / Salesgenie | 官方列目录、new business filings、utility connections、企业网站、新闻、年报和用户回报等来源；汇编后补缺、校正，再维护企业与联系人记录。                                                           | 官方描述专门研究员、大量电话复核与定期更新；不同来源日更/月更，另有资料伙伴和企业主动更正。官方也承认会删除旧联系方式，人员换岗和未公开数据仍造成缺失。 | 比单一许可表更接近本地经营主体资料库，但其联系人也未被证明负责特定招牌采购。需要按门店地点、公司归属与当前角色验证。 |

这些产品的公开说明不披露全部专有匹配算法。不能由 Company ID 或 grouping 字段反推它们只按同地址合并，更不能将未知算法写成已验证的实体识别规则。

## 最值得借鉴的三个细节

### 原始联系人与补全联系人保留不同出处

**OBSERVED：** Shovels 字典给 Contractor 电话/邮箱标注政府辖区来源，Employee 电话标为 B2B data provider；还提供 email last seen、validation status、job title last updated 等时间/验证字段。[Shovels 数据字典](https://www.shovels.ai/data-dictionary)

**INFERRED：** 这回答了“为什么成熟页面能显示更多联系人”：部分信息来自第二个联系人来源，并非政府表里本来就有。该公开字典没有给出 B2B 供应商名称，也没有证明社媒电话号码可任意批量取得；不能自行填成某一家 vendor。

**OUR DESIGN：** SignFlow 后续应分别保留 permit applicant、contractor、current merchant、merchant business channel、named person，及各字段来源/观察时间。不能把补全来源替换成政府许可来源，也不能因相同号码出现在个人记录里就升级为直线。只采集与业务相关字段；成熟字典中出现家庭、收入或其他个人属性不构成 SignFlow 的需求。

### 建立公司与人物底库后，再挂项目关系

**OBSERVED：** ConstructConnect 的公司页把 Company ID、公司渠道、联系人、不同阶段项目与内部笔记分开。BuildCentral 的报告也明确区分 Role / Company / Contact / Relationships。[ConstructConnect 公司页说明](https://help.constructconnect.com/constructconnect-project-intelligence-12/understanding-the-company-details-page-in-project-intelligence-2071)、[BuildCentral 报告字段与研究流程](https://info.buildcentral.com/helpcenter/what-comes-in-a-project-report)

**INFERRED：** 这种模型让一个公司/人物积累跨项目资料，避免每个许可都从空白开始；它仍需要解决同址多租户、旧租户、连锁总部与加盟实体。公开说明没有足够细节证明上述误配已被完全解决。

**OUR DESIGN：** 免费首轮先验证“门店经营实体＋地点”的可信关联，再关联官网/官方社媒和当前人员。独立店与加盟店分别报告，不拿总部联系人覆盖率替代加盟经营者覆盖率；同时将 B2B 联系人底库列为未来付费对照，需另核实多租户嵌入与 Seller CSV 导出许可。

### 研究与更新是持续操作，不是一次抓取

**OBSERVED：** ConstructConnect 官方称团队每日与项目参与方维护信息；BuildCentral 有按需补问；Salesgenie 官方说明多人工作业及电话复核、外部资料伙伴和企业主动更正。Shovels 把许可与执照刷新频率分别说明。[ConstructConnect 研究来源](https://www.constructconnect.com/solutions/service-providers)、[Shovels 刷新说明](https://www.shovels.ai/home-services)、[Salesgenie 来源与人工维护](https://www.salesgenie.com/product/data/)、[Salesgenie 更新机制](https://help.salesgenie.com/en/articles/16020-how-is-the-data-updated)

**INFERRED：** 这些维护成本是成熟联系人库的组成部分。供应商页面中的“大量调用/电话”和准确率是供应商声明，既不是每个号码逐日拨打，也不是我们目标行业的效果评测。

**OUR DESIGN：** 方案应为身份未知、没有直达渠道、来源故障、旧职位、禁止联系各留真实结果。首轮免费实测只做获准公开资料读取与证据核验，不因学习其电话研究机制就启动实际拨号、私信或自动外联。若免费结果只有商户总机，不能宣布已复刻成熟人物库。

## 对当前方案的直接影响

1. **先补来源层，而不是继续换地图服务。** 当前公开许可记录提供项目事实；Overture / AllThePlaces 等免费商户底表可验证官网和社媒入口，再用官网/公开经营主体资料找人物。它们与成熟厂商的专有人物库并不等价。
2. **先验证关联，后计算价值。** 联系电话属于谁、人物为哪家公司工作、该公司是不是当前租户、是否负责该店招牌，必须逐层有依据。公司总机和有名人物都是有用中间结果，但应分别统计。
3. **预留补核与更新工作，但不擅自执行。** 未来可以讨论运营人员核验、Seller 自己确认或已许可的外部数据补全；不能把成本默认为零，也不能把“AI将自动找到”作为未知来源的替代说明。
4. **试点仍使用同一批机会检验。** 已定首轮只测免费、独立店与加盟店分组；量化 current merchant match、官方渠道、具名相关人物、人物直达业务渠道及来源故障/误配。不直接购买或测试上述商业产品联系人数据。

仍未证实的部分：各供应商针对美国未开业门店的真实字段填充率、人物当前职位有效率、本次招牌采购权、免费来源组合的增益、实时变更速度。公开资料的字段存在、付费产品广告和 UI 都不足以关闭这些问题。

## 官方资料索引

- [Shovels 数据字典](https://www.shovels.ai/data-dictionary)：政府原始联系方式、B2B补全、公司/人物关联和字段时间。
- [Shovels Home Services](https://www.shovels.ai/home-services)：许可与州执照组合、分别刷新周期。
- [ConstructConnect 资料来源](https://www.constructconnect.com/solutions/service-providers)：研究团队与项目参与方每日维护。
- [ConstructConnect Company Details](https://help.constructconnect.com/constructconnect-project-intelligence-12/understanding-the-company-details-page-in-project-intelligence-2071)：公司标识、Contacts和项目关系。
- [BuildCentral 项目报告](https://info.buildcentral.com/helpcenter/what-comes-in-a-project-report)：自动源＋研究员、角色字段、后续Notes和Custom Q&A。
- [Construction Monitor 官方手册](https://www.constructionmonitor.com/assets/pdf/construction-monitor-user-manual.pdf)：许可联系人类型、名称差异、周刊/搜索/实时线索；手册时代限制保留。
- [Salesgenie Data](https://www.salesgenie.com/product/data/) 与 [更新机制](https://help.salesgenie.com/en/articles/16020-how-is-the-data-updated)：来源汇编、人工电话研究和日/月不同周期。

另核对的官方补充：[Salesgenie 联系人为何仍缺失](https://help.salesgenie.com/en/articles/16021-why-are-some-companies-missing-contacts-phones-or)。它明确承认删除过时信息、未公开渠道、换岗未验证及隐私标准导致缺失；成熟产品也不能保证每店有人名、电话和邮箱。
