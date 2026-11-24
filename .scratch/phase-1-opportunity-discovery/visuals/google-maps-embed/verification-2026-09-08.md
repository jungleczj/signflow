# Opportunity Discovery Google Maps 验收证据（2026-09-08）

## 本轮有意差异

- 地图右上角不再渲染重复的 Opportunity 列表或位置切换按钮。
- 左侧 Opportunity 列表是唯一的记录选择入口；点击或键盘 `Enter` 选择后，同步更新 URL `selected`、左侧 `aria-pressed`、详情 Inspector 与 Google Maps Embed 的中心位置。
- Google 地图内部仅保留 Google 自身的地图信息和 attribution；SignFlow 不在地图上叠加第二套业务列表。

## 自动交互与可用性

- `G1-01～08`：`8/8 PASS`。
- `G1-08/08A/09/10/11`：`5/5 PASS`。
- `G1-05` 明确断言 `Mapped opportunities=0`，并验证左侧第二条记录键盘选择后地图 iframe 标题切换到对应真实业务名称。
- `G1-10`：五视口横向溢出 `0/5`、console/page error `0/5`、地图 iframe `1/5`、地图重复列表 `0/5`。
- `G1-04`：Reduced Motion 下工作区入场动画为 `none`。

Google 地图瓦片、语言和兴趣点属于动态第三方内容，visual regression 使用固定色块 mask，仅锁定 SignFlow 壳层、列表、地图容器和响应式布局；下列人工截图保留未遮罩的真实地图作为本轮可见证据。

## 未遮罩五视口截图

| 视口     | 文件           | SHA-256                                                            |
| -------- | -------------- | ------------------------------------------------------------------ |
| 1440×900 | `1440x900.png` | `1742295dcb3671a33f0985931ea483590047bfa6bb316ecfe37d74b516b48246` |
| 1280×720 | `1280x720.png` | `ecbcb03b4935d8d3f2d075cd2d0d927012da963261b512c19d3f046fcb26a652` |
| 768×1024 | `768x1024.png` | `8b1b6c8a3f4b4d0d618570158918d69aef40a63c76d506cdc537a6fbe6ed0f5c` |
| 390×844  | `390x844.png`  | `40099f04867045403e5abf9675e460a4a52aa1142aa15344a98d85a63b0097d3` |
| 360×800  | `360x800.png`  | `45d19d80c9fbacad1ff1b94c6016453095457271f945ff194c3b03da66ca5285` |

## 遮罩后的稳定 visual baseline

| 视口            | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| desktop-wide    | `5e08a852ba6b13f88e628964679419098571e35836b6219479119ad5f4331d47` |
| desktop-compact | `41b89d1a16514c5207258551cce0fa5add1b2736fcebd6781e282e9223b1217b` |
| tablet          | `12fd1bc0761652c675c2887be81b65241c7f0d63b2f3132148ed009bc6d76e60` |
| mobile-large    | `bc9101abc34cff65a1a070863527d5a48431a54f02933d9f992279d7c14e71d0` |
| mobile-small    | `9dce5865eccd37aaecaf6e9d9f59354f14cd8ce69258c27550aa7cb9c87d645a` |

## 阶段状态

技术验收已通过；仍等待 Product Owner 对本轮五视口有意差异作阶段门书面接受，因此 WBS 1.7 保持 `IN_REVIEW`，G1 保持 `NO_GO`。
