# ADR-0014：固定来源及公开商机联系人档案

2026-12-05；OUR DESIGN；用户明确授权建立数据库表并推送 Supabase。

决定：采用现有 PostgreSQL，不增加供应商或依赖。州/市固定来源、版本/字段映射、原始证据、前租户线索、候选联系人和渠道查找结果放在非暴露 `private.discovery_*`。此档案是共享政府/公共研究数据，不伪造 organization；租户商机归属继续走现有 org/actor/idempotency 合同。所有新增表强制 RLS 且拒绝 anon/authenticated；服务角色限定读写。现有 app.contacts 依赖 Client，不在发现阶段强建客户。

动机：固定来源复用，避免每次随机搜索；实体优先找到店名/经营者，再进行官网和社媒交叉核验。源证据与推断、身份与采购权限、电话出处与可达性必须分开。现有租户 ingestion 不适合给公开研究样本凭空分配组织。

成本/许可：沿用现有 Supabase，无新增付费 API。公开只读不等于自动采集或外联授权；目录默认 REVIEW_REQUIRED，0个来源自动启用。网站拒绝访问记录 UNAVAILABLE，不绕过控制。个人信息只保存在非暴露档案和0600导入文件，不进入源码/日志/fixture。

替代：Excel 不具备关联约束/不可变证据；用户已明确数据库为最终形式。直接塞入租户 contacts 会强迫新建 Client；全州等于全市覆盖或用税务登记替代早期申请均不成立。

部署：schema149机械生成迁移；已部署历史逐项核对，remote dry-run只列本次新增，排除无关未部署迁移，不改历史。范围化幂等导入，两条公开PR，无项目/邮件。失败只用新迁移前滚。细表合同及验收见 [数据库设计](../technical/discovery-source-contact-archive.md)。
