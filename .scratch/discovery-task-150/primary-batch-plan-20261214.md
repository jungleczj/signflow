# #150 DB驱动原件联系人批量规划器

OUR DESIGN / 2026-12-14。Root分配独立实现包，仅新增 `scripts/contacts/primary_batch_plan.py` 及测试。没有改共享runner/台账/UI，没有网络、数据库、外联、Git操作。它把真实DB输入转换成现有 `run_primary_contacts.py` 可消费的私有manifest，或者具体待核动作；生成manifest不等于已读取、更不等于已归档。

## 输入与现有程序复用

纯函数：`plan_primary_batch(registry, targets, *, project_ref, organization, actor)`。

- `project_ref`与`registry.projectRef`都必须为唯一生产ref；organization固定共享公开研究范围 `NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE`。actor必须为不含个人信息的 `system:...` 标识，不授予租户/外联权限。
- registry使用现有sources/regions/routes模型，不访问DB或重建来源数组。每个target明确提供当前执行源的 `sourceId/sourceVersion`，对应key必须是所给registry中的最新版本。id或key/version歧义、显式旧执行版本均拒绝。
- target提供 `leadId/leadKey/regionKey/renovationRecordId/addressNeedle/unitNeedle`，parentRecord提供DB原值 `id/recordId/sourceId/sourceVersion/sourceKey/rawHash/address/unit`，可保留 `appliedOn` 等历史字段。父记录id必须等于renovationRecordId，源ID/version/key必须在registry中精确存在，完整原地址/unit必须与target一致；不会根据同址猜主体或补单元。
- 同key旧父版本可以保留，当前读取仍用明确最新源；不能把父source字段重写成新版。TDLR是明确附加原件来源，允许Texas父装修记录与TDLR源不同，必须另附下述原件证明。
- 本规划器不按30天删除原件联系人任务。早期商机30天过滤归扫描器，不能用于阻止历史原申请的联系人回补。

三种结构化recipe `NYC_DOB_NOW/CHICAGO_PERMIT/SEATTLE_BUILDING` 直接调用既有 `primary_row_request`，因此复用精确固定endpoint、条款、id字段与字段选择；不重新实现连接器、不构造泛化搜索。source recipe变动未匹配已有合同则拒绝。该原字段读取仍不会声称原件详情、Contacts、附件已查完。

Fargo必须带原 `fargoReport`（现有helper字段：archiveRecordId/sourceId/sourceVersion/status/url/rawHash/observedAt/bodyBase64）；调用 `validate_fargo_report_binding` 逐字节/唯一Project anchor证明后才生成精确PrmtView URL。缺少proof生成待核，`verified=true`、猜ref或同址不能生成manifest。实际body只在私有输入/输出中，源码测试用虚构记录。

TDLR必须带 `publishedDocument`：本次已归档原件的 `sourceId/sourceVersion/recordId/url/rawHash/bodyBase64/observedAt/status/permission`。原源版本必须存在且已许可；完整原bytes/hash、实际TABS编号、精确官方项目URL、原页面 `Project Number` 与 `Location Address` 字段、完整父地址/unit均核对。truncated或complete=false拒绝，不采信flag。URL不凭id猜测，输入缺文档时只列待核；recordNeedle来自已验证原TABS编号，parent.recordId仍是本次装修申请号，两者不混写。私有manifest保留该原件证明供审查。

## 输出、去重与执行边界

| action | 含义 |
| --- | --- |
| READY_MANIFEST | 精确原件读取输入已满足，本规划器未执行任何读取 |
| WAIT_SOURCE_ACCESS | 当前来源暂停或权限不允许，不能执行、不能记无联系人 |
| REVIEW_PRIMARY_RECIPE | 当前DB来源没有原件recipe，需要补对应合同 |
| REVIEW_PRIMARY_ADAPTER | recipe存在但当前无已实现读取器，不能假装支持 |
| REVIEW_REPORT_PROOF | Fargo缺少真实已归档报表bytes证明 |
| REVIEW_PUBLISHED_DOCUMENT | TDLR缺少精确本次公开项目原件证明 |
| REVIEW_PARENT_SITE | 父原始记录没有持久地址，target也明确为空，不能借用lead派生地址 |
| REVIEW_REGION_ROUTE | 当前执行来源缺少当前城市明确CONTACT/DISCOVER路由，不自动继承州级覆盖 |

