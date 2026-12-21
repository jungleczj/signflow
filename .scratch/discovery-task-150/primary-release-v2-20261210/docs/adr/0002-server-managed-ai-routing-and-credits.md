# ADR-0002：后台托管模型路由与业务额度

**状态：** Accepted  
**日期：** 2026-08-30  
**决策人：** Product Owner / Tech Lead

## 决策

用户不选择模型、供应商、token 或分辨率档位。产品 UI 只呈现业务动作，例如 `Cleanup`、`Generate concept`、`Refine`。后台根据任务类型、固定评测质量、成本、延迟、区域许可和供应商健康度，从已批准候选中路由。

订阅使用三种可解释额度：

- `New Project`：计费周期内首次创建的 Sign Project；手工创建、Opportunity 转换和 CRM 导入同等计数，失败或幂等重放不计。
- `AI Image Credit`：一次成功返回且保存的生成式图片结果。供应商失败、内部重试和被系统 QA 拒绝的结果不扣用户额度。
- `Places Enrichment`：一次获得并保存被允许的付费 Google Places 字段结果；IDs-only、缓存命中和失败不计。

确定性 SVG/OpenCV 渲染、尺寸图、日/夜切换、PDF、下载、历史版本和失败重试不消耗 AI Image Credit。

## 名词

- `Seat`：可登录后台的内部员工账号。Owner/Admin/Sales/Estimator/Designer/内部 Surveyor 计席位；客户、外部 survey link、service account 和停用成员不计。
- `Shop Location`：购买方招牌公司的自有分店/业务单位，用于团队、定价、territory 和品牌配置；它不是客户的 Project Location。

## 路由原则

1. 几何、文字、Logo、尺寸、金额、评分、权限和状态机始终由确定性代码处理。
2. 同一任务只有通过固定评测集的 provider/model 才能成为 primary 或 fallback。
3. 路由顺序：能力与区域合规门 → 质量门 → 健康/延迟门 → 预计成本最低。
4. 有限重试后切换已评测 fallback；再失败进入人工队列。用户只看到业务状态和可操作错误。
5. Model Registry 保存模型版本、区域、费率生效期、输入/输出限制、质量报告和预算上限；业务代码不得硬编码模型 ID。

## 成本保护

- 内部按每个成功 AI Image Credit 预留 **$0.22** provider 成本上限，另预留 $0.02 图像 worker/存储/传输。
- 若预计单次成功成本超过上限，必须命中高价值任务策略或由管理员预算规则放行；不能把超额隐藏为无限生成。
- 账本记录供应商尝试、未扣额度重试、最终成功、实际成本、质量结果和人工覆盖。

## 结果

该决策让用户无需理解模型市场，也防止模型价格变化破坏产品体验。代价是团队必须维护评测集、供应商适配器和费率注册表。

## 2026-10-11：PO 授权的 Cleanup 本人效果评测例外

2026-10-12 `OUR DESIGN / PO变更确认`：取消该例外的24小时到期，改为同一账号/组织/startsAt的BUDGET_BOUNDED评测；expiresAt必须显式null，保留累计US$5和原消耗，不允许转换重置额度。未评测模型仍不得进入生产primary/fallback。模型/许可/费率复审门保留，当前priceReviewAt为2027-01-01T00:00:00.000Z；SQL与环境由负责人手动执行后才启用。以下24h内容仅为原决策历史，当前执行合同见`.scratch/cleanup-sign-removal/no-expiry-contract.md`。

`OUR DESIGN`：用户明确批准仅本人主动点击的效果评测可调用 pending 模型，要求接通并启动 worker；不是批准 primary/fallback 或固定评测通过。组织、账号、最长 24h 窗口与起始后新任务由私有 Registry 和服务端共同限定，不创建测试租户或测试登记表，不扫描历史队列。批准模型在 evaluation mode 也必须满足身份/时间范围。

生产路径仍只允许 APPROVED 且有真实 evaluated_at。评测模式保持 PENDING_EVALUATION/evaluated_at=null，独立 scoped discovery/claim；云端配置仅负责人手动执行。每 route 最多 5 次开始，失败占数；Google 单次保守成本预留 $0.90（本例外允许超过通用 $0.22），BFL 两路各 $0.05，总预留上限 $5，费用记录标注 upper bound，不冒充实际 usage/账单。额度耗尽的已启动超时任务只能进入人工检查，不重试付费提交。窗口、模型、许可和价格变化需重新审批。详细 SQL、私有配置和未验证门见 `.scratch/cleanup-sign-removal/cloud-runbook.md`。
