# Site survey status：默认清单与持久化设计

日期：2026-10-03。状态：IN_REVIEW（用户收到书面设计后要求“实施计划”，允许进入规划；功能与 UI 尚未验收）。

## 已确认范围与证据

- OBSERVED：用户要求点击 Edit Survey 页的 Open，打开所提供截图蓝框内的 Site survey status 弹窗；保留当前白天模式，不重新设计结构。
- OBSERVED：用户在本轮明确确认，每个项目默认包含 Check facade type、Power Source、Width 三项，勾选后保存，刷新后恢复。
- OBSERVED：参考图包含标题、副标题、总进度条、PM checklist 区域、完成/剩余徽标、下一检查项、可勾选行，以及 Sign evidence / Review / Ready / Missing / Exceptions。
- INFERRED：截图本身不足以证明完整 Survey 评分算法、异常豁免规则或模板管理能力。不得把截图的 1/7、1/3、0/3 固化为真实项目数值。
- OUR DESIGN：本设计仅补齐已确认的三项布尔清单和状态弹窗，不实现完整模板编辑器、异常豁免、离线同步或新的 Survey 完成状态机。

原始证据：用户附件 `codex-clipboard-6eab4408-533b-4033-a8e6-2b26dc822001.png` 与 `codex-clipboard-326052ad-de08-4fa2-aa26-b0c222674422.png`。
仓库基线：`docs/technical/supabase-database-schema-spec.md` 第 6 节、`docs/ui-evidence/phase-2-project-dual-entry-workspace.md`、`.scratch/project-survey-reference/README.md`。

## 用户可见行为

1. Open 可用；打开居中应用内弹窗。标题与关闭按钮固定，内容较高时内部滚动。Escape、关闭按钮均能退出并把焦点交还 Open，背景不可操作。
2. 三项顺序固定，类型徽标为 Check。初始未勾选；勾选和取消勾选都通过保存命令更新同一 response。Width 在本轮只表示检查确认，不是假尺寸输入或实际测量。
3. 已保存勾选项显示绿色勾、删除线及 Checked；未完成项保持普通文字。显示真实的 n/3 complete、剩余数和下一未完成项。
4. 保存中禁用当前项的重复提交；成功使用服务端返回状态。失败保留最后确认状态，显示可重试错误及 trace，不伪装为已保存。其他项目的数据不可混用。
5. 重新加载、重新打开或重新登录后，从数据库读取已保存响应；不使用 localStorage 作为事实源。
6. 页面摘要与弹窗共享同一个清单读模型，完成数、下一项、进度实时一致。照片与 Sign 继续使用现有真实数据及共享 Sign 外观。
7. Review 关闭弹窗并定位当前页 Project signs；焦点落到该区域标题，不新增重复的证据编辑界面。

## 进度语义（OUR DESIGN）

- PM progress = 已确认 true 的默认检查项数 / 3。
- Sign Ready 暂沿用当前页面定义：至少一张仍关联该 Sign 的照片具有对应的 FIELD_CALIBRATED measurement。Missing = 当前未删除 Sign 数减 Ready 数。
- 顶部进度条仅表示本弹窗覆盖的检查范围：(PM 已完成数 + Ready Sign 数) / (3 + 当前 Sign 数)。可访问名称明确为 Checklist and sign evidence progress；它不是完整 Survey 评分，也不能解除 firm quote 门。
- 新增/删除 Sign 后重新计算分母与证据计数，不改变已经保存的 PM 响应。
- Exceptions 没有持久化业务模型，本轮显示“— / Not available”，不伪造 0，也不允许异常自动替代测量。
- 全部勾选不能自动提交 Survey、写 survey_complete、创建 measurement 或改变报价准确性。现有明确完成动作和测量校验不变。

## 方案选择与领域边界

选择已有技术规格中的版本化 SurveyTemplate / Item / Response 的最薄实现，而不是：

- 把响应塞进 site conditions 或 workflow milestone metadata（会混淆现场证据与状态机）；
- 为弹窗另建不兼容的临时 checklist 表（会与既有规划产生第二套事实源）。

采用 `app.survey_templates`、`app.survey_template_versions`、`app.survey_template_items`、`app.surveys`、`app.survey_responses` 的最小必要字段。
本轮只启用 CHECK 类型，不同时建设其他回答类型和五类模板管理功能。

- 模板发布版本及其三个 item 不可变；项目实例绑定一个版本。后续模板变化不得改写既有答案。
- 所有表含 organization_id；组织、项目、模板、版本、item、response 的关系使用同组织复合外键。
- instance 唯一键为 organization_id + project_id + 模板身份；response 唯一键为 organization_id + survey_id + item_id。同一检查项更新同一 response，不能每次勾选创建一条新答案。
- response 保存 boolean、版本号、actor、UTC saved_at；实例和模板身份有明确唯一约束以保护并发初始化。
- 招牌默认 item 定义属于 vertical-signage 的版本化注册项。通用持久化服务不依赖 signage；匹克球场 fixture 使用另一组 CHECK 标签证明同一命令契约可移植。

