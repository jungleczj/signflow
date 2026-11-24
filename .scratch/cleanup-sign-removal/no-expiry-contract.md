# Cleanup 不限时本人评测任务合同 — 2026-10-12

状态：IN_PROGRESS / OUR DESIGN；Product Owner 请求取消时间限制，已确认并行执行。现有范围与证据入口：`docs/superpowers/plans/2026-10-11-cleanup-sign-removal.md`、本目录 `verification.md` / `cloud-runbook.md`。不改变 UI、自动检测/补全/恢复业务设计。

## 合同与边界

- 原有 scope 保持 organizationId、actorUserId 和 startsAt；仅 expiresAt 转为显式 null，并增加 mode=BUDGET_BOUNDED、priceReviewAt=2027-01-01T00:00:00.000Z。取消 24 小时评测到期，不取消已发布费率变化前的人工复审门。
- 累计 provider 预留上限 US$5、每 route 最多5次已开始的请求保持；失败也占用额度，不清零 startsAt/started counts，不自动扩容或重新授权旧全局任务。预算不是含税/存储的实际账单保证。
- 模型仍 PENDING_EVALUATION/evaluated_at=null，只供指定本人主动评测，不批准生产 primary/fallback；组织权限、照片当前版本、幂等/lease/历史不可变等保持。
- 环境仅在负责人执行前滚与 owner 转换后开启 CLEANUP_EVALUATION_NO_EXPIRY=1，EXPIRES_AT 为空；缺少明确 flag、错误 null/mode/price guard 一律拒绝。未执行前 worker保持disabled。
- 只生成 schema事实源、机械migration及私有owner执行文件，代理不执行云端DDL/DML/config/Auth写、不发起付费评测、不运行Playwright/Docker或安装依赖。

## 文件归属与汇合

1. SQL agent：新增 schema66、机械生成 migration、独立SQL合同测试；不编辑已部署62–65。
2. App agent：cleanup-evaluation.ts/test及相关provider/worker测试；nullable end与Registry授权校验，红→绿。
3. 主线：CLI运行证据/安全诊断、ignored owner文件、文档/ADR/台账、统一测试与差异审查。不把WORKER_STARTED当连接成功。

## 验证与交付

本地 helper/provider/worker/CLI行为测试、Web全单测/typecheck、migration composition/validator；云端SQL编译/租户/并发、实际模型/Apply/Original效果需负责人手动验证。所有结论标OBSERVED/INFERRED/OUR DESIGN；保持IN_REVIEW，公开剩余失败。连接问题与取消时间限制分别验证，不以一方通过冒充另一方完成。
