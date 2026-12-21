# Cannon 固定身份渠道归档准备（2026-12-09）

OUR DESIGN / IN_REVIEW。本包不联网、不执行SQL、不改台账或提交；Root独占生产预检、执行与读回。原12请求HTTP字节保持不可变。共享模块与测试已由Root明确授权独占修改，其余代码无写入。

## 精确范围

最多写四张私有表：`discovery_records`、`discovery_source_catalog`、`discovery_region_source_routes`、`discovery_contact_searches`。不写regions/leads、contact_candidates/contact_evidence、Auth、租户、Project或schema；field_mappings为0。使用现有Cannon lead1/Austin地域，不创建组织或联系人；shared-reference actor/idempotency精确限定本包。

A步已准备14份原件（原12HTTP响应＋2份既有官方指导页发现锚），当前快照无可复用同URL/hash锚。SQL只插入records，精确检查相关已有source id/key/version，不使用全局总量门。保留真实source URL、UTC、SHA256、原始body和明确HTTP格式。A v2的permission_url指向已捕获官方数据/指导页，robots只留accessPolicyUrl；permissionBasis明确“public observed response including denial; robots仅访问规则、不是数据许可；来源待审、无发布/外联授权”。403只证明实际错误响应，不证明原站内容可抓；A PUBLIC_READ不提升B来源权限。

A v2已由Root执行并安全读回14条原件；本包随后据真实post-A快照调用现有 `plan_discoveries` / `render_sql` 生成B SQL，未执行。旧快照预检拒绝 `CANNON_A_REAL_RECORDS_REQUIRED_REFRESH_SNAPSHOT` 的现场保留，未伪造source/record ID。B准备2个来源版本、2条Austin身份路由及8条搜索尝试；来源由URL/原始发布者去重，实际为 `contact:alcohol-license` v1→v2、`contact:travis-dba` v2→v3，不重写旧版。

## HTTP拒绝扩展

Root已授权正式修改 `scripts/contacts/dynamic_source_registry.py` 与唯一测试 `test_dynamic_source_registry.py`。最小新增 `accessCheck.type=HTTP_STATUS`：仅401/403/429，必须有DB已归档的真实record ID、完整URL、hash、UTC及白名单httpStatus。证据URL必须与本次入口精确一致；缺证据、错误状态/URL/hash、非UTC均拒绝。

新来源403的结果为PAUSED/REVIEW_REQUIRED、UNVERIFIED、sampleReadable=false、contactQualified=false；不会冒充ROBOTS_DENIED或NOT_ALLOWED。已有NOT_ALLOWED不被放宽。重放保留同版本和临时暂停语义。

`snapshot_export_sql` 仅从明确 `HTTP_RESPONSE_BODY_BASE64_V1` 格式且数字状态属于401/403/429时导出httpStatus；旧未知格式为null，不猜状态，不输出raw/body。`render_sql` 在应用端再次核对真实DB payload格式/status、record ID/hash、URL和UTC，不能只信调用方字段。未新增CLI开关或本地特殊状态注入。

## 搜索事实与发布边界

TABC：官方指导页→既有/拟议地址固定OR查询，真实0结果，来源DISCOVERED/REVIEW_REQUIRED；无阳性contact/winner，不能ACTIVE或VERIFIED。查询URL及零响应都作发现锚，不只登记网址。

Travis DBA：指导页→tccsearch入口；HTTP403，来源PAUSED/REVIEW_REQUIRED。单独保存ACCESS_PROBE=UNAVAILABLE（真实UTC、count null）和BUSINESS_QUERY=NOT_RUN（checked_at/count均null），notes保留access UTC；不写NOT_ALLOWED或虚构robots禁止。

其它真实Cannon尝试：PR与施工没有当前租户字段/记录，记录NOT_FOUND/0并在notes保留原返回1/8行；税务4条旧记录与TDLR门牌控制1条历史候选记AMBIGUOUS，明确当前租户与联系人0；完整街道TDLR为NOT_FOUND/0。FOUND不被用于冒充当前买方；不改既有lead或发布门。

## 验证与执行交接

RED已保存：新HTTP分支缺失时，定向测试因未暂停、未验证归档证据、未生成SQL独立守卫而失败。GREEN：最初28项动态来源定向测试、188项contacts完整Python套件通过。随后新增“更新robots拒绝优先于旧HTTP暂停”的RED→GREEN，动态29项通过；一度全contacts因并行新加入的LA测试而在201项中有25个失败，现场保留未跳过并交Root；其它owner完成后，最新完整contacts套件202/202通过。日志在私有目录 `dynamic-red.log`、`dynamic-green.log`、`contacts-suite.log`。这不替代Root的真实SQL执行与读回。

生成A：`python3 -B .scratch/discovery-task-150/cannon-channel-archive-20261209.py A`。Root审查的SQL/计划/安全读回为私有 `A-records-v2.local.sql` / `A-plan-v2.json` / `A-readback.sql`（原已审A文件保留）。

Root执行A并回读后，用更新模块产生的 `B-snapshot-export.sql` 导出新快照并补既有cannonLeadId=1；再运行同脚本 `B --snapshot <fresh-file>`。B遇缺真实记录或403无明确白名单状态时停止；不会连接数据库或自动执行SQL。

B文件 `B-registry-and-searches.local.sql` 为23,407 bytes，SHA256 `ef69a85443bd566f35f58327b3b8737891412d7e8ccb8e490a78f193008776de`。按同一真实快照离线重放内容一致，真实DB证明引用4组逐一匹配；INSERT targets精确为source2/route2/search8/record0，没有UPDATE/DELETE/DDL。安全读回准备在 `B-readback.sql`。

未闭合Owner为Root：B审查/应用/读回；A原件已真实入库，B仅准备，不称新来源版本/路由/搜索已持久化。共享模块与测试已交还Root，不再由本包写入；Root还负责唯一台账、最终集成检查与任务本地提交。
