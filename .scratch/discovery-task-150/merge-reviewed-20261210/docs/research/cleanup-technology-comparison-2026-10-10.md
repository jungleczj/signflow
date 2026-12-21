# Cleanup 擦除与背景补全：技术、API 价格及免费额度对比

核验日期：2026-10-10。范围：当前 Sign 招牌组件及其阴影的局部移除、背景补全、人工修正与恢复。

状态：调研完成；没有调用生成 API、上传客户照片、运行付费评测、批准生产模型、修改应用或数据库。

## 证据边界

- `OBSERVED`：官方接口、价格页、许可证和仓库当前代码可以直接支持的事实；不代表实际跑图验证。
- `INFERRED`：基于接口和算法的任务适配判断，不代表招牌实拍质量排行。
- `OUR DESIGN`：拟用于 SignFlow 的保护区合成、版本及评测合同，尚未实施。
- “免费额度未公开确认”不等于没有；一次性试用不等于长期免费。网页/桌面订阅额度不等于 API 额度。
- 价格是预算快照，不进入运行时硬编码。费率、模型版本、提示词及限额仍须经过 Model Registry 和固定评测批准。

## 1. 技术路线

以下任务适配结论为 `INFERRED`，须使用同一照片、同一授权遮罩验证。

| 路线 | 原理与适合范围 | 局限 | 费用与成熟度边界 |
|---|---|---|---|
| OpenCV Telea / Navier–Stokes | 从周边像素传播颜色和边缘；小缺陷、小字、较小平滑区域 | 大面积招牌后的砖缝、复杂纹理通常难以重建 | 软件无按张 API 费；CPU 和维护自付。成熟算法不等于适合大招牌 |
| PatchMatch / 内容感知填充 | 从可用背景采样相似纹理块，适合规则墙面 | 光照、透视差异或缺少采样纹理时失败 | 具体实现需核许可证；论文参考代码不能直接视作免费商用 SaaS 库 |
| LaMa / Big-LaMa | 专用大遮罩神经网络修补，无需文字描述 | 复杂结构可能生成不合理细节；代码许可不能自动代替权重许可 | 本地算力自付；代码 Apache 2.0，指定预训练权重的商用权须澄清 |
| 专用云端擦除 / Inpainting | 图像加明确遮罩，删除对象并修补局部 | 遮罩遗漏支架、阴影会残留；边缘接缝和墙缝仍需 QA | 正式 API 接入相对直接，适合首轮候选评测 |
| 通用图像编辑模型 | 图片加自然语言，可多轮解释“残留/墙面不自然” | 更容易对整图产生改动；语义指令或蒙版不能代替严格像素合同 | 适合修正与困难案例候选；不预设质量优于专用擦除 |
| SAM 等分割 | 点、框、文字等提示产生目标遮罩 | 不补全背景，目标本体不一定包含投影或支架 | 是擦除上游组件，不是擦除模型 |

