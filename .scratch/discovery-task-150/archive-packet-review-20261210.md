# 归档 packet 独立只读审查

OBSERVED / 2026-12-10。范围为当前 `discovery_archive_packet.py`、其测试与 NewNOLA3 已保存响应；只写本审查证据族，不改程序、测试、台账、Git、DB 或网络。当前源程序和测试 hash、命令/退出状态、原始响应 hash 与安全结果见 [JSON](./archive-packet-review-20261210.json)。本报告不保存真实记录内容或联系人。

## 精确捕获与完整性检查

OBSERVED：当前 18 项定向测试通过。初次读取后 Root 正在增补四个 TDD 场景，曾观察到缺 `facts_mode` 的三个错误及未来观察时间未拒的一项失败；最终快照已实现且全部通过，未把并发中的红灯隐藏为既有通过。

- `build_packet` 先绑定最新有路由的 APPLICATION source 的精确 ID/version、许可与状态，再重放原 query；实际原 URL、window、scope、页号与 source version 均须与共享 scanner 重算一致。
- 原 HTTP status 必须有整数值且读取为 200；robots 的原始 200/404 状态分开保存；来源403或 PAUSED 不得靠重算 facts 放行。manifest 需另行审查固定 digest，原响应的 digest 文件名、byte count、rawHash 全匹配；hash 只证明本地一致性，不构成来源签名。
- 原始 JSON 重复键、非有限值、错误结构、越窗、重复 ID、顺序不前进、末页后多余页均拒；原始行的完整 payload 和 canonical hash 被保留。日期仅取配置的申请字段，不由签发/创建/观察时间刷新。
- 映射按精确 source ID读取，并拒重复 source/canonical字段；申请日期映射有专门核对。`rawPayload` / `mappedFields` 仍是私有证据，不授权将所有 canonical 字段直接映射为可见产品字段。
- partial capture 继续 `PENDING_INCOMPLETE_SCAN`，`allPagesComplete=false`；无公开发布、无 checkpoint、无全辖区完备/无招牌证明。完整页扫描也仅证明本次 recipe/window 在观察时刻的分页完成。

未发现阻止本次限定 NOLA packet 进入后续受审 renderer 的新阻断。此结论不是对 SQL、真实云写、成员读取或全国完整任务的验收。

## NewNOLA3 缺 facts 的合法派生

OBSERVED：source335/v1，窗口 `[2026-11-11, 2026-12-11)`，原始 56 rows；按当前版本化 NOLA reviewer 确定性重算为 3 candidates。原 manifest hash 为 `sha256:1520aad935f83f0ca5558d5dc2de7ddb4366973dddab508a343a3706a6b78433`；派生 facts 的 canonical hash 为 `sha256:2496426497d4b3054776e4d98dda1bf909c6c2bba1d37e07a7e84f282e1a935c`。

OUR DESIGN：允许把这些确定性计算结果作为**本次重新派生**产物；原始行、hash、时间与来源关系是输入证据，facts 本来就是规则计算结果。缺少旧的 facts 文件不意味着禁止重算，但不能声称它在旧抓取时已生成或保存。

最小合同已在 Root 当前实现中实测成立：默认 `COMPARE_SAVED` 对缺文件仍拒；显式 `RECOMPUTE_FROM_CAPTURE` 仅在文件确实缺失时生成内存派生结果，标注 `candidateFactsOrigin=RECOMPUTED_FROM_CAPTURE`，hash 为新派生内容的 canonical hash；若已存在 facts 文件仍必须比较，冲突不得覆盖。非法模式拒；未来 UTC 观察时间拒。

OBSERVED：显式分支真实本地重放 56/3、分页 complete，但 `publishable=false`、`archiveCommitted=false`。重放前后 manifest、原始 `.response` 字节/hash 和 `candidate-facts.json` 缺失状态均不变；未写实际 packet 文件。

## 备注与联系人不投影检查

OBSERVED：向合成 NOLA 原件 `descr` 追加合成 POC 姓名/电话/邮箱，整个 raw row 及私有 mapped scope 仍逐值保留；输出候选不含该标记。NOLA `plannedUse` / `publicScope` 来自固定模板，`sourcedBusinessName=null`，不会从备注中推测商家。

OBSERVED：对其他受支持规则另做合成探针，Seattle 的 `retail [...]` 和 Raleigh 的 `... - Interior completion` 会将包含合成电话标记的片段复制至 `sourcedBusinessName`。这仍处于 PRIVATE packet 且 pending 状态，当前 packet 不产生公开泄漏；不能据 NOLA 的通过结论声称所有规则的全部 facts 都可公开。

OUR DESIGN / 后续 renderer 最小建议：限定本次 source335/v1及已审映射；所有原始 scope/remarks 进入 private record，不从 `mappedFields.description` 生成公开 scope；公开/产品候选 scope 明确取 NOLA 的 `facts.publicScope` 与 `plannedUse`，商家身份未知继续 UNKNOWN/null。通用化到 Seattle/Raleigh 前须另审 `sourcedBusinessName` 的身份与 PII 投影门。renderer 还须复核当前数据库来源/映射版本、原 HTTP/hash、packet hash/来源、idempotency 与精确回读；这些云写门由 Root 执行，本审查未验证。

## 重放命令与界限

`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/archive-packet-review-20261210.py`：exit 0；保存安全 JSON 与 18 项 tests log。该脚本使用原有 unittest helper 创建可销毁的合成临时捕获，实际历史捕获只读。源代码与测试 hash 在本次脚本运行前后保持一致。

Root 负责最终集成/回归、唯一台账回写和本地 commit；本审查不创建分支或版本，不发送/发布数据，不声称联系人已入库、可达或具有采购权限。
