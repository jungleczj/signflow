# 单 Artwork 规格存档与后续追加验证

任务302，2026-12-14，Owner：Mockup / Codex，IN_REVIEW。唯一编号状态仍在既有 current-task-status-2026-11-01.md。

OBSERVED：全流程审查发现，非组合、非 cardUpdate 的单 Artwork 生成在 finishCard 提前返回，仅保留图片；confirmedScale 虽已在数据库 manifest 冻结，但结果没有逐卡 confirmedDimensions。隔离红测实际得到 cardLayers=undefined，证据 /private/tmp/signflow-latency.C9oYhp/full-flow-audit-red89.log。

最小修复只对明确携带 confirmedScale 的新合同存档单卡：有参考时记录冻结英寸，无参考时记录 null/VISUAL_ONLY；DAY 同时保存真实原背景 underlay 的 hash 和范围，NIGHT 保留模型整帧并记录卡片，不本地补画。旧合同没有该字段时沿用原行为，不猜历史尺寸。未从生成后的投影、阴影或光晕大小反推规格。

当前 diff 验证：worker/reviewer 190 项通过（worker-review94.log）；84 文件的1,410项通过、2个既有云开关未运行（mockup-full95.log）；tsc、定向 lint 和隔离生产 build 退出0（types95.log、lint98.log、prompt-build95.json）。额外真实执行本地 worker 的3条定向测试通过（single-append96.log）：单卡校准与无校准归档；单 Artwork 初次生成→追加文字→移动原 Artwork，日夜均保留两个独立规格，DAY 正确恢复旧背景。该三阶段测试使用供应商 fixture，不能冒充真实付费出图。

本补丁按302分离暂存 worker 的两个实现 hunk 和六个测试 hunk，未混入305的请求日志、Refine或其它任务。云端197合同已部署，无新增302迁移；真实生产刷新、CAD导出和新付费几何验收仍未闭合，不能标DONE。
