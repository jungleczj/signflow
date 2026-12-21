# NYC DOHMH 餐饮身份源适用性 — 2026-12-12

本次按lead40 → lead39顺序核验既有真实装修原件，先决定是否应查询餐饮卫生登记。无新台账、共享代码、DB、Git或UI修改；未新增解析器。

## OBSERVED：原件范围

两条父申请均来自实际HTTP200的source331/v3原页，hash为`sha256:0402999d8ebf200a4755d1c819b3783348ef74507703dcab583109b2ac183654`。逐条复核了完整页hash、唯一job行与私有manifest绑定；当前原角色补读源仍是345/v4，未把旧页改标为v4抓取。

| Lead / 父记录 | 原件中观察到的用途类别词 | 既有确定性规则的用途标签 | 原scope SHA256 |
|---|---|---|---|
| 40 / 141 | retail、office | New retail store tenant interior renovation | `8245269ef2e0d1da2bbb3d9ba0808194cb13f2e77e40a50c9e9115828f1f47e4` |
| 39 / 140 | retail、storefront | Retail storefront replacement | `c55e250af76a1bcc7a499e3119dbfc4f3b5bee5d3340439a210e9f8dee9310a8` |

原文检查没有restaurant、coffee、cafe、bakery、deli、food、kitchen、cooking、bar或grocery用途词；既有`nyc-initial-storefront-v2`规则同样只给出上述零售用途。类别词是OBSERVED原文字段；用途标签是既有确定性实现的OUR DESIGN，不把它写成第三方观察。

## OUR DESIGN：不强行匹配餐饮登记

对本轮已经观察的两个零售工程，尚无餐饮用途证据，因此候选DOHMH `43nn-pn8j`餐饮检查数据集本轮状态为`NOT_RUN_SCOPE_NOT_RESTAURANT_EVIDENCED`。按本次授权“不适用则报告”的门，没有进行robots、metadata或地址查询，网络请求0/预算8，新增商家/电话候选0。

这不是数据集`NOT_FOUND`，不是这两个地址从未有过餐厅的证明，也没有识别当前零售商。若同址有历史餐厅或多租户餐饮行，也不能据此把其名称或电话绑定为本次新租户。

如后续有明确当前餐饮用途证据，才重新进入已允许官方域名的robots/metadata与固定精确地址查询。任何DOHMH商家或电话仍按`EXTERNAL_MULTISOURCE`保留待核候选，须另核borough、街道、suite、当前租户和独立来源；不因政府源或同址将电话归属owner、采购人或可达号码。不把1900占位inspection_date当开业日期，不把检查时间当装修申请，也不对历史身份查询套30天截断。本轮未读取该数据集行，未制造任何日期事实。

既有两条原角色补读/归档已完成，每条3个原角色、固定23字段电话邮箱0；本轮未重复或否认其归档。DOB的DETAIL/CONTACTS/ATTACHMENTS仍NOT_RUN，之前公共入口robots403保持，不绕过、不称原件无联系人。当前租户、采购权限、可达性、供应商选择均UNKNOWN。

## 验证及下一动作

`python3 .scratch/discovery-task-150/nyc-health-identity-20261212.verify.py` exit0，验证原页hash/唯一行、source/lead/parent绑定、两个scope的类别词、既有分类结果和私有0700/0600权限。安全结果见[JSON](nyc-health-identity-20261212.json)，私有绑定hash证据在`private/discovery-contact-review-20261205/nyc-health-identity-20261212/scope-proof.private.json`，无姓名/号码进入源码、输出或报告。

Owner root。下一动作是为这两条零售工程选择经批准且适用的固定经营主体源，或在DOHMH研究中选择已有明确餐饮用途的lead；没有新用途证据时不为本两条进行餐饮电话硬匹配。
