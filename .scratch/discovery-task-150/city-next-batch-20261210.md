# Task150 城市下一批次本地审计

OBSERVED：以 `source-config-final-20261210.json`（08:29 UTC、199来源版本）与 `city-readiness-final-20261210.queue.json` 为准，本地逐字段重建队列完全一致：**101地区、170作业、5个申请扫描作业**。101地区为51州/DC＋49城市＋1县；不代表全国所有地方辖区。此文件是证据和下一步建议，不是第二份任务台账。

本包仅写 `city-next-batch-20261210.*`；网络、DB、Git、共享源码、台账操作均0。完整来源版本、原配方、日期字段、jobKey、输入hash及下一动作见 [安全JSON](./city-next-batch-20261210.json)。未输出联系人值。

## 五个实际 SCAN_APPLICATIONS

全部为 `REVIEW`，并非 `ACTIVE`；窗口为 **2026-11-11含～2026-12-11不含**。旧结果不能证明当前窗口或新来源版本。

| 当前来源               | 原始日期／可复用连接器                       | 已观察读取与未闭合边界                                                                                                                                                            |
| ---------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Austin **330/v2**      | `applied_date`，PR申请日；Socrata            | 旧真实复跑190行/9候选。独立CONTACT **339/v2** 已有单目标4条原件联系渠道及幂等回执；不代表所有候选。330无primary配方，原件字段选择/绑定仍需接入。                                  |
| Los Angeles **332/v2** | `submitted_date`，提交日；Socrata            | 旧真实复跑260/17；配置注明源更新到11-28。feed没有原件联系人/详情链接，LA解析器存在但DB无primary配方。原件入口/Contacts/附件是尚未执行的合同研究，不能报成无联系人。               |
| New Orleans **335/v1** | `application_submitted`，提交名义日；Socrata | **当前窗口56/3、2请求、完整**。此前另一窗口56/4须分别保留。已有一历史目标的两张实际OneStop原页可离线提取角色；DB无primary配方，通用transport也未支持其正常公开搜索/已发布跳转链。 |
| Fargo **338/v4**       | `Filed`，名义日；公开HTML表                  | 旧 **v3** 真实复跑12/1；不能标为v4实读。v4已有primary配方，单目标原件2渠道及精确归档证明。仅开放商业审查报告，非全市申请全集；招牌范围仍NOT_CHECKED。                             |
| Seattle **325/v3**     | `applieddate`，完整申请受理日；Socrata       | 旧真实复跑67/3。3目标API contractor字段确为空，不能替代原件检查。原件另origin的robots302到Portal，规则UNAVAILABLE，详情/Contacts/附件全部NOT_RUN。                                |

各来源的 `issue_date`、`refresh_time`、抓取时间均不能刷新装修申请时效。所有原件角色直接保留，不打联系人置信度；采购权、可达性与供应商状态保持UNKNOWN。

## 先做的本地批次

OUR DESIGN：主代理继续持有共享解析器、配方、归档边界、台账和Git；本包不抢文件所有权。

1. **NOLA原页重放与配方提案**：用已保存、hash绑定的PrmtView/LicView两页驱动既有 `NOLA_PERMIT/NOLA_LICENSE` 解析器，保留租户/申请人、物业、Legal Entity与Trade Name的原始角色。缺联系方式不虚构。家具陈设型办公室转零售只证明实体/用途变化，实际施工与招牌需求需另复审；历史原件回补不套30天截断。当前56/3扫描已完成，无需为重建计数再GET。
2. **Fargo既有路径复用**：以真实公开project anchor、实际捕获版本和回执组装限定manifest，复用当前primary runner；精确校验记录/地址/unit/原始hash/表面状态。不得把v3捕获改标v4，也不得把两条渠道改称买方。
3. **Nashville离线合同准备**：通用FeatureServer扫描器已存在，已有 `nashville_storefront.py`；补的是Date_Entered＋Permit\_\_游标/映射与统一RULES/REVIEWERS接入。但当前 **299/v2为PAUSED**，更有遗漏的robots403门，不能立刻执行。

未来若另外分配允许的公开读取，优先 **Austin330/v2＋Fargo338/v4** 两个独立origin、总预算8；历史请求数为3＋2，不保证今天仍够。达到预算必须保留PARTIAL_BUDGET。LA、Seattle申请API仍有可跑配方；Seattle原件门户另受阻。CLI精确参数模板在JSON，本轮没有执行。

## 适配缺口与真实阻断

- **队列外遗漏的Nashville门**：原 `task150-source-probe/robots-manifest.json` 第79项是2026-12-06 `services2.arcgis.com/robots.txt` **403**，11字节原响应hash已本地核验。final access sidecar没有该origin；后来metadata/record200不消除访问规则缺口。先解决允许访问证据和PAUSED，再审查新版本，不能只补scanRecipe。
- **SLC321/v2**：PAUSED＋REVIEW_REQUIRED，robots TLS失败且无HTTP响应；现通用ARCGIS配方只接受FeatureServer路径，不接受MapServer。需要可读/许可证据和小型适配两道门；不能称作已禁爬，也不能仅改正则便运行。
- **Accela Denver14、Boise29、Louisville41/v1**：可复用已有 `accela_public_fields/search` 逻辑，但各源尚无机器endpoint/配方且许可待审。必须观察各自正常表单、类型选项、日期语义与分页。Omaha62/v1搜索可读，真实详情**403后终止**；只读10/45、Date语义未定、脱敏快照不构成原始字节证明，不重跑或换cookie/参数绕过。
- **Boston50/v1、CompassKC58/v1、services1.arcgis.com**：沿用已有403停止证据。Kansas公开CPD **340/v1** 是独立来源，但最新AppliedDate为2025-05-09，仍DISCOVERED/不可激活；新配方不能解决陈旧。
- **NYC331/v3**：配方已有，实际503是恢复门而非适配缺口；不作空结果或不断重试。Phoenix6、Chicago32、Portland84及Delaware18的缺配方项还含许可/路径/记录合同未核，不能一概标成技术封锁。

`city_readiness.py`只保存聚合计数与原响应，不输出candidate facts；`run_discovery.py`才保存私有candidate-facts。两者均未持久推进增量检查点或写归档。联系人、同址同unit招牌覆盖、动态联系人来源登记仍是后续独立验收门，不能用5个scan作业代替完整任务150。

## 本次验证

`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/city-next-batch-20261210.audit.py` → **exit0**：重建队列一致、五组精确id/version、9项review缺口、遗漏robots403原始hash、安全JSON回读通过。脚本可本地重跑；输入/队列不一致或既有报告内容不同会停止；源码hash保留供审查。零网络/DB/Git，不声称新城市实测或全国完成。

`pnpm exec prettier --check .scratch/discovery-task-150/city-next-batch-20261210.md .scratch/discovery-task-150/city-next-batch-20261210.json` 在初次格式提示后，仅对本包两文件运行格式化；当前检查exit0。Python AST、行尾空白、末尾换行及公开邮箱模式检查均通过；未运行网络或业务测试。
