# SignFlow Supabase 数据库表设计规范

**版本：** 1.1  
**数据库：** Supabase PostgreSQL 17 + PostGIS  
**实现状态：** 设计基线；尚未生成 migration

## 1. 全局约定

- 通用对外 schema 为 `app`，招牌垂直租户表为 `signage`；两者只暴露批准表并各自显式 GRANT + RLS。内部 schema 为 `private`、`billing_private`、`ai_private`，不暴露给 Data API。匹克球场 fixture 不产生生产 schema/migration。
- 租户表必须有 `organization_id bigint not null`、`created_at timestamptz not null default now()`；可修改实体另有 `updated_at`、`version bigint`。
- 内部主键用 `bigint generated always as identity`；公开 URL 另发不可枚举 token，不把顺序 ID 当凭证。
- 金额用 `bigint` cents + ISO currency；时间用 `timestamptz`；地理点用 `geography(point,4326)`；任意 JSON 只用于来源 payload/版本快照，稳定业务字段必须列化。
- 表/列全为 lowercase snake_case；每个 FK 明确删除策略并建立索引。
- 列表使用 `(organization_id, created_at desc, id desc)` keyset cursor；禁止深分页 OFFSET。
- 仅预计超过 1 亿行或有明确保留周期的事件表按月分区：`raw_signals`、`usage_events`、`ai_requests`、`proposal_events`、`audit_events`。
- 所有写入包含 actor 与 idempotency；幂等唯一键优先于“先查再写”。

## 2. 身份与租户

| 表 | 关键字段与约束 | 关键索引/说明 |
|---|---|---|
| `app.profiles` | `id uuid pk -> auth.users`, `display_name`, `status` | 不复制 email 权限；身份事实仍在 Auth |
| `app.organizations` | `id`, `name`, `slug unique`, `timezone`, `currency`, `status` | 平台根实体；organization 自身是租户边界 |
| `app.organization_members` | `organization_id`, `user_id`, `role`, `status`, `shop_location_id?`；unique(org,user) | `(user_id,status)` 支撑 RLS membership lookup |
| `app.shop_locations` | `organization_id`, `name`, 地址、`geo`, `timezone`, `active` | 指购买方分店，不是客户地点 |
| `app.invitations` | `organization_id`, `email_hash`, `role`, `token_hash`, `expires_at`, `accepted_at` | 只存 token hash；unique active invite |

角色为 `owner/admin/sales/estimator/designer/surveyor/viewer`。RLS 不信任 `user_metadata`；membership 表是授权事实源。

## 3. 订阅、额度与供应商成本

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `billing_private.plans` | platform table：`code`, `name`, `active` | 非租户配置 |
| `billing_private.plan_prices` | `plan_id`, `interval`, `currency`, `amount_cents`, `effective_from/to` | 价格不可覆盖，使用生效区间 |
| `billing_private.plan_entitlements` | `plan_id`, `metric_key`, `included_quantity`, `overage_policy` | seat/location/project/image/signal/places |
| `billing_private.billing_customers` | `organization_id unique`, `provider_customer_id` | 不保存卡信息 |
| `billing_private.provider_events` | provider=`paddle`, `provider_event_id unique`, event type/occurred_at, payload hash, signature status, processing/reconciliation status, received_at | 原始证据可加密/限时保留；业务只处理已验签事件 |
| `billing_private.subscriptions` | `organization_id`, Paddle customer/subscription IDs, `plan_id`, `status`, period, cancel/pause fields, provider_occurred_at, reconciled_at | 幂等投影；旧/乱序事件不覆盖新状态 |
| `billing_private.transactions` | `organization_id`, Paddle transaction ID unique, subscription ID?, status, currency, subtotal/tax/total cents, occurred/updated at | Paddle 是商业事实源；不保存卡数据 |
| `billing_private.adjustments` | `organization_id`, Paddle adjustment ID unique, transaction ID, type/refund/dispute status, amount/tax cents, reason, occurred_at | 不反写历史 usage |
| `billing_private.subscription_items` | `organization_id`, `subscription_id`, `metric_key`, quantity | add-on/seat/location |
| `billing_private.usage_events` | `organization_id`, `metric_key`, `quantity`, `idempotency_key`, `source_object_type/id`, `provider_cost_cents`, `occurred_at` | unique(org,metric,idempotency_key)，按月分区 |
| `billing_private.usage_rollups` | `organization_id`, `billing_period_id`, `metric_key`, totals | 派生缓存，账单争议回到事件 |
| `billing_private.credit_ledger` | `organization_id`, `metric_key`, `delta`, `reason`, `usage_event_id?`, `expires_at?` | append-only；不允许直接改余额 |
| `billing_private.vendor_cost_events` | `organization_id`, vendor/model/SKU, quantity, currency, native/usd cents, external_request_id | 用于真实 COGS |
| `billing_private.reconciliation_runs` | provider, started/finished, scanned/drift/resolved/quarantined counts, cursor, status, trace_id | 每日对账可审计 |

