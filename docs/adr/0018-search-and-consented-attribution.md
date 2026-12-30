# ADR-0018 搜索、授权与业务归因

2026-12-30 · Proposed · 产品负责人已选定 GSC、GA4 和自有归因组合。界面与生产启用待验收。

## Context

需要知道哪类美国搜索与外部推荐帮助招牌店注册、创建项目、实际付费。保留 signflow.cn、现有认证、统一项目创建合同、商户收款事实源和首页终稿。

## Decision

- 使用 Search Console 提供的搜索曝光、查询、页面和索引数据。使用 GA4 Web 数据流统计明确同意后、公开营销页上的浏览、工具完成、试用点击。自有归因以首次获准的访问为起点。账单、用户和组织身份留在现有系统。
- 不增加 npm 包或购买服务。Google 是新增外部统计服务，受 [Google Analytics 条款](https://marketingplatform.google.com/about/analytics/terms/us/)和 [Google 服务条款](https://policies.google.com/terms)约束。使用官方标签，未分发第三方源码。仅考虑标准服务，不启用广告、付费版、数据仓库或付费连接器。上线前由负责人复核适用条款和数据保留设置。
- [官方站点验证说明](https://support.google.com/webmasters/answer/9008080?hl=en)区分 URL 前缀属性与域名属性。服务端 GOOGLE_SITE_VERIFICATION 只接收验证 meta 的 content 值。https://signflow.cn/ 属性可用首页标签验证。全域属性仍需 DNS 验证。
- 生产构建前配置 NEXT_PUBLIC_GA_MEASUREMENT_ID。空值或格式错误时不加载第三方脚本。仅 https://signflow.cn、明确 Accept、公开规范路径、固定锚点或审核过的成对来源标签可触发 GA4。[增强型衡量](https://support.google.com/analytics/answer/9216061?hl=en)、广告、用户提供数据、跨域和自定义自动事件需在 GA 管理端另行关闭，并核验实际发包。
- SEO_ATTRIBUTION_ENABLED 在服务端默认关闭。启用依赖私有表、RPC 和权限验证。启用后仅在已确认的新账号回跳、已验签的有效 live 付款后执行附属写入，超时 1.5 秒，不改变认证或计费结果。撤回接口在停采后仍可用。

## Alternatives

仅 GSC 缺少站内行为，单独使用 GA4 无法可靠地区分点击、试用与有效首付。完全自建访问分析增加数据采集和维护范围。此次以现有 Supabase 保存最少量的业务关联。

## Security / Cost impact

- 在拒绝或未决定时不发分析请求。授权后 sf_analytics_consent 标识选择，sf_seo_first_touch 只含规范路径、固定来源枚举、UTC 时间。两者最长 30 天。Google 接收分析请求时仍可处理常规网络和设备信息。禁止传项目数据、账号标识、完整引用地址、搜索词、表单输入、卡数据。禁止调试日志打印 cookie 或验证值。
- 首访自报只用于分析。用户绑定以认证结果为准，组织归属只来自创建合同，首项目从 PROJECT_CREATED 审计事件取得。每个组织只计一次，不把邀请加入者归到该公司。付款依据同一 live 订阅的正额收款。Paddle 和 CREEM 均按供应商、交易或事件唯一约束防重，乱序取最早合格时间。退款后仍按曾付费统计。此口径不能用来对账或推算净收入。
- 报表实时排除超过 720 小时的关联。后续注册每次最多清理 100 条到期记录，无新注册时物理清理可能延迟。拒绝后浏览器清理首访、GA cookie 并停发，持有关联标记则向同源撤回接口请求级联清理。撤回凭证为 HttpOnly，数据库只存摘要。关联清除失败可在拒绝态重试，旧关联仍在时阻止立即重新授权。浏览器丢失凭证、跨设备确认、注册响应丢失、订阅尚未关联或回调超时都可能产生漏数或延迟清理。
- 新增有限的 RPC、数据库存储和审计查询成本。使用私有聚合视图，禁止公开读原始行。首发前复核 PostgreSQL 执行计划、角色、RLS 与实际清理窗口。

## Consequences 与停用

页面及工具在统计关闭时仍可用。关闭服务端启用变量、移除 GA ID 并重建即可停采。保留拒绝和撤回路径。出现问题用新的前滚迁移修复。更换供应商、增加采集字段、跨站追踪或改变保留范围前另做评审。

## 运营查询

仅供已有权限的数据库管理员在正式验收后查看分组。自有统计只报告符合条件的样本。无记录可能是未启用、未授权或未成功归属。

```sql
select first_touch_day, landing_path, source, confirmed_signups, companies,
       activated_companies, paying_companies, paid_after_project,
       round(100.0 * activated_companies / nullif(companies, 0), 1) as activation_pct,
       round(100.0 * paid_after_project / nullif(activated_companies, 0), 1) as paid_after_project_pct
from private.seo_funnel
order by first_touch_day desc, paying_companies desc, landing_path, source;
```

比较同一批次的建项目率与建项目后付费率。付费早于项目的组织计入 paying_companies，单列于顺序漏斗之外。分母为 0 时结果为空。GSC 和 GA4 在各自产品中看前段汇总，不导入个人路径。
