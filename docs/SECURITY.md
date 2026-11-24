# Security, Data, and Cloud Authority

本文件汇总数据合规、租户隔离、Supabase 与研发代理权限边界。它不会授予云端写权限；与其他文档冲突时执行本文件和根 `AGENTS.md` 的更严格规则。

## 数据与合规

- 每条线索事实必须保留 source key、source record id、URL、observed time、raw hash 和许可/条款信息。
- 原始快照不可变；标准化和人工修正不得覆盖原始证据。
- 不绕过登录、robots、验证码、速率限制、付费墙或技术访问控制。
- Google Places 使用 field mask，并遵守缓存、attribution 和再分发限制。
- 联系方式保留 provenance、permission 和 suppression；组织级退订/禁止联系是硬拦截。
- 所有租户数据表必须含 `organization_id`，并有跨租户拒绝测试。
- 金额使用整数 cents；持久化时间使用 UTC；文件保存内容 hash。
- secrets、token、PII 不写入源码、fixture、日志或 prompt；只使用批准的 secret store。
- OAuth 登录只有在真实 provider 授权页、Supabase callback code exchange、服务端会话 cookie和安全目标页回跳全部成功后才算完成。登录成功不以 active membership 为前提，也不得因为用户尚未创建工作空间而要求重新登录；active membership 只在读取租户数据或执行租户写命令时作为独立授权门。只验证登录 UI、构造 `/authorize` URL、mock provider 响应或 callback 错误路径不得作为认证验收通过；Client Secret、会话 Cookie、授权码和密码不得通过聊天或测试 fixture 传递。
- UI 可以根据 Supabase auth cookie 的存在进入 `SESSION_PENDING` 并尝试真实 API，但该状态不是已验证身份或 membership，不得解锁任何真实租户数据/写命令。只有 API 完成 session 验证、active membership 与 RLS 检查后才能进入 member 状态；`401/403` 必须 fail closed，并分别回退到登录或无 workspace/无权访问状态。

## 云端 Supabase 受控执行边界

- 负责人于 2026-11-23 明确授权研发代理直接执行后续任务所需、已审查且限定范围的云端 Supabase SQL/DML、数据修正和前滚 migration，不再要求负责人手动代执行。每次写入先确认项目 ref、租户/actor/idempotency、精确影响范围、回读与恢复步骤；migration 必须先做 remote dry-run，确认待推送清单及历史无漂移。永久禁止 reset/drop/truncate、无条件批量写入、破坏性回滚和修改已部署 migration；Auth 写操作仍需对应任务明确授权。
- 若工具权限或连通性阻止代理执行，保留可审查 SQL 与失败证据并报告阻断，不把未执行的写入报告为完成。
- 只读健康检查和查询可以由代理执行，但不得输出 secret、token、会话或 PII。
- 自动化、harness、测试脚本或 agent delegation 不得绕过以上审查和权限边界。

## Supabase 后台硬约束

- 后台基线为 Supabase Auth、PostgreSQL 17/PostGIS、private Storage、Realtime、Cron 和 Queues/`pgmq`；生产不得使用会休眠的 Free project。
- `supabase/schemas/` 是数据库事实源；migration 必须由事实源机械生成并审查。默认可用 `supabase db diff`；本项目明确禁止 Docker，因此首个 bootstrap migration 可按固定文件顺序组合 schema 文件，不得另行手写一份不同逻辑。禁止在 Studio/生产 SQL Editor 手工改表作为正式变更。
- Data API 只暴露批准的 schema/table，并使用显式 `GRANT`；RLS 不能替代 grant，grant 也不能替代 RLS。
- 所有暴露租户表启用 RLS；策略必须 `TO authenticated` 并校验 active membership + `organization_id`。UPDATE 同时定义 SELECT、USING 和 WITH CHECK。
- 授权不得读取可由用户修改的 `user_metadata`。`service_role`/secret key 只存在服务端 secret store，永不进入浏览器或 `NEXT_PUBLIC_*`。
- View 使用 `security_invoker=true`。确需 `security definer` 的函数只能放非暴露 schema，固定安全 `search_path`、显式校验 `auth.uid()` 并撤销 `PUBLIC` 执行权。
- Supabase Edge Functions 只用于 webhook 和短 I/O；OpenCV、libvips、PDF 和图像模型编排必须在独立 worker。队列消息只传 organization/job/trace ID。
- Storage 默认 private；对象路径不得含客户 PII，使用内容 hash 新版本。公开 Survey/Proposal 由可撤销应用 token 授权，再签发短时 asset URL。
- 依赖版本固定并提交 lockfile；Node.js 最低 24 LTS。不得修改 Supabase 管理的 `auth`、`storage`、`realtime` 内部 schema。

## 单项目生产即测试

- 唯一云端 Supabase 项目按普通生产数据库使用，可同时承载功能验证、演示、真实用户和真实数据。
- 不得为环境区分新增系统测试租户、测试运行登记、测试专用副作用开关、dev/staging 或 Branching。
- 永久禁止任何形式的数据库 reset、`drop database/schema/table`、`truncate`、无条件批量 `delete/update`、破坏性 rollback、伪造 migration history、修改已部署 migration 或手工生产 schema 修改。
- 测试只按自己创建的唯一主键清理；不得删除或改写未知数据。
- schema 变更路径固定为 `supabase/schemas/ → 可审查 migration → remote dry-run → 人工批准和手动 forward push → 云端只读/行为证据`。失败只允许新 migration 前滚。

正式决策见 [`ADR-0001`](./adr/0001-adopt-supabase-backend.md)、[`ADR-0005`](./adr/0005-single-project-cloud-supabase.md) 和 [`单项目云端 Supabase 设计规范`](./superpowers/specs/2026-08-31-single-project-cloud-supabase-design.md)。

## 安全验证最低门

- migration 静态检查：`pnpm db:validate`
- 工作区禁止 reset：`pnpm verify:workspace`
- 权限、跨租户、不可变与幂等：运行对应 DB contract/integration 拒绝路径；不得以 mock 替代。
- 任何远程 dry-run 或只读查询必须显式固定 project ref，并在输出前去敏。
