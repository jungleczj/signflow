# Triage Labels

| 规范角色 | 本仓库标签 | 含义 |
|---|---|---|
| needs-triage | `needs-triage` | 等待负责人判断严重度、范围和归属 |
| needs-info | `needs-info` | 缺少复现、业务决定或外部信息 |
| ready-for-agent | `ready-for-agent` | 范围、依赖和验收完整，可由代理独立执行 |
| ready-for-human | `ready-for-human` | 需要人工权限、商业/法律决定或线下验证 |
| wontfix | `wontfix` | 经过记录的决定，不进入计划 |

一次只能有一个主要 triage 状态。`blocked` 是交付状态，不替代 `needs-info`；必须同时记录阻塞原因、owner 和解除条件。

