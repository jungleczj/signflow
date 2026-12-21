# Nashville POC 原件解析合同与证据

OUR DESIGN / 2026-12-10：子任务仅新增纯解析器与合成测试，不访问网络、数据库或 Git，不改共享 dispatch/schema/台账。Root 负责集成、任务台账与本地版本。

OBSERVED：已保存的 ArcGIS `Building_Permit_Applications` 响应为 `features[].attributes`；23 行中 4 行 `Purpose` 尾部明确出现 `POC:`，后接原件姓名及点分或连字符分隔的电话。此报告不保存姓名、电话或原始 Purpose。当前来源 source299/v2 为 PAUSED/robots403，本解析器不能改变访问许可或启用采集。

验收合同：`parse_nashville_primary_row(attributes)` 读取 `Permit__` 与明确标注的 `Purpose` 段；输出兼容既有 `subjects` / `contacts`，角色恒为 `PERMIT_CONTACT`，保留原标签、原姓名与原电话，以及相对 `$.Purpose` 的半开区间字符偏移（Python Unicode 字符数，不是字节偏移）。不把 POC 推断为业主、租户或采购人，不计算 confidence；采购、可达与供应商状态 UNKNOWN。通用电话键、未标注 scope 数字、跨行 footer 不提取。

边界：解析器不证明当前来源权限、具体 lead/address/unit 绑定、raw hash 或 UTC；调用方必须验证，未读详情/联系人栏/附件继续 NOT_RUN，`needsExternalLookup=false`。不生成外部网址或外联动作，不取代全国任务验收。

验证命令及结果在完成 TDD 后追加于本文件。此文件是本子任务的安全证据，编号任务状态只由 Root 写回既有唯一台账。

## 实测验证

- OBSERVED：实现前运行 `python3 -m unittest discover -s scripts/contacts -p test_nashville_primary_fields.py`，exit 1，13 tests / 23 assertions（含 subtest）因明确原件 POC 解析能力不存在而失败，无导入错误掩盖。
- OBSERVED：实现后同一命令 exit 0，13 tests 通过；合成测试覆盖原文名称/电话/标签及独立写定的字符位置、Unicode、不推断权限/置信度、无标签/跨行/句尾 footer、多个标签、无邮箱推断、占位/错误类型/非法 identity、未读 surface 不启用外部搜索。
- OBSERVED：`python3 -m unittest discover -s scripts/contacts` exit 0，当前 338 tests 通过（含 Root 的共享集成测试）；仅作为当前联系人 Python 套件的本地证据，不代替数据库、UI、全城市或采购人验收。
- OBSERVED：`python3 -S -m unittest discover -s scripts/contacts -p test_nashville_primary_fields.py` exit 0，13 tests 通过，无新增第三方依赖。交付四文件 Python AST/尾空白检查通过；将历史原件的 8 个姓名/电话实际值与四交付文件逐一比较，匹配泄漏数为 0，检查不输出这些值。
- OBSERVED：私有原始响应离线重放 exit 0；23 rows / 4 明示 POC / 4 subjects / 4 phones；12 个字段 span 均精确匹配原 Purpose 子串。摘要与原始字节 SHA256 见 [安全 JSON](./nashville-poc-parser-20261210.json)。未保存真实联系人到源码、fixture、报告或工具输出。

OUR DESIGN：保守语法只支持当前原件确见的 `POC:` 同行姓名与点分/连字符电话；未知电话格式、邮箱和未明确标签不提取。`fieldSpans` 仅相对 `$.Purpose`，Root 集成须另保留 `$.features[i].attributes` 原始行 selector、raw hash、记录地址/单元和真实权限证据。父级当前三条 Nashville lead 不绑定这四条带 POC 原件；缺 status 或 PAUSED 必须拒绝归档。

未闭合门 owner 为 Root：确认原始记录与真实 lead 的限定绑定及当前访问许可后再决定归档；本子任务不重试 robots403、不激活来源、不云写，不声明新增联系人已入库。
