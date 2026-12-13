# Cleanup 异常恢复记录（2026-12-13）

范围是恢复单次擦除与局部环境补全，保持原图其余像素、原始透明度和已提交的 3D/Refine 工作。该消息没有任务序号，不新增编号任务台账。

- OBSERVED / 已观察：生产只读查询显示 10:37 请求在 0.6 秒内失败，错误 `CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED`；10:12 请求在 12.9 秒后被本地 `CLEANUP_QA_REJECTED` 拒收。均未保存新图片。
- INFERRED / 实现推断：402 来自既有 Google 接口；单凭 HTTP 状态不能确定具体计费子原因，需安全分类证据。自动定位器只选择一个最大连通区域，无法完整处理多个分散招牌；不能将这一代码缺陷直接等同于 10:12 现场根因（未保存该次候选图）。
- OUR DESIGN / 我们的设计：先复现多个分散擦除区域，逐区域保留原背景色、只合成局部有效变化；整图改写继续拒收。为定位失败补充固定枚举诊断，不写入图片、原始供应商报文、凭据或客户信息。
- 并行预检：供应商错误诊断与像素定位修复互不依赖；共享数据库只读，付费模型不重放。3 个既有子智能体均显示额度耗尽，当前无法启动代理并行，主智能体推进，独立只读检查使用工具并发。
- 验收：多处招牌全部移除、各自色偏修正、区域间像素与非招牌区域逐字节不变；整图重建仍被拒收；402 不自动重复付费请求；定向测试、类型检查、diff 审查和生产部署读回。
- 状态：IN_PROGRESS。生产 402 尚未解除，未执行付费模型复测；实际端到端恢复不能宣称完成。

## 当前 diff 实测

- OBSERVED / 已观察：生产 Vercel 安全日志显示 10:37 的 fill 在 128ms 返回 JSON HTTP 402，任务总时长 565ms。未进入图片合成；没有重试、保存或替换现图。Google 官方 2026-09-18 公告将预付额度耗尽归为 402；此旧响应未留原文，尚不能确认该账号的具体计费子原因。
- OBSERVED / 已观察：分散双招牌、各自不同色偏、区域之间不相关亮度变化的合成回归先红，旧实现残留 1160 个字/阴影像素；改为保留多个有消失笔画证据的局部区域后，残留为 0、原本可见背景变化为 0。额外区域不得仅因亮度变化纳入。原整图重建拒收及单底板保护测试继续通过。
- OUR DESIGN / 我们的设计：分别采样和校正每个底板，不使用包住多个招牌的整栋建筑外框；保留总局部面积上限。QA 仍使用原终态错误码，附加固定 `NO_LOCAL_REGION` / `EDIT_TOO_LARGE` / `NO_EFFECTIVE_CHANGE` 日志。402 仅在有界响应匹配官方错误格式时归为 `PREPAY_CREDITS_DEPLETED`，否则保留未分类；不保存报文或增加重试。
- OBSERVED / 已观察：`apps/web` 执行 `pnpm exec vitest run cleanup src/lib/projects/mockup-generation-server.test.ts --maxWorkers=2 --no-cache`，30 文件 475/475 通过、退出 0；加入额外不相关亮块后，`localize-direct-edit.test.ts` 与 `mockup-generation-http.test.ts` 49/49、退出 0。日志为 `/private/tmp/signflow-latency.C9oYhp/cleanup-all13.log`、`cleanup-final13.log`。`tsc --noEmit --incremental false --pretty false`、8 文件 ESLint、`git diff --check` 均退出 0。
- OBSERVED / 已观察：干净导出 HEAD `228425a` 并叠加本轮 12 个源/测试文件，在 `/private/tmp/signflow-latency.C9oYhp/cleanup-build13` 用占位 Supabase 公共配置完成 Next 生产构建、类型和 lint，退出 0；无生产凭据、真实数据或付费调用。源文件 SHA 记录为 `cleanup-build-hashes13.json`，构建日志 `cleanup-build13.log`。
- IN_REVIEW：代码定向验证完成，生产部署和只读回读待执行。线上实际恢复仍阻塞于图像供应商计费状态；需要 Owner 确认余额/计费后以授权图片和预算执行一次真实擦除。10:12 候选未留存，不能声称该次 QA 拒收已经由上述双招牌回归证明解决。

## 充值后复核

