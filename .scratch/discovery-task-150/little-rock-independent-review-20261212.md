# Little Rock 独立审查（2026-12-12）

OBSERVED：资源已恢复，本轮工具与本地执行正常，无usage limit。相对 `bea7c8c` 审查指定6个代码文件；其中4个新增文件未追踪，已完整读审，不仅依赖git diff。当前范围未发现P0/P1，复现1项不阻断安全门的P2。代码hash及原始测试输出见[机器证据](./little-rock-independent-review-20261212.json)。

本文件是审查证据，不是第二任务台账。本代理只写本报告及同名JSON，未改代码、台账、数据库或Git；未联网或输出实际联系人值。

## 发现：P2 同一单元的带标签写法会漏查

位置：`scripts/contacts/little_rock_license_fields.py:88`。

OBSERVED：合成原行地址为 `100 Fictional St UNIT 2`。以独立 `target_unit='2'` 查询命中1行；仅改成 `target_unit='Unit 2'` 后变0行。若目标地址本身也包含 `UNIT 2`，再显式给同一个 `Unit 2`，则抛出 `LITTLE_ROCK_LICENSE_TARGET_UNIT_CONFLICT`。

原因是地址解析 `_address` 将标签剥掉保留 `2`，独立unit只经 `_norm` 变为 `UNIT 2`，比较口径不一致。影响是合法历史身份候选漏查或同单元误报冲突，没有角色提升、错误发布或跨单元误绑定，故定为P2。

Owner：Root/任务150实现者。下一动作：在后续最小修复中统一带标签的显式单元与地址单元归一化，或明确并强制只接受canonical单元号；补相同单元不同写法回归，同时保留真实unit3冲突与缺单元UNKNOWN。独立审查不修改代码。

## 历史身份与外部多源边界

OBSERVED：CONTACT NAME保持 `SOURCE_LICENSE_CONTACT_NAME_ONLY`；结果为 `EXTERNAL_MULTISOURCE / CANDIDATE_NOT_VERIFIED`，本次装修租户、采购权限、可达性和供应商状态均UNKNOWN，suppression为UNASSESSED。没有电话、邮箱、联系人候选或置信度推断。账户日期保留历史，不替代装修申请日期，也无30天历史截断。

OBSERVED：重复许可号和完全相同行均保留，以原始hash＋行号定位。GENDER、ETHNICITY及LOCATION不进入身份投影。门牌/城市与明确不同单元拒绝；缺单元仅为 `ADDRESS_MATCH_UNIT_NOT_PROVEN`。

INFERRED：该程序只产生待核候选，不能单独通过外部多源去重、唯一最高合格候选和发布门；本包也未声称实现这些后续门。

## 私有CLI与错误输出

OBSERVED：CLI只重放指定完整捕获，核对固定URL、HTTP200、complete、原始hash、UTC、固定14列表头和行结构。输出新文件禁止覆盖，要求限制访问的父目录，文件0600并fsync；stdout只有计数/hash/状态，无目标地址或联系人字段。

OBSERVED：实际以 `python -S` 子进程执行坏私有JSON输入，返回exit2，stderr为空，stdout只含UNAVAILABLE及JSONDecodeError类型，测试私有marker未泄露且无输出文件。6文件语法、尾空白及最终hash均核对。

INFERRED：离线CLI只有本地解析/文件写入，无HTTP、数据库、SQL、发布或外联调用；共享原件transport仍只执行受限制GET。

## robots拒绝与跳转

OBSERVED：401/403/429三个robots拒绝既通过现有测试，又用真正 `urllib.error.HTTPError` 分支走CLI复核：每次仅1个robots请求，正文请求0、归档命令0，返回NOT_ALLOWED及exit2；stop仅含stage/status/序号，异常文本和合成跳转目标均未出现在安全输出。私有产物0600。

OBSERVED：302保持UNAVAILABLE/REDIRECT_REQUIRES_REVIEW，不跟随、不尝试其他入口；既有DNS、TLS、预算、robots与访问限制未放宽。源码变化只是拒绝分类和安全stop摘要。

## 本轮验证

| 检查                                                    | 结果                          |
| ------------------------------------------------------- | ----------------------------- |
| Little Rock parser                                      | 6 tests，exit0                |
| Little Rock offline CLI                                 | 2 tests，exit0                |
| 共享原件transport                                       | 15 tests，exit0               |
| 全量contacts                                            | 499 tests / 2.016s，exit0     |
| synthetic unit边界＋实际私有坏JSON CLI                  | exit0，P2已复现，错误输出安全 |
| robots实际HTTPError CLI三个拒绝分支                     | exit0，均硬停且CLIexit2       |
| `git diff --check bea7c8c`（两个已跟踪文件）及workspace | exit0                         |
| 6文件AST/hash/尾空白                                    | PASS                          |

## 真实证据与未验证范围

OBSERVED（仅阅读生产者证据）：程序文档和delivery记录14751行真实CSV重放、source347/v1候选1来源/1路由/11映射/1robots、原样重复回读一致；保持IDENTITY/DISCOVERED/REVIEW_REQUIRED且非ACTIVE，电话/邮箱0。本审查未再次读取真实个人行或执行云端，因此这些计数属于已有生产者证据，不能写成本代理新实测。

许可复用权、更新方式、当前装修租户绑定、外部多源与唯一最高发布门、其余已登记地区申请和原件联系信息仍由Root继续；完整51州级＋50代表城市目标未完成。一个历史身份源和本轮499项测试不代表全国DONE。
