# Vuely 设计范式提炼与借鉴手册

> 观察时间：2026-12-21 · 观察对象：https://vuely.co/ 首页（营销落地页）
> 观察方式：真实浏览器渲染 + DOM 计算样式 + 网络资源清单（非源码获取）
> 证据标签：`OBSERVED/已观察` = 页面实测事实｜`INFERRED/实现推断` = 由事实推断｜`OUR DESIGN/我们的设计` = 借鉴落地建议

---

## 0. 一句话结论

Vuely 官网是**「编辑式暗色科技风（Editorial Dark Tech）」**：用杂志排版手法（衬线大标题 + 超大留白 + 真实摄影）做科技产品叙事。它**不是苹果风格**——与苹果是"表亲"，共享克制与高级感，但骨架不同（详见 §3）。

技术上是 **Next.js App Router + Vercel + Tailwind v4 + PostHog**，注意：**它自家产品是 Vue 模板，但官网营销站用的是 React 栈**——这是借鉴时容易搞混的一点。

---

## 1. 一页设计计划（token 速览）

> 本节的 hex / 字体 / 数值均为 `OBSERVED/已观察`（从计算样式与 CSS 变量实测），"落地替代"列为 `OUR DESIGN/我们的设计`。

### 1.1 配色（4–6 个命名色）

| 角色 | 值 | 实测来源 | 落地替代建议 |
|---|---|---|---|
| `ink` 主背景 | `#090C0F` / `#0a0a0a` | body / pitch 区块背景 | 直接沿用，可微调为 `#0B0E12` |
| `paper` 主文字 | `#F3EEE6`（暖米白） | h1/h2 color | 直接沿用；纯白 `#fff` 会丢失温暖感 |
| `ember` 强调橙 | `#e3a274`，深 `#cc8a55` | CSS 变量 `--color-orange` | 沿用；用于极少量点缀 |
| `glass-blue` 玻璃层 | `rgba(18,48,71,.1)` ~ `.25` | header / 次按钮背景 | 沿用；深蓝冷调玻璃 |
| `hairline` 描边 | `rgba(255,255,255,.11)` | pricing 按钮边框 | 沿用；极细分隔 |
| `on-paper` 反白文字 | `#0F1418`（深墨） | 主按钮文字色 | 沿用 |

**配色心法**：不是"纯黑 + 纯白"，而是"近黑墨蓝 + 暖米白 + 一点橙"。冷暖张力是高级感的来源。

### 1.2 字体（2 个字族，各司其职）

| 角色 | 字体 | 特征 | 落地替代（免费） |
|---|---|---|---|
| 标题 `display` | **Instrument Serif** | 编辑式衬线、400 字重、负字距 | Google Fonts 免费直用 |
| 正文 `sans` | **Open Runde** | 几何无衬线、圆润温暖 | `DM Sans` / `Plus Jakarta Sans`（需确认授权） |

> `OBSERVED/已观察`：computed font-family 为 `"Open Runde", "Open Runde Fallback", Inter, ui-sans-serif, system-ui, sans-serif` 与 `"Instrument Serif", "Instrument Serif Fallback", Georgia, serif`。`"Fallback"` 后缀是 `next/font` 自托管字体的特征。

### 1.3 版式（prose + ASCII 线框）

```
┌───────────────────────────────────────────────┐
│  Features   Pricing   Blog   Contact   [Sign in] [Try now]   ← 玻璃胶囊导航
├───────────────────────────────────────────────┤
│                                               │
│         Win more signage deals  ← 衬线大标题    │  h1 ≈ 94px / lh .94 / ls -.025em
│         [Try now]  [Get started]              │  胶囊按钮 · 主次双 CTA
│              ◢ 真实建筑摄影 ◣                  │  全宽主视觉，非插画
├───────────────────────────────────────────────┤
│  Your competitor is still finding a            │  h2 ≈ 76px 衬线
│  tape measure.                                │
│  Survey to proof in minutes...   ← 正文左对齐   │  16px / lh 1.5 / 行宽受控
│                        [图片: 场景演示序列]      │
├───────────────────────────────────────────────┤
│  See for yourself.   → 步骤式功能巡览（多屏截图）│
│  Sign types we cover. → 网格分类               │
│  The proof your client signs. → 单品聚焦        │
│  What sign shops are saying. → 证言             │
│  PRICING → 四档定价（月/年切换）                │
│  QUESTIONS → FAQ + 收尾 CTA                    │
└───────────────────────────────────────────────┘
```

