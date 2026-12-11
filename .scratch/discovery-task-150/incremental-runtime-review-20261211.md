# 增量发现运行时独立复核（2026-12-11）

本文件仅为审查证据，不是任务台账。复核范围为 `scripts/contacts/run_incremental_discovery.py`、其测试，以及既有 checkpoint/planner/scanner 合同；不修改已部署 schema176。

OBSERVED：发现并修复 1 项 P1 可靠性缺陷；当前范围内未发现剩余 P0/P1。运行证据和当前源码 SHA256 见[机器证据](./incremental-runtime-review-20261211.json)。本结论限定于本地确定性测试与合成 HTTP 边界，不代表任务150或真实云端闭环通过。

## P1：失败读取的 CLI 原先退出成功，已修复

位置：`run_incremental_discovery.py:218`；回归：`test_run_incremental_discovery.py:249`。

OBSERVED：原实现从 runner 返回后无条件设置 `code=0`。真实 transport/scanner 路径在模拟 HTTP403 或单页预算耗尽时，JSON 已分别标为 `STOPPED` / `PARTIAL_BUDGET`，但 CLI 仍退出0，使调用者无法通过进程状态识别本轮未完成。

先新增 CLI 回归并实际跑红：两个失败子场景均为 `AssertionError: 0 != 2`。随后只将退出状态改为 `COMPLETE → 0`、其余 outcome → 2。回归使用真实 main/planner/transport/scanner，只替换外部 HTTP、DNS 和等待；同时核对报告、原始响应字节、分页状态及零归档/检查点推进声明均保留。该测试和原15项入口测试全部通过。

Owner：Codex（本审查代理）；解除条件已满足：失败先复现、最小修复、16项入口及450项联系人回归通过。集成与本地 Git 提交由主代理统一负责；本代理未写 Git。

## 持久 checkpoint 到 HTTP 窗口

OBSERVED：当前测试确认已提交快照行映射为相同 source/version/region/stream 的 planner 输入；近期 checkpoint 生成七个名义申请日 `[2026-12-04,2026-12-11)`，每周 reconciliation 生成三十日 `[2026-11-11,2026-12-11)`，并核对实际 scanner URL 的申请日期上下界。按日配方执行 robots＋七次请求，保留原60页/64请求预算。

OBSERVED：错误项目、未来时间、未提交标记、重复 scope、配置 hash 冲突、来源权限/状态/路由/规则/预算不合规均在 HTTP 前拒绝。输入目录对象未被改写。应用日期语义继续依照已审查的来源配方与 archive packet 的既有精确规则校验，不在本审查新增规则。

## 失败或不完整不得推进

OBSERVED：HTTP403 保持 STOPPED 且不伪造记录数；分页不足保持 PARTIAL_BUDGET 与 allPagesComplete=false。CLI 现分别退出2，原始捕获和报告保留；runner 的 archiveCommitted=false、checkpointsAdvanced=0。完整零候选仍保存真实空响应与空 facts。

OBSERVED：23项 checkpoint 测试含不完整/篡改 packet、缺候选绑定、幂等漂移、回退时间和作用域不符拒绝路径。全量450项回归也包含这些测试。

INFERRED（代码复核，未连接数据库）：既有 checkpoint SQL 在候选等价性证明后才写页；当前配置/路由/字段映射、最新来源版本、previous revision/command hash 及 completedThrough 均受 CAS/漂移门保护。本轮没有执行或改变这些 SQL。

## 旧来源版本不得回退

OBSERVED：新版本显式路由选最新来源，旧版本 checkpoint 不作为当前 scope 输入，而重新 baseline；其忽略计数为1。scanner 测试确认新版本无路由时拒绝，不回退旧版本。scope hash 包含 source version。

INFERRED：数据库最终写入仍需现有最新版本与配置 hash/CAS 门；快照里的 durable_committed 只是受审读回标记，不是密码学证明。

## 验证记录

| 检查                                | 退出状态 | 结果                                     |
| ----------------------------------- | -------- | ---------------------------------------- |
| 新增 CLI 回归（修复前）             | 1        | STOPPED/PARTIAL 两子场景失败，均为0 != 2 |
| runtime 定向（修复后）              | 0        | 16 tests                                 |
| incremental + runtime（修复前审查） | 0        | 29 tests                                 |
| checkpoint 定向                     | 0        | 23 tests                                 |
| scanner 定向                        | 0        | 20 tests                                 |
| 全量 contacts（修复后）             | 0        | 450 tests / 1.619s                       |
| node scripts/verify-workspace.mjs   | 0        | Workspace verification passed            |
| git diff --check（两个源码文件）    | 0        | 无空白错误                               |

精确命令、原始测试输出、红绿记录和源码 hash 存于同名 JSON。测试不调用真实外部网络；本代理无云端写入、Git 写入、来源启用或 checkpoint 推进。

## 尚未由本审查验证

Owner：主代理。真实 NOLA 增量 HTTP 读取、归档 receipt/CAS 提交与提交后回读应保留独立证据；该工作不属于本代理的本地审查结论。跨会话数据库快照仍须以 UTC 导出并绑定唯一生产项目。任务150全国来源与联系人缺口保持原台账，不因本次运行时复核关闭。
