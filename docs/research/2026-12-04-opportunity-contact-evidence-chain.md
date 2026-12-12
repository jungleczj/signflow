# 商机到联系人的规则与真实实例

2026-12-04，当前Discovery实现和真实数据核验。用户要求能逐项打开源头验证。本文区分OBSERVED（原始资料直接支持）、INFERRED（规则推断）和UNKNOWN（尚无依据）。不保存个人电话/邮箱/姓名，人员字段由用户在官方原页查看。

## 四层规则

| 层       | 当前依据                                                                                                                                 | 能证明                           | 不能证明                                               |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------ |
| 原始信号 | 固定免费政府源的原始record ID、URL、事件日期与raw hash；默认近30天                                                                       | 某时提交/签发/登记了具体事项     | 近期观察时间不等于近期发生；新许可不等于新门店         |
| 招牌需求 | Sign Permit及具体安装/更换描述为直接信号；店面、餐饮、tenant finish-out等商业装修仅是推断。剔除终结/安装完成招牌及纯机电/管道/屋顶等记录 | 有招牌工作，或存在相关装修线索   | 不证明预算、仍未采购、可服务范围或开业时间             |
| 门店匹配 | 具名商户、门牌/街道、城市/州/邮编及已有单元号一致；同址旧租户、模糊名称、多候选拒绝或保留未知                                            | 目录/官网所指门店可能与工程相同  | 同址企业、总部、物业不是该门店采购负责人               |
| 联系方式 | 原始发布源明确公布电话/邮箱/社媒，保留provider、record ID、URL、UTC观察时间/hash/许可；名字+当前公司角色另有依据                         | 有共享商户渠道或具名相关人物候选 | 号码可达、当前任职、个人直达、本单招牌采购权不互相替代 |

供应商状态独立：只有对方确认、明确有效的询价/招标或公开征集供应商才可支持“尚在选供应商”；没有承包商字段、联系人缺失、刚申请许可均不足。当前系统没有真实采购对话/招标验证，本次全部supplier selection UNKNOWN，不能以分数填补。

代码事实源：`packages/vertical-signage/src/opportunity-qualification.ts`、`apps/web/src/lib/sources/public-opportunity-service.ts`、`merchant-site-match.ts`、`contact-read-model.ts`。评分是确定性优先级，不是成交概率或已确认采购意向。源更新晚、历史许可证重新观察或同址重复均需继续核验。

## 实例一：实际批次的Starbucks目录候选

- [City of Austin 原始项目13812176](https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=13812176&%24select=project_id,permit_number,issue_date,permit_class,work_class,description,original_address1,original_city,original_zip)：2026-155759 EP，2026-12-01，Sign Permit，描述安装Starbucks槽型发光字，地址9722 GREAT HILLS TRL。
- [同址另一个项目13812180](https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=13812180&%24select=project_id,permit_number,issue_date,permit_class,work_class,description,original_address1,original_city,original_zip)：另一个安装记录，不能计为第二个独立采购人。
- [Starbucks官方门店入口](https://www.starbucks.com/store-locator/store/8362/)和[官方职位页](https://apply.starbucks.com/careers/job/481078421375-barista-store-06203-great-hills-trail-jollyville-9722-great-hills-trl-ste-380-austin-texas-united-states)提供该品牌地点线索；本轮自动官网第一方身份核验未通过，不能称已完成官方号码确认。
- OBSERVED：开放目录按名称、街道等得到该门店渠道候选。UNKNOWN：具体招牌采购人、供应商是否已选、门店是否需要更换招牌。已签发安装许可意味着可能已在执行，不能当作早期采购证明。

## 实例二：非星巴克门店Firehouse Subs Mueller

1. [Austin项目13784976原始记录](https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=13784976&%24select=project_id,permit_number,issue_date,permit_class,work_class,description,original_address1,original_city,original_zip)：2026-130778 EP，2026-11-10，Sign Permit，描述为Firehouse Subs安装内部发光槽型字；营业地点1200 BARBARA JORDAN BLVD UNIT 340。
2. [同址项目13784977](https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=13784977&%24select=project_id,permit_number,issue_date,permit_class,description,original_address1)：同店另一招牌记录，避免重复计算客户。
3. [TDLR TABS2026028404官方项目](https://www.tdlr.texas.gov/TABS/Projects/TABS2026028404)：项目名Firehouse Subs Mueller，同址Ste340；2026-08-20登记、Tenant Finish Out、费用由租户提供。页面分开PERSON FILING FORM、RAS、OWNER、TENANT、DESIGN FIRM。
4. OBSERVED：TENANT栏有具名租户和项目联系电话。用户可在原页直接核验；这比仅使用物业/设计师更相关。INFERRED：是项目相关租户候选。UNKNOWN：当前是否仍任该角色、是否选择招牌供应商、联系电话是否仍有效；没有实际联系验证。
5. 该TDLR路径是本轮人工针对店址追溯，尚非当前批量目录worker已实现的自动发现，不能伪装为自动化成果。预计完工日期也不证明实际已完工或实际开业。

## 实例三：Haraz Coffee House作为排除误判对照

[Austin原始项目13770069](https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=13770069&%24select=project_id,permit_number,issue_date,permit_class,work_class,description,original_address1,original_city,original_zip)：2026-117055 EP，2026-11-19，Sign Permit，明确有招牌工作。[品牌官网Texas locations](https://harazcoffeehouse.com/pages/texas-locations)列Austin为500 W Martin Luther King Jr Blvd Ste A，78701；许可邮编却是78705，开放目录也没有明确Suite A。严格匹配保留冲突，不能放宽成确定联系人。店已在官网列出，也不能直接声称新开业或未选供应商。

## 已发现的限制

本轮100目标只固定97条，原始施工列表并不保证全为合格店面。此前的活动场地和普通办公室不能用“找到了电话”冒充目标客户。来源数量增多只能提供更多候选，不能替代店址/角色/时效的交叉核验，也不能确保每家未开业小店已公开个人商务联系方式。
