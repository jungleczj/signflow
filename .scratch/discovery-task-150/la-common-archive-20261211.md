# Task150 洛杉矶历史捕获的通用归档准备

OBSERVED / 2026-12-11。仅使用已有本地字节和通用 packet/renderer，未改来源版本、配方、规则或源码；网络/DB/Git 写入均0。本文件是证据，不维护平行任务台账。

选定真实重放目录为 `private/discovery-contact-review-20261205/task150-unified-runtime-repeat-20261207/0e5fb132484580754014be99`。manifest 记录确为当前已登记 APPLICATION source332/v2、Los Angeles region11，保存3页HTTP200，260原始记录/17确定性候选。`build_packet` 按当前 source-config-final 快照精确重放URL、查询、分页、原始bytes/hash与申请日，并与原 `candidate-facts.json` 完全比较一致；事实来源为 SAVED_CAPTURE_FACTS，无补造或版本改标。

历史扫描窗口是 `[2026-11-08,2026-12-08)`，观察时间2026-12-07；**不是当前完整30天扫描**。来源配置说明延迟且数据更新至2026-11-28。唯一时效字段 `submitted_date` 是实际提交名义日；issue_date、refresh_time 和观察时间不刷新申请日期。当前要求范围 `[2026-11-12,2026-12-12)` 下，17中14仍符合日期，3条 old_outside_window。14条申请日期范围为11-12至11-25；`[2026-12-08,2026-12-12)` 尾部未执行、不能补造或声称无记录。

私有 packet 保留全部260原始记录和17候选，位于 `private/discovery-contact-review-20261205/task150-common-archive-la-20261211/packet.private.json`，mode0600，863351bytes，SHA256 `f5129239b44627f0c23ca151d78fecacff725d5f9fe125f9e2e16329b71f4e21`。同目录 `selection.private.json` 仅保存当前合格14个 sourceRecordId；候选原始值不进公开报告。

17候选均有来源记录号、原始申请日期、完整原站点字符串、permit number、安全固定scope/plannedUse和行业枚举。当前DB映射没有 raw lat/lon/zip 的canonical字段，因此通用 renderer 不生成坐标/邮编。保留原始地址全串，unit未知为空；不丢弃或猜测suite。business/entity为空，identity/buyer/supplier/signageNeed UNKNOWN；sign NOT_CHECKED、原件detail/Contacts/attachments与外部联系研究 NOT_RUN。固定店铺分类规则仅生成候选，不证明实际需要招牌、采购人或供应商未定。

## 洛杉矶去重核验

OBSERVED：根代理执行本包只读 `.preflight.sql` 并回传 `.preflight.json`。实际region11已有17条来自326/v1、同一逻辑sourceKey的线索；当前合格14条 sourceRecordId 全部精确匹配。通用 renderer 计划为 **newItems=0 / deferredExisting=14 / oldOutsideWindow=3**。只写 mode0600 私有 `archive-plan.private.json`；未生成写入SQL，sqlHash=null/bytes0。没有强制newlead、改source版本或覆盖旧raw/parent。与数据库当前事实汇合后，历史LA候选已存在，不需要重复归档。

验证：通用packet18项与renderer18项定向测试通过；本包脚本重放通过。safe counts/hash/dates/qualifier/field coverage见 `.packet.evidence.json`；当前预检后的零新增去重计划见 `.sql.evidence.json`。没有将历史17条或待审14条称为已确认招牌商机。


## 新奥尔良行业前滚独立审查

OBSERVED：独立只读检查 root 的 `nola-industry-forward-20261211.sql`、first/repeat JSON、已审生产scope和私有原packet。literal恰3条lead33/34/35与record126/127/128；唯一UPDATE仅设置 `industry_label`，条件为精确lead id、当前行业为空、原field_record_id一致。来源335、地区37、actor、原归档intent和原HTTP body hash均有绑定；每条固定行业、原申请日和hash与原packet当前确定性reviewer一致。数据库保存回执首次 changed=3、原SQL重放 changed=0，三条readback完全相同，otherFieldsUnchanged均true。没有新增/删除/schema/contact/tenant/Auth/source写语句。

安全hash和逐条非PII范围证据在 `.nola-audit.json`；审查过程未改变SQL或进行任何DML。此为精确三条已执行历史的审查，不能推广为通用修复合同：部分nullable guard使用 `<>`；本次实际3条更新及正确非空回读已证明当前执行，未来通用模板需采用NULL-safe检查。
