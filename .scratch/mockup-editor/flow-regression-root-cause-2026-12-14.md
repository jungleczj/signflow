# 可用图片与项目/Proposal读合同回归

2026-12-14，Owner：Mockup / Codex。编号进展唯一在current-task-status-2026-11-01.md。

OBSERVED：12月13日21:59提交6c31c6b把新生成改为首图先展示、浏览器实际加载后自动Refine。195中未全通过的完整首图以MANUAL_REVIEW保存，不写正式mockup_generation_current。这本身保留了QA边界，但下游read合同未同步：89的workspace.dayAsset/currentJobId仍只连接SUCCEEDED；project-overview-model只数currentJobId+dayAsset；proposal-editor-model只遍历非空dayAsset，整个左侧Concept卡map因此得到空数组。完整JSX从12月2日205837b一直保留，近期没有删除这些卡。流程拆成“已有可见首图”和“正式通过结果”后，下游仍只有后者，是本次可复现回归边界。

OBSERVED：真实项目19最新112已保存日夜图且MANUAL_REVIEW。真实authenticated角色读公共workspace在修复前：current=null、无available、activity=false；应用新199的ROLLBACK预演：current仍null、available=112、日夜hash齐全、activity=true。前后job和正式current指针不变。不是只把MANUAL_REVIEW状态当成有图；必须真实存在saved day_result、有效源Cleanup与原稿、精确租户/项目/Sign/photo。

OBSERVED：195还撤掉private.read_mockup_generation_preview的authenticated EXECUTE，而api wrapper是SECURITY INVOKER。真实SET LOCAL ROLE authenticated复现42501；终态不调用preview所以恢复正常。管理员仅设置JWT的旧预演未触发此权限错误。198仅恢复必要执行权限；anon/public、selector和写函数不放开，auth.uid和active membership/源检查保留。

OUR DESIGN：199保留所有current字段和正式SUCCEEDED指针，加独立available快照（jobId/status/源Cleanup/保存时间/日夜资源）。统一helper为项目缩略图/概念数和Proposal草稿选同一份持久图；MANUAL_REVIEW显示needs review，不伪造PASS。正式Accepted+FIELD_CALIBRATED+measurement的Pricing合同与已发布不可变Proposal不变。草稿左侧原来的Concept标题、关联地图、Before/Day/Night、Measurement/Cross-section/Per-element/Colors/Options/Sign elements全部恢复。无图、旧Cleanup、失效Artwork不能伪造可用卡。

OBSERVED：用户批准仅153000/153100/153200三项历史例外后，remote dry-run清单仅三项，正式CLI成功148→151，原148历史逐条digest不变。函数/权限与受审ROLLBACK一致，现有job和正式指针不改，真实角色读回112日夜和activity=true。证据私有approved-three-readback56.json。历史原3差异、12缺原文完整保留，不修改已部署schema195/197或伪造旧历史。

305：200按服务端既有父子链、同organization/project/sign/photo/cleanup/actor和递减parent id计算至多3次自动Refine；MANUAL链不再送免费自动，刷新不重置。editor按该job实际URL全部解码后才继续，不能让旧canvas load授权新job，保留相同图也可继续下一轮；autoRefine:false穿透server/client，最终停止并提示手动。review parser允许非thought文本parts拼接，MAX_TOKENS/SAFETY仍拒绝、schema/七项规则不放宽。111原review response缺失，不能把multipart声称为该笔唯一已证原因。

验证：302项定向app规则通过，32 reviewer（含3条先红后绿），8 SQL/权限机械迁移合同、2付费观察保护通过，tsc/定向lint退出0。真实Google Chrome：旧图加载隔离、三次自动Refine/保图/进度/刷新不再收费、五视口取消通过（chrome-flow55前7过；新三次刷新fixture误在每次reload重建83已修，chrome-three56单例过）。310 Chrome五视口3过2未过；360/390旧accepted页面基线也横向溢出，定位全站topbar-actions/theme按钮，不跳过原断言、不擅自改未获授权UI。用户授权该页窄屏工具栏后才可修；不影响桌面卡恢复。日志projection-red51/state-red51→projection-state-green52/integrated55、chrome-proposal56/57和overflow-baseline.json均在私有临时证据目录。

完整真实付费E2E与1–2分钟尚未证明；已有授权一次旅程不重复问预算。用户要求完整最终请求而非模板，110/111只存基础prompt，不能事后重建冒称原始发送文本。私有capture-real-provider-requests.mjs预加载诊断已准备，下一实际模型请求才可记录真实最终文本；无密钥、Cookie、图像bytes进入导出，不为抓prompt另行制造付费调用。当前仍IN_REVIEW。
