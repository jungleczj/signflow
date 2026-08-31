# 模型 API 性价比与路由方案

**价格核验日期：** 2026-08-30  
**原则：** 价格会变化；生产系统从 Model Registry 读取费率并保留生效日期，文档数字只作当前预算基线。

## 1. 推荐结论

默认采用“确定性代码优先 + 分级模型 + 可替换网关”：

1. 高频结构化任务默认 `gpt-5.6-luna`。
2. 经评测后，`gemini-2.5-flash-lite` 可作为大批量抽取的低价候选或 fallback。
3. 模糊实体匹配、复杂视觉 QA、重要文案升级到 `gpt-5.6-terra`。
4. `gpt-5.6-sol` 只用于极少量人工触发的复杂裁决。
5. 图像默认使用确定性 SVG/OpenCV 渲染；只有 cleanup/inpainting 和用户触发的视觉 refine 调用生图/编辑模型。
6. **用户不选择模型或 API。** 后台在已通过评测且满足区域/许可要求的候选中，按质量、健康度、延迟和成本自动路由。
7. 使用 AI Gateway 或自建 provider adapter；成本排序只发生在同一任务的批准候选集合内。

## 2. 当前价格对比

| 模型 | 输入 / 1M tokens | 缓存输入 | 输出 / 1M tokens | 建议用途 |
|---|---:|---:|---:|---|
| GPT-5.6 Luna | $0.20 | $0.02 | $1.20 | 高频抽取、分类、草稿 |
| GPT-5.6 Terra | $2.00 | $0.20 | $12.00 | 高难度裁决、视觉 QA、重要文案 |
| GPT-5.6 Sol | $4.00 | $0.40 | $20.00 | 少量旗舰质量任务 |
| Gemini 2.5 Flash-Lite | $0.10 | $0.01 + storage | $0.40 | 通过评测后的批量抽取候选 |
| text-embedding-3-small | $0.02 | — | — | 搜索、相似度候选召回 |

