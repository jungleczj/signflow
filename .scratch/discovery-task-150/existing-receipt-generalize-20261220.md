# #150 三种固定原件的既存回执复用

OUR DESIGN / 2026-12-20。本独立包仅修改 `primary_existing_receipt.py` 与其测试，复用接口 `receipt_from_existing_original(manifest, result, original_body=..., snapshot=...)`；不修改Root拥有的planner、runner、父地址证明模块、数据库或台账。

原helper只接受NYC source345/v4，且要求父标准地址列与目标地址相等。现在固定契约从既有 `STRUCTURED_SOURCES` 取NYC/Chicago/Seattle三种明确endpoint、条款及recipe，不允许任意URL或未知来源。ID/version仍来自完整无歧义registry及当前DB快照，不再把环境中的345/v4硬编码作通用验证；当前选择必须无更高版本、当前配置hash及全部configuration/权限/状态与manifest相同。原字段/精确记录的请求仍通过既有 `primary_row_request` 校验。

对于非空父标准地址列，继续要求完整地址相等。对于空列，唯一新增路径是 `binding.originalSiteProof.parent` 与 `snapshot.parent` 全对象相等，再调用Root的 `verify_original_site(registry,binding)`，重新读取parent中的base64原字节、hash、唯一记录号和固定字段证明。父标准地址仍保持null；不接受单独的derivedAddress、verified旗标、缺证明或截断parent。单位校验、原件旧source绑定均保留。

后续依然以真实当前原响应重算runner命令和fingerprint，逐字节比较既存原件、原角色及structuredRow，核已存DBsearch回执的lead/source/evidenceRecordID/数量/outcome/actor和UTC。旧actor/observedAt不改；Chicago和Seattle的空映射结果同样必须有 `EMPTY_MAPPED_FIELDS` 及真实NOT_FOUND/0回执。缺原件/回执继续返回pending，不产生已提交fingerprint。没有SQL/网络/归档/外联或供应商状态推断。

OBSERVED / 当前差异验证：新增红测复现硬锁source和空父地址拒绝，13项定向测试通过；171项 `test_primary*.py` 相关回归通过，diff检查退出0。新增反例覆盖三固定源普通/空地址、全parent不相等、假证明/原hash/单元、旧版本/配置漂移、Chicago/Seattle空映射证据；每种正例实际再调用既有runner得到UNCHANGED_ARCHIVED及0归档命令。所有fixture为合成角色和地址，没有真实联系人值。

日志：`existing-receipt-generalize-20261220.red.txt`（exit1）、`green.txt`（exit0）、`regression.txt`（exit0）。Root负责当前6份真实原件的数据库只读导出与实际回放；本包不会把合成测试称为六条真实归档确认，也不宣称全国城市流程完成。
