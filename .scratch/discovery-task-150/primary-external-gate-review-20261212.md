# 原件未完成与固定外部研究门独立审查（2026-12-12）

结论：原件403或PDF未完整/未解析时，当前主链路不会产出固定外部研究任务；但**没有阻断所有独立外部工具的全局禁令**。原件“未知不能报缺失”的保护是正确的，问题在于它兼任了唯一的外部研究信号，而且信号尚未接到真实外部消费程序。发现2项P1功能缺口，无新增安全漏洞结论。

本报告为只读机制证据，不是任务台账；未改代码/数据库/台账/Git、未联网、未输出实际个人字段。精确hash、命令及合成执行输出见[JSON](./primary-external-gate-review-20261212.json)。

## 三个门应保持不同含义

| 门                | 仓库依据                                                                        | 本次结论                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 原件缺失断言      | AGENTS61：受限或未执行不得冒充原件无联系人                                      | OBSERVED：未读/403/未解析PDF必须保持UNKNOWN、INCOMPLETE、原始NOT_ALLOWED/UNAVAILABLE/NOT_RUN；不能填NOT_FOUND或假missingFields               |
| 固定外部候选研究  | AGENTS61/62/64/67：原件优先、逐渠道实际查找、独立来源与EXTERNAL_MULTISOURCE候选 | INFERRED：先正常尝试原件并记录边界后，允许对另一个已有许可的独立固定来源做明确未验证研究；不得绕过被拒内容，不把外部结果当原件或当前租户证明 |
| AI兜底/联系人发布 | AGENTS63/67：允许渠道真实查完，AI不绕过限制；多源、去重、唯一最高合格者发布     | 必须继续严格阻断。新固定候选研究不等于穷尽、不启用AI、不提高采购权限，不改变suppression或发布门                                              |

AGENTS61没有写“每一种原件面全部完成后才允许一切候选研究”；其明确禁止的是把受限冒充原件无联系人。将这条要求扩成全局research禁令属于实现解释，不是新增产品不变量。technical合同81/91强调未读附件不算穷尽；103/105已分别记录NOLA附件未完整、独立执照得到未发布候选，这也是仓库既有研究先例。

历史台账2214曾写“外部来源仅在原件检查真实完成后补缺”，这是当时代理执行合同的更严表述。OUR DESIGN：实现本报告建议前由Root追加明确候选研究范围和约束，不追改历史，不把本只读审查冒充新的云端/来源权限。

## P1-1：原件完整度与外部研究需求共用一个门

位置：`primary_backfill.py:52`、`primary_document_runner.py:135`；结构化路径同类逻辑在 `primary_row_dispatch.py:113`。

OBSERVED：只有所有surface为READ/NO_VISIBLE_LINKS才计算missingFields，并以其非空决定needsExternalLookup。403、未解析PDF及字节限额都使missingFields=[]、needsExternalLookup=false。现有测试甚至把false写成预期；同输入的committed receipt重跑仍为false。

这保障了原件缺失断言，却没有独立表达“当前尚未取得所需身份/渠道，现对其他获准固定来源研究候选”。若原件长期403或PDF没有已接入的解析器，当前接口在相同事实下无法产出该工作。不是字面永久状态：来源/配方变化可使将来完成，其他工具也可单独跑；但主链路目前缺这条继续推进的接口。

Owner：Root/任务150。最小修复：保留原字段含义，新增独立fixedExternalPlan，绑定已有lead/parent/地址单元及原件attempt/hash，明确reason=PRIMARY_ATTEMPTED_INCOMPLETE_UNOBTAINED与primaryCoverage=INCOMPLETE，不用missingFields假装已证明原件没有号码。

## P1-2：外部需求没有真实消费代码

位置：`run_primary_contacts.py:151`、`city_readiness.py:156`。

OBSERVED：搜索apps/packages/scripts，needsExternalLookup/externalLookupRequired只在生产者输出、汇总和测试出现；没有用其调用固定外部adapter的生产消费者。contact_research_action同样只有定义与测试。原件CLI保存result.private.json即返回；发现队列明确写SEPARATE_PRIMARY_DOCUMENT_QUEUE_REQUIRED。

所以即便原件全部读完且missingFields非空，也没有自动执行固定外部来源。单改false为true、添加一个状态或改文案，都不能交付任务150的原件→联系人程序。当前directory_review、NOLA/Little Rock解析器及旧Web商家目录运行时是独立路径，能自行查询/研究，不是原件结果的消费链路；不能将它们的存在视作集成完成。

