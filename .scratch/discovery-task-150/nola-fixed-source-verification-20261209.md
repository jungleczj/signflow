# NOLA 固定申请来源验收证据（2026-12-09）

OBSERVED：aib5-en5t确为独立申请数据集，原始application_submitted为申请名义日；旧rcm3-fn58签发源仍保持两个版本不变。根代理在已登记New Orleans city范围37新增版本335/1城市路由/17映射/3份raw，读取固定版本复跑成功。这里只证明申请来源可重复运行，不证明整座城市的招牌/主体/联系链路已完成，也不当作全国验收。

固定窗口2026-11-10含至12-10不含，两次真实HTTP读取均56行/4候选/全部页完成/2请求，候选ID及facts SHA256一致。首次基于LOCAL_REVIEW_PROPOSAL，第二次基于真实DB194版导出；后者仅额外降低真实传输总预算为2，无响应/parser/reviewer替换。该城市的allRegionsRunnable=true只指本次所选城市申请读取，不是101地区。原agent7请求+首读2+policy2+MIME修正1+DB复跑2=14，停止后无额外NOLA请求。

4候选1125030/1125714/1125686/1127554，涵盖明确office→retail、咖啡店转换、容纳新餐厅、厨房与顾客零售混合新用途。原人工预选3条漏掉office→retail，已通过版本化确定性规则纠正，原预选文件不覆盖。已有餐厅维修、雨篷/设备、无租户white-box及非店铺目标排除；不把行业标签Business Use直接当新门店。

本数据集描述的类型不含Sign，所以此前该表同址sign查询空数组不能作为无招牌证明。新记录仍未写lead/contact，不能说前端新增4条已验证商机；后续需独立的当前租户、真实招牌适用性及签发/待审范围与contact多源验证。采购权/供应商保持UNKNOWN。

新政策PDF初读返回406，原文明确客户端不接受MIME；保留失败，仅Accept改为application/pdf，同URL/UA再1次200。161290字节、sha256:20710e6564092636ac42c6979a2a63cbe6cc399ec684b3f608cbc74766b6beb1。实际pdftotext核对官方Policy135公开许可、商业用途、bulk/API条款。源metadata licenseId仍null，不宣称它声明CC0，不把公开数据当外联同意。

精确云写仅private共享公开档案（organization不适用，actor与intent完整），193→194source versions，89→92raw，leads28/contact7不变，autoACTIVE0。审查SQL hash257b3136907afa9fcc03fef61fdd9b8da5c0dd9d1142d268d2986bad43440f37，apply/readback exit0，3raw全hash核验。无Auth/租户/Project/schema/迁移操作。

TDD日志nola-classifier-red-20261209.txt（实际4失败，无导入错误），nola-retail-conversion-red-20261209.txt、nola-dispatch-red-20261209.txt；最小实现后contacts全181通过，py_compile及scoped whitespace/diff退出0。新Python文件未跟踪时另逐行检查空白，不能用tracked-only diff制造已审查结论。当前UI无变更，Vuely视觉门不适用。

整体101地区当前配置6个application recipes，不等于6条稳定全链路：NYC分日仍第三天503、Fargo只有开放商业报告范围；全国fullGoal未满足，150 IN_PROGRESS。后续优先新4候选的主体/招牌范围，再同一入口增量复用；未部署定时worker，不宣称已经持续更新。
