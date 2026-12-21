# Paddle 订阅客户 ID 修复交付

最终核对：另一会话已将包含本轮修复与测试的 `e8fed6668d0344a2599f65168b14d874c87b19f0` 提交并推送至 `origin/codex/discovery-reviewed-20261207`。以下为原隔离交付方案与验证记录；本轮发现共享提交后未重复提交，也未覆盖其它改动。已读取远程分支 hash 并核对提交中确实包含客户 ID 修复及回归测试。

日期：2026-12-10。用户明确要求将本轮已审查修复推送到远程。

## 变更范围

- 修复真实 Paddle 客户 ID `ctm_` 被错误的 `ct_` 校验拒绝的问题，保留验签、服务端 organization 归属与事件幂等处理。
- 回归覆盖 subscription.created/updated/canceled、已完成购买后的订阅事件、非法客户 ID 拒绝；修正既有 fixture。
- 同一文件中其他会话新增的交易订阅镜像逻辑不属于本次补丁，保持未暂存；不修改 webhook、UI、数据库或部署配置。
- 前置基线：c7183eefff2f048a826e4afae835370a10f95dfd；远程 origin/codex/discovery-reviewed-20261207 已在该提交。
- 本轮并行预检：Git 索引/分支是共享状态，暂存、提交和推送串行；独立只读核对和隔离验证并行。无需让子代理写入共享 Git 状态。

## 证据

OBSERVED/已观察：[Paddle 官方 subscription.created 合同](https://developer.paddle.com/webhooks/subscriptions/subscription-created/)定义客户 ID 前缀为 `ctm_`。修复前新增回归 4 fail / 16 pass；修复后 20/20 projection tests 通过。

OBSERVED/已观察：上一轮唯一生产项目只读回查显示 1 笔已完成 sandbox 交易、6 条额度、0 条订阅；本轮推送代码不代表该数据缺口已经恢复。

OUR DESIGN/我们的设计：按保存的 reviewed.patch 在 c7183ee 的隔离导出副本验证并单独暂存，避免混入相同文件中的并发工作区改动。

## 验证

- 精确待提交补丁的隔离副本：`node <repository>/node_modules/vitest/vitest.mjs run src/lib/billing`，exit 0，8 文件、79 tests pass（2026-12-10 17:06 Asia/Shanghai）。
- 精确待提交补丁格式：Prettier check，exit 0。
- 上一轮同一补丁运行：`pnpm lint`、`pnpm typecheck` 均 exit 0；Web tests 为 2770 pass、4 个既有门控测试未运行。
- `pnpm test` 的全仓合同层 376 pass / 5 fail；失败输入不在本轮 diff：落地页冻结 hash、落地页服务器镜像，以及 Mockup cleanup、无 cleanup generation、Project dual-entry 三组 schema/migration 组合合同。原始现场留在本地 test-suite.txt。Owner：原落地页/迁移维护者，Product Owner / Tech Lead 协调；下一步按原批准基线审查，禁止改已部署 migration 或放宽测试。
- 隔离验证曾因不完整导出缺 onboarding 模块而失败，补齐同一基线库文件后 79/79 通过；pnpm 自动依赖检查尝试联网安装被中止，改为调用已有工具，无新增依赖。

## 后续边界

本次授权是 Git 远程推送，不执行生产部署、真实支付或伪造订阅事件。会员恢复仍需修复上线、Paddle 重投真实订阅通知，再核验验签后的订阅及事件记录。Owner：root / Paddle 管理员；验收条件是生产真实事件处理和限定读回通过。