## 4. 线索与 CRM

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `private.source_definitions` | `organization_id`, `source_key`, endpoint/dataset、field map、cursor policy、license/terms、enabled | unique(org,source_key) |
| `private.source_runs` | `organization_id`, `source_definition_id`, status, cursor before/after, counts, cost, started/finished | 一次采集运行 |
| `private.source_cursors` | `organization_id`, `source_definition_id unique`, value, observed_at, version | CAS 更新 |
| `private.raw_signals` | `organization_id`, source key/record id, URL, observed/effective time, raw hash, payload, headers, license snapshot | 不可变；unique(org,source_key,record_id,raw_hash)，按月分区 |
| `app.normalized_signals` | `organization_id`, `raw_signal_id`, schema/version, signal type, normalized fields, confidence, status | unique(raw_signal_id,normalizer_version) |
| `app.business_entities` | `organization_id`, legal_name, dba_name, normalized_name, website_domain, status | FTS/trigram 候选，不凭名称自动合并 |
| `app.business_aliases` | `organization_id`, business_entity_id, alias, alias_type, provenance | unique(org,entity,normalized_alias) |
| `app.customer_locations` | `organization_id`, business_entity_id, address fields, `geo`, place_id?, business_status | unique(org,place_id) where non-null |
| `app.entity_match_candidates` | `organization_id`, left/right entity/signal, feature snapshot, score, threshold version, decision, reviewer | 人工 review queue |
| `app.opportunities` | `organization_id`, business_entity_id, customer_location_id, stage, score, assignee, next_action/due, suppression status | `(org,stage,score desc,id)` |
| `app.opportunity_signals` | `organization_id`, opportunity_id, normalized_signal_id, relevance | unique(org,opp,signal) |
| `app.score_snapshots` | `organization_id`, opportunity_id, rule_version, component cents/points JSON, total, inputs hash | append-only、可复现 |
| `app.contacts` | `organization_id`, business_entity_id?, name, email/phone encrypted or tokenized, provenance, channel_permission | PII 访问审计 |
| `app.suppression_entries` | `organization_id`, channel, normalized_value_hash, reason, effective_at | 硬拦截；unique(org,channel,hash) |
| `app.activities` | `organization_id`, subject_type/id, actor_id, type, body, occurred_at | 不含自动外联执行能力 |

## 5. Sign Project 双入口

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `app.projects` | `organization_id`, `project_number`, `vertical_key`, `vertical_schema_version`, `origin`, `origin_opportunity_id nullable`, client/project name, stage cache, version | unique(org,project_number)；来源不参与授权；MVP 生产仅 `SIGNAGE` |
| `app.project_sites` | `organization_id`, project_id, label, address fields, geo, timezone, access notes | 项目地点；不得 FK 到 `shop_locations` 代替 |
| `app.project_contacts` | `organization_id`, `project_id`, `contact_id`, role, primary flag | 每项目最多一个 primary（partial unique） |
| `app.project_opportunity_links` | `organization_id`, `project_id`, `opportunity_id`, link_type, actor, linked_at, unlinked_at? | active unique opportunity conversion；支持手工项目后关联 |
| `app.project_stage_events` | `organization_id`, `project_id`, from/to, reason, actor, aggregate_version | append-only；状态 cache 可重建 |
| `app.project_maps` | `organization_id`, `project_id`, type, asset_id?, map metadata, sort_order | satellite/interior/floorplan |
| `signage.signs` | `organization_id`, `project_id`, name, label, color, pin shape/border, sign type, status | `vertical-signage` 拥有的招牌对象 |
| `signage.sign_map_pins` | `organization_id`, `sign_id`, `project_map_id`, normalized x/y | unique(org,sign,map)；垂直 adapter 访问 |
| `private.idempotency_keys` | `organization_id`, scope, key, request_hash, response_ref, status, expires_at | unique(org,scope,key)；请求 hash 不同则 409 |

`createProject(command)` 在一个短事务中创建 project、联系人、可选 link、stage/audit/outbox。Opportunity 转换以 `(organization_id, opportunity_id, link_type='ORIGIN')` 的唯一约束防止并发重复。

