# #150 原件表面差距与 Fargo 本次申请绑定适配

OBSERVED / 2026-12-13。本包开始只读代码及既存私有捕获，定位真实可执行差距后，经Root明确升级，独占新增 `fargo_primary_binding.py` 及其测试。未发HTTP、未查询个人数据、未云写/Git/修改共享runner或台账；Root负责集成。没有找到新的联系人。

| 城市 | 已读原件范围 | 原件缺口与当前可行动性 |
| --- | --- | --- |
| Austin | 8条许可原字段的增量脚本已接线，保留申请人等原角色 | 详情/Contacts/附件仍NOT_RUN；ABC已有PAUSED/NOT_ALLOWED，不能因Socrata允许而跨origin读。不是原件字段查完。 |
| Seattle | 3条精确API记录及公开detail link已保存 | 原件origin robots302→Portal不是可用策略，详情/Contacts/附件未执行。不得改URL绕过。 |
| NYC | DOB NOW本次原字段主体已提取；95列已核元数据无原件/Contacts/附件URL列 | 只有通用DOB NOW入口，没有精确本申请文档链接；不能猜路径，也不能把同址BIS旧记录当本次申请。CUA不可用时没有已验证的原附件新动作。 |
| Los Angeles | 原提交API37字段、既有24行响应逐条复核 | LADBS/PRISM既有robots403；详情/Contacts/附件未执行。已核CO补充表没有匹配当前17个编号，不是无人联系。 |
| New Orleans | 3条真实详情，2个明确CONTRACTOR姓名，无所读字段电话/邮箱 | WebForms原响应与脱敏存储证明门未闭合；另1个公开PDF未完整，Range返回200后停止。不能提升主体或放宽原件证明。 |
| Fargo | 已保存本次Project精确anchor→PrmtView，1个GC/CONTRACTOR电话及邮箱，已归档 | 旧详情真实没有Existing Documents或DocRedirect，打印只clone当前DOM，不是新PDF。真正程序缺口是详情不重复Project号，通用worker的visible needle门拒绝它；另有精确官方terms域名门。 |

Fargo的结论是逐字节实际重放，不是从无电话字段的主表推断无附件：当前登记source338/v4；旧完整报表与详情两个manifest分别钉住hash，详情hash `ead17e70e4a0ad2e4f8b9be546a99b8e6fc91e0942e1e8cca6780ddb41424482`；Project、原地址、唯一真实anchor均核对。原字段Contact Type为GC，保留CONTRACTOR，采购权限与可达不推断。旧详情同时含3个非空opaque hidden state字段；只统计数量，不输出其值，不据此声称认证秘密已泄漏，也不自行套用NOLA脱敏门。Root应在原始证明设计中保持一致。

OUR DESIGN / Root已并行刷新Fargo当前30天报表，13近期记录/1候选，2HTTP，无需重复读旧详情。本包没有执行下列命令，仅给出以后同源复用的调用形式；必须分配新的私有运行目录并复核来源最新版本。其JSON输出不含联系人值：

```sh
python3 -B scripts/contacts/run_discovery.py \
  --registry private/discovery-contact-review-20261205/incremental-refresh-20261212/registry-after-catalog.private.json \
  --raw-directory private/discovery-contact-review-20261205/incremental-refresh-20261212/fargo-current-20261213 \
  --report private/discovery-contact-review-20261205/incremental-refresh-20261212/fargo-current-20261213.result.private.json \
  --region US:ND:CITY:FARGO --review --since 2026-11-14 --through 2026-12-14
```

该HTML公开报表本身不支持服务器增量条件，完整读取其当前open表是必要输入；后续按原Project ID、原hash与数据库既存记录做增量，不逐店重新搜。新原始快照必须先归档/读回，再对新增或内容改变的合格Project生成 `run_primary_contacts.py --manifest <私有绑定> --raw-directory <新的私有详情目录>`。不能凭本报告虚构尚不存在的绑定JSON或parent ID。当前原worker不能直接处理这个Fargo详情，必须先完成以下Root所有的集成。

