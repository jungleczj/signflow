# Technical Debt Tracker

本文件只记录跨任务且不能在当前纵向切片内安全清理的已确认技术债。任务局部问题先写入对应 `.scratch/<feature>/` issue；不得把未确认想法或产品范围放入技术债。

## 登记格式

| ID | 问题与证据 | 影响的不变量 | Owner | 触发/截止条件 | 验证命令 | 状态 |
| -- | ---------- | ------------ | ----- | ------------- | -------- | ---- |

状态只使用 `NOT_STARTED/IN_PROGRESS/BLOCKED/IN_REVIEW/DONE/DEFERRED`。没有 owner、证据和可验证退出条件的条目不得登记。

## 当前条目

暂无已登记的跨任务技术债。不得把“暂无”解释为仓库不存在局部 issue；应继续查看 `.scratch/` 和研发主台账的 RAID。
