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

## 2026-12-13 补充：付费验收与滚动发布边界

- 付费观察入口为 `tests/e2e/paid-mockup-acceptance.mjs` 的 `runPaidMockupAcceptance(page, options)`，传入已经正常登录的 Playwright Page。模块导入不运行、不读取浏览器凭据、不发请求；只由调用者提供准确的 Generate 按钮动作。
- options 的授权字符串只防误执行，不替代真实用户授权，更不允许跳过仍待批准的迁移历史门。用户已明确授权一次付费旅程；当前缺的是本次四项迁移例外和独立窗口登录。
- 观察一次初始提交及应用自身最多一次自动Refine，记录首次浏览器解码、请求配对耗时、归档尺寸和真正DXF下载；日夜均请求时检查配对在120秒内可用。已合格时点Refine，必须显示无需优化且无额外请求。脚本不发送人工重试，不以旧图/原图冒充新出图成功。
- 只记录job状态、计数、耗时和图片hash；不存signed URL、Cookie、账号、prompt或评审原文。Node隐私/未授权保护两项测试通过；现有真实窗口执行登录前置检查已观察LOGIN_REQUIRED，付费提交0次。这不是付费验收通过。
- 额外复核自动入口只对新 `BROWSER_REFINE_V1` 任务启用，避免部署后刷新历史任务意外再生成；历史任务仍保留手动Refine入口。当前195为未部署草稿，已机械重生成并重跑限定四项预演。
- 远程预演现核对31个函数/表依赖、7份原始函数定义及全部受影响函数的ACL/指纹。所有依赖在迁移事务内解析成功，ROLLBACK后原定义、权限、Registry与144条历史完全相同。只读预部署检查为 `/private/tmp/signflow-latency.C9oYhp/numbered-predeploy-check38.mjs`，不会应用迁移。

## 2026-12-13 补充：Refine 规格使用冻结参考尺

- INFERRED：旧197草稿在每次start时重新读取当前参考尺；若用户在父图生成后修改参考尺寸，Refine会与已存规格使用不同标尺。当前最小修复仅让服务端Refine继承父任务confirmedScale，普通生成仍从当前有效参考尺派生，不信任客户端尺寸。
- OBSERVED：机械生成197迁移、对应新合同和实际pg_get_functiondef断言均通过。当前13项SQL合同全部通过，四项合并remote事务预演、CLI dry-run和只读fingerprint检查退出0，SQL sha与预演包一致；活动任务0，ROLLBACK后144历史、原函数/权限及Registry不变。日志numbered-contract40.log、numbered-rollout23.log、numbered-cli-dry30.log、numbered-predeploy-check38.log，均位于 /private/tmp/signflow-latency.C9oYhp。
- 本续轮只改SQL、合同和独立付费观察脚本，未改已通过1045规则/10浏览器fixture/生产build的应用源码。305保护与观察脚本本地提交7bd157c；本节不等于真实付费输出或生产迁移已完成。

## 2026-12-14 轴参考尺优先级一致性

- OBSERVED：197对dimension_kind='WIDTH'/'HEIGHT'使用DESC默认NULLS FIRST，通用NULL参考尺会抢在已确认轴参考尺前，与前端优先WIDTH/HEIGHT的规则相反。
- 最小修复只把轴/核心参考尺排序标明NULLS LAST；Refine仍继承已冻结尺度。真实PG回滚合同从实际已安装函数提取ORDER表达式，对通用10ppi/WIDTH20ppi/HEIGHT30ppi验证分别选20/30，未把同一实现复制到测试当证明。
- 197机械迁移及当前四项组合预演通过，日志 /private/tmp/signflow-latency.C9oYhp/numbered-rollout43.log、unchanged-status-green43.log；144条历史、原函数/权限/Registry及业务数据回滚读回一致。没有执行正式迁移。

## 2026-12-14 首图、Refine及关联项目状态汇合

