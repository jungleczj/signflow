# 许可原字段与补充来源 · 2026-12-13

OBSERVED · 依据第一阶段 Discover＋Contacts 合同，本次无 UI 改动，无外联、AI、项目、身份或租户写入。原始材料仅在权限受限的本地原件目录及 Supabase 私有档案。以下数字为共享研究层，不含工作区可见性判断。

| 核验范围 | 实测结果 | 仍待核实 |
| --- | --- | --- |
| [洛杉矶装修申请](https://data.lacity.org/d/gwh9-jnip) 两版共六页 | 326 的 17 条与 332 的 7 条均按原始响应、许可编号、日期、地址及单元校验。37 列元数据没有专用联系字段。所选行的用途与工程说明没有可提取的明确联系方式。原件中的 5-5-5 许可编号及单独的地址符号不能作为电话或邮箱。 | 申请详情、联系人栏、公开附件仍未查完 |
| [洛杉矶营业登记](./la-location-20261212.md) | 17 条中 16 条晚于登记库更新日。1 条历史同址登记缺少本次入驻和行业印证，4 条有歧义，12 条本次未匹配 | 资料刷新后按原申请复核，未采纳联系人 |
| [新奥尔良签发表](https://data.nola.gov/d/rcm3-fn58) | 3 个装修申请号均未匹配。已保留原 HTTP 200 空数组和对应检查记录 | [先前详情](./nola-primary-three-20261210.md)的 2 个承包商姓名没有可入库原件证明，1 份 PDF 未完整下载 |
| [芝加哥补充查询](./next-city-20261212.md) | 当前窗仅已签发的装修关键词集合为 4，命中门店规则 0。历史对照有 1 条及 7 个具名字段 | 在审覆盖、角色和采购权均不能推断 |
| [社媒复核](./business-social-20261212.verified.json) | 两家原有商务电话对应的 4 份官网快照均未找到公开 WhatsApp 或 LinkedIn 企业链接 | 未在平台直接检索，账号存在性未知 |

OUR DESIGN · 数据库仅新增共享研究记录。新奥尔良 1 份快照与 3 条签发表搜索，洛杉矶 24 条仅针对已读原字段的搜索。使用原观察时间、原记录主键和确定性幂等键，保留许可角色、外部交叉验证、采购权、组织禁止联系及未执行字段的边界。两组均按原命令再次执行，零新增，独立只读回查通过。洛杉矶下一次读取已核目标生成 0 条新增请求。原始 SQL 渲染器和脱敏预检查询分离，复核新 SQL 及影响范围后才可在唯一项目执行。

OBSERVED · 截至 UTC 12 月 13 日回读，近 30 天共 37 条，至少一次已记录查询的商机由 21 条增至 37 条。包括失败和只读单表字段，不能用这个数代表已查完。电话关联 9 条、独立号码 8 个、确认采购电话 0。没有新增真实联系人。详见[洛杉矶回读](./la-application-review-20261213.actual.json)、[新奥尔良回读](./nola-origin-20261212.actual.json)。

## 重放

在仓库根目录以 python3 -B 运行下列脚本，结果与同前缀 JSON 逐字节比较均退出 0。原件缺失时校验会阻断，不会自动抓取或写入。芝加哥两窗按上表链接的命令重放，均退出 0。

- .scratch/discovery-task-150/la-application-review-20261213.verify.py
- .scratch/discovery-task-150/nola-origin-20261212.verify.py
- .scratch/discovery-task-150/la-location-20261212.verify.py
- .scratch/discovery-task-150/business-social-20261212.replay.py

运行 PYTHONPATH=scripts/contacts python3 -B -m unittest test_nola_permit_roles test_business_social_review test_la_location_lookup test_la_application_review test_next_city_application test_chicago_storefront 共 44 项退出 0。并行工作区 python3 -B -m unittest discover -s scripts/contacts -p 'test_*.py' 共 611 项退出 0，包含正在独立验证的 Portland 包。node scripts/verify-workspace.mjs 退出 0。原始回放目录 private/discovery-contact-review-20261205/incremental-refresh-20261212 内的 cohort-1213-final-tests.log 与 cohort-1213-final-workspace.log 只在本地保留。

后续由 Discovery 负责核实仍未读取的城市原件面，补充有明确采集权限的固定来源和多源角色证据。阶段验收未完成。
