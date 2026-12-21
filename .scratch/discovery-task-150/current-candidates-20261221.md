# 任务 150 当前申请复扫与原件归档

2026-12-21。Owner 为 Discovery / Codex，状态 IN_PROGRESS。

OBSERVED。前轮本地提交 5521ebbc03267b4fa545fd15f6a8802fa065d049 修复芝加哥旧采集版本与归档版本的回执核验。本轮在自动审批额度恢复后，于 02:15 UTC 实际读取唯一生产项目的注册表。此前额度拒绝与恢复均保留为历史事实。注册表仍包含 51 个州级辖区、49 个城市和 1 个县。当前 REVIEW 模式只有 6 个地区具备可运行申请配方，ACTIVE 模式为 0；其余 95 个地区仍有来源、权限或配方缺口。这一结果由当前数据库注册表和现有 dispatcher 重算。

OUR DESIGN。核心输入为真实官方申请日，窗口为 2026-11-22 含当天至 2026-12-22 不含当天。六地区使用注册版本的固定配方和既有公开 transport，按不同 origin 并行、同 origin 串行。原始响应、申请编号、人员和联系方式只保存在私有目录。共享研究归档使用 organization 不适用、system actor 和稳定幂等键；写入前检查精确生产 ref、来源版本、配置和路由，写后独立回读及原 SQL 零追加重放。未改来源激活、检查点、租户表或认证。

| 地区与来源           | 申请行数 | 候选 | 对比旧档案的新候选 | 本轮处理                                                      |
| -------------------- | -------: | ---: | -----------------: | ------------------------------------------------------------- |
| Austin 330/v2        |      192 |    8 |                  1 | 实读同号原字段和地块，追加一份原件，楼栋未完整匹配            |
| Seattle 350/v4       |       75 |    2 |                  0 | 复扫成功，保留既有档案                                        |
| Los Angeles 332/v2   |      265 |   15 |                  6 | 6 候选及申请快照入库，匿名接口读取到 6 条                     |
| New Orleans 335/v1   |       51 |    2 |                  0 | 每周 RECONCILE，既有一条地址与坐标变化，检查点保留 revision 4 |
| New York City 345/v4 |       91 |    5 |                  1 | 1 候选及申请快照入库，完成具名原角色实读与归档                |
| Fargo 338/v4         |       12 |    1 |                  0 | 固定公开 HTML 报表实读及字节重放，范围仅该报表                |

OBSERVED。六地区共 686 行、33 候选，扫描共 15 次 GET（含 robots）。候选数量是当前配方在上述时间窗口内的结果。7 个新候选入库后，原 48 条线索变为 55 条。LA 源返回的最新申请和 refresh_time 均为 12 月 12 日，本次观察到 9 天延迟；未将 refresh_time 改作申请日。现有主体、同店招牌和供应商选择状态分别保留。新候选身份 UNKNOWN、同店招牌 NOT_CHECKED、供应商 UNKNOWN，联系人详情、Contacts 栏和附件 NOT_RUN。新增候选尚待这些后续核验。

OBSERVED。LA 六条 API 选择字段经现有 la_application_review.inspect_row 离线检查，无字面的具名角色或电话邮箱，六条结果仅为 API_FIELDS_ONLY 的 NOT_FOUND。原申请详情、联系人栏和附件仍未读，sourceExhausted=false、externalEligible=false。匿名接口在实际 anon 角色下返回 LA 18 条，其中新增 6 条，来源齐全，contacts 0。[实际入库、重放与接口回读](current-candidates-20261221.readback.json)

OBSERVED。Austin 新申请实读后有 2 个原始角色、2 个电话号码字段。地块记录匹配基础门牌，未匹配申请中的完整楼栋地址。以既有 austin_pr_archive.render_roles 将该同号原件直接入库，原始字段未评分，SITE_NOT_PROVEN 保留。未绑定邻近门店或生成电话候选。同 SQL 重放 originalDelta 0，其余表数量相同。电话号码字段还需核定归属，WhatsApp 公示同号未确认，图标标记不新增。[私有 SQL 的脱敏范围](austin-new-original-20261221.plan.json)

OBSERVED。NYC 新候选以数据库中的同号、完整门牌与原始字节构建通用 primary manifest，使用既有 run_primary_contacts.py 实际 2 GET，读取 3 个原角色，分别是申请人、业主、申报代理，电话邮箱 0。事务复用 345/v4，追加 2 份快照和 1 条搜索，原始角色不测置信度。实际独立回读与原 SQL 重放一致，原父记录、6 映射、2 路由不变，三个被篡改的回执均被拒绝。[原件归档核验](nyc-current-20261221.primary-readback.json)

OBSERVED。NOLA 每周核对发现 lead35 的原发布地址与经纬度变化，坐标约偏移 1 米。新地址后缀未核实含义，未据此更新门店身份或覆盖旧原件。保留真实快照、冲突和 checkpoint revision 4，下一次处理需要核准同店地址关系。[差异检查](nola-reconcile-20261221.review.json)

在仓库根目录执行的可重复验证入口如下。准备程序只生成本机私有 SQL，云端执行仍须精确审查与前后回读。

    python3 -B .scratch/discovery-task-150/current-candidates-20261221.prepare.py
    python3 -B .scratch/discovery-task-150/current-candidates-20261221.verify.py
    python3 -B .scratch/discovery-task-150/nyc-current-20261221.primary-verify.py
    python3 -B -m unittest discover -s scripts/contacts -p 'test_*.py'
    pnpm verify:workspace

OBSERVED。748 项联系人测试和 workspace 检查退出 0。prepare.py 对 JSON、ArcGIS 与 Fargo 原始 HTML 分别调用既有解析器与审核规则，校验保存响应和候选结果。本轮没有生产程序变更，新增定向执行脚本与实测证据。Vuely 可见 UI 证据不适用于此后台范围，仓库原件优先、不可变和幂等合同与本轮实际云端结果已逐项核对。

剩余范围由 Discovery 负责。95 个地区须补固定合法来源或申请配方，六个已可运行地区也尚未逐条读完原始详情、Contacts 和附件，并缺招牌适用性、同店招牌、经营主体及外部联系人闭环。需沿各地区已登记来源补足可运行输入，再实际重跑和归档。新号码还需商家公示 WhatsApp 的同号证据。101 地区全量目标仍未完成。子代理在本轮 14:57 本地时间实时状态仍受额度限制，恢复后再派独立来源包；Root 已继续实际读写，未将未开工描述为并行完成。

OBSERVED。NYC 的实际库内原件、来源、父记录和搜索回执经既有 receipt_from_readback 生成私有回执后，再正常读取原字段 2 GET，返回 UNCHANGED_ARCHIVED、archiveCommandCount 0、cloudWrites 0。首次重复读取审批超时，确认未执行后按工具允许仅重试一次，正常成功。[实时回执复用](nyc-current-20261221.primary-repeat.json)
