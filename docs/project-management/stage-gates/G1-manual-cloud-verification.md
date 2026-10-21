# G1 云端手动验收清单

> 适用项目：`cqgahycxekkmjgowwldo`  
> 执行边界：研发代理不得执行云端 Supabase 写操作；以下命令必须由产品/技术负责人在本机终端手动运行。账号密码只存在当前终端环境，不写入仓库、日志或聊天。

## 0. 先应用全量 Opportunity 游标分页函数

在 Supabase SQL Editor 执行：

`supabase/migrations/20260909093000_opportunity_workspace_pagination.sql`

该文件由 `supabase/schemas/29_opportunity_workspace_pagination.sql` 与 `97_opportunity_workspace_pagination_grants.sql` 机械生成，可重复执行。它新增按 `(organization_id, created_at desc, id desc)` 的稳定 keyset 分页，不修改现有 Opportunity、Signal 或 Evidence 数据，也不使用 `OFFSET`。

执行后刷新 `/opportunities`。已认证会话必须连续请求所有页面，直到 `nextCursor=null` 后才把结果标记为已加载；任意中间页失败不得把部分结果伪装成全量。

## A. 只读门：真实四源、资格结果、证据链与 100 次性能

此门只使用已有普通用户登录并读取现有 Organization、Membership、四源健康、Opportunity 与 Evidence；不会创建/更新 Auth 用户，不会同步来源，不会写数据库。

```zsh
cd /Users/chenzhijiang/Documents/ChatGPT/totti
read "G1_REAL_EMAIL?Alpha 账号邮箱: "
read -s "G1_REAL_PASSWORD?Alpha 账号密码: "
export G1_REAL_EMAIL G1_REAL_PASSWORD
pnpm g1:cloud:read
unset G1_REAL_EMAIL G1_REAL_PASSWORD
```

通过标准：

- 普通 Supabase Auth 登录成功，存在 active Membership；
- 四个 Source Definition 全部存在且状态为 `HEALTHY`，每源至少有 `20` 条合法 raw snapshot/Signal 证据；
- raw snapshot 与 Signal 各 `>=500`，qualified Opportunity `>=1`，且 `rawRecordCount >= signalCount >= qualifiedOpportunityCount`；不得再用“原始记录总数”冒充“机会总数”；
- `fullApiProjection.completed=true`、`duplicateCount=0`，且全量 API qualified Opportunity 数必须等于数据库只读 qualified 投影数量；页数以后续执行时的真实 qualified 总数为准，不沿用旧的 749 条未资格化基线；
- UI 返回记录全部包含至少一个主信号：有效 Sign/Banner permit，相关 commercial construction permit，或目标行业新增/重启 sales-tax location；CO-only、非相关 construction-only、非目标行业 sales-tax-only Opportunity 分别为 `0`；
- 四源角色/资格冻结合同 `80/80`；source-realistic 同址四源夹具保守形成 `2` 个强意图组（Construction+CO、Sign+Tax）、`4` 个 Evidence、证据来源丢失 `0`，只凭地址折叠为 `1` 个 Opportunity 必须失败；歧义实体自动治理 merge `0`；
- 全量 qualified UI 精确实体重复率 `<2%`（不同 Opportunity 重复消费同一 `sourceKey + recordId`；display collision 单独记录且不等同重复），高置信实体聚合 precision `>=98%`；分层人工抽样 `min(100, 全部展示数)` 的 qualified precision `>=70%`、误报率 `<=30%`，回执包含样本 ID、判定人、规则版本和主要误报原因；
- 所有证据均有 `source_key`、真实 HTTPS URL、`sha256:` raw hash；
- 每个来源至少抽查 `20` 条 Evidence，主链接可打开对应人类可读 Data 页面，机器 API URL 另行保留；
- `/api/opportunities?limit=500` 第一页连续 100 次 trace 覆盖率 `100%`，p95 `<800ms`；全量正确性与单页性能分别验收，不能用第一页 500 条冒充全量；
- 命令退出码为 `0`，输出中 `verificationMode=READ_ONLY_EXISTING_TENANT`；
- `G1_REAL_EVIDENCE` 会列出最多 5 个 `NEW/REVIEW` 的 `isolationCandidates`，用于选择 B 门的隔离目标，无需再到 SQL Editor 查询；B 门不会推进这些记录。

上述资格与聚合规则均为 **[我们的设计 / OUR DESIGN]**，不是 Vuely 已观察功能。任一指标未被当前脚本或人工抽样回执直接证明时，该项记为 `MISSING/FAIL`，不得用来源连接器健康或原始记录数量替代，G1 继续保持 `IN_REVIEW/NO_GO`。

### A1. 100 条真实公开机会人工资格复核

本地 `/opportunities` 完成四源全量读取后运行：

```zsh
cd /Users/chenzhijiang/Documents/ChatGPT/totti
pnpm g1:review:public
```

命令会确定性遍历至 `nextCursor=null`，生成 `.scratch/phase-1-opportunity-discovery/g1-public-qualification-review.candidate.json`，其中三组样本互不冒充：

- `sample`：按 `bucket + signal` 分层抽取 `min(100, 全部机会数)`；填写 `QUALIFIED`/`FALSE_POSITIVE`、reviewer、reviewedAt，误报时填写 `falsePositiveReason`。
- `mergeAuditSample`：从多源同址 Opportunity 中确定性抽取最多 `100` 条；填写 `CORRECT_MERGE`/`INCORRECT_MERGE`、reviewer、reviewedAt，错误合并时填写 `incorrectMergeReason`。
- `evidenceAuditSample`：从完整总体中独立抽取四源各 `20` 条；不能用质量样本中不足 20 条的来源代替。

