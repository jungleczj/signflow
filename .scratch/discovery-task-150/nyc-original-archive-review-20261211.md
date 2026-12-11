# NYC 原件姓名归档独立审查（2026-12-11）

本文件仅为审查证据，不是并行任务台账。OBSERVED：已向实现者确认最终 hash，范围内未发现 P0/P1。结论绑定下列最终文件；旧版无修订号及 `.v2` SQL 已被取代，不属于可执行审查结论。

- `primary_archive_sql.py`：`ebc0ef65938155afb792a014c28e5344aa4a3db5ed4adde41e56e85c6c8fcfa6`
- `test_primary_archive_sql.py`：`b88329ea1b46627a6ad5633a944adeb8111dafc527c33a278636ae4d36c4635a`
- `nyc-original-name-backfill-20261211.py`：`0676cc505f1c1d584ceee1c2a87b8eca8572f1a1f4d1428621a8461fb9e643f4`
- 最终私有 `lead8.sourcev3.v4.review.private.sql`：`a15ed6292a7f67c34f77f5bd88e582c23470fcbee2a7f8afdfd2081d8f6f4451`，41,608 bytes。

完整命令、测试输出与边界见[机器证据](./nyc-original-archive-review-20261211.json)。本代理未修改共享代码、数据库、Git 或联网。

## 原件、记录与地点绑定

OBSERVED：离线重读固定历史 HTTP200 捕获，核对原始字节 hash、唯一 job_filing_number、数组 rowIndex 和固定字段提取。lead8/9 的 parent48/49、source308/v2 及地址/unit hash 与已提供的安全 preflight 一致。原件角色在私有内存中逐字段重放一致，审查输出不含姓名、电话、邮箱或地址值。

OBSERVED：最终私有输入调用当前 renderer，生成与保存的最终 SQL 字节完全一致；证明本结论与当前代码、输入和 SQL hash 绑定。

## 姓名角色，不虚构联系人

OBSERVED：lead8 有2个角色字段、lead9有3个，角色保持 APPLICANT / FILING_REPRESENTATIVE / PROPERTY_OWNER。5是角色字段数，不是独立人数、有效联系人或买方数。两项输入 tuples 均为空，原件 subject 的 phone/email 均为空，buyerAuthority/reachability 为 UNKNOWN，confidenceCalculated=false。DETAIL/CONTACTS/ATTACHMENTS 均保留 NOT_RUN。

INFERRED：此精确输入使通用 candidate/evidence/proof-function 循环执行零次；不发生联系人候选、联系人证据或置信度修改。新 lead39/40 也未被补标为已读取姓名字段或完整原件。

## 来源版本与路由、字段继承

OBSERVED：当前331/v3追加v4，原捕获归属仍为308/v2。最终输入的1条 DISCOVER 路由和6项字段映射与根代理已读取的 discovery-contract JSON 完全一致；SQL按 s 然后 ns 检查原来源合同、复制到新来源并检查目的合同。该路径同时覆盖重放和 REUSE，漂移抛出 PRIMARY_DISCOVERY_COPY_DRIFT。CONTACT route明确限定region65、priority10。

OBSERVED：以第二条真实提取输入和合成的当前v4元数据运行 REUSE renderer，不再生成 source INSERT，并保留 primary recipe、来源配置 hash、原件绑定、copy合同和receipt检查。合成元数据只用于本地分支验证，没有写数据库。

INFERRED：事务、来源key advisory lock、配置hash与元数据比较、不可变 raw 比较及 receipt fingerprint 共同限制写入与重放；真实第二条命令仍需根代理刷新当前v4 preflight后生成，不能把本地合成分支当云端读回。

## service_role 权限边界

OBSERVED：安全 DB 合同表明 source SELECT、route INSERT、mapping INSERT 已有授权，source UPDATE=false。最终 SQL 对不可变 source_catalog / records / contact_searches 均无 FOR SHARE/FOR UPDATE，因此不要求这些表的 UPDATE 权限。保留的 lead FOR SHARE 对应已有 SELECT/UPDATE 授权。姓名-only输入不会调用 service_role 无需直接执行的联系人 proof 分支。

本次不需 migration，不写 Auth 或租户表，不做外联、自动来源启用或 checkpoint 推进。

## 验证

| 检查                                              | 退出状态 | 结果                                          |
| ------------------------------------------------- | -------- | --------------------------------------------- |
| 最终 primary_archive_sql                          | 0        | 23 tests                                      |
| primary_row_dispatch                              | 0        | 14 tests                                      |
| primary_source_rows                               | 0        | 10 tests                                      |
| 私有最终输入重渲染、原件绑定、copy合同及REUSE分支 | 0        | 字节一致，2＋3 subjects，零phone/email tuples |
| 全量contacts                                      | 0        | 458 tests / 1.664s                            |

## 云端未验证项

Owner：根代理。审查未执行云端SQL。提交前须确认仍为最终hash及精确来源/lead/actor/intent范围，提交后回读新v4、1条继承DISCOVER路由、6项mapping、CONTACT路由、原件hash/角色计数/NOT_RUN状态、零候选及父记录不变；再用完全相同SQL验证幂等。实际第二lead须新preflight并独立核对其REUSE命令。以上未读回前不宣称云端归档完成或任务150完成。