- OBSERVED：`58199de` 已推送且生产部署 READY，生产域名已绑定；后续 `640aa2b` 也已生产 READY。Owner 报告充值后仍失败。13:12:11 这笔请求由同一图像接口正常生成，fill 8896ms、全任务 9289ms；随后 `cleanup.localize.rejected` 明确记录 `EDIT_TOO_LARGE`，没有保存或替换图片。因此该次故障与旧 402 不同，计费请求已通过。
- INFERRED：从原图和候选的全图差异反推授权编辑区域，再按矩形总面积拒收，本身会把环境噪声连接成大区域。之前的双招牌修复并未覆盖这个真实边界，不能据局部合成的通过声称整体擦除已恢复。
- OUR DESIGN：停止以放宽 45% 面积上限解决异常；先取这笔 780×585 原图及同源已保存结果做无付费检查，比较笔画边界定位和既有分割/局部补全链路。原图/结果只进私有临时目录，哈希核对，不进入源码或日志。当前失败候选未持久化，实际像素级复现仍需一次明确预算的模型验证，不能用合成测试代替。

## 方向修正与待验模型（2026-12-13）

- OBSERVED：Owner 连续询问模型精准定位、为何必须矩形、哪些模型能直接完成擦除与补全，以及是否可不做本地修补。当前在线仍为 `gemini-nano-banana-2.1`，未自动切换供应商或模型。用户在本轮的“批准”仅回答两项 Refine 数据库迁移问题；Cleanup 单次 0.50 美元重放问题仍未明确回复。
- OBSERVED：读取同源原图及旧输出后，差异像素约 16.46%，差异连通框却覆盖 60.53%，旧区域推断因而拒收。手工已知位置的离线实验可以局部保留颜色，但不证明模型自动定位准确，也不证明模型原始输出合格。该实验不作为生产验收证据。
- OBSERVED：独立只读审查发现 BOXES 原型将整图增亮一级也判为有效擦除、重复区域面积被相加、thought 文本混入公开结果、旧 prompt 禁止文字与新 JSON 指令冲突。原型所有 575 项本机关联测试通过仍未覆盖这些真实边界，不能据此上线或切 Registry。
- OUR DESIGN：停止扩展该矩形与本地再修补路径。已将 7 个修改源/测试文件、2 个新增模块及 Registry 草案完整快照和 patch 隔离至 `/private/tmp/signflow-latency.C9oYhp/cleanup-boxes-prototype-*`，运行时代码恢复到已提交状态；没有丢弃其他会话修改。隔离清单为 `cleanup-boxes-prototype-archive13.json`，未执行任何相关 Registry 写入。
- OUR DESIGN：下一条最短验证路径是原图和清除指令直接输入图像模型、单次返回已补全完整图，后端只校验/存储、不对结果补色、重建或拼接。评测模型的原始输出；只读质量校验与本地修图分开。若要求非目标区域逐像素不变，可另评供应商原生硬蒙版，但必须如实记录取得蒙版是否需要独立调用，不能冒充一次请求全包。
- OBSERVED / 外部能力：截至 2026-12-13，Google 官方 `gemini-nano-banana-3` 文档列出原生物体分割、图层分解及 hard mask 编辑（遮罩外保留）；硬蒙版需同尺寸二值 PNG，白色可编辑、黑色保持。OpenAI 官方 `gpt-image-2.6-sunburst` 支持精细编辑，FLUX Eraser 是接收图像与涂抹蒙版的专用移除工具。均为能力研究，尚未在本项目完成固定样例、成本、许可/区域和延迟评测，不作为已批准主模型。
- 直接来源：<https://aistudio.google.com/docs/models/gemini-nano-banana-3>、<https://aistudio.google.com/docs/image-generation#hard-mask-editing>、<https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst>、<https://flux.bfl.ai/studio/tools/remove-object>。官方能力不证明这张门店图一次出图成功，更不证明 120 秒目标。
- IN_REVIEW：线上 Cleanup 的 `EDIT_TOO_LARGE` 尚未解决。待 Owner 明确单次模型验证预算后，用这张已校验 hash 的原图验证直接完整输出；成功条件包含招牌/阴影无残留、底板颜色与材质保持、建筑结构保持以及完整请求耗时。既有 Refine 迁移已获批执行及读回，见独立记录；不把该迁移成功当作 Cleanup 修复成功。

## 复用原提示词，恢复直接返回（Owner 明确要求）

