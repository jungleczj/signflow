# 美国门店采购联系人来源研究

核验日期：2026-12-04。本文服务于 [联系人来源计划](https://chatgpt.com/space/page_a79de0efea1c8191bdac3e8e731d6b98)，只做来源与方案研究；没有接入供应商、查询真实个人联系人、开户、付费或发送消息。免费来源优先，付费方案同时比较；Apollo 仍暂停接入。

证据标签：**OBSERVED / 已观察**表示官方资料或当前仓库直接支持；**INFERRED / 研究判断**表示适用性分析；**OUR DESIGN / 方案建议**尚待用户选定。价格、配额和条款以核验日为准，不能推定用户现有账户具有同样权限。

## 核心结论

**INFERRED：应拆开“门店身份与渠道发现”和“采购相关人物发现”。** 地点数据库擅长给店名、地址、官网、总机或社媒；人名数据库擅长在已有姓名/公司域名后补商务邮箱。任一方都不能单独证明某人负责本次招牌采购、仍未选供应商。

**OUR DESIGN：优先验证 Overture Places＋AllThePlaces＋目标市场的营业主体资料，再查官网和公开人员角色。** 这比继续只换免费 Overpass 服务器更值得验证。官网或社媒上明确的经营者关联是人物证据；公开总机可以帮助转接，但保留渠道类型。社媒 API 的陌生账号搜索与读取限制由并行研究另述。

### “有价值”的分层标准

| 层级         | 必须有的证据                                             | 能承诺什么                                         |
| ------------ | -------------------------------------------------------- | -------------------------------------------------- |
| 门店渠道     | 当前商户与店址一致，公开电话、邮箱、联系表单或官方社媒   | 可联系该商户或请求转接；不能称负责人直线           |
| 相关人物     | 具名人员，当前所属经营主体和相关职位明确，附证据日期/URL | 是采购相关候选；是否负责本项目待确认               |
| 人物直接渠道 | 前一层成立，号码/邮箱/社媒明确属于此人的商务身份         | 可尝试联系该人；总机不能自动变成直线               |
| 已确认采购人 | 对方或授权公司明确确认负责本地点此次招牌采购             | 才能称已确认采购人；该确认不是数据商头衔或 AI 分数 |

## 优先免费候选

### Overture Places：补齐官网、电话和社媒入口

**OBSERVED：** 官方 Places schema 包含 `websites`、`socials`、`emails`、`phones`、品牌、地址、经营状态和来源；GERS ID 用于跨版本关联。该主题按月发布，当前官方指南说明 Places 不含 OSM 数据，各来源采用 CDLA Permissive 2.0、Apache 2.0 或 CC0 等许可。官方支持免账户浏览/下载可见区域及按 bbox 查询公开 GeoParquet；数据开放不等于托管查询、带宽、索引和存储没有运行成本。[Places 指南](https://docs.overturemaps.org/guides/places/)、[字段定义](https://github.com/OvertureMaps/schema/blob/main/schema/places/place.yaml)、[获取方法](https://docs.overturemaps.org/getting-data/)、[逐来源许可](https://docs.overturemaps.org/attribution/)

**INFERRED：** 这是当前最值得试点的免费商户身份/渠道底表。它不提供采购人物字段，也不保证每条记录有电话、邮箱或社媒；新店可能尚未进入月度版本。同址旧租户、多个 POI 和品牌总部仍须核对。`confidence` 是地点存在置信度，不是电话有效率、当前租户身份或采购意图分数。

### AllThePlaces：连锁门店的官方地点页

**OBSERVED：** 项目将采集结果公开为 CC0 数据，软件另为 MIT。其格式有地点级 `website`、`phone`、`email`、Facebook/X、`@source_uri` 和品牌分店字段；项目力求给地点专属网站/邮箱，但电话格式可能无效。使用已发布数据与自己运行抓取器是不同动作，后者仍要逐站核对条款和访问限制。[项目与许可](https://github.com/alltheplaces/alltheplaces/blob/master/README.md)、[数据格式](https://github.com/alltheplaces/alltheplaces/blob/master/DATA_FORMAT.md)

**INFERRED：** 对有官方 store locator 的品牌适合做补充。它与 Overture 已有部分来源重叠，不能把同一发布记录算成双重独立佐证；也通常不告诉我们该店加盟商或招牌负责人。这里核验了官方说明，数据下载站未在本轮成功读取，不能宣布下载可用或覆盖率。

### 营业许可与主体登记：寻找实际经营实体

**OBSERVED：** Texas TABC 公开查询能按地点、类型、状态、原始发证时间生成酒牌清单；官方名册格式明确包含 DBA、license owner、实体 ID、物理地址/单元和 business phone。这个 `Owner` 可能是法人实体；电话定义是企业电话，没有证明属于个人，也没有证明 pending 申请同样已填写。[TABC 公开查询](https://www.tabc.texas.gov/public-information/tabc-public-inquiry/)、[名册字段 PDF](https://www.tabc.texas.gov/static/sites/default/files/2020-08/public-roster-record-layout.pdf)

**INFERRED：** 对 Texas 餐饮、酒吧、零售酒商，比招牌施工申请人更接近真正经营主体。应先验证当前公开下载路径、自动化规则、更新频率及目标记录实际字段；本轮没有下载个人记录，也未认定存在无需审核的全国通用 API。不能把只经营餐饮但没有酒牌的店判为不存在。

**OBSERVED：** Chicago 官方 Business Owners 数据可通过营业许可 `account_number` 或 legal name 关联 owner 信息，官方目录称日更；这是“许可→经营主体/人物”可行的城市实例，不是所有城市都有。Texas Comptroller 的 PIR 资料说明可提供 officers/directors，但年度角色信息不保证当前职责，也不承诺电话/邮箱；Texas SOS 当前每次查询收费 $1。[Chicago 官方数据说明](https://catalog.data.gov/dataset/business-owners)、[Texas PIR](https://comptroller.texas.gov/taxes/franchise/pir-oir-filing-req.php)、[Texas SOS 查询费用](https://www.sos.texas.gov/business/search-and-order-records)

**OUR DESIGN：** 按城市/行业启用经核验 connector。优先 commercial premises、DBA、licensee、active/pending 和角色字段；排除申请代办、设计师、承包商、registered agent、私人邮寄地址和历史人员。没有明确可自动获取路径的门户放人工核验/合作待办，不能绕过验证码或登录。

### FDD Item 20：加盟店不能只找品牌总部

**OBSERVED：** FTC 说明 FDD Item 20 包含 current franchisee 姓名、门店地址/电话；其解释也涉及已签约但尚未开店的加盟商。州级公开文件系统如 Wisconsin DFI 可查注册和 disclosure documents，但个别记录/清单可能收费，不能假设免费批量 API。文件可能含前加盟商或家庭联系方式，不能直接整表导入外联。[FTC Item 20 说明](https://www.ftc.gov/business-guidance/resources/amended-franchise-rule-faqs)、[Wisconsin 文件入口](https://apps.dfi.wi.gov/apps/FranchiseEFiling/default.aspx)、[公开记录范围与费用](https://dfi.wi.gov/Pages/About/OpenRecords.aspx)

**INFERRED：** 适合“品牌＋州＋拟开门店→加盟经营主体→姓名/业务渠道”的专项路径。先按文件年份和当前门店核对，仅保留明确业务联系字段；加盟商身份仍不证明招牌可自由选供应商，品牌可能有指定供应商或审批要求。

### 官网与商会：人物证据的重点

**OBSERVED：** Schema.org 支持 LocalBusiness/Organization 的员工、创办人、邮箱和电话，以及 Person 的 `jobTitle`、`worksFor`、`sameAs`。它只是表示规范，不保证商户网站采用或填写正确。[LocalBusiness](https://schema.org/LocalBusiness)、[Person](https://schema.org/Person)

**OUR DESIGN：** 官网核验不应只识别 JSON-LD；公开 About/Team/Contact/Locations、媒体公告和可验证的员工卡片也可构成人物证据。应保留原文依据和所属上下文，区分当前 owner/operator、operations/facilities/development/procurement 与文章作者、前员工。首页没地址时，允许以同域 location 页提供身份链，不把每个团队页必须重复门店地址当成业务事实；具体容错方案留给后续合同。

**OBSERVED：** Austin Chamber 有公开会员目录、会员新闻、剪彩/开业活动入口，会员账号管理与公开浏览分开。商会公开页面是可调查线索，不表示允许批量下载或再分发会员数据。[会员与活动入口](https://www.austinchamber.com/membership/our-members)

**INFERRED：** 独立门店初创经营者有时更先出现在开业公告/商会介绍，而不是专业 B2B 人物库。但此判断没有本项目命中率样本；需要按来源许可、店址和新闻日期核验，不能仅靠同名人关联。

## 地图与搜索 API：不能把“有额度”当成可导出底库

| 来源                    | OBSERVED：字段/费用/限制                                                                                                                                                           | 对 SignFlow 的判断                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Google Places API       | 电话、官网为 Enterprise 字段；Place Details Enterprise 当前1000次/月免费，超额首档 $20/1000。政策限制预取/缓存/服务外提取，place ID 有例外；在地图展示受 Google Map/归属要求约束。 | 不是现有 OSM 地图＋持久 Contacts/CSV 的即插即用来源；实时展示/实体辅助须先核对许可，费用门不是唯一门。官网独立取证不自动消除上游限制。 |
| Google Business Profile | 要求 API access approval、OAuth，管理自己或客户授权的企业地点。                                                                                                                    | 不提供任意陌生商户 owner 联系人库；Seller 登录自己的企业邮箱也不授权读取潜在客户 GBP。                                                 |
| Yelp Places             | 官方当前试用5000次/30天，仅评估，禁止 commercial deployment；一般缓存最长24h。无用户贡献的新店可能不返回。                                                                         | 不列长期免费生产底库，不用来证明新店覆盖完整；需商业和导出许可评审。                                                                   |
| Apple Maps Server API   | Apple Developer 配置/JWT；每日25000 service calls，与 MapKit JS 共享。                                                                                                             | 可作为地点核验候选，但本轮未确认可供多租户持久联系人导出；不声称免费 owner/email API。                                                 |
| Bing/Azure Maps         | Bing Maps 免费 Basic 已退役；Azure POI 文档含 name/phone/url。                                                                                                                     | 新方案不要继续规划旧 Bing 免费 API；Azure 成本与持久导出许可未核验，不列首选。                                                         |
| Brave Search API        | Search $5/1000请求，月赠$5，需银行卡；官方标准条款不授结果留存权，storage rights 需自定义方案，第三方网页权利另行处理。                                                            | 可比较为官网/新闻搜索能力，不能直接把免费额度结果永久写入可导出联系人库；先明确需保存 URL/证据的授权。                                 |

来源：[Google 字段](https://developers.google.com/maps/documentation/places/web-service/data-fields)、[Google 价格](https://developers.google.com/maps/billing-and-pricing/pricing)、[Google 政策](https://developers.google.com/maps/documentation/places/web-service/policies)、[Google 服务条款](https://cloud.google.com/maps-platform/terms)、[GBP setup](https://developers.google.com/my-business/content/basic-setup)、[Yelp FAQ](https://docs.developer.yelp.com/docs/places-faq)、[Apple Server API](https://developer.apple.com/documentation/applemapsserverapi)、[Bing 退役](https://learn.microsoft.com/en-us/bingmaps/getting-started/bing-maps-dev-center-help/geocoding-and-managing-data-sources/getting-data-source-information)、[Azure POI](https://learn.microsoft.com/en-us/rest/api/maps/search/get-search-poi?view=rest-maps-1.0)、[Brave 价格](https://brave.com/search/api/)、[Brave 留存与免费额度说明](https://api-dashboard.search.brave.com/documentation/resources/help-feedback)。

## 人物数据库与付费比较

**跨租户使用是独立授权维度。** 一家招牌公司内部 prospecting 与 SignFlow 用一个 key 代许多 Seller 查询、保存、CSV 导出不是同一用途。技术 API access、免费信用额度和某家公司能导出都不代表 SignFlow 获准嵌入/再分发；BYOK 也不自动解决产品集成许可。

| 候选           | 官方能力与当前费用证据                                                                                                                                                                                 | 适用性与尚需确认                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hunter         | Free50 credits/月；Domain Search 返回邮箱/来源，Finder可返回姓名模式推断，最新 `email-finder/found` 仅返回公开网页找到的邮箱。API有 provenance/来源时间；`decision_maker` 是seniority/department推断。 | 适合已有经营主体、域名和人物后的商务邮箱补充。排除 inferred；SMTP valid不等于人岗/采购权限正确。Consumer webmail不在其professional库覆盖内。Hunter Content Policy要求向第三方分享/转售先有书面许可；SaaS嵌入/CSV需确认。   |
| Data Axle      | 官方提供美国/加拿大SMB业务资料、联系人/职位、匹配与数据许可；New Business产品宣传日/周更新、包含未开门商户。公开页没有可核实的通用免费生产API额度。                                                    | 若未来接受付费，优先与泛B2B库对照，原因是本地门店而非SaaS员工场景。宣传不是本项目命中率。应询价明确place-level owner/direct business contact、数据更新时间和外部产品/导出许可；默认条款为internal use，另有licensing产品。 |
| Apollo         | 最新官方知识库写API覆盖各plan但endpoint、信用/额度因plan而异，free使用部分搜索/补全需work email。当前people enrichment可消耗1–9credits，手机成本更高；不能据此保证用户旧key可用。                      | 按用户要求暂停，仅比较；适合已识别连锁运营/开发部门。官方明确customer-facing产品/对客分享需单独协议，不能把free/Basic账号当SaaS数据转售许可。                                                                              |
| RocketReach    | 本轮官方pricing/API页面未能读取；第三方“5免费lookups”等说法未作为核实结论。                                                                                                                            | 保留候选，不填免费额度/API套餐/单价；若进入付费短名单，再取得官方书面能力、报价及多租户再分发范围。                                                                                                                        |
| OpenCorporates | 官方为商业/专有使用提供付费API；普通开放/公益许可有条件，当前Essentials列£225/月或£2250/年、500次/月。                                                                                                 | 用于legal entity/officer辅助，不当电话/采购权库；不能把个人免费网页或公益API钥匙嵌入商业SaaS。                                                                                                                             |

来源：[Hunter价格](https://hunter.io/pricing)、[Hunter API](https://hunter.io/api-documentation/v2)、[Hunter数据与许可范围](https://hunter.io/transparency/content-policy)、[Hunter条款](https://hunter.io/terms-of-service)、[Data Axle业务数据](https://www.data-axle.com/data-solutions/business-data/)、[Data Axle新店产品](https://leads.dataaxleusa.com/NewBusinesses.aspx)、[Data Axle许可](https://www.data-axle.com/data-solutions/data-licensing/)、[Data Axle条款](https://www.data-axle.com/terms-and-conditions/)、[Apollo API plan条件](https://knowledge.apollo.io/hc/en-us/articles/4416173158541-Automate-Your-GTM-with-Apollo-API)、[Apollo信用](https://docs.apollo.io/docs/api-pricing)、[Apollo对客产品许可](https://www.apollo.io/insights/how-can-i-use-the-apollo-api-as-a-data-source-for-my-own-application)、[OpenCorporates价格](https://opencorporates.com/info/our-data/)、[OpenCorporates条款](https://opencorporates.com/terms-of-use-2/)。

## 建议组合与可否证试点

2026-12-04 用户已确认：首轮只实测免费来源，付费渠道保留能力和报价对照；同时验证独立店与加盟店，两类分别报告。100条、两类各50条仍为整体评审中的样本建议，不购买套餐或调用收费接口。当前规划以 [联系人来源计划](https://chatgpt.com/space/page_a79de0efea1c8191bdac3e8e731d6b98) 为准；没有启动新来源采集或产品接入。

以下均为 **OUR DESIGN / 尚未执行**，不是采集产物或已批准实现。

1. 用同一批真实近期机会作分层样本：首轮独立门店与加盟店分别统计，并按拟开业与换招牌分开。建议Austin近30天事件形成的100条机会、两类各50条；保留无法识别名称/地址和分类不明记录，实际不足不凑数，不能只挑已知有网站的容易样本。
2. 免费基线采用 Overture/AllThePlaces 和现有公开源；对餐饮补 TABC，对明确加盟品牌查合法公开的最新FDD；每个来源保留版本、record ID、许可与店址核验依据，不将重复上游算独立佐证。
3. 官网/官方社媒确定商户与关联人物。采用“门店经营实体→姓名/角色→商务渠道”，连锁总部、加盟实体、单店经理分别保留。精确单位与日期冲突留人工核验，拒绝旧租户、代办及私人地址。
4. 本轮付费对照限于官方能力、报价与许可比较。免费验证后若有明确缺口，再另定实测预算和对客导出授权；届时可选择一个本地SMB数据商与一个邮箱补全商，不能把供应商claim或电话存在当已确认采购人。Apollo保持暂停，除非后续明确恢复。
5. 输出分母和错误原因：能确认当前经营实体数、官方域名数、官方社媒数、商户渠道数、具名相关人物数、人物直达渠道数、来源故障数、旧租户/连锁误配数、每个可接受联系人的实际成本/人工分钟。只以可读证据/人工核实评价身份；未经另行授权不拨号、发邮件或私信。
6. 若免费组合只增加总机、没有显著增加正确人物，结论应是“能自动找商户入口，不能承诺自动找采购决策人”。此时可选择允许Seller请求转接、增加已许可付费补全或缩窄到证据较好的行业/城市；不继续以UI/模型分数掩盖缺口。

本轮未执行命中率试点，也没有依据承诺“80%负责人”“每店至少一个电话”或已验证人员负责本次采购。免费范围已确认，本版整体计划待评审；若后续考虑付费，应围绕每100条机会的实际增量价值与成本作决定。
