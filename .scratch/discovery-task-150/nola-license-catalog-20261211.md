# NOLA hjcd-grvu 候选CONTACT来源登记准备

OUR DESIGN / **PREPARED_NOT_EXECUTED**。固定key `us-la-new-orleans-occupational-business-licenses` v1：当前parser未声明SOURCE_KEY，按负责人指定fallback固定；datasetId与parser均为hjcd-grvu。kind **IDENTITY**，region **37 / US:LA:CITY:NEW_ORLEANS** 一条 **CONTACT** 路由；保持 `DISCOVERED / REVIEW_REQUIRED / autoRefresh=false / earlyLeadReady=false`。本包不执行网络、DB、Git，不改parser、共享数组、schema、既有来源或台账。

## 精确范围与原始证据边界

快照 `source-config-20261211.json`（02:13 UTC、200来源版本）未找到同key/URL/dataset。SQL仍在执行前拒绝当前DB同dataset冲突，不能把快照当实时查询；若已有来源，应审查其当前版本，不重复建source。

| 私有表                                  | 最大新增 | 范围                                                                                                      |
| --------------------------------------- | -------: | --------------------------------------------------------------------------------------------------------- |
| source_catalog                          |        1 | 指定key/v1、IDENTITY、待审不激活。                                                                        |
| region_source_routes                    |        1 | region37 CONTACT、priority20。                                                                            |
| field_mappings                          |       15 | 实际businessname/ownername/businesstype/license/startdate、site/street/unit/city/state/ZIP及phonenumber。 |
| records                                 |        1 | 12月11日实际robots200原始字节/hash/UTC；PUBLIC_READ只表示私有研究捕获。                                   |
| lead/contact/tenant/Auth/Project/schema |        0 | 不发布联系、不建商机、不自动运行或外联。                                                                  |

**原metadata有个人缓存，未复制。** 49,835字节原metadata包含31列，22列带cachedContents及top/largest/smallest等真实样本。负责人已明确同意只归档1份robots raw；31列完整白名单定义以 **DERIVED_SCHEMA_PROJECTION** 放configuration，显式保留原metadata URL/UTC/hash，并注明省略个人缓存、原body仍在既有private。净化projection不作为原始HTTP字节或raw证据。个人license rows及其解析值均未进入SQL或safe；没有为第二raw新增网络请求。

市府Policy135仅引用既有 **source335/v1** 与实际原PDF hash `20710e6564092636ac42c6979a2a63cbe6cc399ec684b3f608cbc74766b6beb1`，已本地核验原字节，不重复归档。dataset licenseId缺失；捕获依据不扩大成数据复用、联系人发布或外联许可。新source仍REVIEW_REQUIRED，唯一raw明确captureOnly/sourcePermissionReviewRequired，既有335不修改。

## 角色、日期与复用门

businessname保持BUSINESS_SUBJECT，ownername仅SOURCE_LICENSE_OWNERNAME_ONLY；phonenumber是该执照商务PHONE候选，不据ownername推断电话归属。历史businessstartdate不证明本次入驻，更不能当装修申请日或刷新装修时效；主体查询不套30天截断。当前装修tenant、采购权、可达性、供应商状态均UNKNOWN；WhatsApp/LinkedIn与外部交叉验证NOT_RUN。

营业执照不是本次装修许可原件。该补充路径保持 **EXTERNAL_MULTISOURCE**，仍需版本化确定性评分、证据去重、最高无歧义发布门与当前tenant/site/unit验证；不套用原许可免分数规则。parser只提取候选，不授予发布资格。

configuration保存既有parser路径/hash/ruleVersion及实际15字段query合同：正常SODA GET、精确address或公开street字段、100行上限、businessstartdate排序。模板不含真实地址/联系值。达到limit则不宣称完整，未通过permission/classification门不得自动复用；`automaticExecutionEnabled=false`。没有新框架、依赖、物理列或固定数组。

## 审查与验证

actor `system:task150:nola-license-catalog:20261211`，intent `task150:nola-occupational-license-catalog:20261211:v1`；organization为NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE。既有INSERT…ON CONFLICT模式加intent锁、statement30s/lock5s、region/source/dataset/Policy335前置门，以及全部source/route/mapping/raw值和原body hash/精确count回读门，漂移即失败，不覆盖旧版本。

唯一当前私有候选SQL：`private/discovery-contact-review-20261205/task150-nola-license-catalog-20261211/catalog-reviewed-import-v2.local.sql`，**49,186字节**，SHA256：

`bf573f1414398d703886d84e643b1674f62797ad654409db6c4be3337c432e66`

首次prepare成功后，共享parser在主代理核心修复中改变hash；重放按immutable gate拒绝覆盖旧SQL。只在本包生成v2，更新实际parser引用hash，保留旧无v2草稿不执行；source候选仍v1，尚无DB写入。当前v2私有计划为 `catalog-plan-v2.private.json`。

同目录 `catalog-preflight.readonly.sql` 与 `catalog-readback.readonly.sql`只返回来源元数据、flags、计数和hash有效性，不输出原body、姓名、phone或cachedContents。目录0700、私有文件0600。[安全计划](./nola-license-catalog-20261211.json)及[静态校验](./nola-license-catalog-20261211.validation.json)不替代云端执行证据。

- `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nola-license-catalog-20261211.prepare.py` → exit0，仅从既有hash核验材料生成本地SQL。
- `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nola-license-catalog-20261211.validate.py` → exit0，tokenize SQL所有INSERT值，核1/1/15/1、31列derived定义、22列cache排除、唯一robots原字节、政策引用与external验证门。

root可在下一轮核唯一ref `cqgahycxekkmjgowwldo`、当前去重、SQL精确hash后决定是否执行并安全读回；本包未在SQL服务器解析/执行，不宣称新渠道或联系人已入库、已验证或已发布。
