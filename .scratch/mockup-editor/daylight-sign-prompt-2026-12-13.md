# DAY 3D 招牌日光与投影提示词

2026-12-13，Owner：Mockup / Codex。未编号规则补充，不新建编号任务台账。

OUR DESIGN / 用户明确要求：仅在3D招牌DAY生成模板中加入自然日光、表面高光和材质明暗、接触阴影及与厚度/离墙距离/安装面相符的投影。跟随原照片光向、色温、阴影软硬；没有直射阳光时使用合理的柔和日光阴影。夜源转日景采用统一可信日光方向。普通单招牌与多文字/Logo组合都适用；不改变平面类型几何、Cleanup模板或NIGHT模板，不增加模型请求。

OBSERVED：现有DAY规则仅泛指coherent daylight/contact shadows，没有明确cast shadows、方向及安装深度关系。现有spec保护相机、建筑、Logo和DAY/NIGHT几何，新增日光只作用所选招牌及其物理投影。

验收：两类DAY入口包含相同日光规则，NIGHT不追加；3D材质和投影自然，平面类型不增加厚度；定向prompt及HTTP请求构建回归/类型/构建通过。真实视觉效果与时长仍需当前输入和已授权模型验证，不以字符串测试代替出图。

新增英文原文：

```text
DAY SUNLIGHT AND SHADOW: Illuminate the new sign with natural sunlight and sky fill so its faces, returns and material highlights read as a real installed object. Match the photograph's sunlight direction, color temperature and shadow softness; use coherent soft daylight shadows when direct sun is absent. Cast physically plausible contact and cast shadows onto the actual receiving surface, with direction, offset and falloff determined by extrusion depth, standoff distance and mounting contacts. For NIGHT-to-DAY conversion, establish one consistent daylight direction. Keep sign LEDs off, artwork geometry and material hue intact, and unrelated background colors and lighting unchanged. Flat graphics stay flat; do not invent extrusion or a detached shadow.
```

中文：以自然日光与天空漫射光照亮新招牌，使其正面、侧边和材质高光呈现真实安装物的立体感。日光方向、色温和阴影软硬度须匹配原照片；没有直射阳光时采用协调的柔和日光阴影。在实际承接表面上生成物理合理的接触阴影及投影，其方向、偏移和衰减由招牌厚度、离墙距离和安装接触点决定。夜景转日景时采用统一的日光方向。保持招牌LED关闭、图形几何和材质色相不变，并保持无关背景的颜色和光照。平面图形保持平面，不得虚构厚度或悬浮阴影。

OBSERVED：新增日光规则测试先红（旧模板缺少DAY SUNLIGHT AND SHADOW），最小实现后 `pnpm --dir packages/vertical-signage exec vitest run src/mockup-prompt.test.ts --no-cache` 66/66、退出0；package tsc及两文件ESLint退出0。普通/组合DAY均包含该段，NIGHT不包含。关联web回归19文件498/498、退出0，包含当前未提交的首图/取消改动；不能据此声称这些功能已上线。独立日光构建使用上一轮Cleanup导出加这两个package文件，未混入取消API/UI，Next生产构建退出0，源码hash逐项回比一致。日志在 `/private/tmp/signflow-latency.C9oYhp/daylight-{prompt-red,prompt-green,types,lint,build}13.log` 与 `progressive-daylight-web13.log`。
