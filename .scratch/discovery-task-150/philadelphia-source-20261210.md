# Philadelphia：Carto 可读，可补角色，不适用早期申请发现

OBSERVED / 2026-12-11：从 [OpenDataPhilly 官方数据目录](https://opendataphilly.org/datasets/licenses-and-inspections-building-and-zoning-permits/) 的原始HTML公开下载链接，确认 `https://phl.carto.com/api/v2/sql` 与 `permits` 表。正常匿名GET取得 **完整48字段元数据、3条最小商业样本、签发日期窗口汇总**；原始字节、UTC、HTTP状态与hash全部私有保留。不是绕过eCLIPSE的接口猜测，也不修改原来源。

当前同key最新为 **source286/v2**，旧86/v1仍保留；两者均REVIEW_REQUIRED。本包只提出新的独立公开分发渠道候选，不写数据库、不激活、不改共享连接器/台账/Git。

## 真正的日期与字段

48字段的完整schema中，**没有 application/received/submission 日期、申请人姓名、电话或email列**。有 `permitissuedate`、完成/拒绝/最近检查等日期，不能用它们刷新申请时效。官方分年导出本身也按 `permitissuedate` 过滤；所以该表不能满足“最近30天实际商业装修申请”发现条件，待审申请完整性未建立。

| 角色          | 实际字段                             | 原件含义与边界                                                                                      |
| ------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Applicant     | `applicanttype`                      | 只有类型，不是姓名、电话或当前租户身份。                                                            |
| Contractor    | `contractorname`、contractor地址字段 | 可保留源记录的承包商名称/公司与角色；不是买方或本次租户。                                           |
| Owner         | `opa_owner`                          | OPA标签的物业业主信息，不能自动等同原申请人、经营者或采购人；更细字段释义未从动态元数据文章读取。   |
| Phone / email | 无专用字段                           | 仅证明本导出schema没有这些列；原申请详情、Contacts与公开附件均NOT_RUN，不能声称整份申请无联系渠道。 |

本次固定签发时间窗口为 **2026-11-11含～2026-12-11不含**，并非把12月11日抓取时间当申请日期。商业记录汇总 **1,040条**，其中904条contractor字段非空、958条OPA owner非空；这是字段覆盖计数，不是合格商机、有效联系人或独立人物数。3条最小样本status均Issued，2条有contractor、3条有owner；按原行/字段保留5条私有name-only角色观察，无电话/email、无置信度计算、无lead/租户绑定。采购权、可达性、供应商状态保持UNKNOWN。样本未分页到完整记录集，聚合计数不代替记录级遍历。

## 访问、许可与停止门

OpenDataPhilly目录和Carto robots均200；实际规则允许声明的SignFlow UA访问所查路径。Carto对列出的搜索爬虫限制API路径；本次固定UA，没有轮换。原始目录展示City of Philadelphia License、City保留权利、as-is与使用责任条款，不能宣称CC0、公有领域或外联同意；生产复用仍待许可审查。

metadata.phila.gov robots404、目录landing200，但完整说明/许可文章由动态Knack应用加载，未取得文章原文。data.phila.gov的robots返回真实 **403** 后停止该origin；后续visualization调用由脚本terminal guard在HTTP前拒绝，**没有发出后续请求**。旧services.arcgis.com robots403与eCLIPSE不明robots均未重试，不改主机/参数绕过。Carto和这些入口是不同已公开渠道，同一City数据的镜像不能重复算独立佐证。

本次9次普通GET／9响应，上轮2次web文档工具操作保守合计 **11/12**；重试0，剩余1次未使用。上轮额度导致自动审批审核无法完成的动作没有执行，本轮仅在主代理明确恢复后继续。没有把审核失败记成网络失败或已发送请求。

## 可重复交接

[安全结果与全部字段/证据](./philadelphia-source-20261210.json)记录精确GET、UTC/hash及范围；[配方候选](./philadelphia-source-20261210.recipe-candidate.json)记录官方原href、LIMIT0 schema、LIMIT3 sample和aggregate查询。所有SQL表名与字段均来自本次实际目录/metadata，未凭记忆猜接口。候选 `earlyLeadReady=false`、`activationAllowed=false`、`autoRefresh=false`，仅供原记录角色补充审查。

[正常GET reader](./philadelphia-source-20261210.read.py)使用固定origin白名单、严格TLS、当前robots、原始字节私有捕获、限额与origin终止门，拒绝在当前目录重复name/受限origin读取。[离线verifier](./philadelphia-source-20261210.verify.py)复核9原始hash、48字段、3样本、汇总范围、角色不升级、来源版本与0700/0600。私有 `source-role-observations.private.json`只供主代理后续审查；本包未执行归档写入。

验证：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/philadelphia-source-20261210.verify.py` → **exit0**，验证网络0；JSON/MD格式、AST、空白和公开邮箱模式检查通过。root下一步审查候选来源与精确记录角色合同；若仍需早期发现，另找实际申请日期/待审覆盖的允许来源，不给此表补一个虚构申请日期。原件详情/附件、有效联系渠道和任务150完整城市链路仍未完成。