**对齐指引**：内容区大留白（section 上下 padding 117–170px）、单一强视觉焦点、文案左对齐、按钮胶囊形、区块间靠"呼吸感"而非分隔线分区。

### 1.4 原则（4 条）

1. **衬线扛情绪，无衬线扛信息** —— 标题负责"高级感"，正文负责"可读性"，不混用字重炫技。
2. **一处用力** —— 每屏只有一个强焦点（大标题或主视觉），其余安静。
3. **真实胜过渲染** —— 用真实场景摄影，不用 3D 球、渐变网格、玻璃拟态卡片堆砌。
4. **文案即设计** —— 主动语态、短句、口语化，像人在说话（"Your competitor is still finding a tape measure."）。

### 1.5 自检（第二遍：这不是"换皮通用默认"）

| 通用默认套路 | 本方案是否落入 | 如何规避 |
|---|---|---|
| 暖奶油底 + 衬线大标题 + 陶土色 | ✗ | 用**暗色墨蓝底**而非奶油底，强调色是冷橙不是陶土 |
| 近黑底 + 荧光绿 | ✗ | 强调色是低饱和暖橙 `#e3a274`，非荧光 |
| 报纸式细线分栏 | ✗ | 靠留白分区，无细线网格 |
| SaaS 卡片套件 | ✗ | 卡片极少，主视觉是真实摄影 + 编辑排版 |
| 满屏 hover / 循环动效 | ✗ | 仅 0.2s 背景/透明度过渡，无循环动画 |

结论：相对独特性成立，可进入落地。

---

## 2. 技术栈拆解（`OBSERVED/已观察`）

| 层面 | 技术 | 证据 |
|---|---|---|
| 框架 | **Next.js（App Router）** | `/_next/static/chunks/app/template-*.js`、`main-app-*.js`、`webpack-*.js`；App Router 故无 `#__next` 包裹 |
| 托管 | **Vercel** | `dpl_C1tZN5fCY4r4CiHfCyMYgkc9eDTp` 部署 ID、`/_vercel/insights/script.js`、`*.public.blob.vercel-storage.com` |
| CSS | **Tailwind CSS v4** | `--tw-*` 变量、`@theme` 派生变量（`--color-*`/`--radius-*`/`--text-*`）、`oklch()` 色彩、`cubic-bezier(.4,0,.2,1)` 默认过渡 |
| 字体加载 | **next/font 自托管** | computed font-family 含 `Fallback` 后缀（next/font 特征）；无外部 Google Fonts `<link>` |
| 图片 | **next/image 优化 + AVIF/WebP** | `/_next/image?url=...&w=&q=75`；原图为 `.avif` / `.webp` |
| 分析 | **PostHog** | `/ingest/static/1.419.3/`、`posthog-recorder.js`、`phc_IjKRnXRr3OSFuXQuVU5xcccQJrTIRxJGfPI0SKbUWu` |
| 第三方 | CloudFront 托管脚本 | `ddwl4m2hdecbv.cloudfront.net/...js.gz`（用途未验证，标记 `INFERRED`） |

> **易错点**：Vuely 作为**产品**是 Vue/Vuetify 的 admin/dashboard 模板生态，但它的**官网营销页**本身是 Next.js/React 栈。借鉴"官网设计"时参照的是后者；借鉴"产品 UI 组件语言"时参照的是前者。两者视觉语言并不相同。

---

## 3. 风格定性：它到底是不是苹果风格？（回答追问）

**不是，但确实是"苹果的表亲"。** 用两个维度拆：

### 3.1 与苹果共享的（`OBSERVED` + 共识）