## 初始化与现有项目

- 默认模板是用户确认的产品配置，不是示例项目数据。项目从未保存过清单时，读取返回版本化默认定义、false 初值和明确的未回答状态。
- GET 只读，不能因打开弹窗写数据库。首次用户勾选在同一事务内幂等建立组织模板/版本/item、项目 instance 和对应 response。
- 新旧项目一致适用，不进行生产全表回填，也不修改已部署的 createProject migration。重复或并发第一次保存只能得到一个实例。
- 不允许客户端提供任意模板 JSON/标签来写数据库；服务端从已注册默认版本取得定义，数据库验证版本和 item 所属关系。

## 应用合同与一致性

- 独立的项目清单读写入口，复用当前服务端 session 验证和 Project 权限边界，不使用 service-role 绕过用户权限。
- 读取返回 projectId、organizationId、templateVersion、items（key、label、checked、answered、version、savedAt）及 canEdit；响应禁用缓存。
- 更新输入为 projectId、itemKey、checked、expectedVersion、idempotencyKey。organization 与 actor 由可信 session/项目关系解析，不能由浏览器随意指定。
- 更新在数据库事务内检查身份、组织、权限、模板归属和预期版本，保存 response、审计事实和幂等结果。未回答 response 的预期版本为 0。
- 同一 key + 同一 payload 重放返回原结果；同一 key + 不同 payload 返回 409。幂等校验先于版本冲突，确保网络响应丢失时重试不会误报冲突。
- 其他标签页/会话更新导致版本冲突时，不自动覆盖：重新读取权威状态并提示用户再次选择。接口返回的旧重放结果不能覆盖客户端已取得的更高版本。
- 失败包含稳定错误码及 trace；401/403 不重试，409 读取后提示，暂时性失败由用户显式重试并复用原幂等键；不无限重试。
- 保持照片上传、地图 placement、Survey 完成与 Mockup 接口不变。此次改动不能重新引入已修复的 placement 503。

## 权限与迁移

- 读取需要有效登录、目标项目存在且 active organization membership；viewer 只读。
- 更新需要 active membership 且为 owner/admin/sales/estimator/designer/surveyor；这是本清单的明确角色白名单，不扩大其他命令权限。移除 membership 后旧会话也必须被拒绝。
- 表启用并强制 RLS，显式授权读取。写入仅通过受审应用命令；如复用 private SECURITY DEFINER 模式，必须固定空 search_path、显式 auth.uid/组织/角色检查并撤销 PUBLIC/anon 执行权。
- API wrapper 与 private runtime 的精确 EXECUTE 权限都纳入检查，避免重复此前上传权限缺口。禁止对整个 private schema 批量授权。
- 仅修改 `supabase/schemas/` 事实源，机械生成新的 forward migration；不修改已部署迁移、不执行 reset、不回填或覆盖未知生产业务数据。
- 代理不执行任何云端 DDL/DML。提供 SQL、只读核验和手工验证步骤，由负责人执行并回传。真实持久化和权限测试在此之前保持未验证。

## UI 与启用门

按截图复刻信息层级、进度条、左右徽标和分组边框，使用现有白天色系与应用壳层。不得导入截图中的客户、品牌或素材。
先完成独立受控组件和仅测试使用的 fixture 预览；在 Product Owner 验收前不把新的持久写命令接入生产 UI。真实数据不可用时呈现加载/错误，不能回退样例。

五视口：1440×900、1280×720、768×1024、390×844、360×800；验证零横向溢出、零 console/page error、键盘焦点、焦点陷阱/返回、Reduced Motion。

## 验收与并行边界

- 领域单测：默认三项、部分/全部/零 Sign、取消勾选、计数、模板版本、旧响应不覆盖新版本。
- HTTP/adapter：身份/角色拒绝、无效 key/boolean/version、trace、no-store、幂等重复、冲突和失败恢复。
- DB 合同：跨租户读写拒绝、viewer 写拒绝、失效 membership、复合外键、同 response 更新、并发初始化、幂等 payload 冲突及准确函数授权。静态或 mock 测试不能替代云端门。
- 浏览器：Open/关闭、勾选与计数联动、失败不假成功、刷新读取、Review 定位、上传/地图回归；本地拦截测试与真实人工持久化验收分别记录。
- 并行分为 UI 组件/样式、领域与 API、SQL 与 DB 合同三个独立写面；主智能体负责父组件接线和最终集成，公共类型先冻结，共享文件串行修改。

## 本次设计交付状态

本文件只记录设计，不代表已经实现、生成迁移或通过测试。现有上传权限修复仍是独立事项，不因这次清单确认而视为部署成功。
Owner：当前研发负责人；规格与视觉验收、云端执行 Owner：Product Owner。
下一门：审核[实施计划](../plans/2026-10-03-survey-status-checklist-implementation.md)后，保留用户指定的多智能体并行方式执行；不提前启动新的研发阶段或提高原阶段完成率。
