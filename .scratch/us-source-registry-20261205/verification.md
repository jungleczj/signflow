# 2026-12-05 验证记录

- RED：`node --test scripts/db/discovery-schema.test.mjs`，exit1，schema 尚不存在，两项失败。
- GREEN：相同命令 exit0，2/2；`schema-test.log`。
- `node scripts/db/validate-migrations.mjs` exit0；`migration-validation.log`。
- 生产 ref：cqgahycxekkmjgowwldo；根目录 linked ref、ADR-0005、任务 CLI ref 相同。新插件账户仅列出另一 inactive 项目，未对其执行 SQL。
- 只读 CLI 查询成功，远端112条历史。`migration-preflight.json`记录5条无关 local pending，均排除；未改写、伪造或修复 history。任务 CLI 仅复制112条已部署仓库文件＋本次机械生成 migration。
- `supabase --workdir .scratch/us-source-registry-20261205/cli-reviewed db push --dry-run --linked` exit0，仅列出20261205090000_discovery_source_contact_archive.sql。
- 同工作目录 `db push --linked --yes` exit0，单条新迁移已应用。
- 共有来源研究：51州级辖区/115入口；95内容核验，20仅URL。技术可读样本不等于可用早期商机。
- 证据导入与实际拒绝/不可变检查尚在执行，不预报通过。
- 本轮无UI改动，Vuely可见对标不适用；仓库Discover来源/缺失真实性与安全合同适用。未新增租户、Project、自动外联、付费接口或全国定时同步。

缺口：首轮覆盖不是全市覆盖；当前公开档案尚未接入前端/租户采用。Owner Codex；下一步需按现有已登录应用服务选择真实org/actor并验证suppression，不把公开档案绕过授权直接暴露。采购权限与电话可达性由实际证据或合法人工确认解除，不能通过评分推定。

## 实际入库与拒绝路径

- `python3 scripts/contacts/build-discovery-archive.py` 最终exit0；import-summary.json记录精确SQL hash。私有SQL579686字节、457条范围化INSERT，静态无破坏性发现。姓名/电话/原始HTML仅0600私有文件，不进入源码或fixture；对应目录已gitignore。
- 精确hash入库exit0，原SQL重放exit0；重放前后2 leads /1 contact /4 contact_evidence /7 raw records一致，没有重复创建。
- 之后新增Travis DBA配置v2（原v1保留）和4410完整原始PR快照，属于有意新增，不是重放重复。规范来源SQL：travis-source-version.sql。
- `db query --linked -f <absolute>/supabase/tests/discovery_archive.contract.sql` 首次真实执行exit0，cloud-contract.json：9表全部强制RLS/API角色拒绝；原始快照、来源版本更新被55000拒绝；无依据采购权限确认被check约束拒绝；匿名和authenticated实际SELECT被拒绝。
- 首次使用相对SQL路径因CLI workdir找不到文件，exit1、未执行SQL；已修正为绝对路径，保留失败事实。
- `node scripts/verify-workspace.mjs` exit0；workspace-check.log。本轮定向diff check exit0。整仓diff-check另有既存settings/organization-surveyor-roster.tsx:172尾空行，未改无关文件。
- 采访站直接HTTP403记录UNAVAILABLE。未声称抓到官方邮箱/网站电话：品牌HTML中的平台示例值已排除。
- 店名/身份可追溯不等于电话号码已接通、招牌采购人确认或供应商尚未选择；全部保持UNKNOWN。阶段最高IN_REVIEW。

## 最终回读

`db query --linked -f /Users/chenzhijiang/Documents/ChatGPT/totti/supabase/tests/discovery_archive.contract.sql` exit0，结果 `cloud-contract-final.json`：51州级辖区、115许可来源、26条身份/联系人路径（27配置版本）、2线索、1候选联系人、4联系人证据关联、8原始证据、46条NOT_RUN；raw_hashes_valid=true，archive_contract=PASS，auto_active_sources=0。

最终 `node --test scripts/db/discovery-schema.test.mjs` exit0（2/2）、`node scripts/db/validate-migrations.mjs` exit0、Python编译exit0、定向Prettier和diff-check exit0。已部署migration与schema文件机械组合逐字一致。没有因本轮新增UI，未重跑无关UI截图或宣称整仓测试全绿。

未关闭：联系人自动多源执行器、实际租户/页面采用、4410新租户识别、采购权限/供应商选择与电话可达性。Owner Codex / 产品负责人；分别以固定来源运行与授权集成、独立经营主体证据、合法商务确认解除。CONTACT-1/2/3尚未达到全部逐源验证和人工验收，因此保留未完成状态，不凑本地完成提交；没有Git push。


用户另开采购调研任务（2026-12-05）：已创建独立Codex会话01a24559-f71a-7c53-9c5c-cf9067f9e602，题目“美国门店招牌如何采购与选择供应商”。研究只写docs/research/2026-12-05-us-signage-supplier-procurement-channels.md；不共享schema/数据库/UI/AGENTS写权限。任务区分独立店、加盟/直营、总包代采、公共项目，验证公开招投标与私下询价及采购时机；父任务当前档案结果与未确认采购状态已明确交接。