- OBSERVED：保留旧图的UNCHANGED任务原先把旧review与被丢弃候选QA拼接，真实PG回滚红测得到expected(false,true)/actual(false,false)。现在沿用被冻结required，并合并保留图片真实基准中失败的检查；不使用被丢弃候选QA。缺失/畸形required保守待优化。
- 缺原始review的旧图，首次Refine只使用同次已校验CURRENT图像hash、已持久化在attempt.refinement_current_review的基准；后续manifest.currentReview优先，禁止重评分覆盖。实际PG三种合成状态验证首次建立基准可替换、旧基准不会被新低分或高分评分改变；合成状态只在ROLLBACK内，不伪造生产评审或费用。
- 197五分钟超时读回保留已存首轮候选；Refine超时保留父图，维持MANUAL_REVIEW，不能进入正式current。实际授权读与按照片再次读取（刷新）均保留同hash。196新任务不再调用旧reconcile把未知费用写0，旧CALL_STARTED/费用证据保持。
- OBSERVED：旧图延迟load原先写入新pendingJobId，真实浏览器红测在新图未加载时出现自动Refine。现在temporaryPreview才绑定pending，其余绑定实际显示job；新图加载才触发且仅一次。独立3159接口fixture验证，未改生产SSR登录逻辑。
- 项目状态：终态SQL同时向既有私有job topic及project-artifacts topic发送最少ID通知；ProjectWorkspace已有授权重读。浏览器Realtime再转发既有无业务数据的BroadcastChannel，通知同浏览器已开的Project List/Mockup页。没有更改业务阶段、报价规则、已发布Proposal或UI布局；断线仍以焦点重读为兜底。只有项目列表单独打开而无该项目Realtime订阅时，后台变化仍在下次聚焦/刷新读取，不声称无订阅也能即时收到。
- INFERRED/既有合同：Project Overview的Mockup显示计数由当前照片/最新Cleanup对应的正式生成结果与去重后的旧Concept render组成；Pricing按独立Concept门继续要求FIELD_CALIBRATED、有效测量和ACCEPTED。显示的MANUAL_REVIEW候选不会被当成正式已验收报价输入。该静态合同需在真实旅程逐步读回，不能以页面文案当流程完成。
- 验证：236项关联HTTP/client/server/editor/CAD/事件测试通过；另65项项目概览/导航/实时事件测试通过（与前者4项事件检查重叠，不相加称总覆盖）；4条新增浏览器用例通过，CAD双轴增强后3条再过。19项SQL机械生成/合同/付费观察保护通过。日志integration43.log、project-state43.log、final-contract43.log（均/private/tmp/signflow-latency.C9oYhp），浏览器日志/private/tmp/signflow-generation-green43.log及signflow-cad-crop-final43.log。类型及相关lint退出0，diff审查通过。
- 当前四项remote事务及CLI dry-run重跑通过，仅四项；18个既有函数指纹、31依赖、Registry、144历史回读一致，活动任务0。专项SQL回归包含UNCHANGED、首次持久基准/禁止重评分、超时首图刷新、实际函数排序；最终ROLLBACK，未留业务/费用修改。状态专项用事务内JWT上下文执行数据库合同，不是Playwright登录，更不是付费E2E。
- 付费观察入口现分别计API配对时间和DAY/NIGHT实际浏览器加载时间；两张实际加载都须<=120秒，不能只用hash可读冒充图已加载。真实付费尚未执行，本次四项例外与正常Playwright登录仍待；未push/正式迁移/发布，不称1–2分钟稳定目标已完成。

## 2026-12-14 最新提交最终本地检查

- 本轮独立提交：306裁切及真实CAD尺寸 af97c99；302轴参考尺 fcd8a7d；305首图/Refine/超时与项目状态 aebd9c3。均未push。
- 当前应用源码完整Mockup回归：74文件通过、1047项通过、2个既有云端开关检查未运行，退出0，19.86秒；mockup-full43.log。项目状态65项与前述部分有重叠，不重复相加作覆盖率。新增4条真实本地浏览器用例及CAD双轴增强3条复验通过。
- aebd9c3隔离源码生产构建退出0，编译14.2秒，含Next lint/typecheck及19页静态生成，无旧的缺失Next lint插件错误；final-build43.log、final-build43.json、final-build-manifest43.json。安装依赖复用仓库已存在15.5.29插件，仅修隔离副本链接，不新增供应商/依赖、不改共享node_modules。862个应用/包源文件hash与当前工作区一致；他人开发服务改写的next-env.d.ts单独排除，不修改或归入本任务。
- 最新四项组合SQL预演、CLI dry-run与18函数只读发布核对均通过，仅四项且活动任务0。没有生产迁移、单笔恢复、发布或模型付费测试。真实Playwright进程23037仍可交互，但页面Project access required；当前证据不证明真实端到端输出或1–2分钟。

