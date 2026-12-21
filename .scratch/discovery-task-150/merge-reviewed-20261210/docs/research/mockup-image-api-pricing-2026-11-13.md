# 主流图像模型：价格、效果与招牌适用性 — 2026-11-13

本文件记录本轮官方价格研究，保留旧 `model-api-cost-routing.md` 的历史日期和内容。不是生产模型批准或配置变更。用户后续扩展为“所有主流模型、价格、效果、哪个最好”，按厂商系列覆盖当前代表版本，不穷尽每个历史快照/微调/托管副本。

## 范围与证据

- **OBSERVED / 用户请求：**Gemini 成本高，希望调研其它图像模型收费。核心动作是基于同一店面照片编辑招牌，输入包含文字/Logo/位置/颜色参考；不是只比较文生图。
- **并行预检：**主代理查 BFL/Ideogram/OpenAI/Gemini 官方价格、现有调用边界和总成本；独立代理只读查国内厂商、编辑限制与地域。文件写入由主代理独占。无付费调用、租户数据读写、供应商接入或 Model Registry 变更。
- **OBSERVED / 仓库：**`mockup-generation-provider.ts` 一次招牌请求包含 CLEAN_PLATE、ARTWORK、PLACEMENT_REFERENCE，加可选颜色卡及 CURRENT_RENDER，共3–5张参考；现有 adapter 限定 Google endpoint。其它供应商需要独立 adapter 和固定集评测，不是只替换 model 字符串。生产当前收费型号/实际 usage 本轮未查询；本地历史 snapshot 不能证明当前账单。
- **OBSERVED / 价格：**以下是2026-11-13打开官方网页/官方搜索索引核实的公开API价，不是网页会员价、第三方折扣、免费额度或实际账单。$为USD，¥为CNY，不使用假定实时汇率。

## 推荐优先评测的候选

| 模型 / API档位                     | 公开输出价格                                                            | 输入与能力边界                                                                                                         | 判断                                                         |
| ---------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| FLUX 3 Image Klein                 | 1K $0.009；2K $0.014；4K $0.036                                         | 编辑/文生图同价，参考图包含在价内；最多10参考，支持框控制。1K约1MP，2K约4MP                                            | **OUR DESIGN：**低成本首批候选；建筑/字体/Logo保真仍须实测   |
| Ideogram 4.5 图生图 / Precise Edit | Very Low $0.008；Low $0.03；Medium $0.06；High $0.22，1K/2K             | 固定单图价，参考数与提示长度不另加价；Generate最多5参考。Very Low只对带源图/编辑开放，纯文本生成没有该档               | **OUR DESIGN：**Very Low与Low都测，不能将最低档当高质量保证  |
| Qwen Image 2.1 Turbo               | 北京/美国弗吉尼亚/德国/东京/香港入口 ¥0.10/输出张；新加坡国际 ¥0.113362 | 图像编辑最多10参考，最高2K；2.1表仅列输出费，未列独立输入费。地域、key、endpoint必须匹配；“全球”部署标签不证明美国驻留 | **OUR DESIGN：**低价、多参考、美国入口，值得与FLUX并测       |
| Seedream 5.0 Flash                 | ¥0.12/成功输出张；输入免费                                              | 最多10参考，1K/1.5K/2K，图片/交互式编辑；火山方舟北京入口                                                              | **OUR DESIGN：**国内低价编辑候选；与5.0 lite及5.5分开计算    |
| Hy-Image-3.5-preview               | 1K/2K约¥0.15；4K约¥0.20                                                 | 实际按¥10/百万token×每图15,000/20,000结算；多轮编辑、最多20参考。价格行未单列输入费，不推断所有上下文免费              | **OUR DESIGN：**4K价格有吸引力，Preview稳定性/招牌质量未评测 |