官方来源：[OpenCV 算法](https://docs.opencv.org/4.13.0/df/d3d/tutorial_py_inpainting.html)、[PatchMatch 作者论文与代码说明](https://pixl.cs.princeton.edu/gfx/pubs/Barnes_2009_PAR/index.php)、[LaMa](https://github.com/advimman/lama)、[SAM 2](https://github.com/facebookresearch/sam2)。LaMa 权重许可的未解问题见[作者仓库 #368](https://github.com/advimman/lama/issues/368)，应由 Tech Lead 在指定权重 hash 上核实，不能把问题帖视为最终许可证结论。

## 2. 国际商业 API：价格与免费额度

`OBSERVED`。美元价格为供应商公开价，未含检测、输入 token（如适用）、重试、worker、存储、税费和人工复核。“起价”不能当任意分辨率的固定单价。

| 服务 | 控制方式 | API 价格 | 免费额度与条件 | 官方依据 |
|---|---|---|---|---|
| BFL FLUX.1 Fill Pro | 图像 + 黑白 mask + prompt，专用局部补全 | $0.05 / 输出图 | 未公开确认固定免费 API 配额 | [接口](https://docs.bfl.ai/flux_1_fill)、[价格](https://docs.bfl.ai/quick_start/pricing) |
| BFL FLUX Eraser | 图像 + 删除 mask，专用移除与场景补全 | $0.034 / 图起 | 未公开确认固定免费 API 配额 | [官方工具、价格与端点](https://help.bfl.ai/articles/5950329591-what-are-the-flux-tools) |
| Stability Erase / Inpaint | mask / alpha；Inpaint 增加文字指令 | 5 credits = $0.05 / 次 | 新用户 25 credits，约 5 次；未确认周期重置或有效期 | [价格与试用](https://platform.stability.ai/pricing)、[API](https://platform.stability.ai/docs/api-reference) |
| Clipdrop Cleanup | 同尺寸二值 mask，fast / quality 模式 | 成功一次 1 credit；美元价需询价 | 文档列 100 credits，开发/调试用途，无周期重置声明；当前开通和迁移须确认 | [接口与额度](https://clipdrop.co/apis/docs/cleanup)、[迁移入口](https://clipdrop.co/apis) |
| Adobe Firefly Fill / Photoshop Fill Masked Areas | 图像与 mask；Firefly 可加 prompt | 未核实公开美元 API 单价，需 Adobe 报价 | 未确认当前固定免费 API 额度 | [Fill](https://developer.adobe.com/firefly-services/docs/firefly-api/guides/how-tos/firefly-fill-image-api-tutorial)、[Masked Areas](https://developer.adobe.com/firefly-services/docs/photoshop/guides/using-fill-mask/)、[开通要求](https://developer.adobe.com/firefly-services/docs/firefly-api/getting-started/) |
| Gemini Nano Banana 2.1 | 图片 + 文字、多轮编辑 | 输出：1K $0.0336，2K $0.0504，4K $0.113；另计输入及文字/思考输出 | 此图像 API Free Tier 明确不可用；AI Studio 体验不能视为 API 免费额度 | [官方费率](https://ai.google.dev/gemini-api/docs/pricing)、[编辑能力](https://ai.google.dev/gemini-api/docs/image-generation) |
| Gemini 3.1 Flash Image | 图片 + 文字、多轮编辑 | 输出：1K $0.067，2K $0.101，4K $0.151；另计输入及文字/思考输出 | 此图像 API 无 Free Tier | [官方费率](https://ai.google.dev/gemini-api/docs/pricing) |
| GPT Image 2.5 Sunburst | 图片、prompt、可选 mask；mask 是指导，不保证精确遵循形状 | 每 1M tokens：图片输入 $8、图片输出 $30、文字输入 $5；单图由实际 usage 决定 | Free Tier 不支持；ChatGPT 订阅不抵 API 费用 | [模型与费率](https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst)、[mask 限制](https://developers.openai.com/api/docs/guides/image-generation) |
| Photoroom Edit With AI | 图片 + 文字删除；所查接口没有可据以建立严格选区合同的 mask 参数 | Plus $0.10 / 图；不要套用去背景 Basic $0.02 | 每月 1,000 次带水印 sandbox；10 次无水印生产试用只针对 Remove Background | [价格及试用](https://www.photoroom.com/api/pricing)、[编辑接口](https://docs.photoroom.com/image-editing-api-plus-plan/edit-with-ai) |

### Google 旧 Imagen 与免费额度注意

`OBSERVED`：旧 Imagen 3 支持原生蒙版对象删除，价格页仍列生成/编辑 $0.04 / 图；但擦除文档已把 `imagen-3.0-capability-001` 放入退役表，建议在 2026-06-30 前迁移。因此不能拿保留的教程/价格表，断言该旧接口现在适合新接入。来源：[擦除文档及退役提示](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/image/edit-remove-objects)、[价格](https://cloud.google.com/vertex-ai/generative-ai/pricing)、[生命周期公告](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/release-notes)。

Google Cloud 新客户提供 $300 / 90 天试用余额，受账号和产品条件约束；不是 Imagen 每月免费张数，也不能用于 AI Studio Gemini Developer API 或托管第三方模型费用。来源：[试用规则](https://docs.cloud.google.com/free/docs/free-cloud-features)、[Google 图像产品试用](https://cloud.google.com/use-cases/text-to-image-ai)。

Adobe 旧 Photoshop FAQ 的 500 次/一年，未确认可直接适用于当前 Firefly Fill 或新 Masked Areas 端点，不计入已核实免费额度。来源：[旧 FAQ](https://developer.adobe.com/photoshop/api/faq/faq/)。

## 3. 中国 API 候选

`OBSERVED`：人民币原币报价，不使用未核实的现时汇率。免费额度通常绑定指定地域、账号及型号。

| 服务 | 编辑控制 | API 价格 | 免费额度 | 官方依据 |
|---|---|---|---|---|
| 万相 2.1 `wanx2.1-imageedit` | `description_edit_with_mask`，白编辑黑保留，支持对象删除 | 北京 ¥0.14 / 输出图 | 北京 500 张 / 90 天，按官方起算规则 | [API](https://help.aliyun.com/zh/model-studio/wanx-image-edit)、[价格](https://help.aliyun.com/zh/model-studio/model-pricing)、[额度规则](https://help.aliyun.cn/zh/model-studio/new-free-quota) |
| 千问图像 2.0 Pro | 图片 + 文字编辑，所查参数未见原生 mask 字段 | 北京 ¥0.50 / 图；新加坡 ¥0.550443 / 图 | 北京 100 张 / 90 天；新加坡无免费额度 | [API](https://help.aliyun.com/zh/model-studio/qwen-image-edit-api)、[价格](https://help.aliyun.com/zh/model-studio/model-pricing) |
| Seedream 5.0 Flash | 图片 + prompt，支持坐标、框、箭头定位，未核实原生 mask 字段 | 输入图片免费，输出 ¥0.12 / 图 | 此型号具体免费张数与有效期未确认，需控制台核验 | [API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh)、[价格](https://docs.volcengine.com/docs/ark/model-pricing?lang=zh)、[开通额度](https://docs.volcengine.com/docs/ark/activation-management?lang=zh) |

`INFERRED`：万相 2.1 的原生 mask 更直接匹配局部擦除合同；千问和 Seedream 可比较修补质量，但框/箭头指示不能视为像素级保护。

`OBSERVED`：百炼接入/存储地域与实际推理部署范围不同；弗吉尼亚接入点不自动等于全部推理留在美国。万相上述接口为北京，火山上述 API 为北京端点。美国客户照片须逐型号确认处理范围、DPA、保留与删除政策，不因低价跳过审查。[百炼地域](https://help.aliyun.com/zh/model-studio/regions)、[火山接口](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh)。

## 4. 自部署：免费软件不等于免费运行

- OpenCV >= 4.5：Apache 2.0；软件无按张授权费，CPU/维护自付。[许可证](https://opencv.org/license/)。
- SAM 2：代码及 checkpoints Apache 2.0；负责 mask，不负责补全。[官方仓库](https://github.com/facebookresearch/sam2)。SAM 3 使用独立 SAM License，不可套用 SAM 2 许可。[SAM 3 许可](https://github.com/facebookresearch/sam3/blob/main/LICENSE)。
- LaMa：代码 Apache 2.0；本轮未确认指定预训练权重的商业许可。[代码许可](https://github.com/advimman/lama/blob/main/LICENSE)。
- SDXL Inpainting 0.1：该权重为 CreativeML Open RAIL++-M，允许包括 SaaS 在内的使用但附用途约束；GPU 与维护自付。[模型卡](https://huggingface.co/diffusers/stable-diffusion-xl-1.0-inpainting-0.1)、[对应许可证](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md)。
- FLUX.1 Fill Dev：非商业/非生产模型许可；输出可商用不等于付费 SaaS 推理免费，需要另行商用授权，未核实当前 Fill Dev 公开授权报价。[模型卡](https://huggingface.co/black-forest-labs/FLUX.1-Fill-dev)、[许可](https://huggingface.co/black-forest-labs/FLUX.1-dev/blob/main/LICENSE.md)。

没有实测吞吐前，不提供虚构的本地单图价格。自部署费用包含算力、空闲占用、设备折旧、维护、授权及失败率。

## 5. SignFlow 推荐与验收合同

`OUR DESIGN`：不是选择一个模型并寄望强提示词，而是将目标定位、修补和严格保护拆开。

1. 识别当前 Sign 候选；多候选让用户确认。生成可修改 remove mask 与不可修改 keep mask，支架和直接相关投影须明确纳入。
2. 保留足够墙面上下文；专用补全或通用编辑只产生候选内容。不让模型自由重画整个场景。
3. 以当前原图的规范化像素数组为底，仅将授权区候选贴回；keep 优先，羽化带也必须在授权区内；无损保存并验证区外像素差为零。
4. 外部像素零漂移不代表内部补全真实；单独检查残留、接缝、砖缝、透视及不合理新结构，再让用户接受。
5. 已修好的区域冻结，多轮修正只动新确认局部。Original 切回首次 Cleanup 前冻结版本，不调用模型猜回招牌；同尺寸真实前后图供拖动竖线比较。
6. Cleanup 是 Mockup 派生底图，不覆盖 Survey 证据、测量坐标或原图 hash；上下游摘要沿公开契约更新，不追改已发布 Proposal/Handoff。

`INFERRED`：首轮评测应至少涵盖已有 BFL Fill 接入基线、Stability Erase/Inpaint、一个 Gemini 编辑候选；BFL Eraser 在确认实际接口合同、开通及可用区域后加入。万相蒙版接口可作为合规审查后的低价候选。Adobe 若拿到报价和凭据再参加，不因企业品牌预设质量最佳；Clipdrop 首先确认当前服务可开通。

先用少量相同授权照片/遮罩作筛选，进入生产批准仍需仓库要求的 100 张固定 storefront 集，且新供应商/依赖先有 ADR、安全/许可审查。无当前评测证据不得标 primary/fallback。

对比指标：招牌残留、区域外变化、自然度、建筑线保持、一次接受率、修正次数、P50/P95 延迟和最终接受成本。

`cost_per_accepted_result = (全部实际收费尝试 + 检测 + QA + worker + 存储 + 授权摊销) / 最终通过 QA 并保存的结果数`

付费 API 返回成功不等于系统 QA 接受。用户 Image Credit 只在结果保存且通过 QA 后扣减；免费额度不作为持续生产预算。

## 6. 当前未通过项与下一动作

| 未验证项 | Owner | 影响 | 解除条件 / 下一动作 |
|---|---|---|---|
| 当前店招图片真实质量、延迟、接受成本 | Mockup / AI owner | 无法选定生产主备 | 经授权运行固定评测，保存遮罩、输入输出 hash、usage 和盲评分 |
| BFL Eraser 详细合同、免费配额和账号开通 | AI owner | 只能列候选起价，不能承诺接入 | 确认官方 API schema、分辨率价格和账号权益 |
| Clipdrop 当前开通与美元报价 | AI owner | 试用和长期成本存在不确定性 | 确认迁移后正式服务合同及报价 |
| Adobe 当前费用与试用 | Tech Lead | 无法量化生产成本 | 获取正式 API 报价与配额确认，不使用旧 FAQ 推定 |
| 指定 LaMa 权重商用授权 | Tech Lead | 不可批准生产自部署 | 固定权重版本/hash 并获得明确授权依据 |
| 中国接口美国照片合规 | Security / Tech Lead | 不可默认生产路由 | 核实地域、推理范围、DPA、保留/删除条款 |
| UI 与持久化实现验收 | Mockup owner / Product Owner | 研究不代表业务完成 | 保留此前 UI 合同、人工验收与“不运行 Playwright”的限制，后续授权后验证 |

本轮只新增这份调研记录；旧路由方案是历史候选建议，不因本文自动改变注册表或生产配置。

## 2026-10-11 BFL 登录阻断与替代接入

`OBSERVED`（公开官方资料，不是用户账户诊断）：BFL [迁移 FAQ](https://bfl.ai/playground-transition-faq) 将开发者入口指向 [Dashboard](https://dashboard.bfl.ai/)，提供 `support@blackforestlabs.ai` 与 [Help Center](https://help.bfl.ai/)。先确认不是旧 Playground 地址，可用无痕窗口排除本地 Cookie/扩展问题；后者是通用诊断建议，无法据此断言登录失败原因。不绕过地域、账户或访问控制。

`OBSERVED`：[fal 托管 FLUX.1 Fill Pro](https://fal.ai/models/fal-ai/flux-pro/v1/fill) 提供同模型局部补全，公开报价 $0.05/MP、向上取整；[API 合同](https://fal.ai/models/fal-ai/flux-pro/v1/fill/api) 接收 image_url/mask_url（支持 data URI）、prompt，需独立 FAL_KEY，可输出 PNG。不需 BFL 账户；本轮未公开确认固定免费 API 配额，不将免费注册等同免费推理。

`OBSERVED`：[Gemini 图像编辑](https://ai.google.dev/gemini-api/docs/image-generation) 支持文本与图片编辑。`INFERRED`：可作为同一个 Google key 的补全替代候选，但仍需独立图像编辑适配和已批准模型；本地合成仅接受自动识别区域内像素，区域外复制原图，尺寸不符拒收。不能依赖提示词保证区外像素不变，真实定位/质感也未评测。

`OUR DESIGN`：如果保留专用 Fill 模型，优先考虑 fal 接入候选；如果优先减少 key 与供应商数量，考虑 Google 图像编辑候选。仅记录选择，不自动新增供应商、依赖或批准模型。当前代码仍是 Google 检测 + BFL 补全，API key 写入不表示完整擦除路径已启用。

## 2026-10-11 检测路由能力修正

`OBSERVED`：[Gemini 3.1 Flash image 官方能力表](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-image) 标明不支持结构化输出，不能作为本实现 structured JSON 区域检测请求的默认候选。[Gemini 3.8 Flash 官方能力表](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash) 标明支持图片输入、结构化文本输出，不支持图片生成。`OUR DESIGN`：新增独立前滚修正 pending 检测候选为后者；补全仍由 BFL 处理。能力兼容不等于定位精度、稳定性、账号可用或价格已评测；不批准模型、不继承旧费率/限额、不发起调用。
