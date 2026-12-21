# Task150 后续新归档的固定行业分类

OUR DESIGN / 2026-12-11。根审查发现已归档 NOLA3 缺少 `industry_label`，导致前端确定性评分缺输入。本子包只修复 renderer 未来新 INSERT 的行业字段；既有 leads33/34/35 的精确前滚修正与回读由 root 持有。

行业只来自当前确定性 reviewer 的 `facts.industryLabel`，并限制为 Coffee shop、Retail shop、Salon、Bakery、Barber shop、Restaurant、Arcade。没有标签或非枚举值存空；不从备注、描述、businessName 或 sourcedBusinessName 复制。INSERT、冲突逐列比对和安全 readback 使用相同行业字段；既有 `field_record_id` 证据归属保持。

OBSERVED：18 项 renderer 定向测试与386项 contacts 测试通过。新测试先观察缺少行业字段失败，再最小修复，覆盖固定分类写入/比对/readback、缺失行业为空、自由文本不能投影。

OBSERVED：对实际私有 packet 重算得到3个固定分类：Coffee shop / Restaurant / Retail shop 各1。验证脚本仅在内存解析已执行冻结 SQL 的旧计划，与新 renderer 计划逐项比较：三个 `rawPayload` 和 `commandHash` 完全相同，item 唯一新增 `industryLabel`。冻结 SQL SHA256 仍为 `fee60fa092939b534b6fe65eb664d71b18949b268055a86bb8531d63d17e830a`；未修改历史 SQL，未写新 SQL 文件。

命令、退出状态、源码 hash 与比较证据见同名前缀 `.evidence.json`、`.targeted.txt`、`.contacts.txt`、`.red.txt`、`.verify.py`。本子任务无DB、Git或网络写入；不把本地 renderer 验证当成已入库行业修正或 UI 评分验收。