错hash、错父记录、错原地址/unit、错源版本、冲突重复、未经合同核实的URL均抛固定脱敏验证code，而非降级为无结果或悄悄换来源。所有entry初始contactCount=null、missingFields=[]、originalSurfacesComplete=false、externalLookupAllowed=false。这些状态表达尚未判断，不能解释成联系人缺失。

批次按 leadId/sourceId/sourceVersion/parentId 排序；字节语义一致的重复target去重，互相冲突则拒绝。同一leadId不能混入另一leadKey/region/父记录/地址。manifest保留完整registry，使实际runner继续校验版本漂移，actor统一注入。现有robots、限额、租户suppression、实际归档及真实receipt不由planner代替；本包不实现AI或外部搜索。

CLI私有输入JSON为 `{projectRef, organization, actor, registry, targets}`。输入要求普通文件且无group/other权限；输出目录必须全新，0700，plan与逐条manifest均0600/exclusive写入。不覆盖既有目录。只在标准输出打印状态计数，不打印商家地址、原件、人物、邮箱电话或URL。

```sh
python3 -B scripts/contacts/primary_batch_plan.py \
  --input private/<root-reviewed-current-db-bindings>.private.json \
  --output-directory private/<new-exclusive-plan-directory>

# 由Root审查后另行逐条执行；本包未执行：
python3 -B scripts/contacts/run_primary_contacts.py \
  --manifest private/<new-exclusive-plan-directory>/manifest-0001.private.json \
  --raw-directory private/<new-exclusive-original-run-directory>
```

Root负责导出真实48条父绑定、选择适用原件源、运行planner及执行真正就绪项；本包只用合成数据测CLI私有文件权限，没有生成任何真实联系人manifest或声称全国回补完成。

## 当前diff验证

OBSERVED：先红测缺少模块（同名前缀red.txt，exit1），实现后13项定向测试通过；覆盖3个结构化来源的精确URL、2010原申请不被30天截断、历史父版本保留、缺recipe与暂停状态、旧源漂移/错父/错site/unit、确定性重复与冲突、scope/actor、TDLR真实形状的原件bytes及错hash/URL/截断、Fargo原报表证明、CLI输出无业务值及0700/0600/拒绝覆盖。回归 `test_primary_batch_plan test_run_primary_contacts test_primary_structured_runner test_fargo_primary_binding` 共61项exit0。日志同前缀green.txt/regression.txt。以上均是合成合同验证，不替代Root的真实DB输入、实际网络与云回读证据。

## 真实TDLR重复角色标签修复

OBSERVED：Root真实输入指出先前对完整原页调用通用 `fields(root)` 会把不同角色的重复标签当作冲突。先追加合成重复Name/Phone及身份冲突反例，旧实现15项中2error（identity-red.txt）后修复。新增导出 `document_identity(body)`，只返回显式 `project number`、`location address` 的dt/dd或两列tr，根本不构建角色字段图。重复角色标签值不同不影响身份判断；两个身份字段出现不同值仍拒绝，不放宽地点匹配。

同prefix identity-green.txt记录15项exit0。本机只读 `primary-batch-documents-1214.private.json` 中唯一真实TDLR record，base64原bytes与其raw_hash匹配，两个身份字段都存在且非空，helper成功；未输出值、未改原件、未云写。Root prepare可复用该helper，真实地址格式不一致仍保留待核，不由本包省略街道/单位或放宽对应关系。

## 缺失父地址与地区路由门

OBSERVED：Root真实48条中6条父record.address为空，lead派生地址不能冒充持久原件字段。新增允许parent.address与target.addressNeedle**均显式None**时列REVIEW_PARENT_SITE，无manifest，contactCount仍null，其他就绪条目可继续；任一边有地址而另一边为空仍拒绝，两边非空冲突和unit错配仍拒绝。最初17项1failure/1error的红检查与修复后绿检查分别保留。

第二边界是地区注册表：region key必须唯一存在，route必须引用真实region/source；执行manifest之前必须有该**当前执行来源版本**到该**精确地区**的CONTACT或DISCOVER路由。没有路由列REVIEW_REGION_ROUTE，不把其他城市、旧版本route、DIRECTORY或父州注册替代。错误/不存在region拒绝，不生成未知地区URL。新增19项中2failure红测后修复，19项定向和67项相关回归exit0，日志为region-green.txt/final-regression.txt。没有添加国家继承逻辑、自动证明地址或新来源。
