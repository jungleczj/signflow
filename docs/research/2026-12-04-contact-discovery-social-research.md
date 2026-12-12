# 美国门店联系人来源调研：社媒渠道

核验日期：2026-12-04。服务于 [美国门店有效联系人来源计划](https://chatgpt.com/space/page_a79de0efea1c8191bdac3e8e731d6b98)，本文件只研究规划，不代表已取得 API 权限、匹配到真实采购人或已开通任何服务。范围为免费优先，同时比较付费能力与成本；Apollo 仍暂弃。

## 结论与适用边界

**INFERRED / 实现推断：社媒有价值，但不能用一个免费接口同时解决“找门店、找有权采购的人、取得其直线、自动冷联系”。** 应分别记录门店账号、明确公开的人员及角色、可达渠道和渠道使用条件。商户账号可能由老板、店员或代理运营；账号私信入口、公开总机和 Owner 职位都不证明本次招牌采购权限。

独立咖啡店、餐饮、美容、健身和精品零售可优先核对 Facebook/Instagram 商户账号、简介和开业帖；连锁、多店加盟商和开发中的商业项目可优先核对 LinkedIn 的现任运营、设施、采购或开发负责人。这是待样本验证的适配判断，不是已证明的命中率。WhatsApp 主要是已知渠道的建联与后续沟通；YouTube/TikTok/X 更适合补充开业、创办人和官网线索。

## 三层能力对照

下表的“自动”均以官方授权、审核、用途和限额满足为前提，不能把网页可见理解为允许爬取。所有事实为 **OBSERVED / 已观察官方文档**；最后一列是 **OUR DESIGN / 我们的规划建议**。

| 渠道          | 识别陌生门店或人                                                                   | 公开联系方式与角色                                                                                         | 自动外联边界                                                                           | 本项目位置                                                       |
| ------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Facebook Page | Pages Search 有关键词/地点字段；陌生 Page 公共访问受 PPMA/PPCA 审核约束            | 商户可公开网站、电话、邮箱、地址；通常是商户渠道，不公开等同老板身份                                       | Pages 读取权限不等于任意 Page/用户私信许可                                             | 独立店有价值；先确认销售线索用途能否获批                         |
| Instagram     | Business Discovery 读其他 Business/Creator，但先要知道 username                    | 可补简介、网站、媒体等；官方 IG User 公共字段表没有任意商户 email/phone 字段。App 联系按钮可由商家另行发布 | Instagram Messaging API 需对方先向授权专业账号发消息；不能由新发现 handle 自动发冷私信 | 官网→官方账号交叉核验、开业信号、公开联系按钮人工核对            |
| LinkedIn      | 站内人工可按公司/职位找人；Sales Navigator 筛选更强                                | 适合查现任角色；开放 API 的 email 是授权登录本人，不是任意员工邮箱                                         | 普通开发者无通用陌生人检索/群发权限；销售 API 需 SNAP 伙伴批准                         | 连锁/加盟经营公司等的人员角色研究；付费席位不等于 API 数据许可证 |
| Nextdoor      | 官方 Search API beta 有地理/关键词检索；Business Search reference 已存在           | Business 对象有商户电话、地址、claimed、营业状态和简介；没有已核实老板直线承诺                             | 读取/分享插件不是联系用户的许可                                                        | 值得申请核验；闭测、费用和商用联系人用途未确认                   |
| WhatsApp      | 官方 Business profile 文档用于管理自己的号码档案；没有已核实的通用陌生商户反查目录 | 已知官网/社媒公布的 WhatsApp 链接、号码或用户名可作为候选渠道                                              | 平台政策要求收件人提供号码/用户名并 opt-in；平台主动会话需获批模板                     | 后续沟通渠道，不作为全库联系人发现主源                           |
| TikTok        | Display API 读取授权用户；Research API 明确排除商业用户                            | 商户简介/视频可含官网或创办人线索，但不能承诺 API 返回陌生店电话号码                                       | Display 权限不能推出任意陌生人私信                                                     | 官网/商户已知账号的补充研究；不采用非商业 Research API           |
| YouTube       | Data API 支持关键词搜索频道/视频、读取说明文字                                     | 可得到频道名、简介、handle、视频信息；资源字段没有商务邮箱；商务邮箱仅在发布者提供时可经 About 页面查看    | 读取、评论和私信是不同能力；不把评论当冷联系替代接口                                   | 有开业/创办人视频时补线索，低优先级                              |
| X             | 官方 v2 有关键词 User Search 和 ID/username lookup                                 | 公共简介、位置、链接等，不是专门的手机号/邮箱数据库                                                        | 读账号权限和发送 DM 权限分开，仍有计费和账号条件                                       | 可作为付费信号/角色补充，不是免费首选                            |

## Facebook 与 Instagram：有公开商务字段，但有两道独立门

Facebook 官方 Pages Search 可返回 Page 名称、链接和实体地点。PPMA/PPCA 都要求 App Review 和 business verification；PPMA 的说明允许聚合公共 About 信息，PPCA 的说明用途为分析或展示帖子及互动。**INFERRED：销售联系人搜集能否符合批准用途仍需专项确认，不能假设审核一定通过。** 详情字段是否对目标 Page/token 返回，还需获批后的真实字段验证。[Pages Search](https://developers.facebook.com/documentation/pages-api/search-pages)、[PPMA](https://developers.facebook.com/documentation/development/features-reference/page-public-metadata-access)、[PPCA](https://developers.facebook.com/documentation/development/features-reference/page-public-content-access)

Facebook 商户页面确实可以由商家填写网站、邮箱、电话与地点；这说明公开资料可能存在，不保证字段齐全或是采购人直线。公开内容能力不等于获取 Page 管理员私人的联系方式。[Meta 商户 Page 设置说明](https://www.facebook.com/business/learn/video/create-facebook-page)

Instagram Business Discovery 以已知 username 查询其他专业账号；调用者自己的专业账号/令牌与权限需要就绪。IG User 公共字段有 biography、website、username 等，没有通用的商户 email/phone。商家可在 App 商务资料的联系选项填写电话、邮箱和位置，因此“人工能看到联系按钮”与“官方批量接口能取出它”必须分开写入产品合同。[Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery)、[IG User 字段](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user)、[Meta 商务资料说明](https://www.facebook.com/business/learn/lessons/setting-up-instagram-business-account)

Instagram Messaging 官方说明：对方先发消息后，应用才可回复；通常窗口为24小时，特定 Click-to-Direct 场景另有规定。人工在 App 能执行的动作不能自动推成 API 能执行的动作；新增账号发现也不自动授权发送。[Instagram Send Messages](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api)

Meta Content Library 虽有更广公开内容搜索，但资格限定于合格学术机构或以科学/公共利益研究为核心的非营利机构；不能用于这个商业获客系统。它的免费研究额度不是 SignFlow 的免费线索额度。[Meta Content Library 资格](https://developers.facebook.com/documentation/meta-content-library/get-access)

## LinkedIn：查采购相关职位有价值，开放 API 不能任意取人

LinkedIn 开放 `profile`/`email` 权限读取的是授权成员自身。销售相关 API 必须获准成为 SNAP 伙伴；Profile API 对其他成员受有限访问 API、隐私和存储约束，不能当作通用姓名/电话/邮箱查询接口。[API 准入](https://learn.microsoft.com/en-us/linkedin/shared/authentication/getting-access)、[Profile API](https://learn.microsoft.com/en-us/linkedin/shared/integrations/people/profile-api)

站内 Sales Navigator 可以按现任公司、现任职称、职能、资历、地理位置等过滤。**OUR DESIGN：** 连锁直营店查品牌区域运营/设施/采购/开发团队；加盟店先查实际加盟经营公司，再核对相关人员，不从品牌 CEO 推断当地门店采购权。[官方筛选定义](https://www.linkedin.com/help/sales-navigator/answer/a1468001/)

LinkedIn 明确禁止未授权爬取资料、自动下载联系人和机器人发消息。购买 Sales Navigator 席位、浏览器扩展或第三方抓取服务，不会自动取得这些权限。[禁止的软件和扩展](https://www.linkedin.com/help/linkedin/answer/a1341387)

## Nextdoor：应核验的地理商户来源

官方 Search API 说明是逐案批准的 beta，能按经纬度、半径、类别、关键词查公开内容，并给出近30天帖子范围。Business Search reference 列有地理查商户端点；Business 对象含 `phone_number`、完整商业地址、claimed、营业状态、简介和页面 URL。[Search API](https://developer.nextdoor.com/docs/overview-copy-1)、[Search Businesses](https://developer.nextdoor.com/reference/search-businesses)、[Business 对象](https://developer.nextdoor.com/reference/displaying-data-types)

**未解决：** Overview 仍将 Business Pages 标为 coming soon，而 reference 已有接口；地域页仍称 closed beta。没有实际 token 验证，不知道商户查询是否已向新伙伴开放、是否允许本用途或如何计费。Share Plugin 无需审核仅说明分享能力开放，不能据此宣称商户读取开放。[可用性与地区](https://developer.nextdoor.com/reference/sharing-availability)

**OUR DESIGN：** 在确定开发前，向 Nextdoor 确认 US 商户检索、商用联系人用途、电话字段、存储/导出许可、配额、价格与新伙伴准入；本轮不提交申请、不发送咨询。若仅允许内容展示，其价值是近期信号佐证而非联系人数据源。

## WhatsApp、TikTok、YouTube 与 X 的具体用处

WhatsApp Business profile API 管理的是自己的业务号码档案，不提供已证实的陌生门店目录。官网主动公布的 WhatsApp 链接可帮助确认业务渠道；官方 click-to-chat 仍以已知联系信息为前提。公开号码不自动满足 Business Messaging 的 opt-in 条件。[Business profiles](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-profiles)、[Click to chat](https://faq.whatsapp.com/5913398998672934)、[Messaging Policy](https://whatsappbusiness.com/policy/)

TikTok Display API 要经过 Login Kit/产品批准并由用户授权后读取其 profile/videos；Research API 的 FAQ 明确说商业用户不符合资格。**INFERRED：** 新店账号视频、开业自述可以作为人工研究线索，但无法由此承诺可免费自动查询所有陌生商户联系人。[Display 授权流程](https://developers.tiktok.com/docs/en/display-api-get-started)、[Research FAQ](https://developers.tiktok.com/docs/en/research-api-faq/)

YouTube 的搜索与频道读取可查发布者说明和频道身份。商务询价邮箱只有频道主填写后才可在 About 页面按官方流程查看；Data API channel 资源没有该邮箱字段。遇到登录/验证步骤保留人工入口，不设计绕过流程。[搜索](https://developers.google.com/youtube/data/reference/rest/v3/search/list)、[Channel 字段](https://developers.google.com/youtube/data/reference/rest/v3/channels)、[商务邮箱说明](https://support.google.com/youtube/answer/57955?hl=en)

X 的关键词 User Search 支持姓名、username 和 bio 查询；用户读取可带公共资料字段。**INFERRED：** 可发现创办人自述或新店帖子，不能从一个写着 Founder 的账号直接推出当地招牌采购权。若简介公开了业务联系渠道仍要保留原文来源和商户归属，不能推算邮箱。[User Search](https://docs.x.com/x-api/users/search/introduction)、[User Lookup](https://docs.x.com/x-api/users/lookup/introduction)

## 费用和免费额度核验

费用以2026-12-04官方页面为准；这里没有开通、试用或调用付费接口。免费网页阅读仍有人工时间成本，且不授予自动采集权。

| 来源                     | 已观察费用/额度                                                                                                                                          | 对计划的影响                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Facebook/Instagram 读取  | 所读文档没有给出可直接购买的通用联系人调用套餐。平台限额按产品、token、app及使用量变化；Business Discovery 属 Platform Rate Limits                       | 不能写“每月免费多少条手机号”；先核准权限和用途，再测限额响应                                                 |
| LinkedIn Sales Navigator | Core 起价 US$119.99/月/席或US$1,079.88/年；Advanced US$159.99/月或US$1,799.88/年；Advanced Plus需报价。官方表列 InMail 50/月，试用有资格条件且需支付资料 | 这是人工站内研究/沟通工具报价，不是任意联系人 API 价或免费数据额度                                           |
| Nextdoor Search          | 官方仍为closed beta/逐案批准；所读文档没有公开统一价格或免费联系人额度                                                                                   | 价格、准入、用途和接口实际可用性待确认                                                                       |
| WhatsApp Platform        | 按消息类别、收件地区和实际交付计费；2026-10-01起每业务号每月前1,000条 service 消息免费，之后收费。入站用户消息不收费                                     | 免费 service 消息不是1,000个陌生联系人，也不免除 opt-in；美国发送费应按当期 North America 费率表/BSP另费核算 |
| TikTok                   | 普通 Display 的许可资料没有给出陌生联系人套餐；Research 的研究配额对商业项目不可用                                                                       | 不把研究免费额度写成可部署获客能力                                                                           |
| YouTube Data API         | 2026-12-03更新的官方Quota Calculator：默认 `search.list` 100次/日，独立bucket每次1 quota；其他endpoint合计默认10,000 units/日，`channels.list`每次1      | 不能照旧写“搜索100 units、全局10,000等于100次”；当前限制仍不足以保证所有门店有频道/邮箱                      |
| X API                    | 当前为预付credits按量计费：User Read US$0.010/返回资源，Post Read US$0.005/返回资源。免费credits为符合条件首购等激励                                     | 返回100个user约US$1的资源读取成本，不代表100个有效买方；不能称持续免费来源                                   |

费用依据：[Meta 限流](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/)、[Sales Navigator 报价](https://business.linkedin.com/sell/sales-navigator/compare-plans)、[WhatsApp 当前计费](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)、[YouTube 当前quota](https://developers.google.com/youtube/data/determine_quota_cost)、[X 当前价格](https://docs.x.com/x-api/getting-started/pricing)。

## 建议研究路径与可证伪验收

**OUR DESIGN / 提案，尚待主计划采纳：** 免费部分先从已确认商业名称/地址与官网中提取其主动发布的社媒链接、商务邮箱/电话，再通过可获准的官方接口做身份和近期信号佐证。Facebook/Instagram 的本地商户渠道与 LinkedIn 的人员角色研究应分开评估。下一优先级是 Nextdoor 可用性/用途核验；付费优先比较能找到角色的人力研究工具与资料提供商，不优先为X的低确定性本地结果购买大量读取。

建议在后续获准验证时固定30–50条近期且行业分层的商机，而不是挑一个有丰富网站的成功例子。每个来源分别统计：正确门店身份数、同址旧店/总部/加盟归属错误数、具名相关人员数、人物直达渠道数、商户共享渠道数、能人工打开的社媒账号数、允许API读取数、允许主动联系数、每条人工分钟/API费用。未访问/无权限/失败/来源不发布应分母分列，不能都记成没有联系人。

采购人可用性应同时具备商户/地点一致证据、当前角色证据和公开渠道来源；即便通过这三项，“负责本次招牌采购且还在选供应商”仍需对方确认。通用总机、Instagram账号、管理Page的代理、公司Founder和物业联系人不互相替代。本人身份确认、渠道可达与营销许可是独立字段。

本轮仅阅读公开官方文档、做适用性判断和写此研究文件；没有调用真实社媒账号API、绕过登录/robots/验证码、保存真实联系人、发送消息、修改应用或云端数据。账号覆盖率、Role命中率及渠道响应率没有实测，不能从文档推出百分比承诺。