**官方来源：**[BFL定价](https://bfl.ai/pricing)、[Klein编辑规格](https://docs.bfl.ai/flux_3/flux3_image_klein)；[Ideogram定价](https://ideogram.ai/pricing/?pricing_tab=api)、[4.5能力/价档](https://ideogram.ai/models/4.5/)；[Qwen价格与地域](https://help.aliyun.com/zh/model-studio/qwen-image-2-1-turbo)、[Qwen编辑API](https://help.aliyun.com/zh/model-studio/qwen-image-generation-and-editing-api-reference)；[火山方舟定价](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh&redirect=1)、[Seedream编辑API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=en)；[腾讯价格](https://cloud.tencent.com/document/product/1823/130055/)、[Hy编辑规格](https://cloud.tencent.com/document/product/1823/135745)。

**来源获取限制：**Ideogram直接打开的动态价格区只返回loading，价格档位由同一官方页面的搜索索引及官方4.5页面索引交叉核实。Seedream编辑API主代理打开超时，独立代理成功读取其规格；定价页主代理直接核实。未使用第三方报价补齐。

## 其它供应商和容易误读的低价

- **OBSERVED：**FLUX.2 Pro首输出MP $0.03，额外输出/每参考MP各$0.015。以4张参考各计1MP、1MP输出举例，**INFERRED算术：**$0.03+4×$0.015=$0.09，不是$0.03。FLUX.2按每张参考分别向上取整，多参考各按1MP；不能把该计价规则套到FLUX 3固定价。[BFL公开计费](https://bfl.ai/pricing)
- **OBSERVED：**Recraft raster图生图/inpainting均$0.04/图；其V4.1 Flash $0.007属于文生图，不代表编辑价。[Recraft API价格](https://www.recraft.ai/pricing?tab=api)
- **OBSERVED：**GPT Image 2.6 Flare/Sunburst图像输入$8、输出$30/百万token，文本输入$5/百万token；总额随尺寸、质量和参考图变化，不能把token费率写成固定单图价。本轮不把它列为最低价首选。[OpenAI价格](https://developers.openai.com/api/docs/pricing)、[Flare模型](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare)
- **OBSERVED：**GPT Image 1 mini的1K Medium输出虽然$0.011，但官方计划2026-12-01关闭；GPT Image 2计划2027-02-10关闭，均不作为本轮新接入首选。腾讯Hy3.0也已标2026-11-12下线。[OpenAI下线时间](https://developers.openai.com/api/docs/deprecations)、[腾讯当前价格页](https://cloud.tencent.com/document/product/1823/130055/)

## Gemini对照与同口径预算

**OBSERVED：**Gemini 3.1 Flash Image公开输出价为1K $0.067、2K $0.101；Nano Banana 2.1公开输出价为1K $0.0336、2K $0.0504，两者仍需另计输入/相关token。2.1的Batch输出价为1K $0.0168、2K $0.0252，但异步任务不能直接当成交互生成的相同服务等级。[Google官方价格](https://aistudio.google.com/docs/pricing)

**INFERRED / 预算算术：**以下假设1000套，每套DAY+NIGHT两张，各仅一次尝试；不含场景转换、检测/QA、重试、存储、worker、税和另计输入费用，也不声称不同厂商相同1K/2K字样有完全相同尺寸/质量。

| 模型/档位                       |  1000套DAY+NIGHT的输出预算 |
| ------------------------------- | -------------------------: |
| FLUX 3 Klein 1K / 2K            |                  $18 / $28 |
| Ideogram 4.5编辑 Very Low / Low |                  $16 / $60 |
| Qwen 2.1 Turbo，北京或美国入口  |                       ¥200 |
| Seedream 5 Flash                |                       ¥240 |
| Hy3.5 Preview 1K/2K             |                     约¥300 |
| Gemini 3.1 Flash Image 1K / 2K  |      $134 / $202，另计输入 |
| Gemini Nano Banana 2.1 1K / 2K  | $67.20 / $100.80，另计输入 |

**INFERRED：**只比较1K输出标价，FLUX 3 Klein比Gemini 3.1 Flash低约86.6%，比Nano Banana2.1低约73.2%。这不是相同成片率下的实测节省。

## 初始低价候选与未验证项

**OUR DESIGN：**先评测FLUX3Klein、Qwen2.1Turbo、Seedream5Flash，并加入Ideogram4.5 VeryLow/Low对照。使用同一冻结店面/Logo/文字/三色/安装位置，分别比较白天和夜晚；Logo字形、建筑线、门窗、颜色、贴墙光和DAY/NIGHT位置不合格即拒收。所有供应商成本汇总后除以最终合格且保存的结果数，不能用“最便宜一次请求”代替“最便宜一张合格图”。

**OBSERVED：**本轮只有官方费率、协议能力和本地调用边界检查；没有成片质量、真实时延、失败率、账号可用性、商用条款/数据区域审批或生产adapter验证，也未运行付费请求。主/备模型维持原状态；候选通过现有固定评测集后才可变更Model Registry。研发状态见唯一Mockup台账，不在本文件另建任务状态表。

## 扩展范围：效果最好的是谁

**并行预检 / 实际：**用户扩展范围后，主代理核官方价格并独占本文件与台账追加；三个独立只读包分别核国内、海外、质量榜。无共享源码写、付费调用、云端写或依赖/供应商接入。

**OBSERVED：**Artificial Analysis（AA）v2.1编辑榜前三为GPT Image2.6 Sunburst max **1210±13**、2.6 Flare max **1206±13**、2.5 Sunburst max **1201±11**。Arena 2026-11-12多图编辑榜前三为2.5 Sunburst **1525±5**、2.5 Flare **1475±5**、GPT Image2 Medium **1454±4**。Arena测2.6的Medium，AA测max，不能跨榜或跨档位用名次证明稳定优劣。新版本多标Preliminary、置信区间重叠。[AA编辑榜](https://artificialanalysis.ai/image/leaderboard/editing)、[Arena多图编辑榜](https://arena.ai/leaderboard/image/image-edit/multi-image)

**OUR DESIGN / 推断：**通用编辑效果第一梯队是GPT Image2.5/2.6；质量与价格候选是Seedream5.5/Nano Banana2.1；低成本编辑补入Meta Muse。上述初始低价清单只是候选，扩展后应同时比较质量上限与便宜型号，而不是仅凭最低价选主模型。没有任何候选通过我们的招牌固定集实测。

## 主流编辑API完整补充表

以下“编辑分”均为同一[AA编辑v2.1榜](https://artificialanalysis.ai/image/leaderboard/editing)的点估计，越高表示该榜人类偏好越强；不是百分制，不是我们的招牌通过率。未核同版本/同档位不填分，能力仅表示官方接口支持。上文五个低价候选仍属于本清单。

| 模型 / 版本                                                                                                 | 已核价格与计费边界                                                                                                                  | 编辑效果 / 能力                                                               |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [GPT Image2.6 Sunburst / Flare](https://developers.openai.com/api/docs/pricing)                             | 图入$8/M、图出$30/M、文字入$5/M token；无统一固定$/张。AA max 1K配置参考约$0.21072，不是多参考总价                                  | max 1210/1206；通用编辑第一梯队                                               |
| [GPT Image2.5 Sunburst / Flare](https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst)       | 同为图入$8/M、图出$30/M、文字入$5/M；Batch图出$15/M；实际按usage                                                                    | max 1201/1184；Arena多图编辑领先                                              |
| [Nano Banana2.1](https://aistudio.google.com/docs/pricing)                                                  | 1K/2K/4K输出$0.0336/$0.0504/$0.113；输入$1.50/M、文字/思考出$7.50/M另计                                                             | 1152；多参考编辑；不是当前生产账单证明                                        |
| [Nano Banana2 / Gemini3.1 Flash Image](https://aistudio.google.com/docs/pricing)                            | 1K/2K/4K输出$0.067/$0.101/$0.151，输入$0.50/M等另计                                                                                 | 1126；不能与2.1混称                                                           |
| [Nano Banana2 Lite / Gemini3.1 Flash Lite Image](https://aistudio.google.com/docs/pricing)                  | 1K输出$0.0336；输入$0.25/M等另计                                                                                                    | 1053；与2.1同1K价不代表同效果                                                 |
| [Nano Banana Pro / Gemini3 Pro Image](https://aistudio.google.com/docs/pricing)                             | 1K/2K输出$0.134、4K $0.24；输入每图约$0.0011、文字/思考另计                                                                         | 1108；价高不代表比新2.1编辑更好                                               |
| [FLUX3 Image / Klein](https://bfl.ai/pricing)                                                               | full 1K/2K/4K $0.048/$0.10/$0.607；Klein $0.009/$0.014/$0.036；参考图包含价                                                         | full1119、Klein1069；Klein最多10参考                                          |
| [FLUX2 Pro / Max / Flex / Klein](https://bfl.ai/pricing)                                                    | Pro首输出MP $0.03、额外输出/输入MP $0.015；Max $0.07+$0.03/额外MP；Flex输入/输出各$0.05/MP；Klein4B首$0.014+额外/输入MP $0.001      | Pro1010；旧系按MP/参考图收费，不能套FLUX3固定价                               |
| [Seedream5.5](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh&redirect=1)                        | 每参考¥0.05；输出≤2.61MP ¥0.13，2.61–4.63MP ¥0.23                                                                                   | 1159；最多10参考、最高2K、RGBA/图层输出                                       |
| [Seedream5.0 Pro / Flash / Lite](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh&redirect=1)     | Pro单图输出¥0.30/¥0.60，首参考免费之后¥0.02；Flash ¥0.12、Lite ¥0.22且输入免费                                                      | Pro1131、Lite1063；Flash未核同档评分，最多10参考/2K                           |
| [Qwen Image3.0 Pro / 3.0](https://help.aliyun.com/zh/model-studio/model-pricing)                            | 北京/美弗吉尼亚全球入口：Pro1K ¥0.25/2K ¥0.50，3.0 ¥0.18；另¥0.02/输入图                                                            | 1091/1070；地域另价，多图生成/编辑                                            |
| [Qwen Image2.1 Turbo / Pro](https://help.aliyun.com/zh/model-studio/model-pricing)                          | 北京/美弗吉尼亚全球入口¥0.10/¥0.25；新加坡另价；2.1价表未列独立输入费                                                               | Turbo1062、Pro1068；Turbo最多10参考/2K                                        |
| [MiniMax H3-Image / Highspeed](https://platform.minimax.io/docs/pricing/overview)                           | 标准文字/图入/图出$2.30/$1.50/$3.80每M token；单1K参考→2K编辑官方例$0.02658，Highspeed同例$0.04576                                  | 1138/1134；最多16参考/20MP；无mask编辑/透明输出                               |
| [Meta Muse Image](https://dev.meta.ai/docs/pricing-rate-limits)                                             | $0.01/成功返回图；固定单图价，内置工具不另计                                                                                        | 1128；多图编辑、最高约1600px；官方提示文字可能不准、合成可能重排              |
| [Microsoft MAI2.6 / Flash](https://microsoft.ai/news/pushing-the-quality-cost-frontier-with-mai-image-2-6/) | Foundry当前精确地区费率未核；AA默认1K配置约$0.03891/$0.01946，仅作榜单参考                                                          | 1150/1143；Public Preview、多参考、约1.5K；2.7 Preview为1198，榜单未列公开API |
| [Grok Imagine Image2.0](https://docs.x.ai/developers/models/grok-imagine-image-2.0)                         | Low1K/2K $0.04/$0.06；Medium $0.06/$0.08；每输入另$0.01                                                                             | 1117（榜单档位）；最多5参考，auto编辑通常选Medium                             |
| [Krea3 Fast / Ultra](https://www.krea.ai/blog/krea-3-technical-report)                                      | Fast官方2K+1参考例$0.08；发布基础1K $0.03/2K $0.06不含参考；Ultra完整现价未核                                                       | Fast1124、Ultra1154；最多8参考；不能把基础价配Ultra效果                       |
| [Ideogram4.5](https://ideogram.ai/pricing/?pricing_tab=api)                                                 | 带源图Generate/Precise Edit VeryLow/Low/Medium/High $0.008/$0.03/$0.06/$0.22；纯T2I无VeryLow、High $0.10                            | High1065；Generate最多5参考；低档不能套High效果                               |
| [BRIA Fibo2 / Fibo Edit](https://bria.ai/pricing)                                                           | 官网通用Fibo/Fibo Edit $0.032、Lite $0.0288；未单列2版；Structured Prompt另$0.02/call                                               | Fibo2为1085；最多4参考；旧Edit1.5托管价不是2版价                              |
| [Luma Uni系列 / Max](https://docs.agents.lumalabs.ai/guides/pricing/)                                       | 2K文生图14/34 credits，单图编辑15/35；额外参考+1；美元值依账户plan/contract                                                         | 现行精确版本评分未核；生成9参考、编辑源图占一槽；不套旧Photon价               |
| [Stability SD3.5 / Stable Image](https://docs.stability.ai/pricing)                                         | Ultra $0.08、Core $0.03；SD3.5 Large/Turbo/Medium/Flash $0.065/$0.04/$0.035/$0.025；Inpaint等$0.05、Outpaint $0.04、背景重打光$0.08 | 未核同档编辑分；有单图img2img与mask工具，不等于多参考对话编辑                 |
| [Recraft V4.1 / Pro / Flash](https://www.recraft.ai/pricing?tab=api)                                        | 文生图$0.035/$0.21/$0.007；raster图生图/inpaint $0.04；Vector $0.08/ProVector $0.30                                                 | 未核同档编辑分；原生矢量适合独立设计素材；$0.007不是编辑价                    |
| [Adobe Firefly Image5](https://developer.adobe.com/firefly-services/docs/firefly-api/)                      | API逐图公价未核，企业报价；个人常规月付$9.99/$19.99/$49.99不是API价                                                                 | 未核同档编辑分；原生4MP、Instruct Edit与Precise/Adaptive Composite            |
| [Runway Gen4 Image / Turbo](https://docs.dev.runwayml.com/guides/pricing/)                                  | Gen4 720p $0.05/1080p $0.08；Turbo每支持分辨率$0.02                                                                                 | 未核同档编辑分；References/img2img不保证像素锁定                              |
| [Wan2.7 / Pro](https://help.aliyun.com/zh/model-studio/model-pricing)                                       | ¥0.20/¥0.50输出图，输入免费                                                                                                         | 1039/1049；最多9参考；Pro4K仅无图输入文生图，编辑最高2K                       |
| [Hy-Image3.5 Preview](https://cloud.tencent.com/document/product/1823/130055/)                              | 1K/2K约¥0.15，4K约¥0.20，按token；价表未单列输入费                                                                                  | 1092；最多20参考、多轮编辑，Preview                                           |
| [Kling Image v3 / o1 / v3 Omni](https://cloud.tencent.com/document/product/1823/130055/)                    | 腾讯TokenHub中国站1K/2K约¥0.20，Omni4K约¥0.40，实际按token                                                                          | Omni953；v3单参考，o1/Omni最多10参考                                          |
| [HiDream O1 Image Edit1.5](https://cloud.tencent.com/document/product/1823/130055/)                         | 腾讯TokenHub中国站约¥0.65；首参考免费之后¥0.02；文生图版约¥0.60                                                                     | 未核1.5同档分，不套旧O1分；1–6参考/2K                                         |
| [Leonardo Lucid / Phoenix](https://docs.leonardo.ai/docs/pricing-and-plans-faq)                             | 直连PAYG按配置报价，统一$/张未核；网页月费$12/$30/$60不是API价                                                                      | 平台支持生成/img2img/编辑，能力取决于选中模型，不把外部模型效果归给Lucid      |
| [Reve](https://help.reve.com/hc/en-us/articles/46732445465108-Subscription-plans-overview)                  | 当前可接API价/可用性未完成公开核实；旧博客报价不作现价                                                                              | 官网有生成/编辑；未核当前版本同档效果，不作生产候选结论                       |

**能力证据补充：**[Seedream5.5](https://docs.volcengine.com/docs/ark/seedream-5-5?lang=zh)、[MiniMax限制](https://platform.minimax.io/docs/guides/image-generation)、[Muse官方限制](https://dev.meta.ai/resources/blog/build-with-muse-Image)、[Fibo2升级](https://docs.bria.ai/whats-new/fibo-2)、[Krea3基础价](https://www.krea.ai/blog/introducing-krea-3)、[Firefly会员价格](https://www.adobe.com/offer-terms/ff-special-offer.html)、[Leonardo会员价](https://leonardo.ai/pricing)。

## 纯文生图、人工设计与开放权重

| 模型 / 服务                                                                                                  | 价格                                                                              | 能力与效果边界                                                          |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [Midjourney V8系列](https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans) | 月付Basic/Standard/Pro/Mega $10/$30/$60/$120；按GPU时间/Relax模式，不硬折算每张价 | 人工创意探索；未核可比编辑榜评分；官方无公共API，不列入自动后台替换路径 |
| [Z-Image Turbo](https://help.aliyun.com/zh/model-studio/model-pricing)                                       | 百炼¥0.10，启用prompt扩写¥0.20/图                                                 | 最高2K、纯文生图，不支持招牌参考编辑                                    |
| [百度MuseSteamer Air Image](https://cloud.baidu.com/doc/qianfan-docs/s/Jm8r1826a)                            | ¥0.05/1024²输出图                                                                 | 当前文生图API，不能替代照片编辑                                         |
| [Phoenix1.0托管](https://developers.cloudflare.com/workers-ai/models/phoenix-1.0/)                           | Cloudflare $0.00583/512²tile+$0.00011/step                                        | 此endpoint纯T2I，不是Leonardo直连报价                                   |
| [Lucid Origin托管](https://developers.cloudflare.com/workers-ai/models/lucid-origin/)                        | Cloudflare $0.007/512²tile+$0.000132/step                                         | 此endpoint纯T2I；1024²、20步算例$0.03064，不是单tile价                  |
| FLUX / SD3.5 / Qwen / Z-Image / HiDream等开放权重                                                            | 无统一API价，另计GPU、利用率、部署、运维与许可证                                  | 自托管不是零成本，商业许可按准确型号核对；本轮不新增基础设施            |

[Midjourney官方FAQ](https://github.com/midjourney/docs/blob/main/data/faq.txt)明确没有公共API计划；第三方包装不是官方API。[百炼能力表](https://help.aliyun.com/zh/model-studio/image-model/)区分Z-Image等T2I与编辑，[百度API](https://cloud.baidu.com/doc/qianfan-api/s/7mwbl44jo)未提供参考编辑字段。

## 退役与历史价陷阱

- **OBSERVED：**Google官方明确Imagen在Gemini API已关闭，Cloud也列出相关退役；旧Fast/Standard/Ultra $0.02/$0.04/$0.06不能当现行可用价。[关闭说明](https://aistudio.google.com/docs/imagen)、[Cloud生命周期](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/model-versions)
- **OBSERVED：**Amazon Nova Canvas于2026-09-30 EOL，官方写已移除/请求失败，不作为现役推荐。[AWS生命周期](https://docs.aws.amazon.com/en_en/bedrock/latest/userguide/model-lifecycle-legacy.html)
- **OBSERVED：**GPT Image1已10-23关闭；1 mini/1.5计划12-01关闭；Image2计划2027-02-10关闭。DALL·E等历史款不作为新接入候选。[OpenAI下线表](https://developers.openai.com/api/docs/deprecations)
- **OBSERVED：**腾讯Hy3.0已标11-12下线；百度旧iRAG于4-30停新售/续费。[腾讯](https://cloud.tencent.com/document/product/1823/130055/)、[百度](https://ai.baidu.com/ai-doc/NLP/fmo6njozo)
- **OBSERVED：**Grok旧quality/pro 11-02后转向2.0 Low，不能把旧quality榜单分套新Low。[xAI更新](https://docs.x.ai/developers/release-notes)

## 扩展预算与最终评测建议

**INFERRED / 算术：**1000套DAY+NIGHT=2000张，每张一次尝试。Muse $20；Seedream5.5每次4参考时1K ¥660、2K ¥860；Qwen3Pro同4参考为¥660/¥1160；Grok2.0 Medium同4参考为$200/$240。均不含QA/重试/worker/税，不是最终成片总成本。FLUX3Klein与Muse的1K标价分别比Gemini3.1Flash低86.6%/85.1%，比Nano Banana2.1低73.2%/70.2%；不声称相同成片率节省。

**OBSERVED / 临时折扣：**MiniMax标准单参考4K编辑常规例$0.07312，当前五折$0.03656，截止北京时间2026-11-18 00:00前，不能写成永久价。[官方活动](https://platform.minimax.io/docs/pricing/overview)

**OUR DESIGN：**首轮同题盲测用GPT2.6 Sunburst作为质量上限；Seedream5.5/Nano Banana2.1比较质量与价格；Muse/FLUX3Klein/Qwen2.1Turbo比较低成本。冻结店面、Logo、准确文字、三色、安装位置；建筑线/门窗/Logo字形/颜色/日夜位置漂移即拒收。模型费+重试+QA+worker除以合格且保存数，才是cost_per_accepted_result。Muse1600px及布局重排尤其需验证。公开人类偏好榜不能证明毫米位置或几何保护通过。[AA方法](https://artificialanalysis.ai/methodology/image)

**三方核对 / OUR DESIGN：**本次无UI变化，Vuely视觉证据无需修改；仓库可靠性要求固定评测、冻结输入与合格成本；本diff只交付有日期/官方价/能力边界的研究，不把榜单冒充业务验收。Adobe/MAI/Leonardo/Reve直连精确价未核，Luma美元换算未核，分别保留未知。无付费调用或配置变更；最终排版/算术/diff隔离检查命令与退出状态仅写唯一台账。

## 统一单位：人民币/张（2026-11-13追加）

**OBSERVED / 汇率：**统一按1 USD=6.7152 CNY换算，采用中国外汇交易中心2026-11-13 09:15中间价的官方搜索索引；原页动态报价区直接读取未返回数值。该数值只作统一测算，实际银行卡结算汇率和手续费另计。[CFETS官方页](https://www.chinamoney.com.cn/chinese/bkccpr/)

**OUR DESIGN / 比较合同：**单位全部为人民币元/一张输出；1K方图≈1024²、2K方图≈2048²，按供应商原生tier计费并保留差异。先列输出标价，再另列总共4输入（含店面源图）+1输出的单次编辑费用。质量档固定，不含税、QA、重试、worker或放大成本。美元费用用Decimal乘6.7152，最后四舍五入至4位小数；不能先把单项费率舍入后再求和。原币官方来源见本报告前表。

**2026-11-13 口径澄清 / INFERRED：**USD0.0336×6.7152=人民币0.22563072元，汇率已换算；Seedream5.5原报价已是人民币，不能再乘汇率。只比1K输出，Seedream5.5为¥0.13、Flash为¥0.12，都低于Nano Banana2.1的¥0.2256。加入4参考后，5.5为¥0.13+4×¥0.05=¥0.33；Google仍须在¥0.2256上加实际输入/文字/思考费用。不得把字节完整单次价¥0.33与Google输出下限¥0.2256直接排序并断言字节总成本更高或更低。此前聊天把两种完整度放在同表，虽标“至少”仍容易误导；后续比较须分列输出、输入与已知总额。Flash输入免费，所以该条件下¥0.12确实低于Google输出下限，但不代表相同成片质量。

### 输出价格：元/张

| 型号/档位                   | 1K方图输出 | 2K方图输出 | 输入费用或限制                            |
| --------------------------- | ---------: | ---------: | ----------------------------------------- |
| Ideogram4.5 VeryLow         |     0.0537 |     0.0537 | 带4参考Generate同档价；勿套High效果       |
| FLUX3Klein                  |     0.0604 |     0.0940 | 参考图包含价                              |
| Meta Muse                   |     0.0672 |          — | 最高约1600px；不提供原生2K                |
| Qwen2.1Turbo                |     0.1000 |     0.1000 | 北京/美弗吉尼亚全球入口；价表未单列输入费 |
| Seedream5Flash              |     0.1200 |     0.1200 | 输入免费                                  |
| Seedream5.5                 |     0.1300 |     0.2300 | 每输入张另¥0.05；按总像素段，不按长边     |
| Hy3.5Preview                |     0.1500 |     0.1500 | token折合约数；输入未单列                 |
| Qwen3.0                     |     0.1800 |     0.1800 | 每输入张另¥0.02                           |
| Wan2.7                      |     0.2000 |     0.2000 | 输入免费                                  |
| KlingImage v3/o1/Omni       |     0.2000 |     0.2000 | 腾讯TokenHub中国站，token折合约数         |
| Ideogram4.5 Low             |     0.2015 |     0.2015 | 带4参考Generate同档价                     |
| Nano Banana2.1              |     0.2256 |     0.3384 | 另计输入/文字/思考token；当前Mockup型号   |
| Nano Banana2Lite            |     0.2256 |          — | 另计输入；仅核到1K价                      |
| Qwen2.1Pro                  |     0.2500 |     0.2500 | 北京/美弗吉尼亚全球入口；价表未单列输入费 |
| Qwen3Pro                    |     0.2500 |     0.5000 | 每输入张另¥0.02                           |
| Grok2.0 Low                 |     0.2686 |     0.4029 | 每输入张另¥0.0672                         |
| Seedream5Pro                |     0.3000 |     0.6000 | 首参考免费，后续每张¥0.02                 |
| FLUX3Image                  |     0.3223 |     0.6715 | 参考图包含价                              |
| Ideogram4.5 Medium          |     0.4029 |     0.4029 | 带4参考Generate同档价                     |
| Grok2.0 Medium              |     0.4029 |     0.5372 | 每输入张另¥0.0672                         |
| Nano Banana2/Gemini3.1Flash |     0.4499 |     0.6782 | 另计输入/文字/思考token                   |
| Wan2.7Pro                   |     0.5000 |     0.5000 | 输入免费；4K无参考文生图另论              |
| HiDream O1 Edit1.5          |          — |     0.6500 | 首参考免费，后续每张¥0.02                 |
| Nano BananaPro              |     0.8998 |     0.8998 | 另计输入/文字/思考token                   |
| Ideogram4.5 High            |     1.4773 |     1.4773 | 带参考编辑价；不能套纯T2I价               |

**INFERRED：**Seedream5.5的2048×1024仅约2.10MP，仍落在¥0.13段；上表¥0.23对应2048²等>2.61MP方图，不能用于所有“长边2K”请求。

### 总共4输入+1输出：元/张

输入总数为4而不是“4参考再加1源图”；Ideogram使用Generate-with-references。下表为可复算的单次模型费用，不代表相同画质或合格结果总成本。

| 型号/档位           | 1K方图 | 2K方图 | 公式/边界                     |
| ------------------- | -----: | -----: | ----------------------------- |
| Ideogram4.5 VeryLow | 0.0537 | 0.0537 | 固定档价，源图/参考在价内     |
| FLUX3Klein          | 0.0604 | 0.0940 | 固定档价，参考在价内          |
| Muse                | 0.0672 |      — | 固定单图价；无原生2K          |
| Seedream5Flash      | 0.1200 | 0.1200 | 输出¥0.12，输入免费           |
| Qwen3.0             | 0.2600 | 0.2600 | 输出+4×¥0.02                  |
| FLUX3Image          | 0.3223 | 0.6715 | 固定档价，参考在价内          |
| Seedream5.5         | 0.3300 | 0.4300 | 输出像素段+4×¥0.05            |
| Qwen3Pro            | 0.3300 | 0.5800 | 输出+4×¥0.02                  |
| Seedream5Pro        | 0.3600 | 0.6600 | 首参考免费，另3张各¥0.02      |
| Grok2 Low           | 0.5372 | 0.6715 | 输出+4输入；最后统一折汇      |
| Grok2 Medium        | 0.6715 | 0.8058 | 固定Medium，不能用auto假设Low |
| Ideogram4.5 Low     | 0.2015 | 0.2015 | 固定档价                      |
| Ideogram4.5 Medium  | 0.4029 | 0.4029 | 固定档价                      |
| Ideogram4.5 High    | 1.4773 | 1.4773 | 编辑High固定档价              |

**INFERRED / 非完整报价：**Nano Banana2.1四参考编辑只能先列输出下限¥0.2256/¥0.3384，再加实际输入/文字/思考token；本轮不假定固定输入token数。Qwen2.1与Hy3.5价表未单列输入，暂不把它们写成已验证的四参考总价。

### 其余主流型号：样例统一为元/张

这些行采用厂商示例或明确尺寸/质量，不能同上表四参考总额混排。未知报价不以会员费或积分硬推单张价。

| 型号/配置                            |                       人民币元/张 | 性质                                       |
| ------------------------------------ | --------------------------------: | ------------------------------------------ |
| GPT Image2.5/2.6 max，AA 1K配置      |                            1.4150 | 约1.4150；榜单配置参考，不是已核四参考总价 |
| MAI2.6 / Flash，AA默认1K             |                   0.2613 / 0.1307 | Foundry地区精确报价未核                    |
| MiniMax H3，单张1K参考→1K / 2K       |                   0.1782 / 0.1785 | 按token，非4参考                           |
| MiniMax H3 Highspeed，单张1K参考→2K  |                            0.3073 | 官方示例，不是固定所有请求                 |
| Krea3 Fast，2K+1参考                 |                            0.5372 | 官方比较例；Ultra精确价未核                |
| BRIA通用Fibo Edit / Lite             |                   0.2149 / 0.1934 | 未单列Fibo2新费率                          |
| SD3.5 Flash/Medium/Turbo/Large       | 0.1679 / 0.2350 / 0.2686 / 0.4365 | 文生图输出价                               |
| Stable Image Core / Ultra            |                   0.2015 / 0.5372 | 文生图输出价                               |
| Stability Inpaint / Outpaint         |                   0.3358 / 0.2686 | 单项编辑工具                               |
| Recraft V4.1 / Pro / Flash           |          0.2350 / 1.4102 / 0.0470 | 文生图输出价                               |
| Recraft raster图生图/inpaint         |                            0.2686 | 编辑单图价                                 |
| Runway Gen4，720p / 1080p            |                   0.3358 / 0.5372 | 尺寸口径非上表方形1K/2K                    |
| Runway Gen4 Turbo                    |                            0.1343 | 每支持分辨率                               |
| FLUX2Pro：1MP输出，4参考各计1MP      |                            0.6044 | 输出首MP+4×输入MP；非FLUX3                 |
| Phoenix1.0，Cloudflare，1024²/20步   |                            0.1714 | 纯文生图，4个512²图块+20步                 |
| Lucid Origin，Cloudflare，1024²/20步 |                            0.2058 | 纯文生图，按页面舍入单价计算               |
| Z-Image Turbo，扩写关/开             |                   0.1000 / 0.2000 | 纯文生图                                   |
| 百度MuseSteamer Air，1024²           |                            0.0500 | 纯文生图                                   |

**不能推导元/张：**Luma只有与账户合同相关的credit价格；Adobe/Leonardo/Reve缺已核直连逐配置报价；MAI2.7Preview缺公开API报价，均不填伪精确单图价。Midjourney月付换算为¥67.15/¥201.46/¥402.91/¥805.82每月，仍不是每张费用，不参与API单图排序。开放权重自托管仍须另算GPU/利用率/许可。

### 当前项目型号核对

**OBSERVED / 云端只读：**2026-11-13对唯一linked项目执行限定SELECT，`image.mockup.generate`返回provider=GOOGLE、model_id=`gemini-nano-banana-2.1`、status=PENDING_EVALUATION；不是只依赖10-30本地snapshot。未修改Model Registry或调用图像生成。provider的PENDING候选常量为该ID，但APPROVED分支可消费注册表中批准的Google模型，不能把常量说成所有分支永久只允许2.1。当前adapter仅显式传aspectRatio，没有显式imageSize，因此上述1K/2K/4K价只作尺寸档预算，不证明每次生产输出分辨率。查询命令/退出状态写唯一台账。

## 补充：Gemini3.8Flash收费与“36倍”增幅核对

**OBSERVED / 用户报告：**用户在Google收费记录看到Gemini3.8Flash，并报告调用量增加36倍。指标是请求/token/费用、比较窗口与基数尚未确认；不能据此直接判定根因。

**OBSERVED / 当前用途：**云端Registry同时配置`image.photo.scene_classify`及旧`image.cleanup.detect`为`gemini-3.8-flash`；Cleanup出图/精修和Mockup出图是`gemini-nano-banana-2.1`。因此“招牌生成用2.1”不等于整个项目只使用一个模型。Flash做图片理解和结构化文字输出，仍会产生输入/输出/思考token费用。当前官方Standard价为输入$0.75/M、输出含思考$3.75/M，至2026-12-31；不能套用其2027年起价或图像生成单张价。[Google官方价格](https://aistudio.google.com/docs/pricing)

**OBSERVED / 当前diff触发路径：**PHOTO上传成功后尝试日夜分类；Mockup worker开始出图前调用ensure补分类，DAY/NIGHT分支前仅调用一次。已有CLASSIFIED直接复用；20次500ms只是Supabase轮询，不是20次Google请求；单次分类最多一次Google fetch；已开始且不确定的调用不会自动重发。数据库缓存按同一root photo version，不是跨所有重复上传的全局hash去重。ARTWORK上传不分类。本地Cleanup HTTP入口已将旧DETECT命令转为GENERATE/REFINE；这只证明工作区代码，不证明所有已部署版本都相同。

**OBSERVED / 聚合证据：**2026-11-13T11:32:19Z限定SELECT最近30天、只读全局模型元数据及聚合数，没有读取身份、照片、提示词或客户内容。旧Flash检测共34个已领取并有模型快照的job，其中12条保存成功请求usage（10-25五条、10-26七条）；失败/取消/复核记录不能按usage=0理解为未收费。日夜分类调用开始标记2条，11-10/11-11 UTC各1条，均保存分类；2个root版本对应同一内容hash，说明跨独立重复上传仍可能各付一次，但当前这2条不足以解释36倍。查询不覆盖所有本地预览/脚本/共享API key调用，不等于Google账单总量。分类代码未保存usageMetadata，无法由该表重算其实际token费用。

**证据：**[只读SQL](../../.scratch/mockup-editor/evaluation/model-billing-audit-2026-11-13/audit.sql)、[聚合结果](../../.scratch/mockup-editor/evaluation/model-billing-audit-2026-11-13/registry-and-aggregate.json)、[本轮源码hash](../../.scratch/mockup-editor/evaluation/model-billing-audit-2026-11-13/source-hashes.json)。当前本地preview没有检测/出图模型override，其默认检测型号为3.5FlashLite，不能将它无证归为3.8调用。

**INFERRED / 未闭合项：**已确认3.8有合理业务用途，但未证明36倍增幅正常或找到重复调用根因。需要同一Google项目/模型、同一指标、两个窗口的绝对值和请求/usage记录，与应用聚合时间线对账。owner Product Owner提供统计范围、Codex继续只读归因；缺证据前不盲目换模或关闭功能、不调用付费模型复现。主/备模型、预算和云端数据未修改。
