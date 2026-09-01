# ADR-0001：采用 Supabase 作为核心后台

**状态：** Accepted  
**日期：** 2026-08-30  
**决策人：** Product Owner / Tech Lead

## 背景

SignFlow 需要多租户身份、PostgreSQL/PostGIS、私有文件、实时任务状态、定时采集和持久队列。此前计划分散使用 Clerk、Neon、Blob、Redis 和工作流产品，增加了权限边界、账单和故障面的数量。

## 决策

- 使用 Supabase Auth、托管 PostgreSQL 17/PostGIS、Storage、Realtime、Cron 和 Queues（`pgmq`）。
- Web 由 Next.js 承载；Supabase Edge Functions 仅处理 webhook、短 I/O 编排和轻量管理接口。
- OpenCV、libvips、PDF、图像生成编排等 CPU/内存密集任务运行在独立容器 worker。Edge Functions 仅有 256 MB 内存和 2 秒 CPU，且不支持依赖多线程的 sharp/libvips，不能承担该工作负载。
- 采用声明式 schema：`supabase/schemas/` 为事实源，由 `supabase db diff` 生成并审查 `supabase/migrations/`。禁止把 Studio/生产 SQL 手工修改当作正式变更。
- 对外 Data API 只暴露 `app` schema；`private`、`billing_private`、`ai_private` 不暴露。显式 `GRANT` 与 RLS 是两道独立门。
- 生产至少使用 Pro；Free 只用于个人实验，不用于 staging/production。

## 关键安全约束

- 所有 `app` 租户表启用并强制 RLS，策略同时校验 `organization_id` 与成员关系。
- 授权不读取用户可编辑的 `user_metadata`；服务端权限来自 membership 表/受控 app metadata。
- `service_role` 只存在于服务端 secret store，永不进入浏览器。
- View 使用 `security_invoker=true`；确需 `security definer` 的函数放在非暴露 schema，固定空 `search_path`、显式校验调用者并撤销 `PUBLIC` 执行权。
- 私有文件使用短时 signed URL；客户 Proposal 使用可撤销应用 token，不能只依赖无法提前撤销的长时 signed URL。

## 结果与权衡

收益是身份、数据、文件、队列和实时状态共享一个租户安全模型，MVP 运维更简单。代价是平台耦合、数据库队列竞争和 Edge Function 资源限制；通过领域应用服务、outbox、provider adapter 和独立 worker 保留迁移路径。

## 替代方案

- Clerk + Neon + Blob + Redis/Workflow：能力成熟但边界和成本更分散。
- 自建 PostgreSQL/Auth/S3/队列：控制力高，但 24 周 MVP 的运维成本过高。

## 验证门

- 数据库环境验证门由 [ADR-0005](./0005-single-project-cloud-supabase.md) 替代：唯一云端项目采用前向 migration、远程 dry-run、受控部署与云端行为测试，永久禁止 `db reset`。
- RLS 跨租户拒绝测试覆盖每张暴露表的读写。
- worker 重启后队列消息可恢复，幂等任务不重复产生业务结果。
- Storage 越权、过期和撤销场景通过。

## 依据

- [Supabase declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas)
- [Supabase Queues](https://supabase.com/docs/guides/queues)
- [Edge Functions limits](https://supabase.com/docs/guides/functions/limits)
- [Supabase pricing](https://supabase.com/pricing)
