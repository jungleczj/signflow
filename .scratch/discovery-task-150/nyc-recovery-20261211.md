# Task150 NYC 新日恢复读取

OBSERVED / 2026-12-11。一次真实普通公开恢复读取已成功，未重试、未改配方/来源版本/共享源码。source331/v3 仍为 VERIFIED/PUBLIC_READ，精确登记region为 `US:NY:CITY:NEW_YORK_CITY`（id65）。同origin已有robots200与数据503历史证据，已保存观察没有401/403/429；此前503是等待正常恢复，不视为访问封锁。

执行命令：`PYTHONDONTWRITEBYTECODE=1 python3 scripts/contacts/run_discovery.py --registry .scratch/discovery-task-150/source-config-final-20261210.json --raw-directory private/discovery-contact-review-20261205/task150-nyc-recovery-20261211 --report .scratch/discovery-task-150/nyc-recovery-20261211.result.json --region US:NY:CITY:NEW_YORK_CITY --review --since 2026-11-12 --through 2026-12-12`。网络执行exit0，离线verify exit0。

执行前发现task描述与snapshot不一致：final快照331/v3没有dateSliceDays/maxPages/requestLimit，故先通知root，严格使用原broad-window keyset和库默认maxPages5/requestLimit12，实际最多计划robots+5页；没有把历史local-v4 daily配方改标v3。当前窗口为 `[2026-11-12,2026-12-12)`，只用真实initial `filing_date`；许可签发、观察、更新时间不刷新时效。

本轮只用了 **2 requests**：robots200＋application page200，共 **61868 bytes**，两次响应观察跨度 **7.010567s**；UTC从 2026-12-11T02:11:46.411619+00:00 至 2026-12-11T02:11:53.422186+00:00。单页95条小于rowLimit100，满足终端页合同，故95原始记录/3确定性候选、allPagesComplete=true。CLI的allRegionsRunnable=true仅指本次选定的单一region，绝非全国、全市全部工程或所有数据集完成。

原HTTP bytes和manifest保留私有；当前packetbuilder重放source/version/region/window/query/ordering/hash/UTC及原saved candidate-facts全部一致。私有packet为 `private/discovery-contact-review-20261205/task150-nyc-recovery-20261211/packet.private.json`，mode0600，384309bytes，SHA256 `614c9e48721a63d5ad31e632e264464391d897cbe82860d0f12579df868ec725`，仍PENDING_ARCHIVE_REVIEW。恢复读取阶段没有DB归档、SQL执行/source activation/checkpoint，也没有追加detail/contact/attachment/sign请求。

3候选均保留safe fixed scope/plannedUse、初始申请日期、来源编号和原址组件。当前NYC reviewer没有显式industryLabel，现有DB mappings没有canonical latitude/longitude；不从description推行业或坐标。identity/buyer/supplier/signageNeed均UNKNOWN，sign NOT_CHECKED，contact surfaces NOT_RUN。候选不等于确认需要招牌或已找到买方。

safe计数、字节hash、日期范围、qualifier、字段coverage和执行产物路径见 `.evidence.json`。`.verify.py`只做离线验证，可重复执行，不发网络请求。任何后续真实归档/联系人读取先与root汇合，不能由本轮恢复成功自动追加。


## 当前目录与限定归档计划

OBSERVED：root于2026-12-11刷新目录 `source-config-20261211.json` 后，331/v3完整source对象和fieldMappings与当前私有packet完全相等，region65 DISCOVER路由存在。只读预检由root执行并保存 `.archive-preflight.json`；本子包不发DB/额外网络请求。

当前3候选全部在当前30天内，其中1条按逻辑sourceKey+sourceRecordId精确匹配既有lead，因此 **newItems=2 / deferredExisting=1**。既有lead仅待审复用，不覆盖raw/source/parent。当前NYC reviewer没有显式行业分类，两条新导入industry保持NULL/UNSCORED输入；没有从description或businessName猜行业或分数。

私有待审SQL已生成 `private/discovery-contact-review-20261205/task150-nyc-recovery-20261211/archive-review-20261211.private.sql`，mode0600，185403bytes，SHA256 `1580c3ae4da21cb8d02a66a388440637865ca2d877250ada0bb4cf18853aaab1`。同目录 `archive-plan.private.json` 保存私有审查计划。actor为 `system:task150-common-archive`，幂等键 `task150:nyc-common-scan-archive:20261211:v1`。SQL只包含通用renderer的限定INSERT和CAS，不修改已有lead/source/contacts/Auth/租户；执行/回读/重放由root审查后另行完成。本包没有执行数据库写入，也没有把待审SQL当成归档成功。

精确source/prefight/packet/plan/SQL hashes、2新增/1defer计数和空行业边界见 `.archive-evidence.json`，原始申请/地址/描述仍保留私有。`.archive-render.py --preflight <file>` 可重复验证相同私有artifact，内容不同则拒绝覆盖。