- 克制：单一强焦点、超大留白、无装饰堆砌
- 高级感：超大标题、精确字距、胶囊按钮、玻璃质感
- 动效克制：仅必要过渡，无循环动画

### 3.2 与苹果根本不同的（`OBSERVED`）

| 维度 | Apple 产品页 | Vuely |
|---|---|---|
| 字体 | 近乎纯无衬线（SF Pro） | **衬线大标题（Instrument Serif）为灵魂** |
| 主视觉 | 产品渲染图 / 设备 mockup | **真实建筑摄影 / 现场场景** |
| 色调 | 浅色为主、柔和渐变 | **暗色沉浸 + 暖米白 + 冷橙点缀** |
| 排版气质 | 工业设计手册 | **杂志 / 编辑部** |

### 3.3 准确的风格坐标（`OUR DESIGN`）

它是三条源流的混血：

1. **编辑设计（Editorial / Magazine）** —— 衬线标题、大字号、留白节奏 → 提供"人文与权威"
2. **暗色科技（Linear / Vercel / Stripe 叙事页）** —— 暗底、玻璃、精确 token → 提供"现代与专业"
3. **高端品牌叙事（DTC / agency）** —— 真实摄影、证言、故事线 → 提供"可信与温度"

行业里常被称为 **"Editorial Dark Tech"** 或 **"Cinematic SaaS landing"**，2024–2025 年常见于 Resend、Raycast、Linear 等叙事型页面。**借鉴时抓住"编辑感 + 暗色 + 真实摄影"三件套，就抓住了它的神，而不是形。**

---

## 4. 设计范式提炼：可复用 token（可执行）

> 以下为 `OBSERVED` 实测值整理，可直接作为自建设计系统的起点（`OUR DESIGN` 落地格式）。

### 4.1 颜色 token（CSS 变量）

```css
:root {
  --ink:        #090c0f;   /* 主背景：近黑墨蓝 */
  --paper:      #f3eee6;   /* 主文字：暖米白 */
  --on-paper:   #0f1418;   /* 反白文字：深墨 */
  --ember:      #e3a274;   /* 强调：暖橙（少量） */
  --ember-dark: #cc8a55;
  --glass:      rgba(18, 48, 71, .18);  /* 玻璃层：冷蓝 */
  --hairline:   rgba(255, 255, 255, .11);
  --white:      #ffffff;
}
```

### 4.2 字体 token

```css
:root {
  --font-display: "Instrument Serif", Georgia, serif;        /* 标题 */
  --font-sans:    "DM Sans", "Open Runde", Inter, system-ui, sans-serif; /* 正文 */
}
/* 标题统一负字距与紧行高，是"编辑感"的关键 */
.display { font-weight: 400; letter-spacing: -.025em; line-height: .96; }
```

### 4.3 字号与间距 token

| token | 值 | 用途 |
|---|---|---|
| `h1` | `clamp(3rem, 7vw, 6rem)` | 首屏主标题（实测 ≈94px @1470px） |
| `h2` | `clamp(2.5rem, 5vw, 4.75rem)` | 区块标题（实测 ≈76px） |
| `body` | `1rem` / lh `1.5` | 正文 |
| `button` | `.875rem` / weight `600` | 按钮 |
| `section-y` | `7rem ~ 10rem` | 区块上下留白（实测 117–170px） |
| `radius-pill` | `999px` | 所有按钮 |
| `radius-card` | `2rem` | 大卡（实测 pitch 32px） |

### 4.4 组件规范（`OBSERVED` 实测）

- **主按钮**：bg `paper` / text `on-paper` / pill / padding `13px 21px` / weight 600 / 极淡阴影 `0 1px 1px rgba(0,0,0,.03)`
- **次按钮**：bg `glass` / text `paper` / pill / 同尺寸
- **描边按钮**（定价卡）：bg `rgba(255,255,255,.07)` / border `1px solid hairline` / pill
- **导航**：玻璃胶囊，rounded `12px`，padding `8px 10px 8px 22px`，gap `24px`
- **动效**：`transition: background-color .2s, opacity .2s`，timing `cubic-bezier(.4,0,.2,1)`