每条样本带业务名、地址、来源 record ID、人类可读 Data 页面和机器 API URL。完成质量与聚合判断后运行：

```zsh
pnpm g1:review:csv:export
```

该命令生成两个可用 Excel/Numbers 编辑的 UTF-8 CSV：

- `.scratch/phase-1-opportunity-discovery/g1-qualification-review.csv`（100 行）；
- `.scratch/phase-1-opportunity-discovery/g1-merge-review.csv`（当前总体全部 38 行）。

只能填写 `verdict/reviewer/reviewed_at/reason` 四列；不得改动样本号、Opportunity、Evidence 或 Source URL。填写后执行：

```zsh
pnpm g1:review:csv:import
```

导入器会校验行数、样本身份、允许的 verdict、ISO 时间和负面原因，生成 `.scratch/phase-1-opportunity-discovery/g1-public-qualification-review.reviewed.json`。它不会改写原始 candidate，也不会操作云端。然后对 reviewed 文件运行：

```zsh
node scripts/g1/verify-public-qualification-review.mjs \
  --input .scratch/phase-1-opportunity-discovery/g1-public-qualification-review.reviewed.json
```

验证器要求资格样本 `100/100` 完整，merge 样本按当前总体中的全部多源强关系机会验收（本次为 `38/38`）；每个误报/错误合并都有原因，并自动计算 `qualifiedPrecision`、`falsePositiveRate` 与 `highConfidenceMergePrecision`。空项或未达 `>=70% / <=30% / >=98%` 时 fail-closed 输出 `NO_GO`。

Evidence 可读链接独立运行：

```zsh
pnpm g1:evidence:links
```

该命令必须实际检查 `80/80` 个官方 Data 页并得到 broken=`0`；仅检查 URL 字符串格式不能替代网络可达性。以上公开只读抽样可先验证当前 UI 资格质量，但不能代替 A 门的云端持久化链路、认证性能或租户证据。

## B. 隔离门：双真实租户拒绝访问且目标记录不变

前置条件：

1. Alpha 与 Beta 是两个已存在的普通 Supabase Auth 用户；
2. 两者各自只有不同 Organization 的 active Membership；
3. 从 A 门输出的 `isolationCandidates` 明确选择一个 Alpha Opportunity，当前状态必须为 `NEW` 或 `REVIEW`；
4. 脚本不会创建用户、组织、成功推进审核状态或使用 service-role。它只验证 Beta 的读取和命令均被拒绝，并确认 Alpha 记录前后完全不变。

```zsh
cd /Users/chenzhijiang/Documents/ChatGPT/totti
read "G1_REAL_EMAIL?Alpha 账号邮箱: "
read -s "G1_REAL_PASSWORD?Alpha 账号密码: "
echo
read "G1_REAL_BETA_EMAIL?Beta 账号邮箱: "
read -s "G1_REAL_BETA_PASSWORD?Beta 账号密码: "
echo
read "G1_REAL_ISOLATION_OPPORTUNITY_ID?Alpha Opportunity ID（仅验证隔离，不推进）: "
export G1_REAL_EMAIL G1_REAL_PASSWORD G1_REAL_BETA_EMAIL G1_REAL_BETA_PASSWORD G1_REAL_ISOLATION_OPPORTUNITY_ID
pnpm g1:cloud:isolation
unset G1_REAL_EMAIL G1_REAL_PASSWORD G1_REAL_BETA_EMAIL G1_REAL_BETA_PASSWORD G1_REAL_ISOLATION_OPPORTUNITY_ID
```

通过标准：

- 两个普通用户均可登录，active Membership 的 `organization_id` 不同；
- Alpha 在验证前后均可读取同一 Opportunity；
- B 门 Opportunity ID 必须来自同一次 A 门 `isolationCandidates`，且初始 `stage/version` 与候选回执完全一致；
- Beta 读取 Alpha Opportunity 返回 `403` 或 `404`，且带 trace ID；
- Beta 对 Alpha Opportunity 提交 `/review` 命令返回 `403` 或 `404`，且带 trace ID；
- Alpha Opportunity 的 `stage` 和 `version` 在验证前后完全一致，成功状态写入数为 `0`；
- 命令退出码为 `0`；
- 输出包含单行 `G1_MANUAL_ISOLATION_EVIDENCE`，记录两个 Organization ID、Opportunity ID、前后状态、Beta 读取/命令拒绝与成功写入数 `0`，不含密码、Cookie 或 token。

## 回传方式

只需把 `G1_REAL_EVIDENCE`、`G1_MANUAL_ISOLATION_EVIDENCE` 两行以及最终 PASS/FAIL 回传给研发代理。不得回传密码、Cookie、access token、refresh token、publishable/secret/service-role key。

## C. Migration history 对齐

A/B 门可先执行；history 是独立外围门，不得阻塞核心数据与隔离验证的开展。随后按 [G1 Migration History 手动对齐清单](G1-migration-history-alignment.md) 先复核云端结构，再使用 Supabase 官方 `migration repair --status applied` 只修 tracking。禁止 reset、`db push` 重放既有 SQL 或直接编辑 Supabase 管理表。
