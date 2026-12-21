# Austin 近 30 天商业装修 PR 官方申请源实测

观察日：2026-12-05。只读研究；不访问 AB+C 被拦路径、不登录、不联系门店、不改产品代码或云端数据。

## OBSERVED：已取得申请级来源

- [Austin Plan Review Cases（n8ck-xkda）](https://data.austintexas.gov/d/n8ck-xkda)，[官方元数据](https://data.austintexas.gov/api/views/n8ck-xkda.json)，[联邦 data.gov 目录](https://catalog.data.gov/dataset/plan-review-cases)。官方说明为取自 AMANDA 的已提交 PR 案件，Daily 更新，非 Issued Construction Permits。
- 对应官方 GIS：[Shared/Permits/MapServer/9](https://maps.austintexas.gov/arcgis/rest/services/Shared/Permits/MapServer/9?f=pjson)。字段含 APPLIED_DATE、STATUS_CURRENT；渲染状态包括 In Review、In E-Review、Awaiting Update。该路径与 Socrata 同源，不算独立事实复核。
- Socrata 数据更新时间 `2026-12-04T18:19:20Z`；本次读取 `2026-12-05T07:15:53.750357Z`；全源最大 `applied_date` 为 `2026-12-04T00:00:00.000`。源日期是未标时区的 calendar_date，未擅自解释成 UTC 申请瞬间。
- 明确请求字段 `permit_number,folderrsn,referencefile,project_name,folder_description,sub_type,work_class,folder_section,status_current,status_date,applied_date,issued_date,propertyrsn,web_link,remodel_repair_footage`，不请求 applicant/owner/other 的姓名、电话、邮箱或通讯地址字段。描述联系方式格式扫描命中 0。

查询窗口为 `applied_date >= '2026-11-05T00:00:00' AND applied_date < '2026-12-06T00:00:00'`，包括 12 月 5 日全天；源最大日为 12 月 4 日，因此与截至 12 月 5 日的窗口没有记录差别。另限 `sub_type like 'C-%' AND work_class in ('Remodel','Addition and Remodel')`，按申请日和编号倒序，limit 1000。

完整 URL、选定字段响应、读取时点与响应 SHA-256 保存在同目录 `plan-review-source.json`。取得 201 行、201 个不同 permit_number、201 个不同 folderrsn。116 行没有 issued_date，其中有 1 行 VOID；不能把全部 116 行自动升级为有效商机。

| 状态                                                                                   | 数量 |
| -------------------------------------------------------------------------------------- | ---: |
| Approved（有 issued_date）                                                             |   85 |
| In Review                                                                              |   48 |
| Awaiting Update                                                                        |   40 |
| Prerequisite Review Approved                                                           |   13 |
| e-Prerequisite Review Pending                                                          |    7 |
| Awaiting Upload                                                                        |    3 |
| Pending / In E-Review / Awaiting Update - Fee Paid / Awaiting Update - Fees Due / VOID | 各 1 |

## OBSERVED：确有近期申请且未签发的店面装修记录

下表由明确用途和施工描述筛选，未将办公室、住宅、天线、修屋顶、无施工的用途变更和未来租户白盒统一算店铺。所有列出的记录在选定字段响应中没有 issued_date。

| PR 编号 / folderrsn       | 商业地址                           | 申请日     | 当前状态                     | 描述的装修范围（中文释义）                                                                  |
| ------------------------- | ---------------------------------- | ---------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| 2026-156125 PR / 13812621 | 4410 E WILLIAM CANNON DR           | 2026-12-02 | In Review                    | 1,152 平方英尺办公室改餐厅，含拆除、封闭前廊、新厕所和隔油设施                              |
| 2026-156191 PR / 13812689 | 3120 PALM WAY UNIT 150             | 2026-12-02 | In Review                    | 既有餐厅室内装修                                                                            |
| 2026-154777 PR / 13811055 | 610 E STASSNEY LN UNIT C2          | 2026-11-30 | In Review                    | 金融服务场所改电子烟店，铺地板、粉刷和商品展示柜                                            |
| 2026-154352 PR / 13810585 | 2901 MEDICAL ARTS ST               | 2026-11-25 | In Review                    | 3,758 平方英尺场地改商业零售用途，拆除、新墙、吊顶、装修和机电管线                          |
| 2026-153966 PR / 13810099 | 301 CHICON ST UNIT C               | 2026-11-24 | Awaiting Update              | 理发店改有限餐厅，约 2,012 平方英尺装修、新隔油设施                                         |
| 2026-153856 PR / 13809977 | 112 WILL DAVIS DR UNIT 115         | 2026-11-24 | In Review                    | 既有白盒改咖啡店并装修内部                                                                  |
| 2026-150664 PR / 13806316 | 6929 AIRPORT BLVD BLDG B UNIT 140  | 2026-11-17 | Awaiting Update              | 空置零售场地改儿童抓娃娃游乐场，含内部装修、屋顶设备和供电                                  |
| 2026-147857 PR / 13803182 | 1212 E 7TH ST UNIT 101             | 2026-11-10 | Prerequisite Review Approved | 原拟办公室 shell 改咖啡店，约 1,300 平方英尺 finish-out；仍处前置审查，不能说已通过正式审查 |
| 2026-146753 PR / 13801971 | 1628 OHLEN RD                      | 2026-11-06 | Awaiting Update              | 商品货架、隔间试衣室和收银柜台；商户品牌未在已取字段中明确                                  |
| 2026-146124 PR / 13801207 | 8110 E US 290 HWY SVRD WB UNIT 220 | 2026-11-05 | In Review                    | shell 空间改门窗展示厅与仓库；属于混合展示/仓储用途，单独保留范围说明                       |

## INFERRED 与未闭合门

这些是可核验的早期店面施工/入驻信号，已解决仅用签发 BP 回查造成的申请阶段覆盖缺口。它们尚不能单独证明没有 SB 申请，更不能证明尚未确定招牌供应商。本子任务不重复根代理的 SB 排查；同址、同单元、别名/地址标准化和来源时效均须继续处理。

`Prerequisite Review Approved`、`Awaiting Upload` 和正文中的批准提示可能含不同流程状态，不用单一字段推断完成受理。两条 Alpine Road 的零售用途变更明确 No work proposed，未放入上述装修表。商业分类本身也不能代替描述审查。

Owner：根代理／数据负责人。影响：尚不能声称三条件（近期店铺装修、未提交招牌、采购仍开放）全部满足。解除条件：对具体商业地址与单元完成全状态 SB 记录排查并保留延迟限制；采购开放仍须公开选商证据或后续获授权的人工确认。未找到 SB 匹配最多表述为“本次可见来源中未发现”，不能声称全市实时不存在。

## 验证记录

- 只读 Python urllib 官方 API 请求退出 0：元数据、全源日期聚合、近 30 天类型聚合、选定字段 201 行记录。
- 本地 JSON 读回检查退出 0：201 行及两个唯一键计数均为 201；缺失 issued_date 116；联系方式格式命中 0。
- 未进行全量 AB+C 门户查询或采购访谈；未将未取得的证据记为通过。
