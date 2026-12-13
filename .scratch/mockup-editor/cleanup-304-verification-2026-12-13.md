# Cleanup 持久背景与 Original 证据

范围为 #304，任务状态仅在唯一编号台账。

OBSERVED：活动引用缺失时，旧前端可能读到同Sign其他照片的擦除结果；会话加载又仅按活动ID回退母图。生产投影缺少RESTORED状态及Cleanup照片归属，无法区分主动Original和刷新。

OUR DESIGN：仅使用当前照片/会话已持久版本；明确Original（RESTORED）始终使用母图；APPLIED缺指针仍显示该照片最新已保存版本。新194 schema独立前滚，只替换授权workspace投影，不改图片、积分或旧历史。

验证：
- 当前diff `apps/web`：Cleanup background 11项、cleanup-ui-model 23项，以及规格UI/data35项，共69项退出0；日志 `/private/tmp/signflow-latency.C9oYhp/task304-302-final25.log`。
- 最新迁移和原191机械生成合同4项通过，包含tenant/project/sign照片归属和无破坏DDL。
- 唯一生产ref核对；194单项及194–197合并事务预演、纯规则执行通过后ROLLBACK，144历史不变、业务行/图片/积分无写入；`numbered-rollout23.log`。

尚待负责人限定历史差异例外、部署和新浏览器真实刷新/Original验收；不将预演称为已上线。