绑定门是 source338/v4最新允许配置、region69、实际本次report Project anchor唯一、父记录ID=renovationRecordId、Project字符串、完整原地址及unit（如有）、具体页面URL/UTC/hash/原字段selector；只跟同origin真实可见链接，遇限制停止。原件电话/邮箱不评分；来源原角色不升级为老板，org suppression在真实采用时另核。原生固定路径比再定位一个受限门户短，但仍不保证这5天一定有新增门店或号码。

## 真正的两个拒绝点与最小适配

OBSERVED：真实PrmtView既不含完整Project号，也不含去掉workclass的base号，但包含目标完整原地址。`primary_document_runner.py` 的recordNeedle必须在正文出现，以及 `primary_backfill.py` 的第二次相同检查，都会拒绝它。原唯一Project anchor与详情ref是实际关联途径。另一个更早的门在 `run_primary_contacts.run_manifest`：source338已核permissionUrl为 `https://www.fargond.gov/terms-of-use`，详情origin是 `permits.fargond.gov`，通用同origin条款门也会拒绝。Root收到两个具体位置，负责精确Fargo例外，不能泛化其他城市跨域或跳过绑定。

新增纯函数：

- `validate_fargo_report_binding(source,binding,report)` 在网络前验证完整旧报表rawHash、DB父记录ID、source/version、原Project唯一行和该行第一cell唯一真实anchor、精确原地址/unit，并返回 `expectedDetailUrl`；此时只有reportBindingVerified，未声称详情已读。
- `verify_fargo_primary_binding(source,binding,report,detail_body,detail_url,detail_hash)` 在每个正文边界重新验证上述全部输入，再核同ref URL、详情hash、完整原地址/unit。返回哈希/ID证明，无联系方式，不猜ref、不凭同址合并。源仅固定Fargo key、官方terms确切URL、region69对应key、已允许版本及HTML_TABLE合同。

Root从真实数据库只读导出 `fargo-primary-binding-before.private.json`。本包直接验证其中parent117的原报表base64和唯一PrmtView原base64均与数据库raw_hash一致，报告行→唯一anchor→详情原地址链通过。既有2渠道未重建或改写，没有mock archive receipt，也不把调用纯函数当作完整worker已通过。整worker及第二门回放归Root所有，当前JSON明确未由本包验证集成。

输入生成按现有DB快照机械投影，不重新搜索或猜值：source用同key最新已核版本；binding携带regionKey/sourceId/Version/renovationRecordId、parentRecord的id/recordId/rawHash/sourceId/version、精确recordNeedle/addressNeedle/unitNeedle；report携带该同一已归档父记录的archiveRecordId/sourceId/Version、base64解码完整body/rawHash/observedAt/status/url。不能用只含verified=true的旗标替代这些原件输入。raw bytes只在私有输入/内存流转。

验证：36项既有Fargo/原件parser/runner通过；新模块先红（缺module），9项新测试通过，含错误ref、同址不同项目、多个/空白标签链接、链接不在Project cell、错hash/parent/source/version/region、非允许来源/条款、单位冲突。真实旧字节首次visible needle断言失败保留为real-red；修复后相邻verifier用真实DB117原件证明通过，并输出无PII JSON。Root还需要做完整worker真实重放；本包不声称其已完成。

`PYTHONPATH=scripts/contacts python3 -B -m unittest test_fargo_storefront test_primary_application_fields test_primary_document_runner` → exit0 / 36；`PYTHONPATH=scripts/contacts python3 -B -m unittest test_fargo_primary_binding` → exit0 / 9；`python3 -B .scratch/discovery-task-150/primary-gap-20261213.verify.py` → exit0。其它城市表面状态引用既有来源证据，不是本包重新访问结果。