- OBSERVED：Owner 要求先修复 Cleanup、由模型一次完成移除及遮挡背景补全、不做本地二次处理，并明确“直接使用那个提示词就行”。因此不新增模型、供应商或提示词版本。
- OBSERVED：15:17 只读查询同组织/项目/招牌/照片 session 的历史成功 GENERATE（2026-12-12 12:00:06），冻结 prompt MD5 为 `2a8cd799396f219c953c21dde7c56920`；当前 Registry GENERATE 完全相同。当前 REFINE MD5 为 `ed1cbafd8f61d21b282fcce4ba02f4dd`。逐字提取 schemas/79 中两份原文，MD5 分别相同，证明线上仍是 schema79 原提示；80 和 181 的原文不同，未借此写回其他版本。原文和元数据仅保存在私有临时快照 `cleanup-original-prompt13.json`，未改数据库。
- OUR DESIGN：恢复当前无 mask 直接编辑合同。模型返回图经原有解码、尺寸、大小、usage 校验后按内容 hash 原样保存，不再调用 localizeDirectEdit，不估计差异矩形，不补色、插值背景、修纹理或拼接。不声称系统测得了区域外零变化；qaReport 明确 `validation=IMAGE_INTEGRITY`、`pixelPostprocessing=false`，保留既有 FULL_FRAME_MODEL_EDIT 和 outsideChangedPixels=null 数据库合同。相同内容 hash 不产生新清理版本，返回 CLEANUP_NO_CHANGE。来源 hash、租户归属、lease、幂等、储存路径、完成和自动应用合同继续保留。
- OBSERVED：完整图存储与两组颜色/纹理原样保存、无变化拒绝共4项，在旧代码先红；最小修改后 worker 74/74 通过，退出0。日志 `cleanup-direct-output-red13.log`、`cleanup-direct-output-green13.log`。这是移除本地拒收与修图的回归，不证明模型原始输出每次都满足视觉要求。旧提示词要求模型自己保持环境和最终自检，不把格式校验当作独立结构评审。
- OBSERVED：独立只读测试证明 3D 整图结构校验不适合直接套作 Cleanup 硬门，真实旧成功输出、合成只删招牌而门窗不变的图均被拒；原图与无损转码对照通过。未以另一个误拒收算法替换原问题。证据 `/private/tmp/signflow-cleanup-structure.ot0vAl4q/{structure,format-control}.log`。
- OBSERVED：使用已核对 hash 的真实原图及同源旧输出，离线走完整 executeCleanupSessionJob，仅替换网络/存储/完成端口为内存，结果 SUCCEEDED；保存字节与模拟返回原图逐字节一致，1次模拟模型调用、0次网络调用，未触碰生产任务/版本/积分。与同图旧流程差异框 60.53% 而被拒的记录构成回归对照。证据 `cleanup-restored-replay13.json`。
- OBSERVED：`pnpm exec vitest run cleanup --maxWorkers=2 --no-cache` 29 文件421/421、退出0；随后补 GENERATE/REFINE 双分支原样保存的定向断言，worker75/75、退出0。Web类型检查、两文件ESLint和diff检查退出0。日志 `cleanup-restored-all13.log`、`cleanup-restored-worker-final13.log`、`cleanup-restored-types13.log`、`cleanup-restored-lint13.log`。
- OBSERVED：独立导出 16b8ea2 并叠加本轮 worker，在 `/private/tmp/signflow-cleanup-restored-e7b7esd_` 完成 Next 生产构建、构建内类型/lint和页面生成，退出0。最终 worker SHA-256 为 `1f373fbf37d3c5e4ad506528b8f32b2ea46b916ec705e75dd309afb07b499fee`；最后追加的 REFINE 参数化测试另经当前工作区 TSC 验证。构建日志 `cleanup-restored-build13.log`。
- IN_REVIEW：修复的是已复现的本地误拒收及二次修图回归，不改变原 schema79 提示词、模型、费率、超时、鉴权、租户隔离或自动应用合同。视觉质量由原模型完整输出及原提示词自检负责，尚未额外购买模型调用验证本次新生成效果。旧客户端的遮罩请求保留历史合同，当前默认 UI 单次完整图路径不产生蒙版。

## 原版提示词的背景保色补强（2026-12-13 15:31）

