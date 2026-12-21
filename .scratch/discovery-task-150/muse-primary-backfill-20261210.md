# Muse 原件直接回补：影响范围与去重升级方案

OUR DESIGN / IN_REVIEW；任务150的限定准备包，不是另一份任务台账。Root 负责当前前端发布、唯一台账、云端只读预检、后续审查/执行/读回。本包独占本文件前缀与 `private/discovery-contact-review-20261205/task150-muse-primary-backfill-20261210/`，没有修改产品源码、schema、迁移、来源、旧原件或候选。

## 已保存原件核对（OBSERVED）

命令：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/muse-primary-backfill-20261210.prepare.py`，退出0。安全结果见同前缀 `.json`；含原文姓名/电话与具体字段的完整计划只在私有 `primary-extraction-plan.private.json`，目录0700/文件0600，不输出这些值。

- 真实输入为既存 `muse-tabs.response`，与既存导入 SQL 内 base64 body 逐字节相同；SHA256 为 `5bd0a46645377a138e529502672dcca84f2228ac33173d4fef2206caf81ecf02`。原观察 UTC `2026-12-05T08:26:06.006315+00:00` 从旧归档 insert 读取，不使用文件 mtime 或本次重放时间。
- 原件为官方 [TABS2027003554](https://www.tdlr.texas.gov/TABS/Projects/TABS2027003554)。原件 Project Number、地点街道与101单元均已由程序核对。`Location Address` 字段只据实证明街道/单元，不由这个字段补造城市、州或 ZIP。
- 复用 `primary_application_fields.py` 与 `primary_backfill.normalize` 重放出5个原文角色：TENANT、PROPERTY_OWNER、APPLICANT、RAS、DESIGNER；4个电话、0个邮箱，无可见附件链接。APPLICANT 仅有姓名，保留在 subjects，不生成空 PHONE/EMAIL 候选。
- 旧导入使用的 TENANT 姓名、电话与本次原件提取**逐字一致**。这只证明旧导入输入相同，不是当前云端候选、suppression或候选ID的证据；当前ID仍未知，未填假ID，未运行要求真实leadId/sourceVersion的 `process_primary_document`。
- 对5个角色分别保留 name/phone 的原字段 selector、URL、UTC、rawHash、来源key和原件号。全部角色均不等于招牌买方；来源记载、号码可达、采购权限和供应商选择分别判断，后3者没有新增证明。

## schema162 proof 前置条件（OBSERVED / 待Root核对）

本地事实源 `162_discovery_primary_application_contacts.sql` 的直接 proof 要求：

1. 来源key为 `contact:tdlr-tenant`，该 record 所属来源版本配置 `primaryContactRecipe.kind='TDLR_TABS'`，来源 VERIFIED/ACTIVE 且 permission PUBLIC_READ/APPROVED，后续版本没有 PAUSED/REJECTED/NOT_ALLOWED 否决。
2. 原件 URL 与 TABS recordId 精确对应；UTC不晚于当前时间；base64真实响应体与 rawHash一致；envelope为 `HTTP_RESPONSE_BODY_BASE64_V1` 且 httpStatus真实为200。
3. `primaryExtraction.ruleVersion='primary-application-fields-v1'`，leadKey为 `US:TX:AUSTIN:PR:13803182`，`applicationRecordId` 必须等于该lead的装修申请parent record的 `source_record_id`（预期 `13803182`，须查当前数据库确认）；相关官方原件号另存 `TABS2027003554`，两者不可混写。
4. candidate 的 channel/contact_value/role_label逐字匹配原件 extraction claim，identity_record_id指向此record，identity VERIFIED、permission PUBLIC_BUSINESS，且有此record的 CONTACT_VALUE evidence。实际成员读取仍受冲突和组织suppression门控制。

已保存2026-12-09 registry snapshot 仅见source id120/version1，VERIFIED但permission=REVIEW_REQUIRED、permissionUrl=null、recipe缺失。旧record虽然 PUBLIC_READ，却不能替代来源许可审查。source配置版本不可变；若云端仍如此，必须**追加一个经审查的新版本**，不改v1，也不假定下一版本号固定为2。保留现有source_kind=IDENTITY及原来源语义，只添加本次原件recipe和已核验权限信息；不自动激活全国调度。

旧原件 envelope 实际为小写 `http-response-bytes-base64-v1`，只有 format/body/byte_count，**没有持久化HTTP状态**。本包未把“可读/旧fetch成功”当成真实200：不凭推断构造满足proof的原件。Root先只读核对是否另有同一响应的真实状态元数据；没有时，另行在正常访问权限下取得新的真实响应及HTTP状态/UTC/hash，再重放、重核地点/单元/亲缘。新抓取不能冒用旧UTC，旧原件不改写。当前本包计划不具备直接proof就绪条件。

## 精确去重与升级（OUR DESIGN）

先按该lead的4个原件 PHONE tuple逐条匹配：姓名原文、原角色、channel与电话原文。角色分开匹配，即使两个角色同号也不把物业/设计师合并成TENANT。姓名或电话只有格式近似/归一化一致时不自动升级、不另建重复候选，转待核验。一个tuple匹配多行时停止该tuple，交Root处理歧义，不任选一行。

TENANT 的旧key仅为已存导入的hint：`US:TX:AUSTIN:13803182:TABS:TENANT:PHONE`。真正升级必须同时满足Root本次只读结果中的候选ID、key、lead、姓名、电话、旧identity_record的TABS来源/recordId/hash和完整旧role_label。旧角色说明 `TDLR TENANT; sign purchasing authority unconfirmed` 只有在这些事实全相等、明确映射为原件TENANT后才能更新为 `TENANT` 以满足proof；不得用包含TENANT的模糊匹配升级任意行。

- **唯一精确既有匹配**：复用同一个candidate id/key，不新增候选。可审查更新仅涉及 verification_method→PRIMARY_APPLICATION_RECORD、identity_record_id→新proof原件、必要时identity_status→VERIFIED、经核对的canonical role_label及actor。WHERE同时锁定本次读到的旧值，要求影响正好1行；并发漂移停止而非放宽条件。保持 contact_value、display_name、旧confidence枚举、suppression、authority/buyer/reachability及其证据不变，不重算联系人置信分。
- **精确已是PRIMARY且proof有效**：保留；只补不存在的必要evidence，重复运行不再创建候选/来源版本/record/search。
- **确认零匹配**：才按lead+TABS记录+role+channel+subject身份的稳定key新建（总tuple仍只有4个）。不把姓名看起来像个人就认定个人直联；新增默认BUSINESS_CHANNEL，保留原字段姓名/角色，若另有明确个人合同则由Root据原件判断。verification_method为PRIMARY，confidence_level仅用存储兼容默认CANDIDATE、不计算分数；buyerAuthority/reachability/authority为UNKNOWN，suppression为UNASSESSED。
- **冲突/权限不足/被suppressed/匹配歧义**：保留历史与原件，记录阻断，不删除冲突证据，不把原件读取成功当作解除suppression。SUPPRESSED继续SUPPRESSED；UNASSESSED继续UNASSESSED；既有CLEAR只保留其既有事实，不通过本包新增CLEAR。组织suppression仍由正式成员读取逐次判断，本包不读取任何租户suppression表。

旧record、旧source版本和旧evidence不可变且全部保留。候选更新前将本次Root读取的旧projection/旧identity record/evidence IDs/role/suppression保存在新的私有审查材料与新归档derived context中，不能只靠聊天记录。为新proof record追加 IDENTITY、ROLE、CONTACT_VALUE 三类evidence，独立组沿用同一TDLR原始发布者，不把新source版本当成第二独立来源。新证据不替代历史证据，不把SOURCE_ROLE解释为BUYER_AUTHORITY或REACHABILITY。

## DML影响上限（OUR DESIGN / 尚未执行）

| 共享研究表 | 影响范围 |
| --- | --- |
| source_catalog | 0或1个追加版本；仅 `contact:tdlr-tenant`。当前最新版本、recipe、许可与否决版本先只读核对；禁止UPDATE旧版。 |
| region_source_routes | 最多1条Austin CONTACT route关联新版本；优先级依现有已核对route/合同，不猜id或优先级，不改其它地区。 |
| records | 最多1条新proof envelope，保留真实响应字节/hash/UTC；如已有精确可用record则复用。HTTP200/permission缺口未解除前不生成假proof记录；旧record更新/删除均0。 |
| contact_candidates | 四个原件电话tuple按精确match分为复用/升级/新增；总目标4，不是额外新增4。已知旧TENANT输入相同，预期复用，但实际更新/新增数待Root只读preflight，不能宣称1升级+3新增已确定。APPLICANT无联系方式，不造候选。 |
| contact_evidence | 最多12条INSERT（4×IDENTITY/ROLE/CONTACT_VALUE），按candidate/record/claim唯一约束幂等；旧证据UPDATE/DELETE均0。 |
| contact_searches | 最多1条原件直接提取FOUND，result_count=4表示4个原件电话事实，不能写成4名有效买方。稳定key包含lead/source版本/record hash/规则；不覆盖旧attempt。 |
| 其它表 | lead业务事实/信号日期/签名/客户/租户/Auth/通知/外联/计费/AI/Project均0；不新增schema、供应商或物理列。 |

执行使用共享public研究档案的system actor（建议 `system:reviewed-public-discovery:20261210:muse-primary`）与稳定intent/idempotency key（lead+TABS号+source版本+rawHash+rule），organization为NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE，不能伪造租户。Root需固定唯一生产ref、限定影响行、事务锁住本lead/来源，审查整个DML并做精确postcondition回读；真实失败采用新前滚修复，无reset或破坏性rollback。

## Root下一次只读预检与汇合门

只读范围限 `private.discovery_regions/source_catalog/region_source_routes/records/leads/contact_candidates/contact_evidence/contact_searches`，不读Auth或租户表；含个人信息的结果只入私有文件，聊天与公共证据仅输出匹配计数、状态、hash和布尔证明。

1. 固定生产ref；查唯一leadKey当前id、renovation parent recordId、街道/unit，核对原件TABS关系；不能用旧导入SQL给当前DB赋予已验证状态。
2. 查该source全部版本及当前许可/暂停/否决、新版本号、已有route；查旧TABS record的真实raw bytes/hash/UTC/envelope和HTTP状态证据，确认source permission合法依据。旧archive原件与source权限不一致须保持可见。
3. 为4个原件tuple查完整候选精确匹配和同号/同名歧义、当前method/role/identity FK、全部旧evidence及冲突、archive suppression；输出每tuple的0/1/multiple与UPDATE/INSERT/SKIP/BLOCKED计划。不得只查旧key后假定其余角色不存在。
4. 补齐后才用真实leadId/sourceVersion运行 `process_primary_document`，审查其直接commands，生成上述受限DML。原件缺email仅进入固定来源缺字段待办；官方原件不要求第二外部来源、不计算置信度；尚未执行的固定来源不算穷尽，不能据此启动AI兜底。
5. DML执行后验证4tuple至多各一条、旧TENANT id未变、旧evidence仍在、原raw/source不变、所有proof返回精确selector且score=null、suppression前后相同、未知采购/可达/供应商状态未提升。成员API/前端显示验证留Root独立执行，不用本包的离线重放替代。

本包产物为可重复的**离线原件读取与审查计划**，不是live worker、数据库回补成功、成员端可见联系人或任务150完成。未闭合owner为Root / Discovery contact owner；影响是本次不能宣称Muse四角色电话已成为直接proof记录。解除条件为当前DB精确预检、来源许可及真实HTTP状态证据、DML审查/执行/回读与真实读取；下一动作按上述顺序推进，不占用当前前端发布关键路径。

最终验证（OBSERVED）：准备脚本连续复跑两次均exit0，私有计划内容一致且未覆盖变更；安全检查exit0，公共证据未含原件姓名/电话/邮箱，原件hash保持不变、私有目录0700/文件0600、无伪造DB ID或HTTP状态。结果见 `.verification.txt` 与 `.validation.json`；本包只生成计划，没有生成可执行DML或执行数据库验证。
