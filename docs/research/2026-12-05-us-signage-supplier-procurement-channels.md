# 美国实体门店招牌供应商采购渠道与采购窗口

观察日期：2026-12-05（Asia/Shanghai）。状态：研究 IN_REVIEW；不代表 Discover 阶段验收。

## 本轮合同与并行预检

本轮独立回答：美国实体门店在哪里找招牌供应商，哪些公开事件能够支持“该采购范围仍接受竞争”。优先 Austin/Texas，再区分可通用流程与须逐州、逐市核验的规则。不注册账号、不付费、不联系任何人、不绕过访问控制。

已阅读既有[德州采购时点研究](2026-12-04-texas-signage-procurement-window.md)、[Discover 第一阶段合同](../exec-plans/active/2026-12-03-discovery-contacts-rollout.md)及其 continuation 合同。既有 Austin PR 2026-156125 与 2026-147857 只是早期候选；未匹配招牌许可不证明供应商未选。本文不重复搭建许可数据链路，不改变来源、资格或评分实现。

并行预检：主代理负责私营门店路径、Austin 交叉核验与本文；三个只读研究包分别负责公共采购、加盟/直营连锁、施工分包平台。研究包没有文件写权限，唯一汇合点为原始来源、状态日期和推断边界复核。无共享数据库、付费模型或外联副作用。只写本文，不修改 schema、数据库、UI、AGENTS.md 或父任务台账。本轮未收到编号需求，不新建任务台账、不套用逐编号提交。

证据约定：OBSERVED／已观察＝原始页面直接陈述；INFERRED／实现推断＝基于资料的有限推导；OUR DESIGN／我们的设计＝对 SignFlow 的建议。厂商流程证明其自身做法；论坛为未独立验证的经验；目录不等于订单，截止日期未来不独立证明公告仍开放。

## 核心判断