## 2026-12-14 发布前预览更新循环修复

- OBSERVED：最新14条核心浏览器复跑曾12过/2失败，1440/768视口NIGHT先返回时无法显示Refining/Cancel。保留失败产物final-browser44.log，未跳过或放宽断言。定点三次复现及React堆栈定位到MockupCompositionPanel偏好回传effect依赖每次新建的父回调，引发Maximum update depth。
- 最小修复把父偏好回调按project/sign/photo稳定为useCallback，仍只在实际signType变化时更新状态，不改可见UI。相同1440用例连续三次通过（cancel-green45.log），最新完整14条浏览器全部通过、36.2秒（final-browser45.log）；包括五视口取消/键盘/Reduced Motion/console、2D尺寸、追加/批量、逐卡两列/深度及刷新、首图绑定/自动一次、真实PNG裁切/CAD下载。47项editor单测及tsc/lint退出0，preference-unit/lint/types45.log。
- 负责人已明确回复“允许迁移”，限定先前待批四项迁移历史例外，开始按精确清单正式前滚及读回。执行证据单独记录，不以批准或开始执行冒充迁移成功。

## 2026-12-14 已授权生产迁移、部署和109恢复读回

- OBSERVED：负责人“允许迁移”后，仅四项20261213170000/170500/171000/172000完成remote dry-run和正式CLI前滚。生产历史144→148，旧144记录逐条digest不变，全部函数/权限/Registry与受审事务一致，无活动job；未改旧历史或夹带其它pending。安全读回保存release-readback-2026-12-14.json，原私有日志approved-four-apply45.log/approved-four-readback45.json。
- OBSERVED：本地1ead0df构建退出0并862源文件hash匹配；正常快进push e56e292→1ead0df成功。Vercel精确commit部署dpl_fJqLihrnS9RCm9h2K78AWa8gPx1u为READY，signflow.cn的inspect回读为同一部署id，用户访问已切新版。不是仅凭push或BUILDING称上线。
- OBSERVED：单笔109恢复先用已部署函数预演两次幂等并ROLLBACK，再提交精确现有候选修正。第一轮日夜都已保留，仍MANUAL_REVIEW/DAY=true/NIGHT=false，不改正式current、任一attempt/usage、函数/Registry/历史；仅一条幂等回执和一条审计，无新模型请求或用户积分。私有trace109-recovered45.json。
- 项目18只读状态基线已记录，Sign location数从signs读取，不以照片代替；109待优化={day:false,night:true}，不自动Refine、未提升为接受结果。该SQL快照证明持久状态，不等于前端真实流程验收。
- 负责人答复独立Playwright“稍后登录”。付费E2E继续未执行；没有调用模型、没有用管理员SQL伪装浏览器登录或改角色。登录后仍需跑原授权一次真实旅程，记录首轮实际日夜加载、Refine、逐卡尺寸/CAD及全程状态/刷新一致性，不标300+ DONE或承诺每次1–2分钟已证实。

## 2026-12-14 Google Chrome现有登录与公开读模型回核

- OBSERVED：按负责人要求改为现有Google Chrome，原生UI实际观察Admin会话、109恢复后的夜景、Day/Night控件、两张独立规格及可用Export CAD。不再以独立Chromium登录为前置，不要求重新登录，不复制浏览器Cookie/profile。
- 浏览器连接transport在本会话不可用，当前Chrome经CUA原生界面控制；不能称其为Playwright执行。旧Playwright page/context实际已关闭，并未重新启动。三次导航/点击被CUA实际检测用户正在操作Chrome而拒绝，遵守人工优先，未点击Generate/Refine、未新增付费。
- OBSERVED：只读事务核对api.project_workspace、api.project_mockup_workspace及按照片api.read_mockup_generation合同，返回project milestone details_complete/version6、1个Sign location/1张当前照片，最新图job109=MANUAL_REVIEW且有日夜hash、required={day:false,night:true}、autoRefine=false。仅用了原actor现有成员权限上下文，不写Auth/角色，不把SQL合同当浏览器E2E。安全读回chrome-readback-2026-12-14.json；私有日志public-projection-readback46.log。
- 当前新付费旅程仍0次。需要负责人暂时停止同一Chrome操作后继续既有授权测试，已发协调问题，非重新索要付费权限或要求登录。
