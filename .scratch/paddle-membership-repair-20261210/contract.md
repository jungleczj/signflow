# Paddle 订阅记录缺失排查（2026-12-10）

- 用户请求无编号，不新增编号任务、不创建按任务 Git commit。
- 核心动作：已有 Paddle checkout 完成后，验签事件应关联服务端 purchase intent，生成本组织订阅/额度记录；不使用浏览器成功回调伪造会员状态。
- 范围：只读核对唯一生产项目 cqgahycxekkmjgowwldo、通知投递与服务端处理；确认根因后最小修复。不改 UI，不创建新租户，不触发支付或外联。
- 并行预检：主代理拥有本目录、云端只读/受控写与最终集成；billing_code_audit 子代理只读检查 billing 实现与测试，不修改文件、云端或其他共享状态。汇合门为根因证据 + 定向回归 + 当前云端回读。
- OBSERVED/已观察：代码使用 sandbox；订阅和额度分别位于 app.paddle_subscriptions/app.paddle_entitlements；webhook 先验签。当前 Supabase 插件仅列出其他项目，查询生产项目被拒绝，改用仓库既有连接方式只读检查。
- 待核实：真实 checkout intent、事件、订阅、额度计数及通知端点响应，Paddle 发送环境/投递结果。
- 验收：有具体断点证据；对应 failing check；最小修复通过定向测试与 lint/typecheck；云端已有购买恢复必须基于已验证 Paddle 事件且有限定范围、actor/organization/idempotency 和读回。外部配置或部署未完成不得称为恢复。
- 三方核对：Vuely UI 不在本轮改动范围；OUR DESIGN 以 ADR-0003 与 docs/PRODUCT_SENSE.md 的 Paddle 事实源/验签/幂等合同为准；当前实测结果持续补入本目录。

## 2026-12-10 本轮结果