### 4.5 信息架构（落地页骨架）

```
导航 → Hero(标题+双CTA+主视觉) → Pitch(主张) → Tour(功能巡览)
→ Types(分类网格) → Sample(单品聚焦) → Proof(证言)
→ Pricing(月/年切换+4档) → FAQ + 收尾 CTA → Footer
```

---

## 5. 如何提炼别人网站的设计（方法论，可复用）

> `OUR DESIGN/我们的设计` —— 这是本次提炼可迁移到任何参考站点的通用流程。

1. **分层取证**：先技术层（script/link/资源 URL 定框架栈），再结构层（section 清单定信息架构），再样式层（computed style 定 token），最后媒体层（图片/视频定视觉语言）。**用计算样式而非看源码猜**，因为构建后 class 是混淆的。
2. **抓"计算后的真实值"**：`getComputedStyle` 拿到的字号/颜色/间距是响应式后的实际值，比源码变量更能反映设计意图。
3. **反推 token 而非抄像素**：把实测值归一化为 token（色板 4–6 色、字族 2 个、字阶 5 级、间距基数），才能适配自己的内容。
4. **提炼"范式"而非"版式"**：问自己——它靠什么制造高级感？（答案：衬线 + 留白 + 真实摄影）把"制造机制"拿走，而不是把"这一屏长什么样"拿走。
5. **做两遍自检**：第一遍按 token 规划，第二遍对照"通用默认套路清单"逐条排除，确保不是换皮模板。
6. **合规边界**：只借鉴设计原则与 token 思路；**不复制品牌名、Logo、文案、图片、字体文件、模板源码**（项目规则硬约束）。

---

## 6. 可执行落地清单（Checklist）

- [ ] 建立颜色 token（§4.1），确认暖米白与冷橙的比例（点缀 <5%）
- [ ] 接入字体：Instrument Serif（Google Fonts）+ DM Sans / Plus Jakarta Sans（正文），设置负字距
- [ ] 定义字阶与 section 留白（§4.3），确保每屏单一焦点
- [ ] 落地组件：胶囊按钮三态、玻璃导航、描边定价卡（§4.4）
- [ ] 搭信息架构骨架（§4.5），准备真实场景摄影替代渲染图
- [ ] 文案按"主动语态 + 短句 + 口语化"重写，不用空泛形容词
- [ ] 无障碍基线：键盘焦点可见、对比度达标、`prefers-reduced-motion` 下关闭过渡
- [ ] 响应式基线：五视口无横向溢出；移动端标题 clamp 收敛、留白递减
- [ ] 第二遍自检（§1.5）逐条打勾，确认未落入通用默认套路
- [ ] 合规复核：无品牌素材/文案/源码复制

---

## 7. 如何建立自己的独立风格（`OUR DESIGN/我们的设计`）

> 借鉴 Vuely 之后，下一步是"跳出 Vuely"。独立风格不是靠堆装饰，而是靠**一组连贯、有观点的选择**。按下面四步走。

### 7.1 先定"一个主张"，再定 token
问一句：你的产品靠什么情绪说服人？Vuely 的答案是"衬线 + 暗色 + 真实摄影 = 权威与可信"。你的答案必须不同才有独立人格。示例方向：
- **技术 precision 型**：等宽字体做标签、单色 + 一个高饱和信号色、网格线可见 → 像仪器面板
- **温暖手作 型**：非对称手写衬线、纸张肌理、低饱和暖色、图片带颗粒 → 像独立杂志
- **编辑评论 型**：超大衬线 + 大面积留白 + 极细分隔线 → 像书评周刊

**只选一个主张，其余全部为它服务。** 这就是"出门前摘掉一件配饰"。

