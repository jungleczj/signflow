# Phoenix 规划审查图层的日期核验

2026-12-21 UTC。Discovery / Codex，任务 150 持续推进。市府说明新的商业计划审查从 2026-04-27 转入 SHAPE PHX。既有 source 6 是旧 PDD 搜索，先前维护页故障保留。此次查找市府自己的公共地图图层，并单独核对它的日期语义。[SHAPE PHX 官方说明](https://web-prod.phoenix.gov/administration/departments/pdd/tools-resources/shape-phx.html) · [市府公共地图说明](https://www.cityofphoenix.org/administration/departments/pdd/tools-resources/maps/my-community-map.html)

OBSERVED。新发现的官方 ArcGIS Plan Review 图层公开元数据列出申请／许可号、类型、状态、街道、工作范围，以及日期字段 Permit Enter Date、Issue Date 和 Complete Date。图层元数据列示无附件。真实捕获同域 robots 404、图层元数据 200、近 30 天录入日期聚合 200，共 3 次 GET。只读取聚合统计，没有请求明细行或人员字段。聚合返回 150 行，最近录入 2026-12-18 16:05:55 UTC。[官方图层字段](https://maps.phoenix.gov/pub/rest/services/Public/Planning_Permit/MapServer/0)

OBSERVED。首次脚本在实际返回摘要使用大写字段的边界停止，私有原件已完整写入。本地增加大小写规范以及碰撞拒绝，按同一份保存的三次响应及元数据复核，重放退出 0，网络请求 0。[原请求状态](phoenix-map-20261221.actual.json) · [脱敏重放](phoenix-map-20261221.replay.json)

INFERRED。Permit Enter Date 语义尚不足以确认申请提交日或商业申请完整性。该数据适合作为候选来源审查。当前有 150 条录入计数，合格商机数未知。详情、Contacts 栏、附件、同店招牌和联系人核验尚未执行。未注册或激活本图层，未动旧入口或检查点。

OUR DESIGN。合法读通和字段语义分别核对，下一步根据市府字段说明或可确认来源的同号申请，验证录入时间与申请时间是否对应，以及图层能否覆盖 SHAPE PHX 的商业装修申请。Discovery 继续负责。经过这些核验再复用 ArcGIS 固定配方、来源登记与原件查找。真实请求和离线重放入口见 [程序](phoenix-map-20261221.read.py)。
