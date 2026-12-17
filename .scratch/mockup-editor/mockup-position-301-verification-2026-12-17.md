# 单卡位置与追加生成回归

OBSERVED · [既有画布、规格与价格验证](mockup-refined-cards-302-verification-2026-12-17.md)中一项 Chrome 位置断言失败。通过 git blame 核对，3cce4a7 在首次挂载时保存初始图稿位置。e4c5cd9 的旧测试没有设置位置，使用增加文字后按两项等分的坐标。测试遗漏已确认位置的输入。

OUR DESIGN · 沿用用户确认的尺寸和原有画布。新增文字前、显示文字后、点击原图稿生成时三次独立核对位置。单张图默认中心 (0.50, 0.35)、宽度比例 0.62，已保存示例为 (0.25, 0.43) 和 0.31。保留原图稿 ID、未完成文字不进入图片合成、不上传额外素材、草稿仍在的断言。

- 临时目录 `/private/tmp/signflow-latency.C9oYhp/`，同一隔离构建，测试前的 `python3 check-chrome146.py` 退出 1，32/33。更新测试及扩大覆盖后 `python3 check-chrome147.py` 退出 0，`checked-chrome147.log` 为 37/37，使用 Google Chrome，单 worker。
- 已覆盖文字、单卡和底部全部生成、跨刷新追加、Cleanup、三次自动上限、审核通过即停、取消、三元素 CAD 下载、Proposal 规格与预算、五视口。用 pdftotext 再次核对 `checked-chrome147` 内 two-cards.pdf 第 5 页两组尺寸、第 8 页 4599.50 美元样例总额。
- `pnpm exec eslint --max-warnings=0 tests/e2e/mockup-text-generation.spec.ts` 和 `git diff --check` 退出 0。根目录 ESLint 输出框架探测提示，见 chrome-lint147.log。
- 只改变测试。服务器为本机副本，编辑器使用 Owner 组件入口，存储、任务和模型隔离。未验证线上真实的多卡生成或触发扣费，后续由 Mockup / Codex 在相关迁移和正式应用上线后验证。
