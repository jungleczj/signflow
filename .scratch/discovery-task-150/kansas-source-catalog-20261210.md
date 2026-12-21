# Kansas DataKC 固定来源目录入库准备

OUR DESIGN / PREPARED_NOT_EXECUTED；任务150的受审DML准备包，不是第二份任务台账。本包没有执行网络、云端SQL、Git、迁移或浏览器操作。Root负责实际项目ref复核、最终SQL审查/执行和安全读回。只新增本证据前缀及私有 `task150-kansas-source-catalog-20261210/`，没有改原Compass来源或产品源码。

## 已观察的登记依据

来自已有 `.scratch/discovery-task-150/next-city-fixed-20261210.source-proposal.json` 与真实请求manifest的4份HTTP200：官方robots、terms、dataset metadata、max(AppliedDate)+count聚合。程序逐项核对它们确实在manifest中、未截断、URL属于 `data.kcmo.org`、原UTC有效、字节数和SHA256一致。未读取数据集的历史行或新近期申请。

官方metadata将 `ntw8-aacc` 归属于 **Department of City Planning - City of Kansas City, Missouri**。DataKC是单独公开发布的数据渠道，和原Compass交互门户不同；登记不重试Compass、不作为绕过其拒绝的技术路径，也不是新增联系人平台。

真实聚合只有 `latest_application=2025-05-09T00:00:00.000` 和 `total_records=681036`。元数据的daily/nightly声明不覆盖这个过期事实；登记保持 `DISCOVERED / REVIEW_REQUIRED / early_lead_ready=false / autoRefresh=false`，没有可运行scanRecipe，不推荐激活，不声称近期30天覆盖。配置保存原件证据URL/UTC/hash、动态发现地区/入口/方法/原发布者、研究限定query，以及`latestAppliedDate=2025-05-09`、`disclaimerRequired=true`、`permissionReviewPending=true`。

现有 `source-config-current-20261210.json` 捕获于 `2026-12-10T07:49:33.32858+00:00`，声明唯一ref `cqgahycxekkmjgowwldo`。其中Kansas City, MO的region id为**51**；旧Compass为id58/v1，只有DIRECTORY路由。新key和endpoint在该快照均未出现，地区ID没有猜测。执行前仍须Root核对当前ref和scope，不能把保存快照当实时数据库状态。

## 精确影响范围

| 表 | 最大新增 | 范围 |
| --- | ---: | --- |
| private.discovery_source_catalog | 1 | `us-mo-kansas-city-open-data-cpd` v1；APPLICATION、SOCRATA；channel_key=null，不创建联系人平台。 |
| private.discovery_region_source_routes | 1 | region51、新source、DISCOVER，priority20；只为候选目录路由，source生命周期阻止运行。 |
| private.discovery_field_mappings | 14 | 元数据逐列存在且类型匹配：permitnum、applieddate、description、originaladdress1/2、originalcity/state/zip、link、contractorcompanyname/licnum/statelic/trade、businesslicensecontractor。OriginalAddress2保留address_line2，不擅自当精确suite。 |
| private.discovery_records | 4 | 原robots/terms/metadata/aggregate响应，base64真实字节、真实HTTP200/UTC/hash；不创建实际许可记录或用max日期冒充某条申请。 |
| leads/contact_candidates/contact_evidence/contact_searches | 0 | 不含近期商机、买方、联系人、外联、租户、Auth或Project写入。 |

system actor为 `system:reviewed-public-discovery:20261210:kansas-catalog`，intent/idempotency为 `task150:kansas-datakc-catalog:20261210:v1`；organization为NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE，不伪造租户。

## 响应快照权限与来源许可分开

schema149的records.permission_status只能为PUBLIC_READ/APPROVED，不能存REVIEW_REQUIRED。Root已明确批准沿用Cannon capture-only边界：这4条**私有研究快照的PUBLIC_READ只表示取得公开HTTP响应**，不授权整个dataset的复用、联系人发布、来源激活或外联。source仍严格REVIEW_REQUIRED/DISCOVERED；官方terms URL、强制disclaimer及许可待审都持久化在source配置。每条rawPayload均 `captureOnly=true / sourcePermissionReviewRequired=true / sourcePermissionStatus=REVIEW_REQUIRED / datasetActivationAuthorized=false`，并写明限定permissionBasis。原terms HTML原文也完整保留，robots不冒充数据许可。

这些数据继续位于已有非Data API的private schema，未新增GRANT/RLS/API，不向匿名或成员暴露原始body或metadata样本。公开报告不含metadata缓存中的个人/企业样本，SQL和raw body只保存在0700目录/0600文件。若Root撤回上述capture-only解释，应停止执行raw部分并保留准备材料，不把source升级成PUBLIC_READ来迁就schema。

## 可审查产物、幂等与风险门

唯一当前候选为私有 **`reviewed-import-v2.local.sql`**，SHA256：

`a833d13681beacf26e912fa964be6924081ceb4fcf6378458afd00f45d5a327c`

字节数927898。配套安全读回为私有 `readback-v2.sql`，仅返回source元数据、source/route/mapping计数、4个hash及body hash有效布尔，不返回body、column samples、电话或姓名。完整安全计划见本前缀 `.json`；私有 `reviewed-plan-v2.private.json` 包含同一hash。旧无v2后缀文件是落实Root显式capture flags前的准备草稿，保留现场，**不执行旧草稿**。

SQL只用限定INSERT…ON CONFLICT DO NOTHING，没有UPDATE/DELETE/DDL/权限改动；source version和raw snapshot不可变。事务加intent级advisory lock、30秒statement/5秒lock限额；先核对region id+key+state/type、Compass历史identity、同endpoint/URL没有其它source重复，再要求新key不存在或仅有本actor/同intent v1。发现别的版本、别的actor、配置/route/mapping/raw值漂移立即失败，不用覆盖纠偏。

INSERT后核对source全部指定字段、route全部指定字段、14组mapping、每份raw的URL/UTC/hash/权限/actor/captureOnly等。数据库重新decode并sha256真实body，核对原字节数；最后精确后置count为1/1/14/4，并要求本actor在lead/contact相关表的计数0。相同intent可重放并复用相同行；失败保留现场，不能扩大WHERE或改旧版本制造成功。

## 本轮离线验证

1. `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/kansas-source-catalog-20261210.prepare.py`：exit0。只程序核对已有证据并生成私有SQL，不触发SQL执行。
2. `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/kansas-source-catalog-20261210.validate.py`：exit0；`.validation.json`。从生成SQL重新tokenize每个INSERT值并解base64，验证4原body/hash/UTC、1/1/14/4范围、private0700/0600、source待审与raw captureOnly分离、没有mutation或activation语句。验证结果不是数据库执行结果。

本环境没有SQL服务解析器；尚未在数据库做语法/行为验证，也没有云端readback。Root执行前最终审查项目ref、SQL精确hash/范围和capture-only许可边界；执行后按v2读回验证source仍DISCOVERED/REVIEW_REQUIRED、flag均false/待审、hash全有效且没有新lead/contact。Owner Root；解除条件为限定DML经审执行并安全读回。这个包不使来源获得近期覆盖、联系人事实或自动运行资格，任务150整体仍未完成。
