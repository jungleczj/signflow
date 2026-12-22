# 原件联系人与纽约招牌核查独立审查

2026-12-22 UTC。Owner 为 `/root/primary_archive_review_1222`。范围只读既有程序与本机私有证据，输出仅保留脱敏事实。未执行网络、数据库写入、Git 或共享脚本修改。

OBSERVED。审查开始时的 NOLA 首写路径限定 lead 34、parent 127、source 384/v1、original 329。Python 重新计算完整 PDF 的原字节 hash，从同列 AIA title block 的 `(T)` 和 `(C)` 字面标签重提两个不同号码，核对 selector。私有原件的两条工程字段与新增字段不重复。SQL 的原件查询、当前来源版本、CONTACT 路由、文件大小、同址和同号绑定将写入限定到上述附件。两条新增候选使用 `PRIMARY_APPLICATION_RECORD`，采购权、可达性和抑制状态保持待核。当前限定首写未发现阻断项。[独立原件重放](primary-archive-review-20261222.actual.json)

INFERRED。发现两项重复执行与证据回读问题，已向 Root 提交。

1. `.scratch/discovery-task-150/nola-attachment-20261221.readback.sql` 的 `literalValueMatches` 只遍历原件首次归档的 `primaryExtraction.contacts`。不可变 payload 只含两个工程字段，所以新增 T/C 字段会得到 false。`nola-attachment-20261221.follow-archive.py` 原 71–74 行只检查新增角色、数量和状态，未独立读回号码并比较重新提取的值。影响为新电话号码原值的云端回读证据不足。修复应使用独立 value hash、candidate key 及原 evidence selector 对照，保留不可变附件 payload。Root 已确认实施该方案，修订后的代码与真实回读须由 Root 集成验证。
2. `.scratch/discovery-task-150/nola-attachment-20261221.follow.sql` 原 56–60 行使用 `<>` 检查旧 candidate。`identity_record_id` 在 schema 中可空，若已有同幂等键行的原件关联变成 NULL，其余条件均为 false，该 SQL IF 表达式会成为 NULL，无法拒绝关联缺失。当前首写预检已证实没有两条新增候选，故不影响这次新行插入。重复运行守卫应采用 `IS DISTINCT FROM` 并独立回读身份关联和证据。Root 已确认修复，待当前版本集成验证。

OBSERVED。Root 修改后独立复核当前 diff。新增 `nola-attachment-20261222.follow-readback.sql` 第 21–23 行返回 candidateKey、UTF-8 原值 hash 和关联同一 original record 的两条 evidence rationale。`follow-archive.py` 第 76–80 行按重新提取的两个原值逐条比较 hash 和页/行/列 selector。`follow.sql` 第 57–62 行的 actor、lead、原件关联、channel、原值、role、method 和 UNKNOWN 状态检查已采用 `IS DISTINCT FROM`。这两项在代码层已修复，真实云端回读及 SQL 重复零增量仍由 Root 验证。修订版没有新增首写阻断项。

OBSERVED。纽约 `nyc_sign_detail.py` 将旧 sign 表、BIS 表与 DOB NOW 的申请日期字段分开，使用真实 filing/pre-filing date 分类历史记录，未用 `dobrundate` 冒充申请日。相同 BIN 的门牌/街道/borough 不一致时保留 `STREET_OR_BOROUGH_DIFFERS`，包括地址一致的记录也始终保留 `sameStoreConfirmed=false` 与 supplier UNKNOWN。详情请求只扩展已命中的 BIN，核对聚合计数、原记录 ID 唯一性及范围，不提升为同一租户。现有五个定向用例于当前工作区执行通过。

OBSERVED。验证命令在仓库根目录执行，均退出 0。

```sh
python3 -B .scratch/discovery-task-150/primary-archive-review-20261222.verify.py
python3 -B -m unittest discover -s scripts/contacts -p 'test_nyc_sign_detail.py'
```

OUR DESIGN。此次审查覆盖具体原件和代码路径。新增候选的云端写入、原值回读与重复 SQL 零增量由 Root 验证。各城市原始申请、联系人栏、公开附件和必要的外部多源补齐仍属任务 150 的完整验收范围。
