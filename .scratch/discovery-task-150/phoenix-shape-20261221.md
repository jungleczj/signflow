# Phoenix SHAPE PHX 正式 GIS 申请图层核验

2026-12-21 UTC。Discovery / Codex，任务 150。市府商业开店改造的新申请已经迁到 SHAPE PHX。现有 PDD 搜索和先前可读的 Permit Enter Date 图层保留其范围。此次核对市府另行公开的生产环境投影。[官方系统说明](https://www.phoenix.gov/administration/departments/pdd/tools-resources/shape-phx.html) · [官方申请数据服务](https://mapportal.phoenix.gov/pds/rest/services/ShapePHX/ShapePHX_Application_Points/MapServer)

OBSERVED。机器人策略 HTTP 404，服务元数据、图层元数据和 30 天类型聚合均 HTTP 200，实际 4 次 GET。服务标注每周更新。公开字段包含 CREATED_DATE、APPLICATION_TYPE、SUBTYPE、地址和状态，没有工程描述或可读附件字段。图层最新观察建档时间为 2026-12-16 UTC，30 天内 169 行，20 个类型组。子类字段均为空。类型字面筛查中，114 行匹配规划、分区或类似词，1 行命中招牌词。类型中未看到明确租户装修或商业建筑工程标签。[官方字段目录](https://mapportal.phoenix.gov/pds/rest/services/ShapePHX/ShapePHX_Application_Points/MapServer/layers) · [实际聚合重放](phoenix-shape-20261221.replay.json)

OBSERVED。初次摘要在某个分类名包含数字时停下，原始响应早已私有保存。对已存响应校验哈希、实际 URL、UTC、原查询和访问范围，再离线重算。输出仅包含限制好的分类计数和日期，不发布任意分类原值。两个版本的实际运行记录均保留。没有读取任何申请详细行、姓名、电话或邮箱。

INFERRED。官方申请投影的已观察类型偏向规划，不能确认当前商业租户装修申请的完整覆盖。建档字段也未证实等于正式提交时间。另一官方 SHAPE PHX 许可投影虽然存在 CONTACT 字段，但公开日期为签发日和编辑日。两者在本轮均保持候选来源，早期门店发现和联系人验证、归档尚待实际同号/同址绑定。没有新增发布或修改注册表。[官方许可图层字段](https://mapportal.phoenix.gov/pds/rest/services/ShapePHX/ShapePHXPermitsPoints/MapServer/layers)

OUR DESIGN。当前脚本可指定新窗口检查同一固定图层，权限与来源语义分别审查。Discovery 继续寻找允许使用的真实商业装修申请字段与关联证明。受限或未取得的原件三面仍保持 NOT_RUN。全目标仍在推进。
