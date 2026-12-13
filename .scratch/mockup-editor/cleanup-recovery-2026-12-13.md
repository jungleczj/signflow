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
