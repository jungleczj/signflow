# 免费聚合许可来源预检（OBSERVED / INFERRED）

仅研究，未添加供应商、依赖、账户、API key或运行连接器，未支付/上传租户或联系人数据。

OBSERVED（提供方页面自述，未用API独立验证）：[PermitStack pricing](https://permit-stack.com/pricing/)列出免费100请求/日、30次/分钟、最近30天许可历史；申请人/业主字段、承包商电话邮箱不在免费计划内，电话邮箱在Developer层列出。免费许可查询不等于免费买方联系人。付费渠道仅对比，不测试或购买。

OBSERVED：[API文档](https://permit-stack.com/docs/)要求X-API-Key；许可含date_filed/date_issued字段（可空）。date_after按优先签发、其次申请日期过滤，因此不能把该过滤器直接当作装修申请30天窗口；仍需独立核验date_filed、门店用途、同址/单元招牌范围和原件。聚合数据并非政府原始申请，不能冒充PRIMARY_APPLICATION_RECORD。

INFERRED / 决策：暂不接入。其免费额度可以成为未来许可候选发现的补充，但不能解决本任务原件联系人缺失；实际覆盖、分页、原件provenance、再分发许可和免费API返回值尚未验证。保留既有官方固定源优先。未借聚合提供方访问受限源或绕过技术控制。若未来启用，应另做已审ADR和实际免费账户/覆盖验证；不在当前任务私自新增服务或付费。
