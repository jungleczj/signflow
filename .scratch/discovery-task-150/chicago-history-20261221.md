# 任务 150 芝加哥历史原件回执复用

2026-12-21。前轮已完成六条真实原字段读取，芝加哥原件 160 的采集来源为 312/v2，归档来源为 346/v3。当前精确同号响应与归档原件字节相同。原归档命令在追加来源版本时保留了旧采集来源。此前批次能验证当前读数，却将这条跨版本复用留为待核。

OUR DESIGN。`receipt_from_existing_original` 继续检查当前原件、父记录、地址证明和真实查询回执。遇到采集版本变化时，额外提供当时的归档命令，由既有 `receipt_from_readback` 校验来源版本递进和归档指纹。回执投影来自实际库内原件、父记录、来源及查询回执。缺原归档命令仍返回待核。归档时间、角色、来源及回执指纹以原证据为准。

OBSERVED。`python3 -B .scratch/discovery-task-150/chicago-history-20261221.verify.py` 使用 12 月 20 日已读回的私有数据库快照、真实原字段响应及 12 月 11 日归档命令和来源回读重放。首次红测缺少归档证明入口，最终退出 0，`UNCHANGED_ARCHIVED`，保留 7 个原角色，追加命令 0，电话邮箱 0。六项篡改反例覆盖原命令、来源回读、数据库回执和采集版本，均拒绝。已生成 `0600` 私有回执供既有 `run_primary_contacts.py --receipt` 消费。当前验证无网络请求和数据库写入。[实测摘要](chicago-history-20261221.actual.json)

OBSERVED。`python3 -B -m unittest discover -s scripts/contacts -p 'test_*.py'` 748 项通过。`pnpm verify:workspace` 和差异检查见同前缀日志。Vuely 证据本轮不适用于纯后台逻辑。仓库要求的原件不可变、同源同号、已存回执和三原始表面状态分别核对。原件详情、联系人栏和附件的覆盖仍有缺口。

本轮新的数据库快照查询在自动审批阶段因用量上限未执行。Austin、Seattle 和 LA 三个实际复扫包收到同一额度错误，NOLA 的当前检查点查询仍待恢复。现有档案继续作为历史快照使用。洛杉矶部门的公共资料说明提到在线建筑档案可提供建筑许可和 CO 文档。这是本次原件详情的候选入口，网站访问及实际申请文档仍待核。[Los Angeles 建筑档案说明](https://dbs.lacity.gov/services/search-online-building-records)

Owner 为 Discovery。任务 150 仍需 51 个州级辖区和 50 个已登记城市/县的可重复申请扫描、同店招牌范围、原件联系人和外部补充闭环。当前复扫需要正常执行额度及可用公开来源，尚无本轮新增有效商机或联系人。