### 7.2 用"反默认清单"逼出个性
把 Vuely 用过的、以及 AI 生成最常见的套路列出来，逐一**主动避开**：
- 不用暗色 + 衬线 → 那就反过来做**亮色 + 超粗无衬线**
- 不用胶囊按钮 → 用**直角/切角按钮**
- 不用玻璃拟态 → 用**硬边框 + 实心色块**
- 不用居中对称 → 用**左对齐 + 非对称栅格**
- 不用柔和渐变 → 用**单一平涂色 + 一处硬对比**

关键不是"不一样"，而是"换掉之后整套仍然自洽"。

### 7.3 建立"字体性格 > 字体数量"
独立风格最快的辨识度来自字体。用 1 个有性格的展示字体 + 1 个中性正文即可。展示字体敢选冷门（如 `Bricolage Grotesque`、`Fraunces`、`Space Grotesk`），比人人都用的 Inter 更有记忆点。

### 7.4 让"动效节奏"成为签名
Vuely 的签名是"慢速摄影漂移 + 克制入场"。你可以选另一种节奏语言：
- 快进快出（150ms 硬切）→ 干脆、工具感
- 弹性缓动（spring）→ 活泼、消费感
- 完全无动效、只靠排版 → 沉静、权威感

### 7.5 自检三问
1. 遮住 Logo，还有人认得出这是我吗？（辨识度）
2. 换掉配色，风格还成立吗？（是否靠系统而非单一颜色）
3. 这一屏有没有一处"只有我会这么做"的细节？（观点）

---

## 8. 中间跑马灯的实现（证言滚动条，`OBSERVED/已观察`）

页面中部"What sign shops are saying"的证言横向滚动，实测实现如下，**没有用 JS 逐帧控制，纯 CSS + 少量结构技巧**。

### 8.1 DOM 结构
```html
<div class="proof-reel" role="region" aria-label="Customer quotes" tabindex="0">
  <ul class="proof-quotes" style="--n:9">
    <li>真实证言 1..9</li>
    <li aria-hidden="true">完全相同的副本 1..9</li>
  </ul>
</div>
```
- `--n:9` 把条数传给 CSS，用于计算动画时长。
- 副本带 `aria-hidden="true"`，读屏器不重复朗读；默认样式里副本 `display:none`，由 JS 按宽度/条件启用。

### 8.2 核心 CSS（实测值）
```css
@keyframes quotes-drift {
  100% { transform: translateX(-50%); }   /* 位移一半 = 一组内容宽度 → 无缝 */
}
.proof-reel { overflow-x: auto; }          /* 降级：可手动横向滚动 */
.proof-quotes { display: flex; animation: <时长> linear infinite quotes-drift; }
.proof-reel:is(:hover, :active, :focus-within) .proof-quotes {
  animation-play-state: paused;            /* 交互时暂停，方便阅读/点选 */
}
.proof-quotes > li { min-width: 240px; max-width: 320px; margin-right: 14px; }
```
实测运行时：9 条真实 + 9 条副本，`ul` 宽 7883px、容器 1470px，动画 `81s linear infinite`（时长按内容宽度/条数计算，保证恒定滚动速度）。

### 8.3 三个容易被忽略的细节
1. **无缝原理**：内容翻倍后位移 `-50%`，动画结束时第二组刚好回到第一组起点，视觉上永不断裂。
2. **滚动驱动入场**：区块的 `reveal` 动画用 `animation-timeline: view(); animation-range: cover 0px cover 26%;`，元素进入视口时由滚动位置驱动，而非 JS 监听。
3. **无障碍降级**：`prefers-reduced-motion` 下停动画，`overflow-x:auto` 仍可手动滚动；容器 `tabindex="0"` + `focus-visible` 高亮卡片，键盘可达。

### 8.4 可复用最小实现（`OUR DESIGN`）
```html
<div class="reel" tabindex="0" role="region" aria-label="证言">
  <ul class="reel-track">
    <li>证言 A</li><li>证言 B</li><li>证言 C</li>
    <li aria-hidden="true">证言 A</li><li aria-hidden="true">证言 B</li><li aria-hidden="true">证言 C</li>
  </ul>
</div>
```
```css
.reel { overflow-x: auto; scrollbar-width: thin; }
.reel-track { display: flex; gap: 14px; width: max-content; animation: drift 30s linear infinite; }
.reel-track > li { min-width: 260px; padding: 22px; }
@keyframes drift { to { transform: translateX(-50%); } }
.reel:hover .reel-track, .reel:focus-within .reel-track { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .reel-track { animation: none; }
}
```
把这段里的颜色/圆角换成你自己的 token，就是一个属于你的跑马灯。