- OBSERVED：Owner 随后明确要求调整原提示词，“仅移除招牌，招牌的背景和环境需要自动补全”，“不能改变原来背景的颜色”，“不能把招牌颜色融入背景中”。本次授权覆盖原 schema79 两路提示词的受控数据修正，不引入新模型/供应商/输出格式，不新增 schema 或改历史 migration。
- OUR DESIGN：保留原版主体，仅限定可拆招牌组件与永久建筑底板/边框的区别，并在最终输出约束之前加入同一组保色规则。GEN 和 REFINE 都要求一次完成遮挡背景补全，从同平面、同环境光下未污染的露出背景取色；禁止用字、Logo、招牌面、阴影、灯光、边框或异材质墙面取色，禁止把招牌颜色混入背景、漂白、调色、全图重打光或重绘。REFINE 可以修复上次产生的污染/接缝，但只参考当前图片仍可见的未污染背景，不虚构未提供的原图；追加用户调整也须遵守背景保护。
- OBSERVED：独立静态审查从 schema79 原文机械重建两份目标，原句和输出锚点各命中1次，correctionGoal 仍分别为0/1处。GEN 3643字符、目标MD5 `11cf5604cb567073675d6e1261c8778d`，REFINE 3236字符、目标MD5 `25a9ab0be073d7a58c32d4389e400b16`。受控 SQL 见 [cleanup-original-prompt-color-2026-12-13.sql](cleanup-original-prompt-color-2026-12-13.sql)，SHA-256 `94564564bbdf49df41c18473707149880e90c0aeee17b897a9480fc5670a3ec7`。
- OBSERVED：执行前确认生产域名 signflow.cn 指向 `18a464d` 的 READY 部署 `dpl_HgPByFpTtTxUnwE8eckaNUjFJ3i7`，已移除默认路径本地二次修图；唯一生产 ref 精确匹配。对两路完整 Registry 行建立私有快照，0条在途请求；这是全局后台模型配置，无租户业务写入或模拟用户。双路固定顺序行锁、任务特定 advisory key、精确旧prompt hash、目标hash和CAS构成幂等/漂移保护。活动请求检查是事务开始时的快照，不声称阻止并发新作业创建。
- OBSERVED：`cleanup-prompt-rollout13.mjs before/dry/apply` 各退出0。dry 在事务中执行补丁、逐字验证目标及所有其他字段，再回滚，回读确认原行不变；apply 同一补丁提交后再次只读回读，恰两条提示词成为目标值，其余模型/状态/费率/endpoint/限制/schema全部逐字段不变，144条迁移历史摘要不变，0条在途请求。仅两行prompt与updated_at改变，未触发模型、图片、版本或积分写入。证据 `/private/tmp/signflow-latency.C9oYhp/cleanup-prompt-{before,dry,after}13.json` 及 `cleanup-restored-alias13.json`。
- IN_REVIEW：本地误拒收回归修复与新提示词均已生产生效。没有执行新的付费出图，尚不能证明模型每次都能保色或实际端到端时长满足120秒。下一次真实 Cleanup 点击会读取新提示词；旧任务冻结快照与现有图片保持不变。目标仍未宣称完整验收。

## 生效后验收检查（2026-12-13 15:34）

- OBSERVED：最新代码/记录提交 `ac4f51f` 对应生产部署 `dpl_3VJCKJn7r566q9DFxjYMVqjcXqbt` 已 READY，GitHub Vercel status 为 success，生产域名读回指向该部署。证据 `cleanup-color-production13.json`、`cleanup-color-alias13.json`。
- OBSERVED：15:33 生产只读查询时没有新提示词生效后的 Cleanup 请求；最新 15:14:59 请求仍来自直接返回修复上线前，12.9秒后 QA 拒收。当前两路新prompt hash 与目标一致。当天无新3D任务、0条在途、Refine上线后真实子任务数为0，不能从不存在的样本推断修复后真实速度、三轮出图、扣费或保色。
- IN_REVIEW：代码级直接返回、租户/幂等/存储及既有自动应用回归已经验证；实际视觉质量、浏览器首图和最终保存≤120秒、真实Refine积分/并发仍缺新运行证据。旧成功照片的离线重放仅证明不再本地二次修图，不证明新prompt模型效果。目标保持未完成。
- 解除条件：Owner 手动产生一笔新任务，或明确批准一次不超过8美元的受限验证（现有原图1次Cleanup、3D最多3轮；只作诊断，不替换生产图片、不扣用户积分）。已通过异步问题请求预算，未把 goal active/普通继续视为付费批准。

## 当前账号权限与取消效果拒收（15:38后）

