# 美国招牌业务线索数据源目录

**版本：** 1.2（2026-09-14）
**首发区域：** Austin / Texas
**目的：** 比竞争产品更早识别开店、装修、迁址、换牌和许可事件，同时保留合法来源与证据。

## 1. 优先级定义

- P0：首个试点必须接入或完成健康验证。
- P1：MVP 后半段接入，提升覆盖和联系方式完整度。
- P2：验证付费意愿后接入。
- `early` 表示可能早于招牌采购；`confirming` 表示需求更明确但可能偏晚。

## 2. 数据源矩阵

| 优先级 | 来源                                       | 典型信号                                       | 时机             | 接入方式                | 关键字段                                                                      | 风险/限制                                                      |
| ------ | ------------------------------------------ | ---------------------------------------------- | ---------------- | ----------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- |
| P0     | Texas TABC Pending Original Applications   | 新餐厅、酒吧、酒店牌照申请                     | early            | Texas Open Data/Socrata | applicant、trade name、address、status、received date、license type           | 不含续期但需持续验证 schema                                    |
| P0     | Texas Sales Tax Locations                  | 新增销售税营业地点、状态变化                   | early            | Texas Open Data         | taxpayer、outlet、address、start/end/status                                   | 法定名与 DBA 需实体匹配                                        |
| P0     | Austin Building/Tenant Improvement permits | 装修、改造、用途变化                           | early            | Socrata/Accela dataset  | permit、description、valuation、address、applicant、dates                     | 数据集 view 可能下线；Phase 0 先做健康检查                     |
| P0     | Austin Sign/Banner permits                 | 明确招牌、照明、面积、variance                 | confirming       | Socrata                 | permit no、subtype、install/removal、illumination、area、applicant            | issued 数据常偏晚；申请人可能是竞争招牌公司                    |
| P0     | Certificate of Occupancy                   | 接近开业/使用变更                              | confirming       | City open data          | address、use、issue date、status                                              | 公开 view 稳定性需验证                                         |
| P0     | Google Places                              | FUTURE_OPENING、Place ID、网站、电话、营业状态 | early/confirming | Places API              | businessStatus、openingDate、displayName、address、lat/lng、websiteUri、phone | 需 field mask、缓存和 attribution 合规；不能当自有数据库再分发 |
| P0     | 用户 CSV                                   | 自有客户、物业、现场名单                       | mixed            | CSV upload              | mapped fields、owner、consent/provenance                                      | 必须预览映射、去重和错误报告                                   |
| P1     | City business licenses                     | 新企业和地点登记                               | early            | Socrata/CKAN/ArcGIS/CSV | entity、DBA、address、license dates/type                                      | 城市覆盖和字段差异大                                           |
| P1     | Planning/zoning/site plan                  | 新建、用途和租户变化                           | early            | ArcGIS/CKAN/Accela      | case、parcel、address、description、hearing dates                             | 需要 parcel→address 解析                                       |
| P1     | Food establishment plan review/inspection  | 餐饮开业准备                                   | early/confirming | city/county open data   | establishment、address、review/inspection date/status                         | 公开数据常只有检查结果，未必含早期申请                         |
| P1     | Franchise/brand location feed              | 连锁品牌新店                                   | early            | RSS/API/partner/manual  | brand、market、address、opening window                                        | 许可和版权需逐源审查                                           |
| P1     | CRM import/webhook                         | 已有客户新地点和推荐                           | early            | HubSpot/Salesforce/CSV  | account、contact、deal、source                                                | 双向同步冲突策略                                               |
| P2     | 商业地产/租赁合作数据                      | 新签租户、租约、物业经理                       | very early       | licensed feed/partner   | tenant、property、suite、lease dates                                          | 价格、合同和再分发限制                                         |
| P2     | 商业联系人提供商                           | 决策人联系方式                                 | enrichment       | licensed API            | role、email、phone、confidence                                                | 不作为需求事实；需来源、退订和许可审计                         |

## 3. 官方技术入口

