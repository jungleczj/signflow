# Little Rock 装修申请详情复核

OBSERVED。按已登记来源 `9/v1` 的同一批 210 条许可复核上一轮的 8 个待审结果。5 组差异只在原件承包商执照字段，共 42 条关联行，每组的记录逐条应用既有规则都属于非建筑申请。保留承包商字段的两种原文值，继续保持待核档案，避免把同一许可的角色差异当成多条门店商机。

OBSERVED。剩余 3 条由市政府公开许可号查询表读取详情，逐一核对申请号、街道、城市、州和邮编。原详情模板缺少项目名和签发日期字段，现有的申请类型、详情地址和描述保持严格映射。3 份详情均补充了原装修描述与合法用途字段，仍无明确顾客到店经营用途。页面上的 Applicant 链接为跨类别站点导航，详情内的联系人栏、附件和同店招牌核查保持 `NOT_RUN`。本轮新增合格商机、联系人归档和云端写入均为 0。[脱敏复核](little-rock-details-20261221.resume.json)

OBSERVED。实际发送 11 个请求，第一份详情的模板解析失败后从已保存页面重放，剩余两份以新的独立预算继续。3 条详情判定和 5 个冲突组用私有脱敏快照离线重复两次，结果一致。联系人脚本测试 `749/749`，workspace 检查通过。[重放汇总](little-rock-details-20261221.replay.json)

OBSERVED。Milwaukee 仍由市政府指向 LMS。官方指南说明可公开搜索或打开记录附件，但已登记的自动探测发现技术控制，保持 `NOT_ALLOWED`。独立开放地图目录公布地块和行政图层，当前未找到它发布新收装修申请的证据。城市公开记录目录另有按地址查近一年的营业执照申请入口，可作为已知地址的身份补充候选。以上未计作新增可运行覆盖。[市政府建筑档案](https://city.milwaukee.gov/cityclerk/records/building-planstax-rolls) [公开地图目录](https://city.milwaukee.gov/mapmilwaukee/DownloadMapData3497) [市政府公开记录目录](https://city.milwaukee.gov/cityclerk/publicrecords)

OUR DESIGN。Task 150 仍为 `IN_PROGRESS`，Discovery / Codex 负责。Little Rock 用途证据待新源补充，Milwaukee 须取得可复用且允许自动访问、可验证实际申请日期的入口。目前两地结果不能解释为当地没有商机。
