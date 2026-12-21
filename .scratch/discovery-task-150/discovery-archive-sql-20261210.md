# Task150 私有扫描包 → 受审 SQL

OUR DESIGN；2026-12-11。本子任务只实现 renderer 与定向测试；root 持有归档执行、当前台账与 Git。遵循 Supabase Postgres best practices 的事务 advisory lock 与 insert-on-conflict-do-nothing；没有数据库执行、网络、schema、联系人、Auth、租户或来源配置写入。

接口：`render_discovery_archive_sql(packet_bytes, *, expected_packet_hash, preflight, actor_key, idempotency_key, selected_record_ids=None) -> str`；相同参数的 `build_archive_plan` 返回 PRIVATE 审查计划。`expected_packet_hash` 必须是整个私有 packet 文件字节的 SHA256。`preflight` 使用 `rows[0].scope`，包含唯一 project ref、source 精确 id/key/version/status/permission/permissionUrl/configurationHash/latest、region id/key/name/stateCode 与 existingLeads（每条 id/parentRecordId/sourceRecordId/sourceKey）。配置 hash 是 PostgreSQL `configuration::text` 的 UTF8 SHA256，不以 Python JSON 模拟。

实现上限：8 MB packet、10 页、50 候选。嵌入 HTTP body 再验 hash；以固定 source recipe 重放 exact URL/keyset/window；原始行、映射、row hash、UTC、来源 ID/version/region 和当前确定性 reviewer 事实逐项重算比较。公开 `business_name/entity_name` 恒空，identity UNKNOWN；scope/plannedUse 仅使用安全模板，raw description 保留私有。sign NOT_CHECKED、signage/buyer/supplier UNKNOWN，contact surfaces NOT_RUN。坐标仅取既有 DB 映射对应的实际有限数值对，postal UNKNOWN/空。

SQL 使用 serializable transaction、来源逻辑键 advisory lock、source/region/route/field-mapping CAS 和 immutable raw/lead equality。source CAS 同时检查 PostgreSQL configuration hash 和 JSONB equality、最新版本、当前许可/URL。只有 `private.discovery_records` 与 `private.discovery_leads` 的 INSERT；不修改既有线索/快照。canonical `HTTP_RESPONSE_BODY_BASE64_V1` 使用 `raw_payload.body`。逻辑 lead key 只来自 `[source.key, region.key, recordId]`，不会随来源版本变化；既有父来源通过 `source_key` 跨全部版本核对。预检已有记录先返回 `PENDING_EXISTING_LEAD_REVIEW`；SQL 遇不同父快照/观察/命令则停止，不能伪装为增量刷新。完全相同命令的 conflict 行必须逐列相等，返回事务内计数与准确 readback。transaction-local set_config 仅输送结果，不新增 persistent receipt/checkpoint。

OBSERVED 本地验证：15 项 renderer 合成测试通过；381 项 contacts 测试通过；标准库 CLI、syntax 和 whitespace 检查通过。先观察原先缺实现的 red 和 root review 的 3 项 red，再最小修复。来源升级同逻辑键、旧版本已有记录待审、canonical body、篡改/权限/CAS/上限/副作用拒绝已有测试。命令、退出码、源码 hash 及日志见同名前缀 `evidence.json`、`targeted.txt`、`contacts.txt`。

OBSERVED 实际 NOLA3 私有 packet 通过 renderer 验证，选出 3 条候选/0 deferred，保留 3 对实际映射坐标。私有 SQL 位于 `private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/archive-review-20261211.private.sql`，mode0600，187814 bytes，SHA256 `fee60fa092939b534b6fe65eb664d71b18949b268055a86bb8531d63d17e830a`。预检 snapshot 为 2026-12-10T09:24:38.97982+00:00、29 leads/115 records/12 contacts；该 snapshot 不是最新生产断言，执行前由 root 重新核对。实际记录值没有输出到报告或聊天。

限制：本子任务没有 PostgreSQL runtime，未声称 SQL 已执行、归档已成功或重复运行实际增量 0。上述归档与幂等结果仍需 root 审查 SQL 后执行、回读和重放。新 capture 对同记录只支持明确待审，未来增量刷新/重绑不在本轮。只归档选定候选的 record，完整 HTTP response bytes 私有保存在各 record 的 raw_payload；不等于全域扫描或已确认招牌机会。