## 6. Survey 与 Artwork

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `app.survey_templates` | `organization_id`, name, vertical_key, active | 模板身份；sign type 由垂直 schema 定义 |
| `app.survey_template_versions` | `organization_id`, template_id, version, vertical_schema_version, schema_snapshot, published_at | 发布后不可变；入库前 adapter 验证 |
| `app.survey_template_items` | `organization_id`, version_id, key, label/instructions, answer_type, required, photo/measurement min, condition, order | unique(version,key) |
| `app.surveys` | `organization_id`, project_id, template_version_id, status, accuracy_level, completeness, submitted_at | 历史绑定版本 |
| `app.survey_responses` | `organization_id`, survey_id, item_id, typed values, actor, saved_at | stable typed columns + limited JSON |
| `app.measurements` | `organization_id`, survey_id, asset_id, p1/p2 normalized, real_length_microns, unit_entered, reference flag | 物理长度用整数 microns |
| `app.rectifications` | `organization_id`, survey_id, asset_id, quad points, homography, algorithm_version, qa | 不覆盖原图 |
| `app.share_tokens` | `organization_id`, resource_type/id, token_hash, scope, expires/revoked/used | survey/proposal 分 scope；短期可撤销 |
| `app.assets` | `organization_id`, bucket, object_path, mime, bytes, sha256, kind, source_asset_id?, retention, deleted_at | 原件与派生件分别记录 |
| `app.artworks` | `organization_id`, owner business/project, name, tags, license/provenance | 元数据容器 |
| `app.artwork_versions` | `organization_id`, artwork_id, original_asset_id, normalized_svg_asset_id?, version, vectorizer version, approved_by/at | bytes 不可变 |
| `app.artwork_parts` | `organization_id`, `artwork_version_id`, part_key, geometry hash, transform, color, fabrication_type, order | 受保护 Logo geometry |

## 7. Mockup 与图像任务

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `app.concepts` | `organization_id`, project_id, vertical_object_ref, name, active_version_id? | 通用概念容器；ref 由 adapter 校验 |
| `app.concept_versions` | `organization_id`, concept_id, parent_version_id?, version, accuracy_level, scene_graph, composition_hash, status | append-only 分支 |
| `signage.sign_specs` | `organization_id`, concept_version_id unique, sign_id, type, physical W/H/depth microns, illumination, mounting, material/color refs | 招牌专用结构化规格 |
| `app.placements` | `organization_id`, concept_version_id, survey_asset_id, anchor, rotation, physical dimensions, occlusion/protected mask refs | 不能被生图输出反写 |
| `app.render_jobs` | `organization_id`, concept_version_id, task_key, status, priority, idempotency_key, progress, cancel_requested | unique(org,task,key) |
| `app.render_attempts` | `organization_id`, render_job_id, attempt, provider/model?, input hash, started/finished, status/error, cost | 有限尝试记录 |
| `app.render_assets` | `organization_id`, render_job_id, kind(day/night/drawing/etc), asset_id, accepted, qa_result_id? | 成功图与 credit 对账 |
| `app.visual_qa_results` | `organization_id`, render_job_id, geometry drift, protected-line violations, logo/text violations, rubric version, decision | P0 违规直接拒绝 |

队列只传 `organization_id + job_id + trace_id`，不传完整 PII/图片。worker 读取数据库事实，输出写新 asset/version，最后在同事务写 usage event 与 outbox。

## 8. Pricing、Proposal、双方签署与交接

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `app.pricing_books` / `app.pricing_book_versions` | org、name、currency；version snapshot/published | 发布后不可变 |
| `app.pricing_rules` | `organization_id`, book_version_id, priority, condition AST, deterministic formula, min/markup/rush/tax config | 禁止 LLM 计算 |
| `app.materials` / `app.labor_rates` | `organization_id`, book_version_id, supplier/code/unit/cost cents | 版本内固定 |
| `app.quotes` | `organization_id`, project_id, status, active_version_id | 容器 |
| `app.quote_versions` | `organization_id`, quote_id, version, kind budget/firm, calculation_input/trace hash, subtotal/tax/total cents, assumptions, sent_at | sent 后不可变 |
| `app.quote_lines` | `organization_id`, quote_version_id, line key, qty numeric, unit, unit/total cents, cost/price visibility | 金额整数 cents |
| `app.proposal_templates` / `app.proposal_template_versions` | org、brand/client-page identity；page/section schema snapshot | 发布版本不可变 |
| `app.proposals` | `organization_id`, project_id, quote_id, status, active_version_id | 容器 |
| `app.proposal_versions` | `organization_id`, proposal_id, version, template/quote/concept refs, content snapshot/hash, web/pdf asset, sent_at | sent 后不可变 |
| `app.proposal_events` | `organization_id`, proposal_version_id, event type, anonymous/session hash, occurred_at, idempotency | view/select/comment，按月分区 |
| `app.signature_ceremonies` | `organization_id`, proposal_version_id unique, status, signing_order=`SELLER_THEN_CLIENT`, proposal/quote/concept refs, price/terms/content/consent hashes, expires/revoked/executed_at, executed_pdf_asset_id | 冻结绑定；发送后不可变 |
| `app.signature_parties` | `organization_id`, ceremony_id, role `SELLER|CLIENT`, signer name/email/title, status, invited/viewed/signed/declined at | unique(ceremony,role)；两角色均必需 |
| `app.signature_events` | `organization_id`, ceremony_id, party_id?, event type, actor/session hash, IP/UA hash, intent/consent version, evidence/signature asset hash, occurred_at, idempotency_key | append-only；unique(org,ceremony,idempotency) |
| `app.executed_agreements` | `organization_id`, ceremony_id unique, proposal/quote/concept refs/hashes, seller_event_id, client_event_id, manifest_hash, pdf_asset_id, executed_at | 只能由状态机在双签后创建 |
| `app.production_handoffs` | `organization_id`, project_id, executed_agreement_id, frozen refs/hashes, manifest asset, version, released/superseded at | 未 EXECUTED 不得 release；不静默替换 |
| `app.actual_costs` | `organization_id`, project_id/handoff_id, category, amount_cents, hours_minutes, source | 反馈报价 |
| `app.win_loss_reviews` | `organization_id`, project_id, outcome, reason enum, notes, decided_at | 反馈线索与产品 |

