# ADR-0005：单项目云端 Supabase

- 状态：Accepted
- 日期：2026-09-01
- 决策人：Product Owner / Tech Lead
- 关联：CR-004、WBS 1.1–1.2

## 背景

本地 Supabase Docker 阻塞了 Phase 1。Product Owner / Tech Lead 决定只使用云端项目 `cqgahycxekkmjgowwldo`，并进一步明确：该项目就是一个普通数据库，可同时用于功能验证、演示、真实用户与真实生产数据，不建设额外的环境或测试租户体系。

## 决策

- 唯一数据库为 Supabase 云项目 `cqgahycxekkmjgowwldo`。
- 不使用本地 Docker、dev/staging、Branching 或 reset。
- 不创建系统测试租户、测试运行登记、测试专用副作用拦截或环境路由。
- 允许真实通知、计费、采集、Paddle 和付费 AI 流程正常接入。
- 保留正常 SaaS 数据库需要的 migration、RLS、GRANT、租户边界、secret 管理和备份。
- 因 `supabase db diff` 需要本地 shadow Docker，首个 bootstrap migration 允许按固定顺序从已审查的 `supabase/schemas/*.sql` 机械生成；schema 仍是事实源，migration 仍须 dry-run 和前向部署。

## 结果

环境与测试基础设施最少，Phase 1 可以直接建设机会发现。共享一个数据库意味着测试和真实数据共存，因此测试代码只按自己创建的唯一主键清理，但不把这套机制建成产品模块。

## 不变项

业务租户隔离、权限、金额、幂等、版本、双方签名、Paddle 事实源和垂直场景解耦等产品硬约束不因环境简化而取消。
