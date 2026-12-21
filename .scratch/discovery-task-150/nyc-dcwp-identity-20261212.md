# NYC DCWP 固定身份源核验 — 2026-12-12

本包只包含固定官方来源研究、新增纯解析器及合成测试；未修改其它共享程序、台账、DB、Git、分支或UI，未发布联系人。Root负责来源目录去重、版本化审查和后续消费接线。

## OBSERVED：当前目录与真实字段

先取得data.cityofnewyork.us robots200。网站browse搜索参数路径被robots禁止，在发送GET前停止该路径；没有调换参数绕过。随后使用robots允许的[官方公开目录API](https://data.cityofnewyork.us/api/catalog/v1?search_context=data.cityofnewyork.us&q=Legally%20Operating%20Businesses&limit=10)，HTTP200，原hash`sha256:9dca33244ce03baad22c75283e591e81fb07a1a43a37fd6fa7eb4cc9fc4ed900`，确认历史提示ID `w7w3-xahh` 当前名称为 **Issued Licenses**。没有直接把旧名称或记忆ID当当前事实。

[当前官方数据集](https://data.cityofnewyork.us/d/w7w3-xahh)与[metadata](https://data.cityofnewyork.us/api/views/w7w3-xahh.json)明确agency为Department of Consumer and Worker Protection (DCWP)，共31个真实公开字段；metadata于`2026-12-12T00:55:38.151510+00:00`取得，HTTP200、hash`sha256:31b719cb237d705cef4802a4d0d14d6f891b059e1965cb63c0e6a6203332a382`。

| 用途 | 本次真实字段 |
|---|---|
| 原许可/主体键 | `license_nbr`, `business_unique_id` |
| 法定名称/DBA | `business_name`, `dba_trade_name` |
| 许可行业/主体类型/状态 | `business_category`, `license_type`, `license_status` |
| 公开记录联系字段 | `contact_phone`；没有历史提示式的`ContactPhoneNumber`列 |
| 地点/辖区 | `address_building`, `address_street_name`, `address_borough`, `address_state`, `address_city`, `address_zip` |
| 单元 | `unit_type`, `apt_suite` |
| 许可日期 | `license_creation_date`为最初签发，`lic_expir_dd`为许可到期；均不是装修申请日或开业日 |

该源只覆盖需要DCWP许可的行业，不能当所有零售商名录。`business_name`可能是法人名称，也可能为个人姓名；`license_type`可为Premises或Individual，纯解析器不会把Individual许可的电话自动变成商业门店号码候选。

## OBSERVED：两个精确地址查询

依据现有私有manifest及原父页，分别对lead40/parent141、lead39/parent140查询固定`address_building + address_street_name + address_borough + NY state`，街道及楼号使用原字段字面值。23个选定字段、`license_nbr ASC`、每页上限100，无许可状态筛选、无30天或其它日期截断。

| Lead | UTC观察时间 | HTTP | 行数/完整分页 | 结果 |
|---|---|---:|---|---|
| 40 | 2026-12-12T00:57:02.869875+00:00 | 200 | 0/末页 | NOT_FOUND_IN_EXACT_ADDRESS_SCOPE |
| 39 | 2026-12-12T00:57:20.412769+00:00 | 200 | 0/末页 | NOT_FOUND_IN_EXACT_ADDRESS_SCOPE |

两份响应均为真实空数组，hash`sha256:37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570`。查询URL含原地址，仅留私有清单；安全报告只给query hash、字段和计数。没有用另一街道、单元、模糊缩写或同楼其它商户替代匹配。无行不代表没有商家，也不证明没有电话或没有其它许可。

实际6次GET（robots、目录API、metadata、条款、两地址），预算8；browse拒绝发生在HTTP前，不计已读目录页。本轮未访问DOB被拒域，未改变其原件DETAIL/CONTACTS/ATTACHMENTS的NOT_RUN状态。

## OUR DESIGN：最小可复用字段程序

新增`nyc_dcwp_license_fields.py`仅按当前已核字段提取。地点须匹配原楼号/街道/borough/NY；分数地址标点不剥除，不能把`100-1`与`1001`混同。明确单元冲突或目标单元未证明不产联系方式候选；未提供目标单元时明确`ADDRESS_MATCH_UNIT_NOT_PROVEN`。

仅Premises类型、有字面名称和有效字面`contact_phone`时可形成`SOURCE_LICENSE_CONTACT`研究候选；来源方法始终`EXTERNAL_MULTISOURCE`、`CANDIDATE_NOT_VERIFIED`、suppression UNASSESSED，当前租户/采购/可达/供应商UNKNOWN，不归属owner、不发布、不计算置信度。历史或Expired许可原样保存，可作研究证据，不被改写为当前经营或本次入驻。WhatsApp/LinkedIn仍NOT_RUN。

本次真实地址查询无行，程序没有制造任何商家或电话候选。其“可以解析固定字段”与“已找到当前租户/联系人”分开。

## 验证、私有产物及限制

- 测试先运行exit1（模块不存在），再加最小实现；`python3 -m unittest discover -s scripts/contacts -p test_nyc_dcwp_license_fields.py` exit0，9项合成合同通过，覆盖历史日期、原字段名、错址/行政区/州/分数地址、单元冲突、个人许可、假电话及不得升owner。
- `python3 .scratch/discovery-task-150/nyc-dcwp-identity-20261212.verify.py` exit0，逐项核对目录/metadata/hash、原manifest和精确查询、末页及私有0700/0600权限。
- `git diff --check -- scripts/contacts/nyc_dcwp_license_fields.py scripts/contacts/test_nyc_dcwp_license_fields.py` exit0。
- `python3 -m unittest discover -s scripts/contacts -p 'test_*.py'` exit0，当前全contacts 524项通过。
- [安全JSON](nyc-dcwp-identity-20261212.json)包含31字段投影、UTC/hash/计数；原姓名、号码、地址值不进报告、源码、fixture或stdout。
- `private/discovery-contact-review-20261205/nyc-dcwp-identity-20261212/source-candidate.private.json`是root待审的新源候选，不是已入库来源。状态DISCOVERED/REVIEW_REQUIRED，autoExecute/publication关闭，须按dataset URL/原发布者去重后由root决定版本化登记。
- 当前条款HTML含隐藏状态值，保存前已脱敏；rawHash为`eede4ef4bf8346bd89aa83d985092a9e003f6eb8ce8f098e4e704f41d9e5d5ee`，storedHash为`2323240bbee816459e6faa3c305f870d2b0d512505f1d3d32f558c32ca9a81a5`，**rawProofReady=false**。不得将脱敏文件假称原始完整字节或直接供要求完整原件的归档器使用。licenseId为空也不解释为开放许可或营销许可。

下一动作owner root：审查候选来源、字段映射与许可，登记时保持受限行业覆盖和两条真实未匹配结果；后续有匹配也先保存候选，再验证当前租户及独立证据。本轮无独立联系人佐证、无外联许可提升。