- OBSERVED/已观察（云端）：08:27 UTC 读取 14 条 sandbox purchase intents（13 PENDING、1 COMPLETED），1 条已提交 transaction.completed，6 条额度，0 条订阅。对应证据：[cloud-readback-before.json](./cloud-readback-before.json)。不是支付/额度全部未入库。
- OBSERVED/已观察（生产请求）：08:18–08:40 UTC 的限定 Vercel 日志含 13 个 webhook 请求，其中 3 个 HTTP 500、10 个 HTTP 200；未取得原始错误响应，不能据此单独认定每个 500 的错误码。证据：[vercel-webhook-logs.json](./vercel-webhook-logs.json)。
- OBSERVED/已观察（代码/官方合同）：Paddle customer*id 使用 `ctm*`前缀（[官方 subscription.created 合同](https://developer.paddle.com/webhooks/subscriptions/subscription-created/)），原代码却要求`ct\_`。新真实格式 fixture 在 created/updated/canceled 三条路径均抛 PADDLE_CUSTOMER_ID_INVALID；原错误格式被接受。见 [red.txt](./red.txt)（exit 1，4 fail / 16 pass）。
- OUR DESIGN/我们的设计（最小修复）：只将 customer ID 校验前缀修正为 `ctm_`，更新原 fixture，补齐生命周期、购买完成后仍可同步、非法客户 ID 拒绝路径。未改变支付事实、签名、organization 归属或 UI。
- 共享工作区协调：排查期间 HEAD 从旧基线前进到 `c7183ee`，其按 transaction_id 关联订阅的既有改动被保留；本轮仅修改 paddle-projection.ts 与 paddle-projection.test.ts 的客户 ID 校验与测试，不重复改 webhook。子代理只读审查完成主要诊断后因额度限制退出，最终修改和验证由主代理完成。

## 验证记录

所有命令在本轮当前 diff 上执行；结果文件位于本目录：

| 命令                                                                                                                   | 退出状态 | 结果/产物                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------ |
| `pnpm --dir apps/web exec vitest run src/lib/billing/paddle-projection.test.ts`（修复前）                              | 1        | 4 条预期失败，见 red.txt                                                                   |
| `pnpm --dir apps/web exec vitest run src/lib/billing`                                                                  | 0        | 8 文件 / 79 tests pass，见 green.txt                                                       |
| `pnpm --dir apps/web test`                                                                                             | 0        | 286 文件 / 2770 tests pass；4 个既有显式门控测试未运行，见 web-tests.txt                   |
| `pnpm lint`                                                                                                            | 0        | 6 tasks pass，见 lint.txt                                                                  |
| `pnpm typecheck`                                                                                                       | 0        | 6 tasks pass，见 typecheck.txt                                                             |
| `pnpm test`                                                                                                            | 1        | Node 合同层 376 pass / 5 fail，后续 workspace/turbo 未启动，见 test-suite.txt 与下方 issue |
| `git diff --check -- apps/web/src/lib/billing/paddle-projection.ts apps/web/src/lib/billing/paddle-projection.test.ts` | 0        | 仅本轮 2 个代码文件，未覆盖其它未提交内容                                                  |

## 未闭合项与下一动作

- owner：root + Product Owner；影响：本地修复尚未上线，0 条订阅的云端缺口仍未恢复。解除条件：明确授权仅发布已审查的本次后端修复；发布后由 Paddle 重新投递真实 subscription.created/updated，验签、处理、读回 subscription + provider event；重放仍需检查本次组织和金额/price 归属。下一动作：批准后确认生产源码基线、隔离本轮补丁发布，再恢复真实通知；不能构造假的支付/订阅事件或直接凭浏览器成功回调补库。
- owner：root + Paddle 管理员；影响：本地无 Paddle API key、浏览器控制两次连接超时，无法自行读到/重放真实 subscription 通知。解除条件：可访问既有 Paddle Sandbox 通知管理页或使用已批准的服务端 API 凭据；不在聊天提交凭据。下一动作：真实投递重试并限定回读，不重做支付。
- owner：原落地页/迁移维护者（Product Owner / Tech Lead 协调）；影响：全仓库质量门不通过；解除条件和下一动作见下方既有失败 issue。未扩大本轮范围修改冻结 UI、已部署 migration 或测试。

## 既有失败 issue（本轮发现、未修复）

范围：本轮 2 文件差异未涉及下列失败输入。完整失败现场保留在 test-suite.txt，不放宽或跳过自动门。

| 失败检查                                                                 | 位置                                                                 | 影响 / 解除条件 / 下一验证动作                                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| the Product Owner-approved landing artifact is byte-frozen               | prototypes/signflow-landing-page/landing-app-integration.test.mjs:15 | 冻结 hash 不一致；由原维护者按已验收终稿核对，不能自行更新预期 hash；重跑该文件 |
| the server mirror remains byte-identical to the accepted landing source  | 同文件:115                                                           | 服务端镜像与 canonical 不一致；核对已批准基线并同步同一终稿；重跑该文件         |
| Mockup cleanup projection is an exact forward migration                  | scripts/db/generate-schema-migration.test.mjs:311                    | schema/migration 机械组合不一致；审查漂移，禁止改已部署历史；运行该合同         |
| forward migration exactly matches the declarative source                 | scripts/db/mockup-generation-without-cleanup-contract.test.mjs:84    | 同上；由 migration 维护者核对事实源与前滚路径；运行该合同                       |
| committed Project dual-entry migration is the exact reviewed composition | scripts/db/project-migration-composition.test.mjs:31                 | 同上；由 migration 维护者核对事实源与前滚路径；运行该合同                       |


## 2026-12-10 用户授权远程推送

- 用户明确要求推送到远程；无编号，不新增任务条目。
- 并行核查远程/代码，串行操作 Git 共享状态。
- 精确 reviewed.patch 在 c7183ee 导出副本通过 79 tests 与格式检查。隔离 lint 因配置/模块路径未能运行；沿用上一轮同一补丁的全仓 lint exit 0 证据，不把本轮失败报为通过。
- 暂存前发现另一会话已生成并推送 e8fed6668d0344a2599f65168b14d874c87b19f0，包含本轮客户 ID 修复与回归测试。远程 ls-remote 回读与本地对象一致，未重复提交、未覆盖工作区。详见 push-verification.json。
- 原生产部署与真实订阅通知恢复仍未在本轮执行/验证。
