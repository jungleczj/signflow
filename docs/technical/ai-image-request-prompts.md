# 图像请求的完整提示词记录

本文件说明实现合同与查询方式，不替代编号任务台账。2026-12-14 当前实现仍待生产迁移与发布，不能声称已在后台产生记录。

OUR DESIGN：数据库表为 **`private.ai_image_request_prompts`**。在唯一 Supabase 项目的后台选择 `private` schema，再选择 `ai_image_request_prompts`；也可用有权限的 SQL Editor 执行下列只读查询。该表不向浏览器 Data API 或普通产品登录角色开放。

```sql
select captured_at at time zone 'UTC' as captured_at_utc,
       job_kind, job_id, parent_job_id, refinement_trigger,
       attempt_no, stage, mode, model_id, prompt_hash, prompt_text,
       text_parts, image_inputs, request_options, request_hash
from private.ai_image_request_prompts
where project_id = 19
order by captured_at, id;
```

将 `project_id` 换成需要核对的项目。只看某次生成及其 Refine 时，可再加 `and job_kind = 'MOCKUP' and job_id in (113,114,115,116)`。记录从上线后的真实请求开始产生；此前没有捕获的最终请求不能按模板重建后冒充原始记录。

| 字段                                   | 含义                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------- |
| `prompt_text`                          | 实际最终请求的全部文本段，以空行拼接，便于完整查看                      |
| `text_parts`                           | 各文本段的原始内容、角色及实际顺序位置；这里保留精确的分段信息          |
| `image_inputs`                         | 附件标签、顺序、MIME、内容 hash 和字节数；不保存图像字节                |
| `request_options`                      | 当次生成选项及结构化响应 schema；不保存请求头                           |
| `request_hash`                         | 实际发送的完整 JSON body 的 SHA-256，包含图像输入后的请求摘要           |
| `prompt_hash`                          | `prompt_text` 的 SHA-256                                                |
| `job_kind` / `job_id`                  | Cleanup、Mockup 或原照片分类的服务端身份                                |
| `parent_job_id` / `refinement_trigger` | 上一轮任务以及 AUTOMATIC / MANUAL；从数据库任务派生                     |
| `attempt_no` / `stage` / `mode`        | worker 轮次、Generate/Refine/审核/场景转换等阶段、DAY/NIGHT/PAIR/SOURCE |
| `captured_at` / `capture_boundary`     | 数据库保存时间及最终请求提交前的捕获边界                                |

Mockup 的初次生成、自动/手动 Refine、独立审核、必要场景转换/分类，以及 Cleanup Generate/Refine/Detect 都复用此记录入口。供应商 fallback 的实际每次请求有独立 ID，并记录实际选中的模型。所有文本都在最终请求构造完毕后捕获，包含本轮具体评审意见与修复要求，而非保存尚未拼接的模板。

写入必须先得到数据库确认，之后才向付费模型发送该请求。记录存在只证明已准备并保存最终请求，不能单独证明供应商收到、生成完成或七项审核通过；结果应关联原任务和 attempt 的现有状态、usage/费用及评审记录。超时、拒收与失败不能覆盖旧提示词记录。

权限与租户归属从有效 job lease、组织和成员身份派生；上传时的原照片分类由有效分类 reservation 及原照片 uploader 派生归属。浏览器不能伪造组织/actor写日志，过期 lease 和其他 job 拒绝；相同 request ID 的冲突重放拒绝。表无客户端读写授权，强制 RLS；密钥、Cookie、Authorization、图像 base64 不进入记录。归档等待最多5秒，失败不会继续付费调用，避免数据库归档无限挂住生成。

事实源：[205 schema](../../supabase/schemas/205_ai_image_request_prompt_records.sql)；最终请求取样器：[image-model-request-record.ts](../../apps/web/src/lib/projects/image-model-request-record.ts)；真实角色回滚合同：[ai-image-request-prompts.contract.sql](../../scripts/db/ai-image-request-prompts.contract.sql)。

OBSERVED 本地验证：完整 Mockup/Cleanup/场景/状态相关84文件的1,412项通过，2个既有云端开关未运行（`mockup-full106.log`）；覆盖最终文本/附件hash、仅拷贝模型身份白名单、5秒归档超时、Generate/Refine模式与修复意见、归档失败不得触发付费请求。22项SQL/脚本合同、迁移校验、工作区检查、web类型与33文件定向lint通过，隔离生产构建退出0（`prompt-build106.json`）；它基于任务overlay，不冒充已经提交/发布的版本。

OBSERVED 远程权限与归档：负责人明确批准205限定回滚预演后，最终`prompt-record-preflight98.json`通过真实service_role最终全文/分段/hash/归属/父轮/真实attempt写入、幂等、冲突拒绝、其它job/错误lease拒绝、匿名/普通角色写入和私有表读取拒绝、强制RLS。整个事务ROLLBACK后151条历史、函数/权限、项目19任务/attempt/current/审计/照片/Cleanup摘要一致；0新任务、0模型调用、0费用。原照片已分类、Cleanup已终结，先前模拟被不可变保护拦住，未关闭保护；最终只验证这些终态不能写入。**未分类照片及RUNNING Cleanup的正向归档尚无生产实测，本地provider/runtime测试通过，下一次真实授权流程仍须回读验证这两个分支。**

部署顺序必须先完成精确迁移清单及正式前滚，再部署使用此记录入口的worker。CLI只读dry-run已确认仅201–205五项；当前生产仍无205，历史差异例外尚未获正式迁移批准。不能用旧生产表或本地文件冒充后台已归档；113–116的历史捕获仍是本地真实证据，未伪造回填数据库。审批服务额度恢复后已执行受审的本地提交和获准预演，没有绕过先前拒绝。

## Refine 上线顺序

先完成 205 的部署和权限回读，再发布新应用。系统通过服务端入口 `api.start_mockup_refinement_with_prompt_log` 启动手动和自动 Refine。新入口缺失时返回 `MOCKUP_SCHEMA_NOT_DEPLOYED`，不会回调旧的扣分入口。此保护仅针对部署缺项，不能证明过去的调用被模型接收，也不覆盖后续网络或写入失败。记录以实际送出的请求文本为准，旧任务的冻结提示词也会在请求出口应用七项验收规则。
