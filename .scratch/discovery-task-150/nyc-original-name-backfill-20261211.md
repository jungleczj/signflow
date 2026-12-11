# NYC 原始角色姓名回补证据（2026-12-11）

本文件是任务150的实现/验证证据，不另建任务状态台账。云端写入、Git提交及唯一台账归root负责。

## OBSERVED：真实输入与边界

- 既有原件读取：2026-12-09的HTTP200响应，`sha256:e0856432d56f988776878a55f06d5fc2cb23e5d8b852330dc93020ab19fcc24b`；原捕获为source308/v2，不能改称source331/v3的新抓取。
- lead8/parent48精确行0有2个原角色字段，lead9/parent49精确行1有3个原角色字段。角色分别为APPLICANT/PROPERTY_OWNER与APPLICANT/FILING_REPRESENTATIVE/PROPERTY_OWNER。原文姓名/公司只存在0700私有目录的0600数据包中。
- 原件固定字段电话0、邮箱0，无置信度计算；这5个原角色字段不等于5位独立人员、5位采购人或5个可联络渠道。
- current331/v3为VERIFIED/PUBLIC_READ，当前config PG hash为`sha256:88ca82a4525f50f2c6966db92d86e36ec0b9c8721c64cdc8eb5fb28867ceef96`。root两份只读预检确认历史308/v2许可、8/9原parent/hash/地址hash/单元绑定，及当前region65 DISCOVER route1、fieldMappings6。
- Dec11 discovery raw140/141仅请求工程字段，未请求原姓名字段，不能称其原件无联系人。root本轮对lead39/40的正常原件读取在robots200后遇URLError；没有数据HTTP响应或新行，不重试、不补造。

## OUR DESIGN：最薄实现合同

`primary_archive_sql.py`沿用既有reviewed private renderer，新增固定NYC JSON数组原件路径。它调用既有byte-bound dispatcher复核实际HTTP200字节/hash、rowIndex、唯一原记录ID、地址/单元、字面角色/姓名/公司及fieldSelectors；不走HTML适配器。NYC subject必须与固定parser结果完全相等，所有contact tuples为空，三原件详情面均保持NOT_RUN。

首次归档只新增不可变source v4；现存308/v2与331/v3、原parent48/49保持不变。原捕获source308/v2保存在structuredRow中，并在SQL核对对应source/endpoint/permission。为保留既有发现路径，manifest固定root已审的DISCOVER路由和全部fieldMappings；同一事务在copy前比较源、copy后比较目标的JSONB全值和数量。只copy同region65 DISCOVER route1和6映射，另加同region CONTACT route1，不扩大地区/许可/自动启用。

SQL保留source advisory lock、source/config/lead/hash/recipe/receipt CAS和lead行锁；已移除不可变source表的FOR SHARE，不扩大service_role权限。原件subjects存于raw payload，receipt.result_count计原角色字段数，无姓名候选表行。第二条必须刷新currentSource预检后复用v4，不再追加v5。

`nyc-original-name-backfill-20261211.py`只读本地已捕获原件及root预检，生成私有renderer input/SQL；无网络、云端或Git调用。私有目录为`private/discovery-contact-review-20261205/nyc-original-name-backfill-20261211/`。

## OBSERVED：当前diff定向验证

- 先增NYC正向合成契约，`python3 -m unittest discover -s scripts/contacts -p test_primary_archive_sql.py` exit1，实际失败`PRIMARY_ARCHIVE_SOURCE`，再实现固定JSON路径。
- source不可变表锁契约先exit1，移除单一source FOR SHARE后通过；保留lead锁。
- discovery route/maps连续性契约先exit1（缺`PRIMARY_DISCOVERY_COPY_DRIFT`），加入精确copy/CAS后通过。
- 最终`python3 -m unittest discover -s scripts/contacts -p 'test_*.py'` exit0，458 tests PASS，覆盖既有TDLR/Fargo/NOLA回归及NYC字节/ID/地址/单元/角色/selector/无电话/许可/重复ID/未读surface/来源版本/copy契约。
- `git diff --check -- scripts/contacts/primary_archive_sql.py scripts/contacts/test_primary_archive_sql.py` exit0。
- 实际本地预检渲染命令：`python3 .scratch/discovery-task-150/nyc-original-name-backfill-20261211.py --preflight .scratch/discovery-task-150/nyc-original-name-backfill-20261211.preflight.json --discovery-contract .scratch/discovery-task-150/nyc-original-name-backfill-20261211.discovery-contract.json --lead-id 8` exit0。
- lead8最终候选为`lead8.sourcev3.v4.review.private.sql`，41608bytes，`sha256:a15ed6292a7f67c34f77f5bd88e582c23470fcbee2a7f8afdfd2081d8f6f4451`。较早无revision及.v2审稿已失效，不执行；保留文件不改写历史。

