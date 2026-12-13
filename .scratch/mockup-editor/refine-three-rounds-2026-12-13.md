# 三轮候选展示与人工 Refine

本轮为未编号的明确产品规则更新，Owner 为 Mockup。沿用 3d-night-and-cleanup-2026-12-12.md 的输入、权限、预算、母版和验证边界。用户于本轮确认，自动最多三轮，必须选择已返回最好的日景夜景供页面呈现。人工重试入口使用现有 Refine，每次明确点击执行一轮并消耗一积分，将上次未通过项目与现图送模型继续修复。新候选明确优于现图才替换，其他情况保留。接口没有返回某模式则保留当前对应图，不另行提醒，不伪造成功。

OUR DESIGN。生成候选与正式通过审核的产物分开。程序 QA 失败仍保存可解码候选供前三轮择优，保护建筑结构的审核结果保留，未通过图不自动变成报价或正式批准的产物。自动三轮按合格优先，未合格时从完整候选中依六项结果和确定性检查择优展示。相同质量保持较早结果，拒收置信度不作为质量优于通过的依据。图像传输损坏、来源或权限失效仍阻止使用。缺图不触发自动重提费或提示，界面保留原图。

OUR DESIGN。Refine 创建同源子任务，冻结当前展示指针和上一轮审核问题，每个用户幂等键只创建一次、扣一次。后台最多一轮，无自动付费循环。人工 Refine 点击即扣的规则是本次用户对既有“仅 QA 通过后扣费”规则的明确单独例外，自动生成继续原有扣费规则。通过服务端公开契约、同一数据库事务锁定组织/计费周期核对额度并记账。现有 recordActionUsage 的两个 HTTP 写入不足以证明原子扣费，不能把 best-effort 记账当作此次收费合同。

OUR DESIGN。修复评审同时输入当前和新候选，并返回 BETTER/SAME/WORSE/UNCERTAIN。仅明确 BETTER 且六项无退步才能替换。审批或传输不确定时继续使用旧图。下次 Refine 基于实际仍展示的版本及最近一次修复反馈，避免把失败候选变成新的可见基线。所有图片和复核身份用内容 hash 绑定，跨租户、过时素材、并发更改和重复点击均由数据库合同约束。

OBSERVED。生产旧任务已经终态，180 迁移的三轮收尾和 5 分钟排队规则已生效。最新远程 6e284d1 对应 Vercel production READY，别名包含 signflow.cn。09:36 生产没有新任务。11 月 24 日至 12 月 13 日的只读复核聚合有四轮其余五项 PASS 而 nightSignPresent FAIL，其中三轮非最后轮，可复用已经验证的 DAY 减少重复生成。对应回归先红三项，实施后十五项通过，尚未购买模型验证。

验证要求包括前三轮原样可解码图片留存、全拒收仍可见、缺图保持、仅夜景失败复用日景、人工单轮和积分幂等/并发、与当前版本的独立比较、持平或退步不替换、页面重开仍保留同一图。数据库新增迁移需独立预演和获准的历史漂移例外，旧180已部署版本不再改写。界面只接现有 Refine，不增加未授权页面或样式。

## 2026-12-13 验证补充

OBSERVED。25 文件生成/复核/编辑器定向回归 552/552、Web 类型检查和定向 ESLint 退出 0。追加项目拒绝/候选持久化/订阅默认门回归后，与 Cleanup 共 475/475；HTTP 含 Refine 的 47 项再次通过。首个全组测试因既有用例在四 worker 下超过默认 5 秒失败，单独运行 729ms 通过，原超时不变、两 worker 全组通过。曾从仓库根错误启动 Vitest，扫描到临时副本而失败，已改在 apps/web 按确切路径执行，不以那次根目录运行作为验收。

