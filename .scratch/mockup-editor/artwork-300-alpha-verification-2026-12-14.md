# 300 正面原稿与透明语义修复证据

2026-12-14，Owner：Mockup / Codex，IN_REVIEW。编号状态只维护于唯一任务台账。

OBSERVED：用户两张截图中DAY为完整实心面，NIGHT出现透空；本次生产110/111冻结模板日景18204、夜景22298字符，两笔基础模板逐字相同，Refine继承父模板。原文及中文在 `generate-refine-prompts-en-zh-2026-12-14.md`。原文有形状锁，但同时给出Face关闭、无背板、独立文字及近似范围，未明确原稿已有实体面不受这些附加制作开关影响。图像供应商的原始响应未保存，不将文本歧义写为已证明的模型内部推理。

OBSERVED：另一个可复现代码缺陷：CUSTOM Face预处理按角/边颜色猜背景，再将不透明像素改透明。黑/白/灰全不透明稿3个真实PNG→Sharp→HTTP请求红测均失败；这一路只在CUSTOM正面启用时触发，不能冒称111（Face关闭）的唯一根因。

OUR DESIGN / 用户本轮明确：只有原稿透明区域才表示空隙/镂空；黑白和彩色不透明区域仍是实心图案。保留完整正面图案的路径、大小、颜色分区、轮廓和相对位置；日夜和所有Refine拓扑一致。CUSTOM仅遵守用户明确选择的对应表面颜色；未选择的图案不能改色。半透明受光不等于打洞，不能让原本不透明的面透出墙。无额外Backer或Face关闭不授权删原稿。允许3D厚度、材质明暗及所选灯光。

实现：删去按RGB猜alpha的分支，保持每个像素alpha；同一原稿锁加入普通/组合Generate、最终图像请求边界（覆盖继承旧模板的Refine）和独立审核；审核将改图案/新增孔洞判artworkIdentity/frontFaceShape失败，日夜不一致另判nightSignPresent失败。普通模板的approximate scale/footprint表述改为confirmed，不改未知物理尺寸或标尺真实性。

验证：`opaque-alpha-red49.log` 3个PNG实测先红；`opaque-prompt-red49.log` 2个日夜规则先红。`opaque-web-green50.log` worker+reviewer共183项通过，`opaque-prompt-green50.log` 72项通过；web tsc退出0、明确6文件eslint退出0（根目录pages检测提示保留）；`git diff --check`退出0。既有组合测试逐像素检查alpha保持、每卡显式颜色及独立文字未误染。第一次集成182过1失败为固定原稿锁提及nightSignPresent污染仅DAY失败反馈测试；改为通用锁不含模式审核键，由独立审核再对应键，测试恢复且不放宽断言。

范围：没有修改Cleanup模板，没有额外模型请求，没有改旧job/图片/费用/积分或已部署migration。工作区补丁不等于线上视觉已通过；真实模型不改图案、日夜一致和1–2分钟性能仍待获准E2E验证，整体不标DONE。