## 未闭合边界

归档门包括独立审查、真实service_role限定执行、同SQL重跑、私有安全读回及真实v4发现路由验证；两条旧NYC线索的实际通过范围见下一节。本子包不把本地SQL生成当云端成功。

`NYC_DOB_NOW`现仅走结构化原件/离线归档路径；`primary_document_runner`仍是HTML路径，不支持NYC，不声称`run_primary_contacts`已统一自动执行。Details/Contacts/Attachments、外部固定渠道、有效联系方式/采购权限/可达性仍未完成。新39/40原件字段仍待可正常读取。没有UI变化，Vuely视觉验收不适用于此次无UI增量；没有候选发布、真实租户采用、自动Project或外联。

## OBSERVED：root实际执行与下一条受审命令

root已完成lead8真实service_role首次及同SQL重复执行，两次exit0；[安全读回](nyc-original-name-backfill-20261211.after-lead8.json)有source345/v4、original148、2个原角色、contact0、无置信度、capturedSource308/v2、三surface NOT_RUN，原parent48/hash保持不变。该云端执行由root完成；本子包的`cloudWrites:0`仅描述离线准备进程，不否认root的实际写入。

[真实v4连续性](nyc-v4-continuity-20261211.json)确认既有registered_source/_recipe/discovery_plan从实际数据库选择source345/v4；region65 DISCOVER route1与6个映射精确copy，申请日仍为filing_date、autoRefresh=false、mode=REVIEW，无额外HTTP。它不证明全国完成，也不证明HTML原件runner已支持NYC。

用root新的[09:00 UTC预检](nyc-original-name-backfill-20261211.preflight-v4.json)已生成lead9真实REUSE_CURRENT_VERSION命令`lead9.sourcev4.v4.review.private.sql`，40891bytes，`sha256:cc3980cec2b607681f81942603b1a9ec7a9eccc257dc87e1704aca0695eea076`。其source345/v4、parent49、row1、3个原角色均已本地复核；无source INSERT，copy分支ns=s不写路由/映射，旧robots/policy原样复用。

root已完成lead9真实service_role首次与原样重复，两次exit0。[最终重复读回](nyc-original-name-backfill-20261211.after-lead9-repeat.json)与首次scope逐字段相同；实际source345/v4下raw4、routes2、maps6、receipts2，其中2份原件共5个原角色subject、contact/candidate0，全部原件hash有效，capturedSource308/v2及旧parent48/49的hash保持不变。实际两次归档与重跑证据见root的`nyc-original-name-backfill-20261211.idempotency.json`；不以这两条姓名归档样本宣称获得采购人或全城市完成。


## Root 最终实际归档（2026-12-11，OBSERVED）

本节取代上文lead9待执行的即时状态。Root已用真实service_role依次执行两份最终SQL，并分别原样重放，全部exit0。lead8追加source345/v4，lead9复用该版本；原件2份共5原角色，phone/email/contact candidates新增0、confidenceCalculated=false，capture308/v2与旧parent48/49 hash保持。全部source345 raw4/routes2/maps6/receipts2，lead9首次与重复readback.scope逐字段完全相等。旧扫描器实际从新DB快照选中v4、DISCOVERroute1/fieldMappings6与前版本逐字段一致，来源未自动启用。

真实证据：`nyc-original-name-backfill-20261211.idempotency.json`、`nyc-original-name-backfill-20261211.after-lead9-first.json`、`nyc-original-name-backfill-20261211.after-lead9-repeat.json`、`nyc-v4-continuity-20261211.json`。原件姓名角色不等于采购人或可联系渠道；HTML live runner、new39/40细读、详情/Contacts/附件及全部登记地区目标仍未完成。