---

## 9. 证据与局限

- 本报告基于**首页（营销落地页）**观察，未覆盖其登录态产品 UI（Vue/Vuetify 部分），二者设计语言不同。
- 字体授权状态未验证：Open Runde 疑为商业字体，落地前需确认授权或采用免费替代（`OUR DESIGN`）。
- CloudFront 脚本用途未验证，标记为 `INFERRED`，不作为技术结论依据。
- 截图接口在本环境不可用，视觉判断主要依赖计算样式、DOM 结构与媒体资源清单，未做逐像素视觉核对。
- 跑马灯的 `--n` 与副本 `display` 的启用条件由页面 JS 控制，本报告记录的是运行时最终状态与关键 CSS，JS 内部逻辑为 `INFERRED`。

---

## 10. 概念落地页（独立风格示范）

按 §7 方法论做了一版**独立风格**概念页，与当前已验收的生产落地页完全分离：

- 文件：`prototypes/signflow-landing-blueprint/index.html`（独立目录，未改动 `prototypes/signflow-landing-page/`）
- 风格主张：**招牌工坊施工图（Sign Shop Blueprint）**——刻意避开 Vuely 的暗色衬线路线，改用施工图纸白 + 墨黑 + 工业安全橙 + 蓝图蓝，展示字体 Archivo Black、标签 IBM Plex Mono，方角硬边框 + 制图网格 + 十字准星 + 工序 01→04 编号
- 复用技术：证言跑马灯用 §8 的 `translateX(-50%)` + 内容翻倍 + hover 暂停机制（JS 克隆副本、`aria-hidden`）
- 设计决策：reveal 用渐进增强（`.js` class 才启用隐藏），JS 禁用时内容仍可见
- 验收：Playwright 五视口（1440/1180/820/390/320）零横向溢出、零 console error、字体加载成功、跑马灯 10 子元素（5+5）；JS 开/关两态均验证通过
- 定位：设计概念稿，非生产落地页（页脚已标注）

### 10.1 Editorial 版（重做，采纳的正确方向）
上一版 blueprint 是错误方向（刻意反向规避 Vuely），作废。用户澄清真实意图：**借鉴同一套专业设计语言、但属于 SignFlow 自己**（不完全抄袭，也要有 Vuely 那种专业感）。重做版：

- 文件：`prototypes/signflow-landing-editorial/index.html`
- 图片：`prototypes/signflow-landing-editorial/assets/` 下 3 张 AI 原创生成图（sign-day / sign-night / sign-craft，虚构品牌 NORTHLINE 场景），未使用 Vuely 任何素材
- 严格复用 Vuely 范式：`#090C0F` 暗底 + `#F3EEE6` 暖米白 + `#E3A274` 冷橙 + Instrument Serif 衬线大标题 + DM Sans 正文 + 胶囊按钮 + 玻璃导航 + 32px 大圆角 + 真实摄影 + 大留白 + 编辑排版 + 证言跑马灯（`translateX(-50%)`、hover 暂停、reduced-motion 降级）
- 差异化（非抄袭）：SignFlow 品牌/文案、原创图、双列 tour 卡片、四档定价、月/年切换、FAQ 手风琴
- 用户决策：主视觉选择 AI 原创生成（已告知积分消耗并获同意）
- 验收：Playwright 五视口零横向溢出、零 console error、两种字体加载、图片无损坏、跑马灯 12 子元素、reveal 15/15；JS 关闭内容仍可见（渐进增强）
- 教训：用户说"独立风格"是问方法论，不等于落地页要反向规避；落地页诉求是"同款专业感 + 自己的品牌"，需区分"方法论探讨"与"交付方向"