OBSERVED。全模拟 E2E `keeps the best rejected pair through a single paid Refine and skips an already qualified pair` 退出 0。五视口截图、键盘 Enter 只发一次带幂等键的 Refine POST；等待和持平结果保留现图；所有模式通过后显示既有完美提示，0 额外 POST；无 console/page error。无真实组织、模型、计费或数据库写入。日志 `/private/tmp/signflow-latency.C9oYhp/refine-browser13.log`，证据保留在测试产物中。独立生产构建见本轮 [Cleanup 记录](cleanup-recovery-2026-12-13.md)。

OUR DESIGN。补充 SQL 防线：手动扣费拒绝全合格快照，单次完成先取得照片锁、再锁任务，发布前再次核对 actor active membership；保留已合格模式要求原图片 JSON 严格相同。线上旧 prepare 没有历史 unsupported-composition guard，只有函数体精确匹配已核对 SHA 时保留该已有兼容路径，未知函数体必须停止。migration 按 schema185 → schema184 生成，不修改旧部署历史。

IN_REVIEW。新增 schema183 与 schema185/184 的两项迁移仅做 remote dry-run，未执行生产迁移、实际并发扣费或付费模型。现有生产历史仍有 3 条 SQL 差异、9 条原文缺失，之前 Owner 仅批准 schema180 一次例外，不能据此自动执行本轮新迁移。已发布应用在旧库保持 Refine 不可用，等待本轮明确历史例外和真实模型验收预算，不能把静态 SQL 合同或模拟浏览器当作 P0 数据库/收费集成通过。

OBSERVED。11:27 最终预演首次因其他会话新增一条生产历史而拒绝，未执行任何迁移；重新只读核对为 142 个实际版本，所有版本均能找到仓库原文件，130 条有 SQL 原文、12 条缺原文，旧历史漂移未修复。按当前 142 份原文件加两项目标重建审查目录，第二次 remote dry-run 退出 0，待推清单恰为 `20261213020000` 与 `20261213040000`，其余 14 项排除。新增机械生成顺序回归后 SQL 合同为 6/6，退出 0。前述 9 条缺原文为旧基线，不代表当前可自动迁移。日志 `/private/tmp/signflow-latency.C9oYhp/refine-dry-final13.log`、`refine-contracts-final13.log`，未执行正式迁移。

## 获批上线及读回（2026-12-13 13:09）

OBSERVED。Owner 回复“批准”，范围为上面两项目标迁移的本次历史差异例外。正式前再次核对唯一生产项目、142 条原有历史与 SQL 摘要、0 条在途任务、10 处替换锚点及旧 prepare 兼容摘要；再次 remote dry-run 仅两项、退出 0。正式 `supabase db push --linked --include-all --yes --workdir <审查目录>` 退出 0，仅执行 `20261213020000`、`20261213040000`。两文件 SHA-256 分别为 `55d19b1249fcfd8dc7593a35cdffaaa1caf6c1b2976860792a9fae616298da45`、`f8125c85e1968255cc454f83f5679ce470f7916701bfaf34c85a0efc3f8edebb`。未修改已部署原文或伪造历史。

OBSERVED。执行后只读回读 144 个版本，原有 142 条的版本/名称/SQL 摘要逐项保持；15 个函数 prosrc 与机械计算预期逐字一致，5 个新字段存在。4 个新增 API 服务角色可执行、anon/authenticated 不可执行；任务、尝试、计费事件表 RLS/FORCE 均保持，原审核模型 ID/状态/prompt/schema 及其他 limits 不变，仅增加审核比较配置。真实 Supabase REST 3 个参数拒绝探针均返回预期 22023，证明新增路由缓存已生效；探针在业务读取/写入前拒绝，未创建任务/图片/积分事件。证据 `/private/tmp/signflow-latency.C9oYhp/refine-rollout-baseline13.json`、`refine-apply-outcome13.json`、`refine-rollout-after13.json`、`refine-api-probe13.json`。

IN_REVIEW。部署和路由可达已验证；尚未进行真实点击的扣费并发、跨租户拒绝、模型修复和 120 秒端到端时长验证，不能宣称完整能力验收。当前 Owner 在充值后报告 Cleanup 再次 QA 拒收，该问题在独立 [恢复记录](cleanup-recovery-2026-12-13.md) 跟进。

