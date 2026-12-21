# Task150 持久扫描检查点受审 SQL

OUR DESIGN / 2026-12-11。本子包只实现 `discovery_checkpoint.py` 与定向测试；root独占schema176、共享validator、云端执行及台账/Git。接口：`build_checkpoint_plan(packet_bytes, *, expected_packet_hash, preflight, actor_key, idempotency_key, mode='BASELINE') -> PRIVATE dict`；同参数 `render_checkpoint_sql(...) -> str`。`checkpoint_for_planner(db_row)` 将snakecase DB行映射给现有planner，不引入队列、订阅或自动来源激活。

输入为精确私有packet字节/预期SHA256、当前source精确id/key/version/status/许可URL/PGconfigurationHash/latest、region id/key、`previousCheckpoint`原snakecase DB行或null、完整一对一 `candidateBindings[{applicationRecordId,leadId,parentRecordId}]`，以及可选 `existingReceipt`不可变回执行或null。`existingReceipt`可供纯plan识别历史重放；SQL始终独立查询真实receipt，不能以伪造预检绕过。必须通过共享 `_validate_packet(max_pages=60,allow_empty_candidates=True)` 的原始bytes/source recipe/reviewer检查。8MB packet/最多60 DATA页/50候选；实际页数仍受注册recipe预算约束，0候选必须有真实完整终端页。

## 稳定页面与每次扫描上下文

每页稳定 `source_record_id = DISCOVERY_PAGE:<scope64hex>:<exactURLsha256hex>:<bodysha256hex>`。Scope复用现有 `Scope.key()`；来源新版本新scope。raw_payload使用canonical `body` 与 `HTTP_RESPONSE_BODY_BASE64_V1`，仅保存稳定source/version/region、HTTP200/GET、query hash、id/dateField/platform、pageSize100、requestWindowFrom/Through和config hash。daily requestWindow来自实际slice日期；非daily来自实际查询窗口。payload没有每次intent、actor、packetHash、观察时间、全局扫描窗口或页序。

每次扫描的 `pageIndex/windowFrom/windowThrough/sliceSince/sliceThrough/observedAt` 放在plan页面context，SQL取得实际raw ID后写入 `checkpoint.page_context`，并保存在不可变回执 `receipt.pageContexts`。同daily URL/body在滚动窗口从页2移到页1时，raw key/payload仍完全相同，只改变本次context；合成测试覆盖30天两窗口的实际重叠。既有raw必须url/body/hash/许可/稳定metadata相同，原observed_at<=新HTTP观察；保留最早观察，不改快照。

## 事务、候选等价与历史幂等

SQL先按幂等键advisory lock查询 `private.discovery_scan_receipts`。历史scope/commandHash/actor/org匹配时，直接返回原safe receipt的副本并将本次rawDelta/checkpointDelta置0，原回执不修改，不依赖当前checkpoint上一CAS，也不回退水位。历史key配新body/新命令会拒绝。新命令才执行source advisory lock、当前source最新许可/PGconfiguration hash＋JSONB equality、region、DISCOVER route、field mappings与previous revision/hash CAS。

每个候选必须已经绑定exact lead与current parent FK。SQL核lead区域、旧父来源logical source_key、真实applicationRecordId、lead原申请日/qualificationVersion/plannedUse；从旧parent.raw_payload.body解原JSON数组或ArcGIS features.attributes，按真实idField找到唯一row，JSONB必须等于当前已验证packet原row。旧source版本与不同分页body可复用，但row变化、缺binding、重复、歧义或deferred都会停止。全部候选证明完成后，才append DATA页并insert/update检查点。

`completed_through`取实际DATA响应观察UTC的max，不取明日date-only窗口边界。BASELINE/RECONCILE更新last_full_scan到实际点；DELTA保留。上一版本CAS、不可倒退和精确readback完成后，SQL为每个成功新命令insert一条不可变receipt，同事务提交；不覆盖历史receipt。commandHash排除previous版本/派生lastFullScan/latest标志及无关预检checkedAt，不能因刷新预检误认为新命令。

source_catalog/records/receipts是不可变表，仅SELECT/INSERT授权；SQL没有对它们使用FOR SHARE/FOR UPDATE，避免service执行隐式要求UPDATE权限。只锁允许更新的checkpoint、lead和region/route/mapping；不扩充原始表UPDATE权限，不用security-definer绕过。

## 本地证据与运行边界

OBSERVED：23项定向合成测试通过；contacts全套、命令/退出状态/当前源码hash见 `.evidence.json` 与 `.targeted.txt`/`.contacts.txt`。标准库CLI、syntax、whitespace通过。测试覆盖空候选、30daily页、跨滚动窗口raw复用、最新实际响应点、完整候选绑定拒绝、旧parent row等价SQL合同、source/permission/CAS、历史回执重放与新body拒绝、Delta/fullscan和planner适配。`.synthetic.sql`仅合成合同证明，明确禁止执行真实DB。

本子包没有DB、网络或Git操作，未用真实packet执行SQL，未声称检查点已持久化、PostgreSQL执行或实际历史零增量通过。root仍需当前私有预检/schema176、NOLA3真实绑定、SQL审查、执行、历史重放、拒绝路径与service ACL验收。允许的写面仅新增DATA raw、检查点投影和不可变回执；没有lead/contact/source/tenant/Auth修改，也没有自动外联。
