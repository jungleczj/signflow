# NYC 原件 JSON 实际读取入口（2026-12-11）

本文件仅记录任务150本轮结构化原件runner的合同与证据，不另建任务台账。root拥有既有CLI/dispatcher接线、真实HTTP/DB及Git；子包只新增`primary_structured_runner.py`和合成测试，无UI、网络、云端或Git操作。

## OUR DESIGN：精确核心切片

`primary_row_request(source,binding)`仅接受现有NYC source key、正式endpoint及已审NYC_RECIPE，返回单个真实parentRecord.recordId的精确查询。固定23列包含原角色/姓名/公司、许可ID及地点字段；不查description，不猜电话，不套30天截断。`$limit=2`用于拒绝重复ID，不把重复结果截成单行假成功。URL不接受额外参数，`run_primary_rows`要求它与helper逐字相同。

runner在I/O前校验source ID/version、许可/状态、真实parent/renovation ID、actor、recordNeedle和地点/单元约束；结构化地点覆盖不得与既有needle冲突。只调用一次注入的安全transport，robots/访问控制由既有PublicOriginalTransport承担。HTTP响应须具备完整未截断字节、准确URL/状态、UTC及hash，capture确认后才交固定dispatcher处理。错ID、重复行、错误JSON/HTML、错误地点/单元、权限或网络失败均不产归档命令、不重试。

新响应尚未成为DB记录，使用root新增的transient契约：`record.id=null`、独立真实parentRecordId及精确本地captureReceipt。输出保留`provenance.recordId=null`，不把父记录ID伪称为新原件ID。姓名角色可以形成私有archiveCommands，phone/email不推断，采购/可达性UNKNOWN、不计算置信度。

Details/Contacts/Attachments始终NOT_RUN，surfaceStatus始终INCOMPLETE，缺字段列表为空、needsExternalLookup和aiFallbackAllowed均false。空数组只能称NOT_FOUND_ORIGINAL_FIELDS，不称原件详情面已穷尽。稳定fingerprint绑定source/recipe/真实parent/site/query/rawHash，排除响应/parent的观察时间与本地文件名；只有调用方提供精确匹配的实际已提交receipt才返回UNCHANGED_ARCHIVED及0条命令。

## OBSERVED：当前diff验证

- 新测试先运行`python3 -m unittest discover -s scripts/contacts -p test_primary_structured_runner.py` exit1（新增模块尚不存在）；实现后通过。
- 先加入transient provenance必须保留null DB ID/独立parent的失败断言，再接root已通过的dispatcher transient API。
- site覆盖冲突、recipe布尔值不得用整数替代、parent观察时间不得改变receipt identity均先红后绿。
- 最终定向命令同上，exit0，16 tests PASS。
- 全量`python3 -m unittest discover -s scripts/contacts -p 'test_*.py'`在478项时exit1，只有root正在接线的既有`test_run_primary_contacts`两项失败：None recipe的`.get`异常及失败CLI未返回非零。该次不能称全量通过；子包没有改写或放宽这些测试。
- `git diff --check -- scripts/contacts/primary_structured_runner.py scripts/contacts/test_primary_structured_runner.py` exit0。
- runner SHA256：`65a5623a2034719d5ec2fb5face2e2f5e3cfcbdc3f1e9dd40a9b933e99603df9`；test SHA256：`79ebb61b397e95129fcbdbf05d4b5f17fa872603559c38a525f02428414c7009`。

## 未观察的结果

本子包未执行真实HTTP、DB写入或Git提交。真实39/40原件字段、CLI失败退出状态、当前recipe自动选择、实际capture与归档receipt须由root运行并补证；网络失败须原样保留，不以合成测试替代。UI无变化，Vuely视觉验收不适用于此次后台增量。
