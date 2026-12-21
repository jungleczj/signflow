# Cannon 原件结构化字段核验

OBSERVED / 2026-12-10；任务150的离线原件抽取样本与证据，不是另一份任务台账。本包新增独立 `scripts/contacts/austin_primary_fields.py` 与测试，复用 `primary_source_rows._subject`；其余源码、schema、台账、云端与Git均未改动。Root负责全城市调度接入、后续正常读取/归档/回读及任务验收。

## 实际结果

- 已程序读取两份真实保存的Austin PR JSON，均单行 `folderrsn=13812621` 且 `project_name` 对应 `4410 E WILLIAM CANNON`。12/05 body hash为 `55ac7ef7709c32660eb6af35653b76e86b5cdc951b6ec19e77fb76604e66bf97`，原UTC `2026-12-05T08:32:15.976113+00:00`；12/08 body hash为 `04a6f6604b0927293d35ea8aad681dfe531ad2761b88a2373b2ad679276e9be0`，真实manifest HTTP200、UTC `2026-12-08T13:14:36.840746+00:00`。旧12/05 envelope没有状态元数据，保留null，不补造200。
- `owner_full_name/owner_organization_name/other_full_name/other_organization_name` 四个原字段均非空，两快照逐字段稳定。owner和other组的姓名值相同、组织值也相同，属于**两个原字段组/角色观察，不是两个不同人，也不是第二独立证据**。全部原值、字段JSON path、URL、UTC、hash、raw body与记录/地址绑定留在私有manifest。
- 这两份JSON中没有专用电话或邮箱字段；本次也未在字符串字段找到格式化电话号码或邮箱token。只得出“这些已读API行未提供联系方式”，不将原始申请全链路结论写成无联系人。
- 原列组owner映射为PROPERTY_OWNER，other映射为PERMIT_CONTACT；`sourceRoleGroup`保留owner/other，`roleBasis=ORIGINAL_FIELD_GROUP`，没有伪造原文职位字段，`sourceRoleLabel=null`。不将other升为APPLICANT/TENANT/采购人，不因尚未验证经营者而丢弃原姓名。双方采购权限/可达性仍UNKNOWN，原件不计置信分、不要求第二外部来源。

## 真链接与未执行边界

JSON真实发布了 [本申请详情](https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=13812621)，出处 `$[0].web_link.url`，query记录号精确匹配。适配器只接受这个已知官方路径、同一个folderrsn和唯一参数；不猜Contacts页或附件URL。

已审 `task150-cannon-review/address-official-manifest.private.json` 及 `task150-cannon-current-identity-20261208/requests.json` 中没有该abc详情的真实响应，没有实际Contacts/公开附件读取；因此DETAIL/CONTACTS/ATTACHMENTS均NOT_RUN，`missingFields=[]`代表尚未判定缺失、`needsExternalLookup=false`。这些行内也没有已发布的单独Contacts/附件字段链接；不能据此认定详情中不存在它们。后续先沿真detail链接正常检查可见Contacts/附件，另查abc origin的permission/robots/访问门，不因为源API可读直接跨origin读取。

上述12/08 manifest中的403属于Travis DBA索引入口，不是Austin原件详情的403；两者严格分开。本包没有发起任何网络请求或浏览器操作，不把受限/未读写成NOT_FOUND，也不准许AI兜底。

## 可重复实现与归档材料

`parse_austin_primary_row(row)` 是固定原字段适配器，无I/O与城市数组，验证folderrsn后提取name/business subjects及真实detail link。它复用既有结构化subject helper，额外保留字段组，不从通用phone/email/footer/scope文字猜联系方式。它可以供Root统一structured-row调用层使用；尚未在本包接入数据库recipe router或全部城市worker。

离线重放：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/cannon-primary-fields-20261210.replay.py`。两次实跑exit0，校验原件hash/记录号/街道绑定后生成私有 `private/discovery-contact-review-20261205/task150-cannon-primary-fields-20261210/primary-subjects-archive-manifest.private.json`（0700目录/0600文件）。含2快照、2个不丢角色的name-only subjects（4次观察）、0个PHONE/EMAIL候选；不会造空联系方式。sourceVersion和当前DB IDs保留待Root精确只读核对，不猜ID。

归档意图只是在不可变原件的派生抽取材料中保留这些姓名和原角色；不更新旧record raw_payload，不创建重复候选，不向既有contact_candidates的非空channel/value约束塞入name-only subject。原件记录的来源版本及是否已保存相同hash由Root核对，再决定复用原记录/追加经审查来源版本的派生归档；本manifest未被执行，不宣称新增联系人已在数据库或页面可见。若后续详情/附件出现明确原角色电话邮箱，再按PRIMARY_APPLICATION_RECORD归档，不需先证明其为经营者；采购/可达/供应商状态另行保持未知。

## 当前差异验证

| 检查 | 命令/产物 | 实测 |
| --- | --- | --- |
| 回归先红 | `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest test_austin_primary_fields -v`；`.red-assertions.txt` | exit1，7 tests / 13预期失败，无error。初稿`.red.txt`中的缺subjects引起IndexError已改为先断言长度后重跑红，期间未修改实现。 |
| 定向后绿 | 同上；`.green.txt` | exit0，8/8通过；含两角色保留、组织无个人、无渠道猜测、真detail亲缘、歧义query/错record拒绝、placeholder和非法身份拒绝；最后增加同姓名双角色保留的既有行为核对。 |
| 联系人整套 | `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest discover -s scripts/contacts -p 'test_*.py' -v`；`.contacts-suite.txt` | exit0；具体本轮总数见日志结尾，包含并行其它包当前测试。 |
| 真实保存字节重放 | 上述replay命令；`.json/.replay.txt/.replay-repeat.txt` | 两次exit0；相同原件字段稳定，原raw不变；全部PII留私有。 |

Owner Root / Discovery contact owner。未闭合影响：不能声称Cannon没有原件联系人，不能声称有采购人/电话邮箱或全部城市已接入。解除条件：接入统一structured-row dispatch，并在各地区许可审查后读完具体原件详情/Contacts/公开附件，产出真实归档与读回；本样本的下一动作是已发布abc详情的访问门检查及正常读取。网络/云写/Git/生产浏览器调用均0。

最终安全核对exit0，产物`.validation.json`：公共材料没有原件姓名/组织/电话/邮箱，私有0700/0600、两个原始hash保持不变，新增模块语法与尾空白通过。仅这两个新增源码文件与本证据前缀/私有目录由本包写入；原通用抽取器未修改。具体全套测试总数以本轮`.contacts-suite.txt`结尾为准，不外推全城市覆盖。