**INFERRED：不能把“政府网站上有工程记录”当成“店主在政府网站公开找招牌供应商”。** Austin 的装修/招牌许可是合规审查；公共采购网站则服务相应公共买方采购。普通私营门店可以直接向本地招牌公司询价、接受转介绍、委托总包，或遵从加盟/租约的采购约束。本轮没有找到普通 Austin 私营店主必须把招牌采购需求发布到政府官网的通用要求；这是限定法规和流程核验的结论，不是对全美所有合同、补助和特殊项目的否定。[Austin Sign Permits](https://www.austintexas.gov/development-services/sign-permits)、[Commercial Plan Review](https://www.austintexas.gov/development-services/commercial-plan-review)。公共采购规则和反例见下节。

**OBSERVED：存在公开可读的私营零售/餐饮施工询价。** Workman 的原始 planroom 正在展示 New Braunfels 的 First Cash Pawn 和 Slim Chickens 报价邀请，截止时间均晚于本次观察日，范围列有 signage。但第一例图纸把室内 ADA 标识与业主另供的外部招牌分开。这是一条比许可新鲜度更直接的采购线索，也说明只搜到“signage”仍不足以证明门头招牌采购开放。[Workman 原始项目板](https://workmancommercial.com/subcontractors/)。

**OUR DESIGN：SignFlow 应分开经营两类发现。** 一类是有明确范围、仍征报价的采购公告/分包包件；另一类是开店、入驻、装修、换牌的早期信号，采购状态保留未知。前者精确但不覆盖所有店主，后者更广但必须再核实买方和选商。不能用公共采购单量、目录数量或许可数量代替“仍可争取的门店订单数”。

## 分场景：谁选商、如何找商、能看到什么

以下概括为 INFERRED；所列具体文件内容为 OBSERVED。没有行业占比、全国统一时间分布或“所有店主”的断言。

| 场景                          | 找商与确定供应商的路径                                                                                                       | 应查渠道及真正的采购角色                                                                          | 公开信息和边界                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 独立门店直接采购              | 从搜索/地图/招牌公司官网、看中邻店招牌后的转介绍、设计师/房东建议形成候选；直接询价并比较方案、报价、现场条件，再签约/付订金 | 本地公司估价入口、店主明确求推荐/报价的原帖；买方是经营者或其获授权人员，不能只认物业名           | 私下报价没有法定公开截止日；只看到官网/商户总机看不到其私人询价。供应商已选仍须合同、订金、指定供应商说明或买方确认     |
| 加盟店                        | 先查该品牌 FDD Item 8、加盟协议/现行手册；可能强制指定、只限核准名单，也可能允许申请替代供应商                               | 品牌正式 supplier/design/construction 文件；加盟经营者可能付款，总部/采购合作社可能掌握名单或审批 | 有几个 approved vendors 不等于某店仍在比价；品牌视觉审批也不等于指定制作商。需分别判断设计、制作、运输、安装            |
| 直营连锁                      | 公司设施/建设/采购团队采购，可能使用框架供应商与全国项目管理公司，再分包本地安装                                             | 官方非转售供应商入口、真实门店/区域 RFQ、总包或主招牌商采购包                                     | 成为供应商只代表具备被考虑资格；门店经理、总部总机和申请入口都不等于本次有权下单的人                                    |
| 商场/地产开发商/总包代采      | 租约划分业主/租户范围；总包可邀请多家分包报价，也可在自己尚未中标时先取得预算                                                | 原始 GC planroom、ITB、responsibility matrix、图纸、补遗；联系人通常是估价团队，未必最终决策人    | GC Bidding、GC Awarded/Sub Bidding、某招牌包 Awarded 是不同事实。外立面 BY OWNER/BY OTHERS 时不能把 GC 邀价认作该包可投 |
| 政府、公共学校/大学、特别区   | 依买方类型、金额、资金来源和采购方式，采用公告竞争、有限询价、合作采购或适用例外                                             | 对应政府/学区/大学门户、Austin AFO、Texas ESBD、联邦 SAM；按公告指定采购官/采购部门沟通           | 公告可有范围、截止、答疑、补遗、评审与授标。不是每单都必须公开 RFP，也不是所有要求最低价；必须看该机关和该项目适用规则  |
| 获政府招牌/立面补助的私营门店 | 门店可能先取得几家报价，再申请补助；补助条款可要求比价、许可、开工前批准                                                     | EDC/议会议程、补助申请和附件；经营者/物业申请人身份与付款责任分别核查                             | 记录会出现在政府网上，但可能已经有优选报价。补助听证不是公开向招牌商征投标；补助批准也不是招牌合同授标                  |

## 独立门店：真实找商路径与可见性

OBSERVED：ISA 的 [Buying a Sign](https://signs.org/resources-training/signs101/buying-a-sign/) 建议从行业专业人员入手；其 [Signs 101](https://signs.org/resources-training/signs101/) 明确设计、制作、安装等专业人员共同参与。Texas Sign Association 官网链接到 [会员目录](https://tsa.memberclicks.net/tsa-member-directory)，但本次文本读取只得到 Loading，不能声称已取到完整目录。协会入口帮助买方找供应商，不能据此发现其会员客户的采购需求。

OBSERVED：[Austin Sign Co. 直接报价表](https://www.austinsignco.com/request-a-quote/) 询问产品、数量、尺寸、需要日期和文件，并列付款条件；[Hightech Signs](https://www.signsaustin.com/) 也接受客户直接提交项目估价。这些是供应商自己的收单入口，不是公开订单交易池。网页表单没有提交，本轮没有制造测试线索或向任何人询价。

OBSERVED：[Google Maps 官方帮助](https://support.google.com/maps/answer/4610185?hl=en) 支持按区域和商家类别搜索；[Yelp 官方帮助](https://www.yelp-support.com/article/How-do-I-message-a-business-or-request-a-quote?l=en_US) 说明用户可向商家发问并选择向其他商家发送竞争报价请求，功能取决于类别和商家启用情况。由此可确认“找本地商家→私信询价”的机制存在；本轮未在 Austin 招牌类别内执行询价，也没有核实当地招牌买方使用率。本轮未验证到可从搜索结果、地图和 Yelp 商家名单匿名批量读取买方需求的入口。

经验佐证：[2021年的历史讨论 How to choose a business sign maker](https://www.reddit.com/r/smallbusiness/comments/m1171x/how_to_choose_a_business_sign_maker/) 中，一名发帖者自述为汽车销售/维修店找外部招牌商；回复者描述向其他店主索取推荐、看作品并取得报价。**只证明这种求推荐和比价的叙述存在**；身份、地区与成交未独立核验。该帖是历史讨论，不是 2026-12-05 仍开放订单，也不是对转介绍渠道成功率的研究。Google/Yelp 的机制说明、厂商收单页、匿名帖子不能相加成行业占比。

INFERRED：对于 SignFlow，店主公开发布的具体“求制作/安装报价”原帖比单纯开店新闻更能支持采购意图；但公开帖子也可能已经解决。没有新近回复、有效截止或买方当前确认时，供应商状态继续未知。Facebook、Nextdoor、Reddit、商会网络可作为待验证路径，不能未经本地样本和访问许可就预设哪家覆盖最好。

## 公共采购：什么必须公开、到哪里查

本节为 OBSERVED 的 Texas 法条/机关流程核验，观察日为 2026-12-05；适用对象不可换成普通私营店主。**公开发布义务、选用何种采购方法、供应商准入，是三件事。**

| 采购主体           | 已核实的要求                                                                                                                                                                                                                                                                                                                        | 发现入口与限制                                                                                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Texas 州机构       | [Gov’t Code §2155.083](https://tcss.legis.texas.gov/resources/GV/htm/GV.2155.htm) 一般适用于超过 $25,000 的采购，要求 ESBD 公告内容/截止/官方联系人及授标或取消通知；有适用例外；本条明确不决定是否必须用竞标、竞争提案或其他方法                                                                                                   | [Texas ESBD](https://www.txsmartbuy.gov/esbd) 明示无需登录查看；可按机关、状态、商品分类、关键词、编号、日期筛选，含 pre-solicitation 和无招标授标。它不是全州私营门店采购平台，也不能默认覆盖每个地方机关全部采购 |
| Texas municipality | [LGC §252.021](https://tcss.legis.texas.gov/resources/LG/htm/LG.252.htm) 当前一般门槛为市政资金支出 **超过 $100,000**，可用法定竞争方式或 Ch.2269 方式；§252.022 列例外，home-rule charter 须另查。§252.041 的适用公告要求还包含报纸                                                                                                | 逐市采购官网及指定门户，不是普通招牌许可系统。旧资料常写 $50,000，不能当现行全州规则；也不能从州法门槛直接断言 Austin 本地政策已改为同数值                                                                         |
| Texas 公立学区     | [TEC §44.031](https://tcss.legis.texas.gov/resources/ED/htm/ED.44.htm) 当前一般为每12月累计 **$100,000 或以上**采购选法定最佳价值方法，包含 interlocal 等路径，施工另关联 Ch.2269。专业服务、应急等须看例外；[TEA 2026指南](https://tea.texas.gov/data-reports/financial-accountability/fasrg/fasrg20-module5.pdf) 还需结合资金条件 | [Austin ISD 当前采购入口](https://www.austinisd.org/cp/bids) 指向 Bonfire，说明需注册查看其招标并在报纸公告；本轮不注册。历史公开标书/授标仍可读。学校、大学、医院特别区不能互套同一法条                           |
| 联邦机构           | [SAM Contract Opportunities](https://sam.gov/opportunities) 收联邦 contracting offices 发布的预采购、采购、授标等信息                                                                                                                                                                                                               | 适用联邦设施等买方；公开搜索可研究，响应资格/文件权限按公告。不是普通 Austin 私营店主的强制发布站                                                                                                                  |

Austin 的 [官方采购入口](https://www.austintexas.gov/financial-services/solicitations) 和 [AFO](https://financeonline.austintexas.gov/afo/account_services/solicitation/solicitations.cfm) 提供 active/closed、响应/报价表和合同入口；本轮公开详情可免登录读取，提交响应的 vendor/account 条件须按具体标书。**投标人、plan holder、bid tab、评审建议、实际授标和执行合同分别取证。**

重要反例：Austin Reuse Warehouse 的 [IFQ Addendum 第3页](https://assets.austintexas.gov/financeonline/downloads/vc_files/IFQ_1500_DS1000/IFQ_1500_DS1000_IFQ_ADD_1_v1.pdf#page=3) 规定，符合条件时先邮件邀请认证供应商；报价不足才上 AFO。**INFERRED：即便公共买方的首次询价，也不能仅靠公开门户完整还原。** 该单是 IFQ，不能重命名为所有人均可参加的正式 RFP；具体范围、截止及历史状态见案例表。

### 门店补助为何不等于政府招标

OBSERVED：[Killeen Expanded Improvement Grant 申请指引](https://www.killeentexas.gov/DocumentCenter/View/11659/Expanded-Improvement-Grant-Application-PDF#page=3) 把 signage 列为可补助项目，并要求申请人提交多家报价；本轮仅获得官方搜索索引的内容，直读 PDF 失败，具体版本/现行资格需回原机关核验，不能直接用于实施。

更具体的历史案例是 Seagoville 的 Brockhouse Pit & Pantry。[2026-04-16 官方会议逐字稿](https://seagovilletx.new.swagit.com/videos/382588) 中，经营者说已取得三家报价，对某公司已有倾向，随后表达又不完全一致；[4/27市议会逐字稿](https://seagovilletx.new.swagit.com/videos/384091) 也说明先取得报价再申请50%招牌补助。两页直读失败，官方站点搜索索引可读；因此这里只作有访问限制的历史辅助证据，未核最终合同。**不能把“尚未安装”“等待补助批准”写成“尚未找商”，也不能把含糊表述写成确定未选或已签约。** 本轮没有从会议记录获得当前公开报价期限。

## 加盟与直营：核准名单、视觉审批、采购订单分别判断

OBSERVED：[FTC 消费者指南](https://www.ftc.gov/business-guidance/resources/consumers-guide-buying-franchise) 提醒检查 FDD Items 8/12 的采购限制；[FTC Franchise Rule Compliance Guide 第52—53印刷页](https://www.ftc.gov/system/files/documents/plain-language/bus70-franchise-rule-compliance-guide.pdf#page=62) 涵盖指定/核准供应商及替代商审批披露。这说明应逐品牌查合同，不能推断所有加盟店都必须总部统一制作，或都可自行选本地商。

| 正式文件/实例                                                                                                                                                                         | OBSERVED                                                                                                    | 对发现的含义                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [Burger King 采购合作社 RSI 官方介绍](https://www.rsiweb.com/Net/public/GeneralInformation/AboutRSI.aspx)                                                                             | BKC 保留供应商批准权；RSI 与获准商谈商业条件，设备/设施采购明确包含 signage；成员通过 eRedBook 查看采购资料 | 单店新开业不能自动算本地招牌商自由竞争订单；先核其资格与具体包件，不把店长当作可改供应商的人                                 |
| [National Franchisee Association Décor/Signage 名录](https://nfabk.org/business-directory/wpbdp_category/decor-signage-providers/)                                                    | 协会公开列供方；eRedBook 实际进入 secure login，本轮止于登录页                                              | 协会收录本身不等于 BKC 对某公司/产品当前核准；目录也没有某门店截止日/采购状态                                                |
| [Marriott 官方 2025 City Express FDD](https://www.hotel-development.marriott.com/ResourceFiles/fdd-document/2025-city-express-fdd-3-31-2025.pdf#page=58)，Item8，印刷p50/PDFp58       | 外部楼体招牌须从若干 approved sign vendors 采购，property signage 还须事先批准                              | 同一文件区分供应商资格与图稿批准；这是酒店加盟的正式示例，不可当所有零售加盟品牌的规则，也不证明2026名单未变                 |
| [Tire Pros 2025 FDD镜像](https://pub-22da695f2b6542a48e234bc59bc67d23.r2.dev/fdds/2025/Asphalt_Tire_Pros_Francorp__LLC_cmfed98wy01x91vbtft1cygb5.pdf#page=28)，Item11，印刷p19/PDFp28 | 该版称没有内外招牌核准供应商名单，加盟商可选本地商，订前须营销部门批准Logo                                  | 这是实体汽车服务店的相反合同实例。正文为原FDD、托管为第三方；没有核验2026现行合同，不能据此给当前 Tire Pros 门店打可采购标签 |
| [Walmart Service & Non-Resale](https://corporate.walmart.com/suppliers/apply-to-be-a-supplier/service-non-resale)                                                                     | 建设/设计等供应商可表达合作兴趣；获准只意味着有资格获得业务，不保证订单                                     | 公开入口是准入渠道，未列具体门店招牌 RFQ/截止/授标。直营连锁应找公司采购/设施/建设角色；本轮未提交申请                       |

房东审批也须与选商区分。[Simon 的原始物业标识准则](https://dev2business.simon-ops.com/assets/mall/236/TENANT_INFO/5%20-%20Architectural%20Criteria%20-%20Food%20Court.pdf#page=12) 规定租户提供安装门店标识、房东书面批准可见标识。**INFERRED：仅有房东审批人不能证明其采购招牌；要看租约的工作划分、该物业现行规则和实际委托。** 本例为旧版物业标准，不能推广为所有 Simon 物业的当前合同。

## 施工平台与免费可读渠道：确有门店工程，未必有门头订单

| 渠道                | OBSERVED／当前公开访问边界                                                                                                                                                                                                                                                                                                                                                    | 本轮适用判断                                                                                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GC自有公开 planroom | [Workman](https://workmancommercial.com/subcontractors/) 无账号可读项目、报价截止、估价入口和若干图纸                                                                                                                                                                                                                                                                         | 本轮最直接的 Texas 私营店铺施工询价；仍须拆分各招牌范围、GC竞标条件和授标状态                                                                                                                                                                                         |
| BuildingConnected   | [官方术语](https://support.buildingconnected.com/hc/en-us/articles/360035127233-BuildingConnected-Glossary-of-Terms)、[官方搜索限制](https://support.buildingconnected.com/hc/en-us/articles/360021597573-Can-I-view-or-search-for-all-open-bids-in-BuildingConnected)：免费 Bid Board 用于受邀项目管理/报价；主动搜索为付费 Bid Board Pro，Plan Room 仅含 GC标为public的项目 | 是 GC—分包商通道，不能作为免登录全国需求库。本轮未登录，不声称已读其具体 Austin 招牌订单                                                                                                                                                                              |
| PlanHub             | [官方价格/FAQ](https://planhub.com/pricing-subcontractors/) 提供免费profile、本地范围项目/直接邀请及付费 Premier；免费精确半径本次未核清                                                                                                                                                                                                                                      | [Dallas餐厅项目583936](https://planhub.com/construction-bids/583936-commercial-restaurant-dallas-texas/) 公开页列1,037平方英尺改造、GC Awarded/Sub Bidding、Signage、9/2/2026截止，说明不是只有政府/大型工程；该单已过期，完整收件人/文件需账户，不能算当前开放招牌包 |
| Dodge/Dodge One     | [官方Dodge Report说明](https://www.construction.com/what-is-the-dodge-report/)、[产品说明](https://www.construction.com/what-is-dodge-construction-network/) 明确报告/Plan Room属付费订阅，价格按组合询价                                                                                                                                                                     | 商业工程情报可覆盖零售/装修；未付费实测，Austin 招牌覆盖率、未选商比例和投入价值均未知                                                                                                                                                                                |
| ConstructConnect    | [Bid Center](https://www.constructconnect.com/products/bid-center) 免费管理受邀报价；[Project Intelligence定价](https://www.constructconnect.com/pricing) 为主动发现订阅；[另一官方入口](https://projects.constructconnect.com/about-project-intelligence) 还列每月有限免费项目/公司浏览                                                                                      | [Austin Restaurant Remodeling](https://projects.constructconnect.com/details/5493083-private-restaurant%26find_loc%3DTX-78701) 为历史私营餐厅，列Division10/Signage；地址/文件/联系人受限。页面模板同时出现Bidding Soon与Under Construction，不能取模板标签作当前状态 |
| Blue Book/ONETEAM   | [官方支持说明](https://www.thebluebook.com/products/oneteam/support/) 搜索索引说明受邀分包商可免费在私有portal读图纸、沟通和提交；直读失败，部分目录出现CAPTCHA，未绕过                                                                                                                                                                                                       | 供应商目录让GC找分包商；不是本轮已验证的免费公开买方订单搜索池。受邀免费不等于全量工程免费发现                                                                                                                                                                        |
| Yelp/Thumbtack      | Yelp 私下竞争询价机制见上文；Thumbtack [官方收费说明](https://info.thumbtack.com/servicetitan-thumbtack-case-study) 指向按lead收费，并非公开匿名招标库                                                                                                                                                                                                                        | 本轮未找到可免费匿名读取且能证明当前未成交的中小门店招牌请求池；供方资料/历史评价不足以证明当前需求。不能因这些平台服务小企业就认定适合免费批量发现                                                                                                                   |

不购买平台的理由是本轮先核免费可读样本；这不等于判定付费平台没有价值。广告中的全国项目总量、一次搜索命中、Signage工种标签都不能代替“匹配服务半径且该具体采购包尚可参与”的分母与正例。

## 可点击的真实需求：当前征价、历史、待核验分开

全部状态均为 **2026-12-05观察**。下列截止时间忠实保留原页；未注明时区的不擅自补 CT/UTC。没有发报价或联系采购人。

| 项目与原始链接                                                                                                                                                                                                    | 采购范围、截止/角色                                                                                                                                                                                                                                    | 本轮状态和供应商判断                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [First Cash Pawn，New Braunfels](https://workmancommercial.com/subcontractors/)，1193 Loop337                                                                                                                     | 原页邀请12/17/2026 2:00PM报价，GC Bidding，收件为GC估价团队                                                                                                                                                                                            | **当前页面征价、未来截止**；INFERRED：GC Bidding指向总包竞标阶段估价；实际授标条件未回读。门头选商未知                                             |
| [Slim Chickens，New Braunfels](https://workmancommercial.com/subcontractors/)，1395 I-H35                                                                                                                         | 原页邀请1/6/2027 2pm报价，GC Bidding；范围列signage                                                                                                                                                                                                    | **当前页面征价、未来截止**；主图纸读取失败，无法确认门头是否included/owner-supplied。不是已确认门头采购开放正例                                    |
| [Austin Reuse Warehouse IFQ1500 DS1000](https://financeonline.austintexas.gov/afo/account_services/solicitation/solicitation_details.cfm?sid=144817)                                                              | 9201 Metric新外牌制作安装和拆旧；10/29发布；[Addendum第一页](https://assets.austintexas.gov/financeonline/downloads/vc_files/IFQ_1500_DS1000/IFQ_1500_DS1000_IFQ_ADD_1_v1.pdf#page=1) 原文截止11/05/2026 **12:00 AM**，第2页指定邮件提交及授权问答角色 | **历史、官方Closed**；未核实中标。聚合器称11:59PM/eResponse，与原标书冲突，不采用聚合器截止或提交方式                                              |
| [Austin ISD 19RFP137 School Signage/Marquee Installations](https://www.austinisd.org/sites/default/files/dept/contract-procurement/docs/construction-projects-rfq/19RFP137/19RFP137%20Marquee%20Installation.pdf) | 7/10/2019 14:00截止，采购部门负责，拟多供方job-order服务                                                                                                                                                                                               | **历史已授标**；[官方授标页](https://www.austinisd.org/cp/bids/awards)列8/26/2019授予三家。框架无最低订单/排他保证，不能推成每个后续安装单均已下达 |
| [Angie’s Restaurant，Fort Worth](https://www.ldiline.com/projects/15482/details/angies-restaurant-fort-worth-tx)                                                                                                  | 约3,475平方英尺改造，11/19/2026 5pm截止，公开范围为signage coordination                                                                                                                                                                                | **历史、Bidding Closed**；协调不是招牌制作安装 RFQ，不能算当前招牌订单                                                                             |
| [TileBar，Austin](https://www.ldiline.com/projects/15424/details/tilebar-austin-tx)，624 N Lamar                                                                                                                  | 零售tenant finish-out，11/12/2026 5pm截止，公开scope没列明确招牌包                                                                                                                                                                                     | **历史、Bidding Closed**；证明Austin私营零售会用planroom，不能证明这单存在可投招牌制作包                                                           |
| Athens [RFP27-7203官方入口](https://www.athenstx.gov/bids.aspx?bidID=194)                                                                                                                                         | [导航聚合页](https://mondaybids.com/texas/rfp27-7203-wayfinding-sign-fabrication-engineering-coordination) 称12/29/2026 14:00CT；官方会议已证明前期需求                                                                                                | **原公告状态待核验**；原始详情失败，不称官方核实开放；不是普通店铺门头                                                                             |
| PCHD [2026-PCHD-RFP4官方OpenGov入口](https://procurement.opengov.com/portal/pchdtx/projects/325401)                                                                                                               | [导航聚合页](https://busybids.org/bids/tx/parker-county-hospital-district/ems-station-signage/) 称四个EMS站外部标识、12/30/2026中午截止                                                                                                                | **原公告状态待核验**；网页读取与浏览器尝试失败，聚合信息对提交方式也有冲突，不能算已核验开放；不采用页面模板中的bid owner/竞争者笔记               |

**FirstCash范围核验（OBSERVED）：** [建筑图PDF第4页AS1.3](https://workmancommercial.com/wp-content/uploads/2026/11/04-First-Cash-NB-Drawings-Architectural.pdf#page=4) 的10 14 00涉及室内建筑/ADA标识，承包商提供安装；[第11页A5.0](https://workmancommercial.com/wp-content/uploads/2026/11/04-First-Cash-NB-Drawings-Architectural.pdf#page=11) 将相关外部招牌归其他方并另行许可，第7/10页注明业主负责。因此室内标识有明确承包范围，且GC页面仍征价；该范围是否接受新增分包商尚未确认。外部品牌门头仍为UNKNOWN。完成的是原始PDF文本核验，截图接口失败，不声称视觉审图已通过。

Workman同页部分旧标题写已授予Workman，正文仍留GC Bidding；因此以上当前征价判定结合项目区段、未来截止和邀请文本，不只读状态标签。也没有人工确认某分包必然未预选。**本轮没有核实出“当前Austin市内、独立小店、明确外部门头招牌、仍向新供应商开放”的正例**；New Braunfels案例不能改写成Austin覆盖，这个缺口必须保留。

## 时间顺序：只给有证据的先后，不编平均天数

| 路径              | 有依据的相对顺序                                                                | 与装修申请的关系、时距限制                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 定制招牌全包      | 需求/现场调查→设计及报价→客户认可→合同/订金（视供应商）→招牌申请→批准→制作→安装 | Houston [1 Source Signs](https://1sourcesignstexas.com/our-process/) 明写收到合同、订金、申请资料才申报；[Signdealz Austin 流程](https://www.signdealz.com/custom-sign-company-austin-texas) 是设计报价获认可后申报；[FASTSIGNS 流程 PDF](https://www.fastsigns.com/sub/57918/documents/fs-ordering-process.pdf) 同样先报价/付款、图稿，再许可。仅为这些供应商流程，不能升级成法律统一要求 |
| 整店装修/总包采购 | 方案和预算→向 GC/分包询价→选 GC/分包→施工；部分招牌可能业主另行采购             | First Cash GC公开征价时提供具体图纸；Slim Chickens项目板有名为Approved Permit Plans的附件，但正文读取失败，批准状态待核验。没有证据支持“所有选商早于装修申请”的固定排序                                                                                                                                                                                                                    |
| 品牌指定/核准     | 先识别品牌采购约束→在许可范围内寻价/审批→具体订单                               | 成为核准商可能早于选址；某店是否实际下单仍未知。制作与本地安装可分阶段、分主体                                                                                                                                                                                                                                                                                                             |
| 公共采购          | 预算/概念或预公告→正式公告和答疑/补遗→截止→评审/谈判→授标/合同→履行             | [Athens 2026-10-08 议会原始纪要第4页](https://www.athenstx.gov/AgendaCenter/ViewFile/Minutes/_10082026-769#page=4) 记录已有招牌公司初步价格，后续仍拟发 RFP 获取正式报价：参与过前期设计/估价不能独自证明最终承包商已选                                                                                                                                                                    |

**INFERRED：第一次询价和招牌设计可能相互迭代，供应商确定也可能只针对某个范围。** 不能以一次设计图、一次政府提交或一个许可上的公司名判定整单锁定；同样不能因制作/安装可拆分，就默认每个已申报项目仍有剩余可采购范围。

本轮未取得 Austin 店主从首次询价到签约、从签约到装修 PR 或招牌 SB 的统计分布，统一时距为**未知**。厂商承诺的制作/交付时间、政府审查时长、RFP 公告期不等于采购窗口。即使文件写有工期，也仅用于对应项目/产品，不将其用于倒推“申请前 30 天都能找到买方”。

### 两条既有 Austin 候选应怎样处理

| 候选                                               | 本轮可支持的事实                                                                                                                                                                                                                                                          | 采购窗口结论                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 2026-156125 PR，4410 E William Cannon Dr，12/2申请 | 既有研究是办公室改餐厅候选；尚未可靠锁定本次租户。原查询和招牌反查范围在[首批研究报告](../../.scratch/austin-early-storefront-20261205/report.md)                                                                                                                         | UNKNOWN；不能把同址既有店、物业或施工申请人替代本次买方                            |
| 2026-147857 PR，1212 E7th Unit101，11/10申请       | 本轮重读 [TABS2027003554](https://www.tdlr.texas.gov/TABS/Projects/TABS2027003554)：Muse Coffee、同单元、私人资金装修、10/14注册、计划12/1开工；[10/16开店采访](https://whatnow.com/austin/restaurants/muse-coffee-plans-first-brick-and-mortar-cafe/) 佐证品牌和开店意向 | UNKNOWN；两个来源都未说招牌尚未选商。租户和物业角色可区分，采购权限/电话可达仍未知 |

Muse 案例的注册日期及报道页面标注日期都早于 PR 申请，说明应交叉找较早的开店/租户信号。但本轮没有当时抓取快照，不能把注册日期直接写成“系统当时已能看到”；更不能把两个日期之差当成可争取天数。官网 [Muse Coffee](https://www.brewedatmuse.com/) 本次工具可打开但没有可读正文，未以空正文新增经营或采购结论。未复制任何租户个人电话、邮箱或私人地址到本文。

## 对 SignFlow 发现规则的具体建议

以下全部为 **OUR DESIGN**，仅研究建议，未实施到数据库、连接器、UI或评分；延续第一阶段，不启动 Follow-ups。

### Austin/Texas 免费路径的优先次序

- **先验证具体采购包。** 在地方GC公开planroom和业主原始询价中，寻找明确门店、服务范围、报价接收角色、未来截止/当前征集和责任划分；以本轮FirstCash为最小可回读案例。仅有GC Bidding标签时，标为“按标签推断总包竞标阶段估价，实际授标条件待核验”；不能直接承诺订单。
- **独立店并行用早期信号找主体。** 延续PR→租户/DBA/TABS/官网和开店采访→买方角色的链路；本轮两条Austin候选继续UNKNOWN。明确求报价的公开原帖可提高采购意图证据等级，尚无本地有效正例时不凑数量。
- **公共采购单独处理。** 通过AFO/对应学区或大学门户/ESBD/SAM找相应买方，用招牌商品词及原始编号定位。排除手语服务、道路交通/机场标识等不匹配产品范围；公共项目仍可成为单独客群，但不能拿来证明“我们覆盖普通小店”。
- **加盟/直营先核控制权。** 查品牌正式采购体系、FDD/手册及租约，分清指定、核准多供方、本地可选、总部采购与未知。供方不具资格时，不因该店装修新鲜就排到可直接争取队列；若只剩本地安装包，必须有该包证据。
- **付费平台暂作研究导航。** 不注册不付费前，合法可读的原GC/业主页面优先；平台受邀免费、主动发现付费和有限免费浏览分别记录。以后是否试用应由可读项目分母、匹配招牌包数量和成本决定，本轮没有ROI结论。

### 每条记录至少要分别回答的事实

| 问题             | 应保留的可追溯事实                                                                                                                       | 防止的误判                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 谁买、谁有权选商 | 店名/经营实体与精确suite；业主/租户/总部/GC关系；设计审批者、付款签约者、准入审批者、报价接收者分别记录                                  | 联系到某个人、物业业主或GC estimator不等于找到最终采购人                     |
| 买什么、谁负责   | 门头、monument、室内ADA、导视、菜单、制作、运输、安装/电气分别列范围；responsibility matrix、owner-furnished、by others、NIC、替代品审批 | 一个Signage工种或建筑外观渲染不能代表全部范围都可投                          |
| 正在什么采购阶段 | 预预算/设计征询、GC竞标估价、GC中标后分包询价、具体包征价、评审、授标、合同、仅供应商准入；每项有独立证据                                | GC awarded不等于招牌包awarded；框架入围不等于具体订单                        |
| 是否仍接受新供方 | 原页明确征集、截止、时区、补遗、取消/延长、资格限制；状态冲突和最后核验时间                                                              | 未来日期、Closed、未查到award、旧页面GC Bidding都不能独自证明供应商未定      |
| 何时能被系统发现 | 事件日期、原页标注发布日期、首次真实观察UTC时间、后续版本；保留source key/ID/URL/raw hash/许可                                           | 用抓取日期刷新旧需求，或把注册事件日期冒充当时公开可得日期                   |
| 是否可以联系     | 公开商务来源、具体角色、来源许可和组织suppression；在获授权时由人确认需求/资格                                                           | 公开可读不授权群发或联系人采买；不猜邮箱、不用模板手机号、不把技术人员变买方 |

这些是建议核验维度，不要求立即扩物理列或新增独立状态机；稳定字段与原始 JSONB 的安排须复用既有[档案表合同](../technical/discovery-source-contact-archive.md)，另行审查后才能实施。新渠道先DISCOVERED→VERIFIED→ACTIVE；网页研究到入口只算已发现，不能声称已接通产品。

建议对外表述限定为“该来源截至某时仍征收某范围报价”“早期装修候选，采购状态未知”“已有技术参与方”“已截止，授标未知”等可核查事实。即使公告可响应，也不等于客观上完全没有优选供方；中标概率、联系人可达、采购权限和供方资格独立判定，不能合成一个伪置信百分比。

### 从 Texas 推广时：哪些通用，哪些重查

| 可复用的研究/处理流程                                                                                            | 必须逐州、逐城市/机关、逐品牌重查                                                                  |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 找原始需求→核具体范围和采购主体→核有效期/补遗→查授标/合同→保留未知；设计/制作/安装范围分开；主体与联系人角色分开 | 公共采购金额、累计口径、公告形式、允许采购方法、资金/补助要求与例外；不能把Texas的100k或25k套全国  |
| 对GC/业主原始planroom、平台和官方门户做来源登记、权限/条款检查、真实样本核验                                     | 对应城市的招牌申请人资格、建筑与电气许可关系、房东/历史区/特定商业区批准、公开数据更新/缺地址/延迟 |
| 免费公开、受邀账号、付费主动搜索三类访问边界分别记录；访问失败不当成无需求                                       | 当地GC公开项目板是否存在、工种含义/责任矩阵、品牌采购约束/供方名单版本、特定物业租约与招牌标准     |
| 用真实搜索分母和人工审核结果衡量哪个渠道更有效                                                                   | 城市/场景渠道成功率、店主渠道偏好、采购周期；当前没有可外推的数值                                  |

## 本轮不能下的结论与未闭合项

不能声称普通店主都在某政府站发招牌采购、所有门店都要三家比价、所有加盟都总部指定、所有连锁不接受本地商、Signage都指门头、招牌许可新鲜就尚未选商，或“装修申请前一个月”是全行业黄金窗口。没有任何来源支持这样的全量断言。

| 未闭合项                                              | Owner              | 影响                                         | 解除条件与下一验证动作                                                                                          |
| ----------------------------------------------------- | ------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Austin市内独立店、当前明确门头招牌开放采购正例        | 数据研究负责人     | 不能验收已找到该类真实买方                   | 在合法可读的本地原始RFQ/店主明确求报价原帖找到具体门店、范围和有效期，并核买方角色/当前状态；实际外联须另有授权 |
| 两条Austin PR的供方选择/实际采购权限                  | 数据研究负责人     | 两条仍只是早期候选，电话候选不等于买方完成   | 对各范围找到明确公开采购/合同事实，或在授权后获得买方确认；无证据继续UNKNOWN                                    |
| FirstCash外部招牌、Slim Chickens具体招牌责任/预选情况 | 施工渠道研究负责人 | 当前GC征价不能计成门头未选商                 | 复核最新responsibility matrix、RFI及补遗；只将已证实范围与准入条件作为可参与候选，不把BY OWNER当已签约          |
| PCHD/Athens未来截止公告的原始状态                     | 公共采购研究负责人 | 目前只能作导航候选，不计官方核验开放         | 重新读取原始详情及最新补遗/取消/授标；不得以转载数量替代原始核验                                                |
| Austin现行本地正式采购门槛/charter与州法关系          | 公共采购研究负责人 | 不能把现行州法数值直接写为Austin本地执行门槛 | 对照最新市采购政策/charter；旧市府演示不代替现行规则，具体项目仍按公告                                          |
| 2025品牌FDD与旧物业准则的当前适用性                   | 品牌渠道研究负责人 | 仅作规则差异的历史正式样本                   | 取得适用品牌、门店和年份的现行合同/手册及名单；无权限不补推断                                                   |
| 平台登录后覆盖/本地效率及采购时距分布                 | 产品/数据负责人    | 无法比较有效覆盖率、成交率和ROI              | 将来获授权后用真实样本和统一分母测量；当前不注册、不付费、不编行业占比                                          |

## 三方核对与交付验证

本轮为独立采购研究，没有可见UI改动：Vuely视觉对标不适用，也不把采购机制称为Vuely已观察行为。[既有第一阶段合同](../exec-plans/active/2026-12-03-discovery-contacts-rollout.md)要求具体门店、真实来源、联系人/采购窗口未知诚实呈现；本文的场景表、原始实例、日期/状态与不能下的结论逐项对应。两条既有PR没有升级合格买方，未知/访问限制没有被零结果或成功状态覆盖；未变更既有评分和运行实现。

执行记录：三个独立只读研究包回传公共采购、加盟/直营和施工平台证据；主代理再直接读取Texas三部现行法/ESBD、RSI、Walmart、Austin IFQ原页和附件、Workman项目板和FirstCash原PDF，复核了影响结论的关键事实。部分URL直接open失败，沿原页真实附件链接click可读；未绕过访问控制。原PDF文字读取和视觉截图是不同证据，未把截图失败写成通过。PCHD的浏览器打开超时，未继续重复尝试或登录。

独立只读案例复核进一步收紧了“小体量”、独立标识包征价、GC授标条件和批准图纸状态等表述；只将原页明确征价与图纸承包范围分别记录，不把组合推断升为已确认可接单。

2026-12-05 文档验证记录（产物均为本文）：

- `pnpm exec prettier --write docs/research/2026-12-05-us-signage-supplier-procurement-channels.md` 退出1：pnpm启动时触发环境依赖检查，出现npm registry网络失败和既有core-js构建脚本审批问题；没有通过修改依赖或批准脚本解决，也没有更改package.json、pnpm-lock.yaml或pnpm-workspace.yaml。改用仓库已安装的本地Prettier。
- `node_modules/.bin/prettier --write docs/research/2026-12-05-us-signage-supplier-procurement-channels.md` 退出0；同路径 `--check` 退出0，格式通过。
- `git diff --check -- docs/research/2026-12-05-us-signage-supplier-procurement-channels.md` 退出0；文件尚未跟踪，另以 `git diff --no-index --check /dev/null docs/research/2026-12-05-us-signage-supplier-procurement-channels.md` 检查新增全文，退出1表示新增文件存在差异、空白诊断输出0行；另用Python扫描尾随空格为0，未把该差异退出码当测试失败。
- inline Python读取本文的Markdown链接：71条，其中本地相对链接5条、缺失0；尾随空格0，邮箱模式0，前一轮美国电话模式0。只验证本地链接存在性，没有把外部链接全部声明为可访问；具体外部访问失败已在对应条目说明。
- 按请求核对独立店/加盟/直营/总包/公共采购、平台访问条件、当前与历史案例、时间顺序、Austin候选、推广边界和不能下的结论均有对应段落；只交付研究文件，无应用测试结论、生产写入或自动外联。

研究交付不等于Discover阶段DONE；人工阶段验收和上表商业证据缺口仍保留。本轮未编号，不创建本地任务提交或另建台账。
