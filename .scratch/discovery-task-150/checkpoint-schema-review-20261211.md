# Checkpoint schema 独立只读审查

OBSERVED / 2026-12-11。只读 `supabase/schemas/176_discovery_scan_checkpoints.sql`、对应mjs合同测试及既有 Scope/归档表合同；仅写本审查证据族。已重读AGENTS与Supabase/Postgres规则，按仓库单项目、private研究档案、不可变raw和代理限定云写规则审查。无DB、网络、迁移、Git、分支或共享文件修改。

本报告中的SQL行为结论为 INFERRED / 基于当前代码和Postgres语义的审查，未在数据库执行。真实运行仅是已有Node结构测试及Python Scope.key fixture。源hash、当前行位置与安全结果见[JSON](./checkpoint-schema-review-20261211.json)。

## P0及权限边界

未发现新增公开API或跨租户暴露P0。表仅在private；强制RLS，PUBLIC/anon/authenticated撤权，service_role仅select/insert/update。函数security invoker、空search_path且非API，DELETE触发器明确拒绝，service_role也没有DELETE/TRUNCATE授权。没有创建租户、Auth、通知、来源激活或外联路径。

**P1 / service_role运行阻断（当前L64、L91、L116）**：invoker trigger 对 `discovery_source_catalog` / `discovery_records` 执行 `FOR SHARE`，候选查询也锁 `parent`。Postgres行锁SELECT包括FOR SHARE需要相应表至少一列UPDATE权限；但schema149只给service_role这两个不可变表SELECT/INSERT。BYPASSRLS并不绕过ACL；因此按仓库最小权限授权运行该trigger会permission denied。Root以postgres执行的限定DML不一定触发此错误，不能据此推断service_role运行路径可用。

最小修复：不可变source_catalog/records读取去掉FOR SHARE；候选仅锁可变lead `l`，不锁不可变parent。保留region/route等已有UPDATE授权的必要锁及事务CAS。不应通过给raw表UPDATE权限或改SECURITY DEFINER解决。解除条件：Root修改后审查最终授权，并由唯一cloudowner核对实际service_role ACL/可执行路径；本审查没有执行角色或云端测试。

## Watermark推进与原件绑定

**条件性P1 / 完整页集证明（L90–110）**：当前trigger逐页验证source/version/region/window、HTTP/method、URL前缀、query hash和body hash，但不证明所列页集完整、顺序连续或存在实际终页。单个合法的非终页也能满足这段guard；`candidate_lead_ids=[]` 同样合法，所以不能把该trigger本身称为“只有完整扫描且所有候选落库后才能推进”。

最小修复方向：在Root唯一受审写入SQL中，在任何checkpoint写之前强制重验完整packet/实际页集、终页/分页预算与候选全集，且SQL校验必须绑定精确页ids/hash；若允许其他写入者直接写该表，则还需将可机械证明的页序/完整度门纳入guard。不要仅增加一个无来源的 `allPagesComplete=true` 字段。解除条件：Root交付最终renderer的具体拒绝路径与当前diff证据；本包没有该renderer实现，因此此点仍是写入合同待汇合门，而非断言Root当前所有后续实现都缺失。

**条件性P1 / 候选parent精确关联（L111–119）**：当前候选门只核lead.region和parent来源family `source_key`。同family的历史版本、另一许可、窗口外/不在本批页面中的parent仍可满足这段查询；表没有证明候选原记录确实存在于本批实际原始字节中。

最小修复方向：Root受审SQL需读回每个候选已有parent，解析其实际保存原件，按record id/原始row与本次确切page rows做等价验证后才能推进。不能简单改成 `parent.source_id=s.id` 或强制parent观察时间等于当前扫描时间：同一许可跨源版本保留旧immutable parent、同字节重读复用首次观察记录都是合法情况，会被这种简化误拒。真正的解除门是当前页中的具体原记录、字段/地址单元和已有parent等价，不是只比较来源名。

## Revision、幂等与NULL

