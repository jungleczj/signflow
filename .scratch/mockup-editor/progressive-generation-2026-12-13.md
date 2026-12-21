# 首图先展示、后置审核与取消后续生成

Owner：Mockup / Codex。2026-12-13，未编号产品规则追加；不另建编号台账。

OUR DESIGN（用户明确规则）：可解码候选保存后立即展示，不以效果审核作为首图门槛；后台继续审核，后续整轮检查明确改善且无退步时才替换，相同或未知保持当前。DAY/NIGHT必须属于同轮。需要夜景时，两张都实际加载才显示取消按钮；取消保留当前整轮、评审意见及可用Refine入口，不开始下一轮。已发出的供应商请求不能保证撤回，但其结果不得覆盖用户选择。若所选轮评审尚在执行，仅完成该轮评审后结束；后续Refine携带所选轮审核反馈并沿用既有一积分/只改不合格模式规则。

OBSERVED：仓库worker已在QA前保存candidate_day/night，但现有read RPC只读已审核DAY或DAY预览，NIGHT-only被TS合同排除。running preview与terminal publication的排序不同，存在终态再次换图风险。现有prepare/complete/fail接口负责最多三轮，可在同一合同收尾，不另建队列或状态机。现有schema183/184分别提供候选存储及Refine反馈。

并行预检：主代理负责editor/CSS/集成及Cleanup上一轮收尾；preview_contract负责新SQL及静态合同；history负责HTTP/client/server及测试；cancel_worker负责worker边界。三名代理均因配额退出，未声称并行包完成，主代理接管未完成部分；HTTP/client测试已有部分新增，保留并按最新“等日夜齐全”规则继续。无付费调用或角色写入。

验收：首图保存后QA前可读；NIGHT先返回可见；同等不换/改善无退步才换；终态与最后preview一致；有夜景时缺一路不得取消；取消权限/幂等/并发及后台评审完成后不再prepare；刷新保留所选图；Refine绑定所选轮反馈。五视口与焦点验证仅覆盖新增进度取消控件，不改其他布局。真实生产出图、120秒性能及付费Refine仍需编辑身份和获准预算。

云端：新前滚迁移仅从新schema机械生成；既有历史漂移仍存在，先本地验证、远程预演后再请求本次限定例外，旧审批不扩展至新迁移。尚未部署前不得称功能已上线。

## 追加图层与逐卡规格（用户后续规则）

OUR DESIGN：生成3D之后允许继续加入任意新的Artwork和Text Line，并立刻显示可编辑2D叠加。卡片内Generate只生成该卡片并保留其他层；底部Generate将全部当前2D待生成卡片在同一轮/同一图片请求中生成，不自动挑一张、不因多个新增项拒绝。既有3D必须保留；每卡冻结自己的spec、placement及尺寸，不能以后一次生成替换全部规格；刷新与重复追加恢复全部独立规格。

OBSERVED：当前代码showingCandidate时generatedOverlayArtworkIds强制为空，隐藏了所有新增2D；并且规格仅使用SUCCEEDED，导致新三轮best候选可见但尺寸失联。另底部按钮在MULTIPLE_NEW时明确抛错，和最新产品规则冲突，需移除并复用组合生成能力。CardLayer当前归档textLine却未归档Artwork的spec/placement，旧多Artwork规格只给最后一项尺寸，是历史能力合同缺口。

最小边界：冻结输入可用于画布、独立规格和编辑恢复；不将MANUAL_REVIEW冒充批准，不让候选尺寸自动进入已保存报价。真实完整追加与逐卡存档尚需合同/worker/SQL贯通验证，不能把单纯overlay恢复当作追加生成完成。

OUR DESIGN / 最新截图合同：每个招牌分别拥有完整两列规格卡，左侧独立Front View及确认宽高，右侧独立Cross-section、depth、Face/Return/Backing/Frame/Lighting/Mounting。多个招牌重复整张左右卡，不共用Primary右侧参数，也不能只保留最后一张卡。当前截图缺尺寸/Sign type not specified是需恢复的数据读取，不能以空模板当作完成。