## 9. AI、审计与事件

| 表 | 关键字段与约束 | 说明 |
|---|---|---|
| `ai_private.model_registry` | platform/provider/model/version, capabilities, regions, limits, active dates | 非租户配置；无 secret |
| `ai_private.provider_rate_cards` | provider/model/SKU/currency/rates/effective dates/source URL | 费率历史不可覆盖 |
| `ai_private.task_policies` | `organization_id nullable`, task key, primary/fallbacks, quality gate, budgets, max attempts/cost | org override 也需审批 |
| `ai_private.prompt_versions` | task key, version, template hash, schema version, approved eval | 无 PII fixture |
| `ai_private.ai_requests` | `organization_id`, workflow/task/provider/model/prompt, input/output hash, usage, native/USD cost, latency, attempts, status, human override | 按月分区 |
| `ai_private.eval_sets/cases/runs/results` | platform or organization scoped、task、fixtures hash、metrics、decision | production gate 证据 |
| `private.audit_events` | `organization_id`, actor, action, resource, before/after hash, IP/UA hash, trace, occurred_at | append-only、按月分区 |
| `private.outbox_events` | `organization_id`, aggregate type/id/version, event type, payload, published/attempt fields | unique aggregate/version/type |

## 10. RLS 策略模板

每张 `app` 租户表分别定义 SELECT/INSERT/UPDATE/DELETE；不是一个宽泛 `FOR ALL` 策略。基本条件：

```sql
to authenticated
using (
  organization_id in (
    select organization_id
    from app.organization_members
    where user_id = (select auth.uid()) and status = 'active'
  )
)
```

写策略还必须 `with check` 同组织、角色和不可变列；UPDATE 同时需要 SELECT policy。所有 RLS 列建立索引。公开 survey/proposal token 不使用 anon 直接扫表，而由 server endpoint 校验 token hash/scope/expiry/revocation 后执行最小命令。

## 11. Storage buckets

| Bucket | Public | 路径约定 | 规则 |
|---|---|---|---|
| `raw-evidence` | no | `{org}/sources/{source}/{yyyy}/{hash}` | 原始证据不可覆盖 |
| `survey-originals` | no | `{org}/projects/{project}/surveys/{survey}/{hash}` | 原图保留 |
| `derived-images` | no | `{org}/jobs/{job}/{kind}/{hash}` | 可重建但版本化 |
| `artwork` | no | `{org}/artwork/{artwork}/{version}/{hash}` | SVG 安全扫描 |
| `proposals` | no | `{org}/proposals/{proposal}/{version}/{hash}.pdf` | 通过 app token 提供 |
| `handoffs` | no | `{org}/handoffs/{handoff}/{version}/{hash}` | 已批准引用不可变 |

upsert 必须具备 insert/select/update policy；产品默认避免同路径覆盖，改用内容 hash 新路径。

## 12. 数据库验收清单

- 每张租户表存在 `organization_id`、FK 索引、RLS 和跨租户拒绝测试。
- 任意 authenticated 用户不能读写非成员组织；disabled member 立即失效。
- 金额、时间、hash、版本、幂等和 Opportunity conversion 约束通过并发测试。
- Paddle 验签失败零写入；provider event 重放和乱序对账后投影一致。
- `EXECUTED` 必须引用一个 Seller 和一个 Client 签署事件；任一冻结 hash 改变后旧 ceremony 不能重用。
- `vertical_key/schema_version` 验证通过率 100%；Core schema 不引用招牌专用 enum。
- migration 可从空库前向执行；大表变更有锁与 roll-forward 方案。
- 事件表保留/分区 job 可观察且不会删除受法律保留或已批准版本。