OUR DESIGN。本轮独立性能修复取消同一次 generateOnce 内候选留存与最终发布对同一内容 hash 的重复上传；只有最终组织路径与刚刚成功写入的候选一致才复用，卡片合成产生新 hash 必须重新上传。三轮夜景拒收/日景复用回归先红，旧 8 次上传，新 4 次。最终所有 138 个 worker 回归通过；这是存储调用减少的本机证据，不代表实际网络延迟或模型时长已经达标。

## 夜源候选与 Refine 输入身份补查

INFERRED。夜景原图专用分支先做 QA 后保存，未接审核前 candidate 留存；即便有真实图返回也可能在失败时没有候选可供三轮选择。Refine NIGHT 当前图实际为 NIGHT，却复用 DAY 参考文案；夜源 Refine DAY 跳过场景转换但仍声称输入已经转白天。两者都可能影响生成稳定性，不能靠增加重试解决。

OUR DESIGN。本轮关键路径仅修复上述分支，worker.ts 由主代理持有，worker.test.ts 由独立代理补回归并验证汇合。所有模型/队列写调用为本机模拟，不访问付费接口；线上只读检查串行。夜源每张完整产物在固定 QA 前按已有合同留候选，成功后标记 QA，已拒 NIGHT 不作为后续 DAY 的可信几何参考；Refine 文案必须与已哈希核对的实际参考一致。验收覆盖有/无 approvedDayScene、QA 失败仍保存候选、审核前存储失败不重发、旧失败分支保持拒收、DAY/NIGHT 参考身份和现有原图夜源转换约束。无需新增迁移或 UI。

OBSERVED。定向回归在隔离的 `c4f88bf` 源码上先红 6 项，修复后的 10 项通过；另将组合文字生成用例参数化为候选留存开/关，旧版开启时候选缺两条 cardLayers，修复后 2/2 通过。最终实现仅在留存启用时提前计算最终展示图及其图层、存入现有候选合同；QA 后复用同一产物，避免重复合成和重复上传。原无留存路径保持拒收行为。不能把夜源背景转换图当作已生成招牌的 DAY 候选，也不把已拒 NIGHT 当作后续 DAY 的可信几何。证据 `/private/tmp/signflow-night-worker.bRriPZhj/{red,green,card-red,card-green}.log`。

OBSERVED。当前 diff 在 apps/web 下执行 `pnpm exec vitest run mockup-generation mockup-refinement mockup-local-continuation mockup-visual-review-provider mockup-editor --maxWorkers=2 --no-cache`，18 文件 453/453、退出 0，默认超时未修改；`tsc --noEmit --incremental false --pretty false`、两变更文件 `eslint --max-warnings=0` 及 `git diff --check` 退出 0。日志 `/private/tmp/signflow-latency.C9oYhp/night-source-all-final13.log`、`night-source-types-final13.log`、`night-source-lint-final13.log`。独立构建目录 `/private/tmp/signflow-night-build-gjif0gbl`，基线 `c4f88bf` 加当前 worker，源码 SHA-256 `cfc5d87fab2ad24ca2c3cba8800c7e39821094b27f0f5276661fc7d4595a98d4`。

OBSERVED。以占位 Supabase 公共配置执行独立 Next 生产构建，编译、构建内类型与 lint、静态生成均退出 0，日志 `night-source-build-final13.log`。源文件摘要与最终工作区一致；构建未包含生产凭据或付费调用。

IN_REVIEW。上述为功能回归证据，未产生真实租户副作用或模型费用，尚不能证明实际 120 秒和端到端成功率。生产 Cleanup 最新 13:13:50 仍在 10.1 秒后 QA 拒收，未把原型或候选模型上线。实际模型验证预算仍待 Owner 明确回复；验证条件包括同一冻结原图、DAY/NIGHT 模式、首图可见与最终保存时间、三轮终态、缺图沿用、一次 Refine 一积分、已合格模式无重发以及 Cleanup 直接输出无本地再修补。
