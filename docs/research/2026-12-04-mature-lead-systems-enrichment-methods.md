# 成熟系统的分层联系人补全：Clay 与 Openmart

核验日期：2026-12-04。支持[美国门店有效联系人来源计划](https://chatgpt.com/space/page_a79de0efea1c8191bdac3e8e731d6b98)。本轮仅核验官方公开机制，不开户、不调用联系人 API、不购买、不采集真实人物记录、不执行外联，不改产品。

证据标签：**OBSERVED / 已观察**为官方文档确有表述，不代表本项目已独立测得其效果；**INFERRED / 研究判断**为从机制得出的判断；**OUR DESIGN / 我们的建议**仍为待评审方案。

## Clay：先研究企业和人物，再顺序查询资料商

**OBSERVED：** Clay 的官方本地门店 playbook 分四步：从 Google Maps 识别商户及官网，Claygent 研究官网/Maps/Yelp 资料，识别人物及 LinkedIn 链接，再通过 waterfall 补全和验证工作邮箱。公开检索结果可读到该官方正文；本轮直接打开 Clay University 对应页面返回抓取错误，保留这一访问限制。[官方本地商户 playbook](https://university.clay.com/fr/claybooks/find-research-and-enrich-local-businesses-using-google-maps-and-clay)

**OBSERVED：** Waterfall 官方页说明用姓名＋公司域名顺序查询多个数据商，找到有效匹配后停止。工作邮箱和电话是不同的补全步骤，列举 Hunter、People Data Labs、Apollo 等外部提供者；Claygent 网站研究与资料商查询是不同能力。[Clay Waterfall](https://www.clay.com/waterfall-enrichment)

**INFERRED：** Clay 的关键是编排不同来源、组织匹配和控制查询顺序。不能把它描述为模型知道联系人电话；它也不是免费复制商业底库的办法。供应商网页的覆盖率增益不代表 SignFlow 的新开业样本命中率。供应商整合某网站，不自动授予 SignFlow 相同的抓取、存储或 CSV 导出权限。

## Openmart：本地企业发现与人物搜索是两次独立任务

**OBSERVED：** 官方 FAQ 称本地企业资料来自公开记录，经多源核验并按月刷新，持续加入新企业。但该 FAQ 不逐项披露每个人物邮箱/号码的原始来源、具体数据合作方和实际人工拨通结果；不能把其“验证”或合规宣传等同于逐条独立实测。[Openmart FAQ](https://www.openmart.com/faqs)

**OBSERVED：** 官方 API 教程明确：企业搜索和人物 API 不会自动连接。企业搜索得到域名和名称；调用方去重后，按目标职位发起 `find_people` 后台任务；用 `tracking_id` 挂回原商户。结果可以包含姓名、职位、LinkedIn URL、邮箱验证标记及电话有效性/线路类型/置信等级。[Openmart 企业到人物工作流](https://app.openmart.com/api-docs/search-to-owner-contacts)

**OBSERVED：** 同一教程明确：任务完成仍可能没有人物、仅邮箱或仅电话；补全按公司域名匹配，同域名的多家门店可能得到组织级 owner/decision maker，而不是每家门店各自的负责人。该边界尤其影响连锁和加盟店，不能把总部联系人直接归给所有分店。

**OBSERVED：** 入门流程把 company enrichment、known contact enrichment、按职位查找 employee contacts 分开，支持先选公司再请求 owner/CEO 等角色及邮箱/电话字段。[Openmart 入门说明](https://www.openmart.com/product-tutorials/onboarding)

**INFERRED：** 它比单一地址电话目录更接近本项目关注的本地店主，但这只是候选能力判断。尚未用 SignFlow 的独立店/加盟店样本测试，也没有证明 owner 对本单招牌有供应商选择权。

**OUR DESIGN：** Openmart 先加入商业比较名单，不直接接入。FAQ 的免费搜索额度不等于同数量的免费 owner 电话、邮箱、API 或再分发权。本轮预算仍只验证已获准的免费来源；若未来测试其产品，先明确实际可用额度、数据字段、调用成本，以及 Seller 端展示与导出的许可。

## 对 SignFlow 联系人计划的具体修正

**OUR DESIGN：** 将匹配流程明确为：当前门店与经营实体 → 官网/官方社媒 → 具名且相关的人物 → 人物商务联系方式 → 来源、时效和用途核验。地图/许可只承担其中部分输入，不再把某一个地图目录是否命中设为访问全部其他来源的前提。

| 层次       | 要解决的问题                           | 可核查输出                                        | 不能冒充的结果                            |
| ---------- | -------------------------------------- | ------------------------------------------------- | ----------------------------------------- |
| 商户身份   | 许可地址目前对应谁，是否旧租户或多租户 | 门店/经营实体/地址或单元号的来源证据              | 同址企业自动视为目标门店                  |
| 人物角色   | 谁实际经营或负责该地点/区域            | 人名、当前公司、角色及其原始发布依据              | 申请人、代办、施工方自动视为采购人        |
| 联系渠道   | 该渠道属于谁、可如何商务联系           | 人物直达业务渠道或门店共享渠道，分别保存          | 总机、品牌总部、官方社媒统一冒充个人直达  |
| 验证与时效 | 来源何时观察，验证具体指什么           | 公开页面、发布/观察时间、供应商验证状态；未知单列 | 邮箱有效或电话有效等于已获采购权/同意联系 |
| 本单权限   | 谁能选供应商，是否已有供应商           | 尚待对方确认，独立保存                            | 仅凭 Owner/CEO 职位宣布可采购             |

**INFERRED：** 成熟系统的共同优势来自长期维护的商户/公司/人物底库、多源匹配与补核，而不是发现许可时才临时从零寻找一列电话。新开业尚未有官网或公开具名资料时，免费公开链路可以真实返回缺失，不能由 AI 生成姓名、号码或“已确认采购人”。

## 验证与限制

- 已核验上述官方 API/FAQ/产品机制说明，未以广告中的准确率作为本项目验收数据。
- Clay 本地 playbook 本轮只取得官方搜索索引正文；直接页面打开失败，限制如上保留。
- 未测试实际覆盖率、号码可达性、当前职位、本单采购权或付费产品数据质量。
- 所有实现建议留在同一联系人来源计划中评审；不启动 Phase 2 跟进功能。

本轮文档检查：三个 `mature-lead-systems-*` 研究文件的 Prettier check 退出 0。全仓 `git diff --check` 退出 2，报已有 `apps/web/app/settings/organization-surveyor-roster.tsx:172` 文件末尾空行；该产品文件不属于本轮，未修改，不能据此声称全仓检查通过。研究结论及主计划新增链接均已从 Pages 读回核对。
