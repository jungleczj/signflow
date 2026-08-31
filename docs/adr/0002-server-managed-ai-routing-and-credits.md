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