Owner：Root/任务150。最小修复须在一个私有CLI/编排入口消费新增plan，实际执行**一个**已经获准且DB地区路由适用的固定来源adapter，再保存真实查询状态和候选证据。复用既有private records/searches/candidates合同；不需要新表、全国调度框架或抽象层。sources343/347等仍REVIEW_REQUIRED的候选不能因接线而自动启用，已有离线快照研究与新线上读取应分别受门控制。

## 实际执行证据

全为合成输入，仅外部HTTP/DNS/等待边界替换，无联网。

| 场景                                                  | 实测结果                                                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 已读DETAIL有原电话，CONTACTS403                       | 保留1原件命令/1原电话；INCOMPLETE、missing[]、needsExternal=false、AI=false                        |
| 同一403结果有已提交回执后重跑                         | UNCHANGED_ARCHIVED，原件仍INCOMPLETE，外部信号仍false                                              |
| PDF完整捕获但未支持解析                               | 2份capture；ATTACHMENTS=NOT_RUN/UNSUPPORTED_DOCUMENT；外部信号false                                |
| 大PDF经过真实transport字节门                          | ATTACHMENTS=UNAVAILABLE；原详情命令保留；字节门硬停，外部信号false                                 |
| 单独执行固定directory_review                          | CANDIDATE_REQUIRES_CORROBORATION、publicChannelCandidate=true、qualifiedContacts=0，说明无全局禁令 |
| planner输入NOT_ALLOWED＋NOT_RUN或UNAVAILABLE＋NOT_RUN | 已返回RUN_FIXED_SOURCES；可继续其他允许待查源，不启用AI                                            |
| planner仅NOT_ALLOWED或UNAVAILABLE                     | NEEDS_ACCESS_REVIEW / WAIT_SOURCE_RECOVERY，继续阻止AI                                             |

现有9项backfill、18项document runner、14项incremental planner、11项目录测试，共52项全部exit0。它们证明现有行为及安全边界，不证明外部集成已完成。

## 可行最小接口与执行切片（OUR DESIGN，未实现）

新增纯函数 `plan_fixed_external_research(context, primary_result, registry, prior_attempts, suppressed)`。context只引用已验证的lead/父记录/地点单元；primary_result保留不可变attempt/surface/hash。若原件完全未尝试、绑定失败、来源被禁或组织suppression，不能跳过原件优先或访问门。

plan同时输出primaryCoverage/absence=UNKNOWN、requestedFields或unobtainedFields（“尚未取得”，不是“原件不存在”）、研究原因和按DB当前来源版本/地区选择的fixedJobs；来源独立、许可和mode均明确。默认AI=false，研究结果method=EXTERNAL_MULTISOURCE、status=CANDIDATE_NOT_VERIFIED，当前租户、采购、可达、供应商仍UNKNOWN。

消费端按一个有界adapter执行该job，逐次保存真实FOUND/NOT_FOUND/NOT_RUN/NOT_ALLOWED/UNAVAILABLE、URL/UTC/hash/许可/原角色及独立发布者。原件拒绝origin继续停止，不能通过镜像、代理或AI取同一受限内容。未获准来源不执行。已有PRIMARY_APPLICATION_RECORD值原样归档、不要求第二来源；新外部候选不覆盖原值，不因同址历史登记提升为本次租户。

原件receipt只抑制原件重复写；外部任务使用自身source/input hash、缓存与回执。不得把外部候选命中改写为原surface已读、原件缺失或全部来源穷尽。最终仍由既有多源去重、版本化评分、唯一最高合格且无冲突、组织suppression及成员权限决定发布。采购权限和可达性各自仍须独立证据。

## 最小验收应落在程序输出

- 未尝试原件或父记录/地点绑定失败时无外部job；保留原件优先。
- 原件已尝试403/不支持或大PDF后，原状态不改，对另一个已许可独立固定源实际执行一次，保存未验证候选，AI=false。
- 来源PAUSED/NOT_ALLOWED、组织suppression或单元冲突时，不调用adapter、不绕过权限。
- 原件完整但缺字段同样能到实际adapter；只有boolean变化不算通过。
- 原件已提交回执不吞掉未完成外部任务；外部真实回执/缓存能幂等复用。
- 原值/角色/UNKNOWN与外部候选分开；历史同址不是当前租户，外部最高分证据不足仍不发布，电话不构造WhatsApp账号。
- 所有允许渠道真实查完才考虑AI；NOT_RUN、受限和失败不算穷尽，不借AI绕访问控制。

本报告只给出能继续发现联系人的最小路径，不实施、不修改发布或AI门。全国51州级＋50代表城市/县完整任务仍未完成。
