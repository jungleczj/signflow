# #150 原父地址证明集成独立审查

OBSERVED / 2026-12-20。本包为独立只读审查，只写本文；未改 Root 的模块、测试、台账或数据库，未联网、云写、Git 操作。审查通过范围仅为下列六条实际读取和两份受限拟归档命令，不代表全国目标完成，也不代表已找到采购联系人。

## 当前实现及缺证明门

OUR DESIGN：Root 在 `primary_batch_plan.verify_original_site` 中将独立proof及完整旧父快照关联到原 `parentRecord`，逐字段核父ID、源ID、原记录号、rawHash、原地址和单元；调用 `verify_parent_site` 从原始bytes重算，再核原源key/version、派生地址备选和单元。原父地址继续为null，现有来源最新版本、精确地区路由、当前许可及原件配方由规划器另外核验。`run_manifest` 在创建读取transport前重验proof，避免只在生成计划时验证。

OBSERVED：首轮独立反例发现省略字段边界：移除proof且保留 `parent.address=null` 会拒绝，但同时删除address键可退回旧minimal接口。已报告 Root。Root 补充最小门后，本审查用同一真实manifest重测：extended parent（sourceId/sourceKey/sourceVersion/rawHash任一存在）或有proof时，address/unit键必须均存在；删除任一键均返回 `PRIMARY_BATCH_PARENT_SITE_FIELDS_REQUIRED`，transport未创建。保留null地址却删除proof也继续拒绝。该边界已在最终审查代码上复测，未执行网络请求。

限度：旧 `id+recordId` minimal输入接口仍按原合同保留；它不被称为DB原件地址证明接口。新批次全部使用扩展父元数据和独立proof。来源注册表与原父值来自 Root 的限定DB只读导出，纯离线一致性验证本身不认证任意外部提供的JSON，也不授予真实外联或租户访问。

## 六条真实读取离线重放

OBSERVED：审查读取私有 `registered-current-1220.private.json`、`primary-batch-scope-1220.private.json`、`parent-site-plan-1220/plan.private.json` 和 `parent-site-actual-1220/entry-*/`。实际计划48条：10就绪、35缺配方、3权限/状态待核；其中6条由本轮新proof解除旧父地址缺失门。

- 6个manifest registry均逐字等于当前DB导出；完整proof.parent逐字等于当日DB父原行，原parent.address均null且没有借lead值回填。
- 父ID与lead.renovation_record_id、原hash/原号、现lead地址/单元/地区精确匹配；当前source为各自key最新版本且具有该地区的CONTACT或DISCOVER路由。
- 6份HTTP原bytes、capture元数据、hash、精确URL/源/当前配方均核验，利用既有 `run_primary_rows` 离线重放，archiveCommands及fingerprint逐字相等。历史源版本与当前读取源版本分别保存，未冒充同一观察。
- NYC lead8/9当前读取原角色分别2/3；Chicago lead11为7；Seattle lead12/13/14原字段角色为空。电话邮箱均0。实际读取每条2HTTP，共12HTTP，全部 `READY_TO_ARCHIVE`、`archiveCommitted=false`。这些实际网络是Root此前执行，本次审查网络0。
- 三类结构化surface全部仍为DETAIL/CONTACTS/ATTACHMENTS NOT_RUN，不能从原字段为空推断完整原件没有联系人。24项真实manifest变更反例（父ID、proof源版本、地址、单元）均拒绝。

最终本地命令 `python3 -B -m unittest discover -s scripts/contacts -p 'test_primary_batch_plan.py'` 20项退出0；`python3 -B -m unittest discover -s scripts/contacts -p 'test_run_primary_contacts.py'` 22项退出0。合成合同和真实离线重放相互补充，不代替云归档读回。

## 两条 NYC 拟归档审查

OBSERVED：审查 `parent-site-{8,9}-1220.plan.private.json` 与对应 `reviewed.sql`，SQL逐字等于既有 `render_primary_archive_sql` 输出（只增加已审查的service_role行）。Root 当前精确source/记录号/rawHash私有查询未返回这两份新原件；不会覆盖旧原件或以新观察时间写回旧raw键。

两份命令均唯一生产ref、共享研究organization、actor `system:task150:parent-site:20261220`；intent分别独立且限定lead8/9。复用source345/v4，configHash/最新版本/配方/许可与当前registry一致；父48/49的原hash/原号、lead地址/unit/region和原角色均与当日DBscope及真实HTTP捕获对应。原父address保持null。SQL中存在source、lead、raw、回执漂移拒绝；没有source insert或lead insert，tuples为空，所有拟文件0600。

拟影响仅4份原快照（2原件＋2robots）、2查询回执、5个字面原角色；新增电话邮箱0。SQL hash：lead8=`sha256:5b991add08cf12a1989d5e192bde53515e322cf077c966aa3420e6c4cde84b96`；lead9=`sha256:b8a9da1f4ecbe8b216036654cc3d11ac120bfd9ae6877688e3eca2e4815d1d72`。这是受限命令审查，不是云端执行/幂等读回证明；Root负责后续实际归档与重复执行检查。

审查时模块hash：primary_batch_plan.py=`sha256:7e9272665d1514d0d1cd2acfb9e71498a340146f799ab2216da571b5d1f67288`；run_primary_contacts.py=`sha256:8961ce2bd7b351045a0953adc72fdbba2ae9b8940a5b955786c42675e14b8a60`；primary_parent_site.py=`sha256:39dedc851658a879338a22dcf2ae344db20f07d62d95e1cc7d5c156f1aca5f68`。这些文件后续若再变，需要重跑对应合同及真实回放，不能沿用本次结论。