OBSERVED：insert要求revision1；update要求old+1，scope/source/region/stream/configHash/public-reference scope不可变，completedThrough和lastFullScan不回退。所有持久时间使用timestamptz；UTC日期窗上界基于completedThrough的UTC date，允许扫描包含当前名义日。共享公开研究使用固定 organization_scope，未伪造租户organization。

**P2 / 幂等守卫依赖写入合同（L16–18、L46–56）**：idempotency_key/command_hash目前只校形状，trigger没有拒“同key、不同commandHash、revision+1”。如果Root renderer已实现 `CHECKPOINT_IDEMPOTENCY_DRIFT` 与完整previous CAS，这一条可以由唯一受审写路径兜底；但schema独立不具备该门。最小增加同key不同hash拒绝；完全相同重放应在UPDATE前返回0 delta，不应人为加revision。空白idempotency key也应btrim后拒，当前length单独允许空格。

OBSERVED / 已解除：初读L105的URL前缀检查在api_endpoint=NULL时两侧均NULL，IS DISTINCT FROM无法拒。Root已在当前L67增加endpoint IS NULL/https拒；该NULL绕过点当前快照已解决。

其余raw metadata多用IS DISTINCT FROM，缺失kind/scope/window/http/body等会fail closed；raw_hash及关键表字段NOT NULL，缺body的digest不匹配。候选空数组合法，`ALL(empty)`为true且cardinality0、无null，候选foreach零次；这支持真实零候选。page_record_ids仍必须非空：完整空扫描应引用真实HTTP200空数组页面，而不是没有任何原始响应。重复/null/nonpositive ids会被表约束及guard拒。

## Scope.key与配置hash

实际运行现有Python `Scope.key()`：ASCII键，以及包含引号/反斜杠的ASCII键，与SQLformat/to_json的本地编码模型一致，字段顺序region/source/version/stream正确。此模型不是PG运行结果。

**P2 / 非ASCII键的canonical差异（L75–77）**：Scope.key的 `json.dumps` 默认ensure_ascii=True，非ASCII被写为 `\uXXXX`；SQL to_json(text)::text通常保留UTF8字面字符。合成 `fixture-café` 的两个hash不同。schema149 source_key/region_key未限制ASCII，因此当前声明的合法输入域比实际canonical合同宽。最小明确只允许ASCII scope key输入并做preflight检查，或统一两侧编码算法；修改Python算法须考虑已有scope历史，不能静默重算。当前实际登记键若都是ASCII，不阻挡这些既有键，但不能宣称Unicode域已兼容。

configurationHash比较的是服务器 `configuration::text` 的JSONB文本hash，意图明确；调用方必须使用数据库同一表达式的回读，不可用Python普通canonical JSON hash替代。当前hash一经checkpoint插入不可变，与catalog版本不可变合同一致；新来源版本应有新source_id/Scope，旧投影留存。

## 会错拒的上限及测试局限

**P2 / 51个候选的真实完整扫描被上限拒绝（L26）**：page上限60与当前scan上限相符，零候选合法；但candidate_lead_ids固定≤50，当前完整packet合同并未保证每窗≤50候选。因此一个已全部完成归档的51候选扫描仍不能保存checkpoint。若该上限是本轮安全写预算，应明确为该worker的有界容量并保持未完成，不能截到50却推进；通用增量能力需要分批归档后允许整批已验证lead集合，或显式更小已完成子窗口。本次NOLA3不受影响，属于通用容量边界。

实际运行 `node --test scripts/db/discovery-scan-checkpoints-contract.test.mjs`：1/1通过。该测试只验证SQL文字/规则名存在，不能捕获上面ACL、NULL、候选等价、完整分页或幂等行为。不能把此pass作为数据库拒绝路径通过。下一验证动作由Root汇合最终renderer/CAS与实际DB授权读回；本审查不会创建测试租户、伪造运行记录或在生产写假fixture。

本地证据命令：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/checkpoint-schema-review-20261211.py`。Owner Root为唯一cloudowner，本审查只提出定位与最小修复，不代执行迁移、修改共享文件或回写台账。
