# 美国招牌业务线索数据源目录

**版本：** 1.0（2026-08-29）  
**首发区域：** Austin / Texas  
**目的：** 比竞争产品更早识别开店、装修、迁址、换牌和许可事件，同时保留合法来源与证据。

## 1. 优先级定义

- P0：首个试点必须接入或完成健康验证。
- P1：MVP 后半段接入，提升覆盖和联系方式完整度。
- P2：验证付费意愿后接入。
- `early` 表示可能早于招牌采购；`confirming` 表示需求更明确但可能偏晚。

## 2. 数据源矩阵

| 优先级 | 来源 | 典型信号 | 时机 | 接入方式 | 关键字段 | 风险/限制 |
|---|---|---|---|---|---|---|
| P0 | Texas TABC Pending Original Applications | 新餐厅、酒吧、酒店牌照申请 | early | Texas Open Data/Socrata | applicant、trade name、address、status、received date、license type | 不含续期但需持续验证 schema |
| P0 | Texas Sales Tax Locations | 新增销售税营业地点、状态变化 | early | Texas Open Data | taxpayer、outlet、address、start/end/status | 法定名与 DBA 需实体匹配 |
| P0 | Austin Building/Tenant Improvement permits | 装修、改造、用途变化 | early | Socrata/Accela dataset | permit、description、valuation、address、applicant、dates | 数据集 view 可能下线；Phase 0 先做健康检查 |
| P0 | Austin Sign/Banner permits | 明确招牌、照明、面积、variance | confirming | Socrata | permit no、subtype、install/removal、illumination、area、applicant | issued 数据常偏晚；申请人可能是竞争招牌公司 |
| P0 | Certificate of Occupancy | 接近开业/使用变更 | confirming | City open data | address、use、issue date、status | 公开 view 稳定性需验证 |
| P0 | Google Places | FUTURE_OPENING、Place ID、网站、电话、营业状态 | early/confirming | Places API | businessStatus、openingDate、displayName、address、lat/lng、websiteUri、phone | 需 field mask、缓存和 attribution 合规；不能当自有数据库再分发 |
| P0 | 用户 CSV | 自有客户、物业、现场名单 | mixed | CSV upload | mapped fields、owner、consent/provenance | 必须预览映射、去重和错误报告 |
| P1 | City business licenses | 新企业和地点登记 | early | Socrata/CKAN/ArcGIS/CSV | entity、DBA、address、license dates/type | 城市覆盖和字段差异大 |
| P1 | Planning/zoning/site plan | 新建、用途和租户变化 | early | ArcGIS/CKAN/Accela | case、parcel、address、description、hearing dates | 需要 parcel→address 解析 |
| P1 | Food establishment plan review/inspection | 餐饮开业准备 | early/confirming | city/county open data | establishment、address、review/inspection date/status | 公开数据常只有检查结果，未必含早期申请 |
| P1 | Franchise/brand location feed | 连锁品牌新店 | early | RSS/API/partner/manual | brand、market、address、opening window | 许可和版权需逐源审查 |
| P1 | CRM import/webhook | 已有客户新地点和推荐 | early | HubSpot/Salesforce/CSV | account、contact、deal、source | 双向同步冲突策略 |
| P2 | 商业地产/租赁合作数据 | 新签租户、租约、物业经理 | very early | licensed feed/partner | tenant、property、suite、lease dates | 价格、合同和再分发限制 |
| P2 | 商业联系人提供商 | 决策人联系方式 | enrichment | licensed API | role、email、phone、confidence | 不作为需求事实；需来源、退订和许可审计 |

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

## 4. Source Registry 字段

```text
source_key, display_name, jurisdiction, platform_type, endpoint,
dataset_id, auth_type, field_mapping_version, cursor_strategy,
refresh_interval, license_url, terms_reviewed_at, allowed_uses,
retention_policy, attribution_text, pii_classification,
owner_role, enabled, health_status, last_success_at, last_schema_hash
```

每个来源上线前必须通过：可访问性、分页、增量游标、字段映射、许可证、历史回补、速率限制、错误重试和 schema drift 测试。

## 5. 分阶段接入顺序

### Source Gate 0：可用性验证

- 对每个 P0 来源保存 20 条样本和 schema hash。
- 验证 7 天连续运行、cursor 恢复及重复采集幂等。
- 如果 Austin building/CO 数据集不稳定，保留连接器并将具体 dataset 标记为 `QUARANTINED`，不得用假数据宣称覆盖。

### Source Gate 1：Austin/Texas 试点

- 接入 TABC、Sales Tax、一个 Austin permit 源、Places 和 CSV。
- 对 300 对实体进行人工标注；自动合并 precision 目标 >= 98%。
- 人工抽样 200 个 Opportunity，Hot/Review 桶 precision 目标 >= 70%。

### Source Gate 2：第二城市复制

- 不修改通用适配器代码，仅新增 SourceDefinition/field map 即可接入至少一个新城市。
- 若需要修改核心管道才能接城市，必须记录 ADR 并重新评估连接器抽象。

## 6. 明确禁止

- 绕过登录、验证码、robots、付费墙或技术访问控制。
- 将联系人供应商数据描述为政府证据或确定需求。
- 无来源 URL/hash 的事实进入 Opportunity。
- 自动把低置信信号创建为 Project。
- 未经过许可审查就长期缓存或向客户再分发第三方字段。

