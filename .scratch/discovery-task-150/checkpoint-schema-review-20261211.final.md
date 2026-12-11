# Checkpoint schema 最终部署前只读复核

OBSERVED / 2026-12-11。此报告针对Root当前增强后的176最终源文件，取代前一版本报告对旧实现的未解决判断；精确hash与观察时间见[最终JSON](./checkpoint-schema-review-20261211.final.json)。不改schema、迁移、共享程序、台账或Git，不连接数据库/网络。SQL行为与ACL适用性为 INFERRED 静态审查，Node结构测试和真实Python Scope.key fixture为实际本地运行，不称DB通过。

## 部署前阻断结论

**当前source335、3条NOLA lead baseline范围内，未发现新的P0或P1静态部署阻断。** 此结论允许Root按已有remote dry-run/限定前滚门继续，不替代Root在真实service_role下执行后的读回和幂等复跑。旧不可变表锁、UTF8 Scope差异、历史幂等key覆盖、仅同来源family的候选绑定等审查点均已按本次合同实质修正。

## 权限、行锁与函数顺序

- 不可变source_catalog/records查询已没有FOR SHARE，candidate只对lead加锁；旧parent/source读取仅需SELECT。
- 剩余行锁：regions、region_source_routes、leads在149中已有service_role UPDATE；receipt guard锁checkpoints，该表176明确给service_role UPDATE。不存在先前“invoker拿不到immutable UPDATE ACL”的阻断。
- checkpoint、receipt及decoder/两个guard/deferred helper均为private invoker，空search_path；各helper明确授service_role EXECUTE，相关表明确SELECT/INSERT/UPDATE或仅SELECT/INSERT。两个表强制RLS并撤销PUBLIC/anon/authenticated；无新API、租户、通知或激活路径。
- checkpoint guard的PL/pgSQL查询引用后面才创建的receipt表：该SQL语句在运行时规划，整个schema建立完成后运行不存在静态循环DDL顺序阻断。未在DB执行CREATE验证，不据此声称服务器编译已通过。

## NULL、别名、零候选与页上下文

当前引用region字段均带x别名；parent_source变量与source_key列不重名；r行变量、context JSON、old_row/current_row与SRF x表达式未见会造成当前NOLA路径ambiguous-column的静态冲突。

observedAt缺失虽前两项timestamp比较得到NULL，但后续显式IS NULL为true，仍拒。rawDelta缺失由jsonb_typeof IS DISTINCT FROM number拒；缺body导致raw hash比较拒或decoder异常，不是通过。字符串/无效日期/无效base64会抛错，属于fail closed。receipt schema NOT NULL/PK、顶部key差集和projection字段比较不会因关键字段缺失静默通过。

零候选 `candidate_lead_ids=[]` 合法：空数组的ALL为true，cardinality0，foreach零次；receipt的leadIds与to_jsonb空数组一致。完整空HTTP响应 `[]` 可解码为0行终页，仍需要真实非空page_record_ids引用。当前NOLA为1个56行非满页，满足非daily末页少于100的条件；没有ArcGIS exceededTransferLimit字段的Socrata数组会按false处理，符合该平台。

page_context将本次完整window、pageIndex及真实观察时间与稳定raw requestWindow拆开：允许同字节原始记录保留首次观察时间，context时间不得早于它；max context观察时刻必须等于checkpoint point。daily每个slice的连续性、日终页与全window结束检查已存在。旧parent.body按当前idField定位唯一旧row，再在本次页集合定位唯一row并JSONB等价比较，能保留合法历史immutable parent而不只依赖source family。

## Receipt与推进原子性

checkpoint插入/更新首先拒历史已存在idempotency key，同当前key不同command hash也拒；正常完全相同重放须由renderer走已有receipt回读，不再UPDATE/加revision。receipt只能INSERT，必须匹配当时projection的scope/revision/actor/key/hash/组织scope、point、rawIds/leadIds/pageContexts和delta类型/边界。

DEFERRABLE INITIALLY DEFERRED约束trigger在事务提交时要求同key/scope/revision/hash/actor的匹配immutable receipt，避免projection单独提交。历史receipt不被后续projection revision覆盖。receipt guard只锁有UPDATE授权的checkpoint。按当前写入顺序（projection→receipt→commit），未见自引用FK或deferred逻辑会错拒当前合法零候选/3候选提交的静态问题。

## Scope与验证边界

实际Python Scope.key已统一ensure_ascii=False。三组纯fixture（ASCII、引号/反斜杠、非ASCII）都与SQLformat/to_json UTF8本地模型一致；旧ASCII fixture hash保持不变。这是算法字节对比，不是PG函数运行。

实际运行 `node --test scripts/db/discovery-scan-checkpoints-contract.test.mjs` 为1/1通过；仅结构门。复核脚本：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/checkpoint-schema-review-20261211.final.py`，exit0。没有根据fixture称真实权限/真实事务通过。

保留非本次baseline阻断的边界：candidate数组仍≤50；嵌套page_context额外key未做schema白名单，writer须继续只生成安全ID/date上下文；非终页的cursor/window/顺序及真实资格候选全集仍需受审renderer按原始捕获重验，不应仅凭末页<100替代完整scanner合同。当前3条baseline和Root描述的renderer合同不因这些边界新增阻断。

Owner Root仍是唯一cloudowner；下一门为真实service_role最小baseline执行、matching receipt回读、同key重复0增量，以及无原件/联系人/API授权扩张的核验。本子包不执行部署。
