# Philadelphia Carto 固定CONTACT来源登记准备

OUR DESIGN / **PREPARED_NOT_EXECUTED**。这是任务150的限定候选登记证据，不是第二份任务台账；沿用既有Kansas catalogue INSERT模式，没有新框架、依赖、物理列、表或迁移，没有执行DB/Git/网络。

拟登记key为 `us-pa-philadelphia-issued-permits-carto` v1，kind **ISSUED_PERMIT**，region **77 / US:PA:CITY:PHILADELPHIA** 的 **CONTACT** 路由。保持 `DISCOVERED / REVIEW_REQUIRED / earlyLeadReady=false / autoRefresh=false`，不建立申请scanRecipe。完整48字段无申请日期/电话/email，所以此渠道只作原许可角色补充，不能用签发日期冒充近期申请；OPA owner仍不得提升为申请人或买方。

## 去重与精确范围

OBSERVED：保存的最终snapshot（199来源版本、08:29 UTC）未找到该key、官方目录URL、Carto endpoint或配置中的相同host/dataset来源；Philadelphia旧eCLIPSE **86/v1** 与当前 **286/v2** 均保留。不把保存快照当实时DB检查；主代理必须先运行准备的read-only preflight核对当前唯一project ref及同URL/dataset冲突。若发现既有分发来源，不新建source，回到现来源版本审查。

| 私有表                                                     | 最大新增 | 限定范围                                                                                                                        |
| ---------------------------------------------------------- | -------: | ------------------------------------------------------------------------------------------------------------------------------- |
| discovery_source_catalog                                   |        1 | 指定key/v1；ISSUED_PERMIT、DISCOVERED/REVIEW_REQUIRED。                                                                         |
| discovery_region_source_routes                             |        1 | region77、新source、CONTACT，priority20。                                                                                       |
| discovery_field_mappings                                   |       15 | 仅48字段schema中实际存在且类型匹配的常用身份、签发日期、状态、范围、地址/unit及角色字段；没有application_date、电话/email映射。 |
| discovery_records                                          |        4 | Carto robots200、官方目录/inline条款200、LIMIT0 schema200、aggregate200原始字节；不含个人sample或派生角色文件。                 |
| leads/contact_candidates/contact_evidence/contact_searches |        0 | 不建商机、联系人、不外联、不改租户/Auth/Project。                                                                               |

actor固定为 `system:task150:philadelphia-catalog:20261211`，幂等intent固定为 `task150:philadelphia-issued-permits-carto:20261211:v1`；organization为 `NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE`，不伪造租户。

## 许可与事务边界

PUBLIC_READ仅描述这4份已经取得的**私有研究HTTP响应**，不授予整个来源的复用、激活、联系人发布或外联许可。source仍REVIEW_REQUIRED；目录里的City保留权利/as-is/使用责任条款保留，完整动态license文章尚未取得，配置明确 `permissionReviewPending=true`。每份raw均 `captureOnly=true / sourcePermissionReviewRequired=true / sourcePermissionStatus=REVIEW_REQUIRED / datasetActivationAuthorized=false`。原始快照继续在既有private schema，不新增GRANT/API。

SQL只INSERT ... ON CONFLICT DO NOTHING，按intent advisory lock、30秒statement/5秒lock限额。开始及写后核对region精确身份、新key/actor/intent、同host/URL/dataset不重复、286/v2仍是eCLIPSE最新版本、source/route/mapping全部指定值及4份raw字节/hash。若已有来源/版本或任何漂移，事务失败，不覆盖旧数据。实际相同SQL可幂等重放；未在服务器解析或执行，不声称行为实测通过。

## 私有SQL与本地验证

唯一候选SQL：`private/discovery-contact-review-20261205/task150-philadelphia-20261210/catalog-reviewed-import.local.sql`，**157,491字节**，SHA256：

`d33addd26c09338c8bc5e02d7fc99bca48d2ba99d2df198bad225649ff7e8e15`

配套 `catalog-preflight.readonly.sql` 只返回当前region及候选/相关source元数据；`catalog-readback.readonly.sql` 只返回source flags、路由/映射计数和raw hash有效性，不返回body、姓名或联系人值。目录0700、SQL/私有计划0600。[安全计划](./philadelphia-source-20261210.catalog-plan.json)列精确范围与原hash；[静态校验](./philadelphia-source-20261210.sql-validation.json)不是数据库执行结果。

- `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/philadelphia-source-20261210.prepare.py` → exit0：按既有证据生成SQL，仅本地文件写入。
- `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/philadelphia-source-20261210.validate-sql.py` → exit0：重新tokenize每个INSERT值、解base64并与4个原body逐字节/hash比对，验证1/1/15/4、来源待审/raw capture-only分离、个人sample排除、权限与无UPDATE/DELETE/DDL/激活。首次校验脚本有引号语法错误，发生在执行前；修正后已完整跑过，不涉及DB或网络。
- [实读离线验证](./philadelphia-source-20261210.json)：9份原HTTP捕获、48字段、3私有样本、1,040条签发窗口aggregate以及data.phila.gov robots403停止门均核验通过；本轮没有额外网络。

Owner root：先核唯一ref `cqgahycxekkmjgowwldo`、当前冲突、SQL hash与限定capture-only许可解释，再决定是否执行；如执行需安全readback证明候选未激活、4hash有效且无lead/contact写入。未完成该门前状态保持PREPARED_NOT_EXECUTED。
