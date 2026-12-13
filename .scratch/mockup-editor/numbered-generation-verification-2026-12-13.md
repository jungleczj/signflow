# 生成运行时、批量卡片及逐卡规格集成证据

本文件是实现/验证证据，不维护任务状态；唯一台账为 current-task-status-2026-11-01.md。

## OUR DESIGN：最薄真实路径

- 300：冻结2D正面轮廓、圆角、宽高与位置；3D厚度、材质、日光投影由模型生成。
- 301：卡片Generate仅当前卡；底部Generate以一个composition包含所有待生成2D元素；DAY逐卡underlay保留已有牌，NIGHT直接采用完整模型图。MANUAL_REVIEW可见首图可作为同照片CAS父图，但不被提升为正式已批准结果。
- 302：每卡保存spec、placement、由服务器参考尺和真实前景像素确定的尺寸。读模型只返回cardElements白名单，隐藏underlay/path。每卡独立两列规格、材料、深度草稿；缺参考尺仍VISUAL_ONLY、不伪造尺寸。旧结果未保存足够几何时不猜历史确认值。
- 305：一次初始attempt结束后保存首图；首图完成解码且服务端允许时最多一次自动Refine，自动不额外扣积分。手动1积分，已达标无调用。失败项保留check/reason/fix，PASS清空建议；只有七项PASS、程序QA通过且高于持久基准置信度才替换；缺基准保留。比较模型的第二个BETTER标签不再是额外拒绝门。
- DAY原图的新任务采用冻结的BROWSER_REFINE_V1交付策略，DAY/NIGHT并发，单请求90秒；首轮运行预算120秒、Refine90秒，保存已返回图片。原图为NIGHT的场景转换仍需原有视觉证据链。90秒是预算/目标，不能强迫外部API在超时前交付有效图片。
- 304/306证据分别见cleanup-304-verification与cad-306-verification。

## OBSERVED：根因及当前diff验证

生产144历史版本可匹配，但SQL运行时缺cancellation_request、selector/cancel RPC；已部署完成函数仍把未达标任务回队列，且缺generatorFeedback白名单。191状态投影未上线，导致Original与刷新无法区分。客户端把待优化结果装入正式saved路径，刷新后Refine及首图丢失。旧卡批量明确MULTIPLE_NEW拒绝、组合初次未存underlay；规格共用Primary右栏且旧层没有独立输入。

- apps/web：`pnpm exec vitest run src/lib/projects/mockup-*.test.ts 'app/projects/[projectId]/mockups/new'`，74文件通过、1045测试通过、2个既有云端开关测试未运行；日志 `/private/tmp/signflow-latency.C9oYhp/mockup-full36.log`。新增JSON null归档边界另29项通过（archive-null34.log）。
- Playwright隔离fixture：10条通过，24.3秒，包括301批量后单卡、305解码门和刷新幂等、302独立双列材料/深度、306真实DXF、多视口取消。`numbered-browser29.log`与同名目录。五视口零溢出、键盘/Reduced Motion/console证据在产物内。
- 12项SQL生成/权限/归档合同通过。194–197合并remote事务预演和纯SQL行为断言通过后ROLLBACK，历史/模型授权记录不变；CLI dry-run清单只有四项，未带其他待迁移项。日志numbered-rollout23.log、numbered-cli-dry30.log。
- 生产构建于隔离源码副本通过（final-build36.log）；最终类型与定向lint均退出0（final-types36.log、final-lint36.log）。没有修改真实SSR登录权限或现有本地服务。

## 尚未验证的边界

上述本地浏览器使用接口fixture，不代表真实付费成功，也不证明每次1–2分钟。修复部署必须先取得本次四项历史差异例外；Playwright独立窗口需要负责人正常登录Admin。已打开真实project18/sign47测试窗口，尚未登录、未触发付费。生产仅普通项目，不建测试租户、不改Auth/角色、不批量模型重试。
