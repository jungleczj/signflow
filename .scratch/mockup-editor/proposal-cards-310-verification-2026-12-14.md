# Build Proposal 左侧卡片恢复与图片同步

任务310，2026-12-14，Owner：Proposal / Codex。状态仅维护既有唯一编号台账；本证据不表示生产已发布。

OBSERVED：对照用户截图及既有页面代码，左卡JSX没有在最近提交被删除；12月13日首图改为MANUAL_REVIEW保存后，下游只读SUCCEEDED/current，Concept数组为空，所有逐Concept卡片一起消失。根因与真实角色回读见flow-regression-root-cause-2026-12-14.md。恢复使用305的统一可用图读合同，不改变QA结论或正式接受指针。

恢复原有Concept、关联地图、Before/Day/Night、Measurement diagram、Cross-section detail、Per-element dimensions、Colors、Options、Sign elements及既有Proposal settings。无图、过期Cleanup和失效Artwork仍不能伪造卡片。用户已批准该页360/390窄屏工具栏换行/宽度修复，按钮/顺序/文案不变，CSS限定当前Proposal顶部栏。

用户最新明确：三次后仍未全通过的最优图也要进入Proposal和新PDF，无需人工确认；Refine真正替换Mockup后同步替换。当前实现左卡和PDF预览共同使用同一可用版本；复用现有无数据artifact/realtime失效通知及focus重读公开授权投影，修复页面保持打开时停留旧图的问题，不在浏览器事件中传图片或租户数据。已发送文档继续按现有不可变版本合同处理。

三方核对：用户提供原左卡截图/仓库原JSX为既有验收基线；Vuely-first壳层沿用原应用，不推断Vuely模型或内部渲染；本diff仅恢复用户点名的页面卡片、同步和批准的窄屏工具栏，没有重设计其它页面。新同步行为属于OUR DESIGN。

当前diff验证：完整84文件1,412规则通过/2个既有云开关未跑（mockup-full106.log）；web TS、33文件lint、隔离构建退出0（types106/lint106/prompt-build108），864受比较源码hash一致（build-current-source-readback108）。Proposal专用Playwright使用Google Chrome，6/6通过（proposal-final109.log）：五视口1440/1280/768/390/360无横向溢出、按钮在工具栏内、键盘焦点、Reduced Motion、刷新保卡、零pageerror及零console error；打开状态下Refine新hash同时更新左卡与PDF预览，无确认弹窗、无业务写。该fixture不是生产PDF发送或签署验收。

同步红测实际得到旧hash 1，修复后读到新hash 4（proposal-sync-red101.log）。首次绿跑暴露fixture未模拟额度和预算只读接口，已补齐真实响应形状，保留unexpected断言；没有删检查或掩盖产品错误。最终截图在[evaluation/proposal-cards-310-2026-12-14](evaluation/proposal-cards-310-2026-12-14/)，1440完整卡片与360工具栏已目视核对；截图前移开指针关闭原应用导航悬停态，不改导航行为。

依赖305的可用图读模型及正式发布；生产尚未上线本提交，真实新图/导出/项目状态仍与当前生成方案合并验收，保持IN_REVIEW。