- Texas TABC pending applications：[Texas Open Data](https://data.texas.gov/dataset/Pending-Original-New-Primary-and-Subordinate-Licen/mxm5-tdpj)
- Texas sales tax locations：[Texas Open Data](https://data.texas.gov/dataset/All-Permitted-Sales-Tax-Locations-and-Local-Sales-/3kx8-uryv)
- Austin issued sign permits：[Data.gov catalog](https://catalog.data.gov/dataset/issued-sign-banner-permits)
- Socrata SODA3：[Query API](https://dev.socrata.com/docs/queries/)
- ArcGIS Feature Service：[Query](https://developers.arcgis.com/rest/services-reference/enterprise/query-feature-service/)
- CKAN：[API guide](https://docs.ckan.org/en/latest/api/index.html)
- Accela：[Records API](https://developer.accela.com/docs/api_reference/api-records.html)
- Google Places：[Place resource](https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places) 与 [Place Details](https://developers.google.com/maps/documentation/places/web-service/place-details)
- US Census Geocoder：[API](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html)
- 地址解析候选：[libpostal](https://github.com/openvenues/libpostal)

## 4. Austin Open Data 可信度与真实使用判断

**结论：官方事实源，可作为高价值 Opportunity signal；不能把单条公开记录直接等同于可联系、可成交的销售线索。**

- `Issued Sign/Banner Permits` 由 Austin Development Services 发布，元数据说明数据来自市政 AMANDA 数据库、更新频率为 Weekly、许可为 Public Domain；截至 2026-09-08，官方 metadata API 显示约 `27,811` 次下载、`1,416` 次页面查看和 `13,314` 条记录。下载量证明该资产确实被消费，但不能证明访问者就是招牌公司。[官方数据集 Metadata API](https://data.austintexas.gov/api/views/8wgz-z8nv)
- City Development Services 同时把 Austin Build + Connect Public Search 与 Open Data Portal 列为正式在线查档入口，说明该门户是官方公开记录渠道之一。[Records and Research](https://www.austintexas.gov/development-services/records-and-research)
- City 条款明确不保证完整性、准确性或及时性；部门可随时更新、更正或刷新数据。[Austin Open Data Terms](https://datahub.austintexas.gov/stories/s/City-of-Austin-Open-Data-Terms-of-Use/ranj-cccq/)
- 2023 年 City Auditor 抽查发现门户数据并不总与部门主系统一致，且门户统计无法判断访问来自人、自动程序、市内还是市外。因此 SignFlow 必须保存原始快照、observed time、hash、record ID，并在高价值动作前人工复核。[Data Reliability Audit](https://www.austintexas.gov/sites/default/files/files/Auditor/Audit_Reports/Data_Reliability_July_2023.pdf)
- UI 中 Source Evidence 的主链接进入对应数据集的可读 `Data` 页签，例如 [Issued Sign/Banner Permits Data](https://data.austintexas.gov/d/8wgz-z8nv/data_preview)；机器采集仍使用精确 Resource API URL，不把 JSON 作为人工审核主界面。

## 5. Phase 1 四源角色与机会资格合同

**[我们的设计 / OUR DESIGN] 原始来源记录不等于 Opportunity。** 四个获批连接器负责完整、可追溯地摄取公开事实；招牌场景资格规则再决定该事实是主信号、佐证信号还是仅保留记录。未通过资格规则的记录不得出现在 Opportunity Map/List，但其合法原始快照、Signal、来源 URL、观测时间和 hash 仍须保留，以便审计、规则重算和后续关联。

| Phase 1 来源                          | 角色                     | 可以形成 Opportunity 的条件                                                                                                                                       | 不得发生的行为                                                      |
| ------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Austin Sign/Banner permits            | 直接主信号 `PRIMARY`     | 有效招牌许可记录即可形成候选；已竣工、申请人为招牌公司等晚期/竞争信号由确定性 penalty 降级，不删除证据                                                            | 不得把 issued permit 描述为“最早线索”                               |
| Austin commercial construction permit | 条件主信号 `PRIMARY`     | description/work class/permit class 明确涉及 tenant improvement、finish-out、remodel、new commercial、storefront/façade、change of use，或目标门店行业的开店/改造 | 纯住宅、拆除且无新租户、屋顶/HVAC/管道/电气等单项维护不得单独成机会 |
| Austin Certificate of Occupancy       | 佐证信号 `CORROBORATING` | 只能附着到同一地点/实体的 sign、合格 construction 或目标行业 sales-tax 主信号，提升时间线与多源置信度                                                             | CO 单独创建 Opportunity 的数量必须为 `0`                            |
| Texas Sales Tax Austin locations      | 条件主信号 `PRIMARY`     | 新增/重新启用地点属于版本化目标行业 allowlist：零售、餐饮/住宿、临街医疗、健身/娱乐、汽车服务或个人服务                                                           | 非目标行业登记不得单独成机会；不得把税务登记等同于明确采购意向      |

目标行业必须由版本化确定性规则维护，不由 LLM 临时判断。初始 NAICS allowlist 至少覆盖 `44-45` 零售、`72` 餐饮/住宿、符合临街门店条件的 `62`、`71` 健身/娱乐、`811` 汽车服务及 `812` 个人服务；范围调整需保存规则版本和重算证据。

### 5.1 地址与实体聚合

**[我们的设计 / OUR DESIGN]** 同一门店只显示一个 Opportunity，其下保留所有来源证据。聚合优先级为：相同 Place ID/来源稳定实体 ID；其次为包含 suite/unit 的规范化地址加兼容的 DBA/法定名/品牌标识；无名称的 CO 可按精确地点附着，但不得据此把同一物业的两个租户合并。只有精确、确定性的高置信键可自动折叠为一个读取投影；地址冲突、缺 suite 或名称不兼容必须进入实体候选，自动治理 merge 仍为 `0`。

重复同步同一 `source_key + source_record_id + raw_hash` 不得增加 Signal、Evidence 或逻辑 Opportunity。跨来源聚合后，Opportunity 的证据必须逐条保留各来源 record ID、可读 Data 页面、机器 API URL、observed time、raw hash 和许可决定。

### 5.2 Phase 1 量化验收

- 四源各冻结 `20` 条真实样本，角色/资格期望 `80/80` 通过；合法记录的 provenance 完整率 `100%`。
- Opportunity UI 展示记录满足主信号资格规则的比例 `100%`；CO-only、非相关 construction-only、非目标行业 sales-tax-only 展示数分别为 `0`。
- source-realistic 同址四源合同夹具保守形成 `2` 个强意图组：Construction+CO 使用项目关系，Sign+Tax 使用相同 suite/unit 与强业务标识；共 `4` 个来源 Evidence、证据去失率 `0%`。只凭地址压成 `1` 个 Opportunity 必须失败，每条证据仍可打开对应人类可读 Data 页面。
- 冻结游标重复同步后新增逻辑 Opportunity `0`、新增重复 Evidence `0`；全量 UI 精确实体重复率 `<2%`（不同 Opportunity 重复消费相同 `sourceKey + recordId`），display collision 单独报告，高置信聚合 precision `>=98%`。
- 对 UI 中 `min(100, 全部已展示 Opportunity)` 做分层人工抽样，符合“存在直接招牌需求或在合理时间窗内高度可能产生招牌需求”的比例 `>=70%`，误报率 `<=30%`；记录样本 ID、判定人、规则版本和主要误报原因。该门是 Phase 1 Alpha 资格验证，不替代 Phase 3 的连续 7 天、200 条 Hot/Review 质量门。

## 6. 美国招牌公司的真实获客组合

成熟市场通常不是只靠一个数据源，而是把以下渠道组合成销售工作流：

| 层级                  | 真实渠道                                                                                                 | 适合发现什么                                                  | SignFlow 产品作用                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------- |
| A：第一方公开事件     | 市/县 permit、planning/zoning、CO、business license、sales-tax location、liquor/food license             | 新建、tenant improvement、即将开业、迁址、换牌                | 低成本底座；聚合、去重、时机评分、证据追溯               |
| B：商业施工情报       | Dodge One / Dodge Reports、ConstructConnect Project Intelligence、The Blue Book、地方 permit aggregators | 规划/设计/招标阶段、owner/GC/architect、plans/specs、bid date | 后续付费 connector；补齐公开数据覆盖、联系人和更早时机   |
| C：商业地产与品牌扩张 | 经许可的 CoStar/Crexi/LoopNet 数据或合作、broker/物业经理名单、购物中心租户变更、franchise expansion     | 签约租户、空置铺位、新店计划、多门店 rollout                  | 重点形成“尚未申请招牌许可”的领先信号；必须遵守供应商许可 |
| D：关系与投标网络     | GC/architect/property-manager 推荐、The Blue Book、SAM.gov/州和地方采购、ISA/地方协会                    | 已进入采购或招标的项目、重复客户和合作网络                    | CRM 导入、关系图谱、提醒和 Proposal 工作流               |
| E：主动需求生成       | Google Business Profile/SEO、Google Ads、Meta、本地展会、转介绍、车身/现场标识                           | 已有明确购买意图的 inbound                                    | 不替代；以统一 Opportunity inbox 接收和归因              |

商业施工行业中，Dodge 明确面向 GC、subcontractor、供应商和服务商提供经人工核验的规划至施工阶段项目、联系人、specs 和 alerts；ConstructConnect 也将 construction lead service、政府 bidding site、networking 和 trade association 列为项目机会来源。[Dodge Construction Network](https://www.construction.com/what-is-the-dodge-report/) · [ConstructConnect 指南](https://projects.constructconnect.com/hubfs/ebook/win-construction-projects/assets/downloads/2024-Bids-mobile.pdf) · [SAM.gov Contract Opportunities](https://sam.gov/opportunities)

市场上也已经出现专门为 commercial sign companies 读取并评分 municipal permits 的产品，证明“permit → trade-specific lead”是有人付费解决的问题；但其供应商自述不能替代独立客户访谈和转化数据。[PermitFeed for Sign Companies](https://permitfeed.com/for/sign-companies)

**SignFlow 定位决定：** 不与 Dodge/ConstructConnect 竞争全行业数据库，也不只做 Austin 数据镜像。MVP 用免费官方数据证明“更早发现 + 招牌专用评分 + 地图 + 人工审核”；下一步差异化是把多源事件合并到同一门店，并直接衔接 Site Survey、Mockup、Proposal 和双签。付费数据连接器应在试点客户证明其能提高 `qualified opportunity rate` 或缩短 `signal-to-first-contact` 后接入。

## 7. Source Registry 字段

```text
source_key, display_name, jurisdiction, platform_type, endpoint,
dataset_id, auth_type, field_mapping_version, cursor_strategy,
refresh_interval, license_url, terms_reviewed_at, allowed_uses,
retention_policy, attribution_text, pii_classification,
owner_role, enabled, health_status, last_success_at, last_schema_hash
```

每个来源上线前必须通过：可访问性、分页、增量游标、字段映射、许可证、历史回补、速率限制、错误重试和 schema drift 测试。

## 8. 分阶段接入顺序

### Source Gate 0：可用性验证

- 对每个 P0 来源保存 20 条样本和 schema hash。
- 验证 7 天连续运行、cursor 恢复及重复采集幂等。
- 如果 Austin building/CO 数据集不稳定，保留连接器并将具体 dataset 标记为 `QUARANTINED`，不得用假数据宣称覆盖。

### Source Gate 1：Austin/Texas 试点

- Phase 1 首批接入 Austin Sign/Banner permits、Austin commercial construction permits、Austin Certificate of Occupancy 与 Texas Sales Tax Austin locations；TABC、Places 和 CSV 保持后续来源候选，不计入当前四源完成率。
- 对 300 对实体进行人工标注；精确高置信读取投影聚合 precision 目标 `>=98%`，歧义实体自动治理 merge 为 `0`。
- Phase 1 先按第 5.2 节抽样 `min(100, 全部展示数)`；Phase 3 再运行 200 个 Opportunity 的 Hot/Review precision `>=70%` 连续质量门。

### Source Gate 2：第二城市复制

- 不修改通用适配器代码，仅新增 SourceDefinition/field map 即可接入至少一个新城市。
- 若需要修改核心管道才能接城市，必须记录 ADR 并重新评估连接器抽象。

## 9. 明确禁止

- 绕过登录、验证码、robots、付费墙或技术访问控制。
- 将联系人供应商数据描述为政府证据或确定需求。
- 无来源 URL/hash 的事实进入 Opportunity。
- 自动把低置信信号创建为 Project。
- 未经过许可审查就长期缓存或向客户再分发第三方字段。
