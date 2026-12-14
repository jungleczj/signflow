# #150 复用已有不可变原件，不重复插入相同raw键

OUR DESIGN / 2026-12-14。独立实现范围只新增 `primary_existing_receipt.py` 与其测试；不修改现有renderer/runner，不读写云端，不改台账或Git。Root已证实新抓取的NYC lead39/40/50返回字节hash与既有id154/157/188相同，因此先前拟新插入SQL不能执行。旧原件的actor和observedAt不可为了新批次覆盖；相同原件事实已存在时，应验证实际DB证据再为当前runner提供已归档回执。

函数接口：

```python
receipt_from_existing_original(run_manifest, run_result,
    original_body=actual_response_bytes, snapshot=actual_db_snapshot)
```

snapshot由Root限定只读导出，含唯一projectRef/共享organization/observedAt、当前source完整registry模型并latest=true、normalized lead（id/key/regionKey/parentRecordId/parentRecordHash/parentSourceRecordId/address/unit）、完整parent DB原行、每lead唯一originals原行及实际绑定receipts查询行。模块本身不查询或持久化任何信息；输入/输出只在私有材料中使用。

当前支持明确范围NYC source345/v4与既有 `NYC_RECIPE`，不顺手开放别的城市或来源。完整manifest registry必须无重复ID或key/version，当前选择不得有更新版本；DBsource的configHash、全部configuration、URL/许可/status与manifest一致。条款和recipe仍由既有 `primary_row_request` 精确核验。

步骤：

1. 核scope、当前source与lead/parent/renovation ID、原记录号、rawHash及完整地址/unit。parent原base64字节也与DBhash对应，不能只信lead或某个verified旗标。
2. 用当前真实response原bytes、实际captureReceipt及metadata，通过既有 `run_primary_rows` 完整重算当前archiveCommands/fingerprint。仅传fingerprint或archiveCommitted=true会拒绝，命令中actor/subject等被更改也拒绝。
3. 唯一stored original的source345、原记录号、精确URL、许可、rawHash与实际body逐字节相同；其primaryExtraction绑定同lead/parent、subjects完全一致、contacts=[]、confidence未计算、三个未读surface仍NOT_RUN。structuredRow的capturedSource/rowSelector/id/address/unit字段必须对应当前已验证合同。
4. 每个DBreceipt都必须关联同lead/source/evidenceRecordId，FOUND/NOT_FOUND和原角色数量一致、actor等于旧原件actor、PRIMARY search key与现有notes格式有效。旧原时间/actor允许保留：旧observedAt不得晚于当前真实response，旧receipt.checkedAt必须在旧观测之后且不晚于本次DB快照。原件不被修改。
5. 成功才返回 `archiveCommitted=true`＋当前重算fingerprint，并附旧record ID/原observedAt/实际查询回执ID用于审查。下次runner仍按该fingerprint判断是否相同，字节/源/绑定变化会继续失配，不会永久跳过。

缺少original或receipt数组只返回 `EXISTING_ARCHIVE_PENDING`、archiveCommitted=false且没有fingerprint；不造DB回执。混淆/错配/时间异常/重复或冲突证据抛脱敏固定code。不把原角色数量当新增联系人或独立人；空映射结果只有实际原件 `EMPTY_MAPPED_FIELDS` 标记及NOT_FOUND/0真实receipt能复用，详情/Contacts/附件仍未查完。

OBSERVED 合成验证：先红（缺模块）→9项绿，覆盖旧actor/UTC保留、用成功receipt真正跑当前runner得到UNCHANGED_ARCHIVED且0commands、缺原件/receipt待核、伪fingerprint/命令更改、scope/source config/permission/recipe/latest/重复版本、父hash/site/unit、raw原件/URL/source/subject/capturedSource及未来旧时点、错误DB回执与空映射证明。没有fixture真实联系人值。

实际3条原件DB快照与当前run的重放、DB回执确认由Root执行，本包测试不冒充真实云端验证或新联系人。只读预检或局部回放不足时必须保持待核。
