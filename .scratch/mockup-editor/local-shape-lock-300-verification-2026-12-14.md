# 局部生成分支的形状与确认尺寸约束

2026-12-14，任务300的验证证据；编号状态只维护current-task-status-2026-11-01.md。

OBSERVED：基础模板在26b08f2中已使用confirmed尺寸，但局部生成代码`promptForLocalSignRegion`、`promptForLocalComposition`、IndependentNight和DayFromNight分支会把这些段落重写为approximate footprint/size。真实任务113捕获的DAY全文也包含该局部旧措辞；这能解释“基础模板已改，最终请求仍存在放大缩小歧义”的缺口，不能把最终输出的所有漂移都归因于它。

修复仅涉及这些生成提示词的局部重写：确认轮廓/宽高/位置保持锁定，缺高度时由原稿精确比例与确认宽度派生；保留正确墙面透视投影与foreshortening，不把圆角/孔洞/实心/颜色分区交给模型重新设计。不改变Cleanup模板或其它UI。

验证：全量回归先暴露一条旧断言仍要求approximate文案，未删除测试；改为要求confirmed措辞并新增普通DAY/NIGHT、独立NIGHT、DAY_FROM_NIGHT四分支及五种组合阶段的严格约束验证。新增组合fixture最初使用不受支持的旋转，按原有零旋转合同修正fixture，未放开产品限制。29项本文件测试全部通过（local-shape-lock81.log）；随后完整84文件1,403项通过/2个既有云端开关未运行（mockup-full82.log），tsc/lint/隔离构建退出0，864源码hash一致。

当前是本地已验证改动；21:23 Git审查服务恢复后按300独立暂存这两个源码/测试文件与本证据、自有台账段落，保留其它任务未提交内容。新完整84文件1,410项通过/2个既有云端开关未运行（mockup-full95.log），不代表已发布或原稿像素保真输出通过真实付费验收。