- OBSERVED：Owner 再报通用失败。15:37只读查询仍无15:14:59之后的Cleanup任务。原生Chrome读取生产项目页面，当前账号显示Viewer与生成权限横幅；一次只读刷新后旧通用错误消失。按当前页面已验证身份比对目标项目真实成员记录，当前账号唯一active成员角色为viewer，和历史Cleanup任务的admin actor不同。未读取或保存会话凭据，仓库不记录邮箱、用户ID或客户页面截图。
- OBSERVED：代码链路中Viewer可读workspace，但写RPC在创建任务前按写角色拒绝；persistence port把权限异常抹成CLEANUP_DATABASE_FAILED，HTTP又统一映射为409，界面显示Cleanup could not finish。因此这次无新任务不能归因于新prompt或图像模型，部署READY也不能替代当前账号的写权限。
- OUR DESIGN：权限失败保留为白名单权限码并返回明确403及业务提示，不绕过RLS/RPC、不自动提升当前账号或切换身份。不在这次范围修通用多工作区选择；已有首组织选择缺陷另记为实现风险，当前已观察账号只有一个目标组织，不把它写成这次根因。
- OBSERVED：Owner 明确“cleanup不需要有拒收规则”，并允许通过下拉输入框继续调整。因此移除上一轮CLEANUP_NO_CHANGE效果拒收；有效模型图即保存展示，原图未明显变化也保留供后续REFINE。仍有文件格式/尺寸/大小/usage、权限、lease、hash与存储完整性校验；它们是执行失败边界，不是视觉效果拒收。定向测试先红，代码移除该单行判断后验证，未额外模型调用或数据库写入。
- 并行所有权：主代理修改worker与本轮诊断；独立代理仅修改port/HTTP权限错误映射、status提示及对应测试，汇合后统一回归。Generate Mockup的新后置审核要求由另一只读代理先分析合同，避免同文件并发写入。

- OBSERVED：本轮取消效果拒收及权限提示的关联回归 `pnpm exec vitest run cleanup --maxWorkers=2 --no-cache` 为29文件427/427、退出0；`tsc --noEmit --incremental false --pretty false`、9文件ESLint与diff检查均退出0。日志在 `/private/tmp/signflow-latency.C9oYhp/cleanup-permission-all13.log`、`cleanup-permission-types13.log`、`cleanup-permission-lint13.log`。权限定向旧代码3项失败/新代码49项通过；原样图不再拒收定向旧代码失败/新worker75项通过。
- OBSERVED：隔离导出 `/private/tmp/signflow-cleanup-access-ndrsy3ja` 的生产构建退出0，基线9d151db加全部9个当前TS文件；补齐两个方括号路由文件后重新完整构建，日志 `cleanup-access-build-final13.log`，源码hash在`cleanup-access-build13.json`逐文件回比一致。未调用模型、未更改成员权限，真实编辑账号正向生成仍待验证。

## 背景取色、几何证据与原图参照（16:19后，未上线）

OUR DESIGN：用户明确保留“移除完整招牌组件、重建遮挡场景”，不能把这两句的删除当作修复。旧模板保留；仅补背景取色的权威与“有证据才延续结构”的边界。对新增竖条反馈，禁止从招牌下方支柱/其他平面推导底板内部构件；只在同一表面遮挡两侧已有线段能确定位置与方向时延续线；无证据时延续连续材质和阴影，不按对称/常见建筑构造臆造拼缝、竖条、铆钉列。不是新增效果拒收门，仍直接保存有效模型返回。

OBSERVED：默认provider fill仅发送最新图，worker的baseline虽已含冻结原图却未传入。最小修复仅在直接REFINE且hash不同的路径下载并校验原图，作为同一次模型请求的额外颜色/结构参照；第一张仍是编辑画布，第二张不得恢复旧招牌。不增加检测或第二次生成、不做本地补色/补画，GENERATE请求和旧mask路径保持原合同；总输入仍受现有字节、尺寸及hash限制。

待验收：合计输入预算、原图hash拒绝、模型收到最新图+原图且只调用一次、输出字节未本地修图、原文字句保留、新取色与不臆造结构规则。仅两行Registry提示词DML，先预演回滚并回比其他配置不变，再上线。尚无付费新出图，保色/不新增线条仍不可声称实图已验证。

OBSERVED：原图参照新增3项测试在上一版隔离源码上失败（156通过/3失败），当前provider/worker159/159通过；全部Cleanup29文件430/430、退出0。最终tsc、4文件ESLint和diff检查退出0；Cleanup独立导出生产构建退出0，与当前4个TS文件hash一致。使用node直接运行旧版测试，最初pnpm在导出目录触发依赖预检但未安装完成，该次不算有效红测。证据 `/private/tmp/signflow-latency.C9oYhp/cleanup-reference-{old-direct,green,all,types-final,lint,build}13.log`。提示词4个机械合同通过，保留移除完整组件及遮挡重建原句。生产两行DML新hash：8546221df1f4b26245181b6b329d1b91 / c415d30b426062dfeabf80a659e260cb；当前仅已完成基线与事务预演，正式写入前仍按配置回比。

OBSERVED：66a65da生产部署dpl_DKVWryRZP228asJvtnLYr9pG6nyd已READY，signflow.cn别名一致。新两行提示词已完成正式DML及只读回核对，除prompt/updated_at外配置、模型与144条迁移历史不变，在途0；完整中英文原文已同步为当前生效版本。未购买新出图，不把上线当作保色/不新增竖线的实图验收。