来源：[OpenAI models](https://developers.openai.com/api/docs/models)、[OpenAI model comparison](https://developers.openai.com/api/docs/models/compare)、[OpenAI embedding](https://developers.openai.com/api/docs/models/text-embedding-3-small)、[Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)。Vercel AI Gateway 表示 token 按供应商 list price 计费、零 token markup，并可按成本排序：[Gateway pricing](https://examples.vercel.com/docs/ai-gateway/pricing)、[cost routing](https://vercel.com/academy/ai-gateway/cheapest-provider-routing)。

## 3. 生图与图像编辑 API 对比

预算换算统一采用规划汇率 `1 USD = 7.20 CNY`，只用于比较；实际账本按结算日金额入账。标价不等于可接受结果成本：

`cost_per_accepted_image = 所有成功收费尝试 + 输入图/token + worker / 最终通过 QA 的图片数`

### 3.1 国际候选

| Provider / model | 官方公开价（典型单图） | 编辑能力 | SignFlow 角色 |
|---|---:|---|---|
| GPT Image 2 low / medium / high，1024² | $0.006 / $0.053 / $0.211，另计编辑输入 | 强指令编辑；高档成本高 | medium 为质量基线；high 仅自动升级/最终 fallback |
| GPT Image 2 medium / high，1536×1024 | $0.041 / $0.165，另计编辑输入 | 同上 | 横向 storefront 输出优先预算尺寸 |
| FLUX.2 klein 4B/9B | $0.014 / $0.015 起 | 低价生成/编辑候选 | 批量低风险实验，不直接进入生产 |
| FLUX.2 Pro | 生成 $0.03 起；编辑 $0.045 起 | 编辑性价比较好 | cleanup/refine 主候选 |
| FLUX.1 Fill Pro | $0.05 | 专门 inpainting | mask cleanup 主候选 |
| Gemini 3.1 Flash Image | 1K $0.067；2K $0.101；4K $0.151 | 图像生成/编辑 | 英文复杂指令和 QA 通过后 fallback |
| Gemini 3 Pro Image | 1K/2K $0.134；4K $0.24 | 高质量 | 非默认，仅重要自动升级 |

来源：[OpenAI pricing](https://developers.openai.com/api/docs/pricing)、[GPT Image guide](https://developers.openai.com/api/docs/guides/image-generation)、[Black Forest Labs pricing](https://docs.bfl.ai/quick_start/pricing)、[Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)。

### 3.2 中国厂商候选

| Provider / model | 官方价 | 约 USD/图 | 编辑/局部控制 | 美国业务适配判断 |
|---|---:|---:|---|---|
| 阿里云百炼 `wan2.6-image`（美国弗吉尼亚） | ¥0.20 | $0.0278 | 生成+编辑，多图参考 | **首选进入生产评测**；有美国区域与 global scope |
| 阿里云 `wan2.7-image` / `pro`（新加坡） | ¥0.224826 / ¥0.562065 | $0.0312 / $0.0781 | 2K 编辑；Pro 多参考/边框编辑 | 国际区候选；需验证跨区延迟和 DPA |
| 阿里云 `qwen-image-3.0`（德国 1K 输入+输出） | ¥0.02 + ¥0.18 | $0.0278 | 生成+编辑、负向提示词、复杂英文/小字 | **文字渲染评测候选**；无美国区时先验证跨区延迟/DPA |
| 火山方舟 Seedream 4.0 / 4.5 / 5.0-lite | ¥0.20 / ¥0.25 / ¥0.22 | $0.0278 / $0.0347 / $0.0306 | 文生图、图生图、多参考、局部视觉信号 | **实验候选**；先完成海外可用性、DPA、数据区域审查 |
| 腾讯混元生图 | 后付费 ¥0.50；预付低至 ¥0.25 | $0.0694 / $0.0347 | 指令编辑、局部消除/扩图产品能力 | 旧平台迁 TokenHub、默认并发 1；暂不默认 |
| 腾讯文生图轻量版 | ¥0.099，量大最低 ¥0.066 | $0.0138–$0.0092 | 以文生图为主 | 便宜但不满足 storefront 编辑主任务 |
| 百度 ERNIE iRAG Edit | ¥0.14 | $0.0194 | erase/repaint/variation | 低价实验候选；美国区域与正式 SLA 未核验前不生产 |

来源：[阿里云百炼价格](https://help.aliyun.com/zh/model-studio/model-pricing)、[万相图像能力](https://help.aliyun.com/zh/model-studio/image-model/)、[火山方舟价格](https://www.volcengine.com/product/ark)、[Seedream 图片生成说明](https://www.volcengine.com/docs/85621/1863351)、[腾讯混元计费](https://cloud.tencent.com/document/product/1729/105925)、[百度图像编辑公告](https://qianfan.cloud.baidu.com/qianfandev/topic/686125)。

中国模型的结论是“值得压低成本的候选”，不是“直接替代国际模型”。面向美国客户时，数据驻留、输入图片使用条款、生成内容商用许可、删除机制、DPA/SCC、可用区域和英文 storefront 评测任何一项未通过，都不能进入生产路由。可灵等缺少可公开复核的正式价格/区域合同信息者暂不进入成本基线。

### 3.3 推荐后台路由

| task_key | Primary candidate | Evaluated fallback | 质量/安全门 |
|---|---|---|---|
| `image.cleanup_masked` | FLUX.1 Fill Pro | FLUX.2 Pro → GPT Image 2 medium | 保护线/门窗/Logo 漂移为 0；仅允许 mask 内修改 |
| `image.refine_storefront` | 万相 2.6 美国区或 FLUX.2 Pro 中评测胜者 | Qwen Image 3.0 → GPT Image 2 medium → high | composition lock；英文招牌文字与品牌色评分 |
| `image.ideation_unmeasured` | 万相 2.6 美国区 | Seedream（仅合规通过后）→ FLUX klein | 输出强制 `VISUAL_ONLY` |
| `image.final_exception` | GPT Image 2 high | Gemini Pro Image | 仅自动策略升级；记录原因，不向用户显示模型 |
| `image.geometry_day_night` | deterministic renderer | none | 禁止调用生成模型 |

每个任务至少 100 张代表性 storefront 固定集；生产门要求保护线违规率 0、Logo/文字几何违规率 0、盲评可接受率达到任务基线且 `cost_per_accepted_image <= $0.22`。低价模型若需要更多重试，按最终接受成本比较。

## 4. 单次文本模型成本假设

| 工作流 | 假设 tokens | 默认模型 | 估算成本/次 | 10,000 次 |
|---|---|---|---:|---:|
| 线索字段抽取 | 2,000 input + 300 output | Luna | $0.00076 | $7.60 |
| 线索字段抽取候选 | 2,000 + 300 | Gemini Flash-Lite | $0.00032 | $3.20 |
| 实体疑难裁决 | 5,000 + 1,000 | Terra | $0.022 | $220.00 |
| Proposal 文案 | 4,000 + 1,200 | Terra | $0.0224 | $224.00 |
| 复杂人工升级 | 10,000 + 2,000 | Sol | $0.08 | $800.00 |

公式：`cost = input_tokens / 1M × input_rate + output_tokens / 1M × output_rate`。表格未计缓存、Batch、Gateway 以外费用、图像生成、重试或 reasoning token；实际账本必须以供应商返回的 usage/cost 为准。

## 5. Task Policy

| task_key | 默认 | 可升级 | 禁止 |
|---|---|---|---|
| `lead.normalize_description` | Luna, reasoning none/low | Gemini Flash-Lite | 直接改原始证据 |
| `lead.classify_signal` | Luna structured output | Terra | 直接决定最终 score |
| `entity.review_candidate` | Luna | Terra + human | 自动合并低于阈值候选 |
| `proposal.draft_copy` | Luna | Terra | 生成不存在的客户事实/条款 |
| `mockup.visual_qa` | Luna image input | Terra | 替代确定性尺寸检查 |
| `pricing.calculate` | deterministic code | none | 任何 LLM |
| `project.create` | deterministic code | none | 任何 LLM |
| `permission.authorize` | deterministic code | none | 任何 LLM |

## 6. Model Registry

```ts
type ModelPolicy = {
  taskKey: string;
  primaryModel: string;
  evaluatedFallbacks: string[];
  promptVersion: string;
  schemaVersion: string;
  maxInputTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
  maxAttempts: number;
  dailyBudgetCents: number;
  monthlyBudgetCents: number;
  qualityGateId: string;
  allowedRegions: string[];
  maxAcceptedUnitCostCents: number;
};
```

模型 ID、温度、reasoning、token 上限和费率不得散落在业务代码。Model Registry 变更必须记录操作者、生效时间、评测报告和回滚版本。

## 7. 质量门与降级

- 每个 AI task 至少 100 条代表性样本；实体匹配至少 300 对。
- 抽取报告 field-level precision/recall/F1；分类报告 confusion matrix；文案使用盲评 rubric。
- 候选模型质量不得低于当前模型超过 2 个百分点；高风险关键字段 precision 不得降低。
- 超预算时先启用缓存/Batch、降低非必要输出、暂停低优先级 enrichment；不能降低权限或金额准确性。
- API 失败：指数退避→同任务已评测 fallback→人工队列。禁止无限重试。

## 8. 成本账本字段与告警

```text
ai_request_id, organization_id, workflow_id, task_key, provider,
model, prompt_version, input_tokens, cached_input_tokens,
output_tokens, provider_cost_usd, gateway_cost_usd, latency_ms,
attempt, status, error_code, quality_sample_id, created_at
```

图像调用另存 `input_asset_hashes, mask_hash, protected_geometry_hash, output_asset_hash, requested_size, accepted, rejection_codes, user_credit_delta`。供应商失败、内部重试和系统 QA 拒绝的结果 `user_credit_delta=0`；只有最终成功保存的可交付图为 1。

- 日预算达到 70% 提醒、90% 限制低优先级任务、100% 熔断非关键 AI。
- 每周查看 cost per ingested signal、cost per reviewed opportunity、cost per proposal 和 AI override rate。
- 所有成本优化必须同时报告质量变化，不能只报告 token 降幅。
