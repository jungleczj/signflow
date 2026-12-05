# 商机与联系人数据库加载：授权实现合同

OUR DESIGN；2026-12-05；状态 IN_REVIEW / 待 Product Owner 确认回退取舍。用户已书面授权"两项都授权"（替换商机链路 + 公开页读归档）。本合同固化合规实现路径与不可静默跨越的 P0 边界；未完成前不改生产 UI、不宣称上线。

## 现状核对（OBSERVED：源码 + 云端只读）

| 页面/数据        | 当前事实源                                                                              | 是否已来自数据库             |
| ---------------- | --------------------------------------------------------------------------------------- | ---------------------------- |
| 成员商机列表     | `/api/opportunities/discover` → `app.opportunities` + `read_discovery_archive` RPC 合并 | 是                           |
| 成员联系人主数据 | 商机 `contacts` 字段，来自归档 RPC 投影；即时查找只是用户主动点击后的追加               | 是                           |
| 公开免登录商机   | `/api/public-opportunities` → source connector 实时抓取约 201 条 Austin PR              | 否（实时抓取，非数据库快照） |

因此"商机与联系人改为从数据库加载"对成员路径**已经成立**。真正需要决策的是公开页与商机写合同的取舍。

## 授权项一：商机链路改只读 discovery 归档

**风险（P0）：** `discovery` 归档商机是只读公开研究投影（`discovery.readOnly:true`），没有 durable tenant aggregate ID。现有 assign / review / suppress / next-action / Opportunity→Project 转换依赖 `app.opportunities` 的租户写合同（organization/actor/idempotency/RLS/version/幂等幂转换）。直接替换会让这些写操作全部失效。

**合规实现（不可省略）：**

1. 归档商机仅作为"发现只读视图"进入页面，与租户商机在数据和 UI 上分离标注；不复用其 ID 做 Project 转换。
2. 若要把某条归档商机采用为租户商机，必须走现有公开应用服务，生成新的 `app.opportunities` 租户记录（org/actor/idempotency/suppression + active membership + RLS），转换仍幂等。
3. 写操作（assign/review/suppress/next-action）继续落在 `app.opportunities`；归档侧不提供写接口。
4. 跨租户拒绝测试 + RLS 强制 + 无 active membership 拒绝必须保留。

**回退取舍：** 若坚持"商机列表只显示归档"，Austin 可见商机会从约 201 条降到 2 条（当前归档线索数）。这与"门户存在不等于数据已接入、失败不得显示为零商机"冲突，需 Product Owner 明确接受。

## 授权项二：公开免登录页读归档

**风险（授权）：** `read_discovery_archive` RPC 要求 `auth.uid()` + `has_active_membership` + active organization，公开免登录页无法调用；直接放开会绕过授权，违反"免登录不授权真实租户数据"。

**合规实现（不可省略）：**

1. 新增独立只读投影（如 `api.read_public_discovery_snapshot`），`security invoker`，仅返回 `PUBLIC_READ` + 已核验来源的归档记录，字段限定为商机展示所需（店名/地址/用途/申请日/招牌核验状态/来源 provenance）。
2. 不暴露：联系人值、raw_payload、owner/applicant 人员字段、organization 归属、任何租户数据、任何写函数。
3. 参数边界（region_key 格式、days 1–30、limit）与跨租户/匿名越权拒绝测试齐备；默认拒绝 PUBLIC/anon 对底层表。
4. 公开页显示"公开研究档案快照 + 观察时间 + 覆盖缺口"，并声明不等于实时/全量、不证明供应商未选。
5. 走既有 schema→migration→remote dry-run→单条前滚→读回门；不动 schema149/已部署 migration。

## 回退取舍决策（需 Product Owner 明确）

两个授权若按字面全量执行，会产生可预见的功能回退与授权风险。请确认其中一项：

- A. 成员商机保留 `app.opportunities` 写合同，仅新增"归档只读视图"入口；公开页新增免登录只读投影但**保留实时抓取为主源**（归档作为补充来源，不替换）。不回退、不越权。
- B. 接受公开页从约 201 条降到 2 条、成员商机写能力仅能通过"采用为租户商机"后使用，按字面全量替换。

## 执行门

- 本阶段不新增轮次外的 UI 登录障碍；UI 改动限于上述入口与来源标注，不动落地页/壳层/其他页面。
- 定向测试：成员/公开/401/403/RLS/跨租户拒绝、Project 转换幂等、CSV 导出安全不回退。
- 未取得 A/B 决策前，前端代码不改，阶段最高 IN_REVIEW。

## 关联

- 五环节规范：`docs/technical/discovery-contact-cross-verification.md`。
- 台账与证据：`.scratch/us-source-registry-20261205/contract.md`、`private/discovery-contact-review-20261205/`（gitignore）。
