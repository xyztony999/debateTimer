# PageSpec — 官网首页 · 三语（访客视角）【R22】

| 属性 | 值 |
|------|-----|
| 文档性质 | 增量轮 R22「官网三语」PageSpec：现有中 / 英双语官网改为中 / EN / FR 三语，切换控件由单按钮改三段式。v1.1–v1.3 按复核意见与负责人确认修订，v1.4 为交付门控整改（见 §9）；已按本规格实现，改动只在 `site/` 三个文件（见「实现锚点」） |
| 版本 | v1.4 |
| 状态 | 已发布（2026-12-19 随发版 PR #93 上线，线上三个文件与本规格的实现逐字一致；同日按本规格 v1.4 实现于 `site/` 三文件，确定性验收 14 / 14 通过，交付门控第 2 轮 PASS） |
| 最后更新 | 2026-12-19 |
| 用户类型 | 访客（官网读者：赛前了解产品、进入应用或自部署的人群）；不涉及登录角色 |
| 覆盖页面 | 域名根路径 `https://debatetimer.tonyxyz.com/`（仓库 `site/`，部署在域名根；原生 HTML + CSS + 经典脚本，无构建、无依赖、无测试框架） |
| 上游依据 | `site/index.html`、`site/script.js`、`site/styles.css` 现状（2026-12-19 实测）；应用用词与标点基准 `src/locales/zh-Hans.json`、`src/locales/en.json`、`src/locales/fr-CA.json`；需求方给定的已定实现约定与现状事实（见 §5、§1.4） |
| 实现锚点 | site/index.html、site/script.js、site/styles.css（只允许改这三个文件） |
| 验收锚点 | `.zcode-site/site-i18n-check.mjs`（确定性检查 C1–C14；1280 / 768 / 375 三种宽度 × 三种语言判定，320 只记录参考） |
| 交互确认方式 | d4 分册 Step 4 的七项确认在本流水线运行中无交互用户，以需求方已裁定的实现约定（§5 原文照录）作为确认结果；确定性验收以检查脚本 C1–C14 为准 |

> 技术形态说明：官网是独立静态页面，不是 React 应用——d4 推断规则里的组件映射、列表 / 表单 / 详情 / 路由章节（FX-021~FX-125 的页面推断）对官网**不适用**，整章裁剪；本规格按静态页的「识别规则 + 切换控件 + 词条表」组织。
>
> 组件命名说明：demo 记分牌（dt-/tb-/st- 前缀类名）严格复刻应用大屏页与控制端样式，其结构本轮不动（§5 约定 7）。

## 1. 文档头与页面概览

### 1.1 页面与受众

官网首页是产品的营销页：导航、Hero、功能特性九卡、三步上手、自部署（代码框）、页脚，以及一块自动走阶段的记分牌演示。受众是访客——中文为主、部分英文和法文用户，落地后有两个出口：打开应用（`/app/`）或按手册自部署。页面语言要跟随访客，而不是让法文用户靠猜。

### 1.2 本轮范围

1. 字典从两语（zh、en，各 56 条）扩到三语（zh、en、fr，各 58 条，键一致）。
2. 语言识别扩展到浏览器语言为法文的访客；偏好记忆沿用现有存储键 `dt-site-lang`。
3. 导航右侧的切换单按钮 `#langToggle` 换成三段式「中 / EN / FR」控件（`.lang-switch`）。
4. `<html lang>`、`<title>`、meta description 随语言变化（新增 `meta.title`、`meta.description` 词条键）。
5. 演示板的阶段名、跟随横幅、正反双方名称与徽标随语言切换（现有行为保持，id 与计时代码不动）。
6. 手机与窄屏（375 / 320）下导航排布给出确定性方案（§3.7），保证三种语言在判定宽度下不溢出。

### 1.3 不做什么

1. 不改应用本体：`/app/`（React 工程）与其三语资源、`server/` 一概不动。
2. 不做按语言区分的网址（无 `/fr/` 路径、无 hreflang 标签、无 Accept-Language 协商跳转）——单一地址是已定约定（§5 约定 8）。
3. 不引入构建步骤、框架、依赖；仍是「HTML + CSS + 一个经典脚本」。
4. 不改演示板的元素 id（`demoStageName`、`demoClocks`、`demoStations`）与计时代码（§5 约定 7）。
5. 不改中文、英文既有文案——55 条保留键逐字不动；只有发现事实错误才允许改，本轮逐条核对后没有需要改的（见 §8 自检表第 17 项）。
6. 不动 `.zcode-site/` 下的检查脚本（可以读、可以运行）。
7. 不做 SEO 结构化改造（hreflang、JSON-LD、分语言站点地图），超出本轮范围。

### 1.4 现状基线（2026-12-19 实测，作为本规格的事实输入）

| 事实 | 数值 / 说明 |
|------|------------|
| data-i18n 节点 | 46 个（含 `demo.following`）；演示板另由脚本取 4 个持方键与 5 个阶段名 |
| 字典规模 | 每种语言 56 条，含要去掉的 `langBtn`；改完 58 条（§6） |
| 导航右侧余量 | 1280 / 768 / 375 三种宽度下都是 24 像素，正好是右内边距（`justify-content: space-between` 的结构性余量）；320 宽度下英文只剩 11 像素——375 宽度下导航已顶满 |
| 三段式控件宽度 | 比现在的单按钮宽约 85–90 像素（复核实测，playwright 探针、Google Fonts 拦截用回退字体：桌面三段控件 126 对单按钮 39；按 §3.7 的 ≤560 尺寸为 113 对 39）；法文的「打开应用」按钮也更长 |
| 法文溢出实测 | 不套 §3.7 手机规则时，法文页面在 375 宽度下切换控件右缘越出屏幕。两个口径：需求方 2026-12-19 实测 412 像素（溢出约 37 像素；该测量所用法文文案未随事实记录，无法复核），按本规格 §6 最终法文文案复核探针实测 391 像素（溢出约 16 像素，回退字体）。相差约 21 像素，应系测量时点法文文案不同；结论一致：不处理必溢出 |
| 检查脚本布局判定 | 1280 / 768 / 375 × zh / en / fr：页面不横向溢出、导航元素不重叠不越界、文字不折两行不被裁切；320 只记录不判定 |
| 字体 | 检查时外部字体（Google Fonts 的 Roboto）默认被拦截，用本机回退字体，比 Roboto 略宽，布局检查偏严——方案要留出这个余量 |

## 2. 语言识别与记忆规则

### 2.1 决策顺序（脚本初始化时执行一次）

| 顺序 | 条件 | 结果 | 是否写入存储 |
|------|------|------|-------------|
| 1 | `localStorage` 里有 `dt-site-lang`，且值为 `zh` / `en` / `fr` 之一（严格相等） | 用该值 | 否 |
| 2 | 无存储值，或存储值不在合法集合内（含空串） | 看 `navigator.language`（小写后判断）：以 `zh` 开头 → 中文；以 `fr` 开头 → 法文；其余（含取不到）→ 英文 | 否 |
| 3 | 用户点击切换控件任一按钮 | 切到该语言并整页应用 | 是（仅此时写） |

### 2.2 规则细节

1. 存储键 `dt-site-lang`，取值只有 `zh`、`en`、`fr` 三个；其他值一律视为「没存过」，回落浏览器语言识别（检查 C5 用已存 `xx` 验证这一条）。
2. 读取与写入都包 `try/catch`：隐私模式等 `localStorage` 不可用时，读取失败走浏览器语言、默认中文兜底，写入失败静默忽略（现状行为，保持）。
3. 「只在点击时写入」是硬规则：按浏览器语言识别时绝不落盘（检查 C5 会开全新上下文核对存储为空）。理由：识别只是猜测，猜错也不污染访客的选择；一旦访客亲手选过，之后回访一律尊重。
4. 刷新与回访重新走 §2.1 的顺序，存过的偏好优先，所以选择在刷新后保持（检查 C6）。
5. 切换是纯前端动作：更新字典引用、重刷全部 `data-i18n` 节点、`<html lang>`、`<title>`、meta description、切换控件状态、演示板文字；地址栏不变、页面不重载（检查 C6 用页面内标记 `window.__dtMarker` 是否存活来判定没有发生跳转或刷新）。
6. 本键只服务官网。应用（`/app/`）自己的语言设置不在本轮范围，两者不共享存储键。

## 3. 切换控件规格

### 3.1 结构

位置：`.nav-links` 的**最后一个子元素**（取代原 `#langToggle` 的位置——`@media (max-width: 900px)` 里「隐藏纯文字链接」的选择器 `.nav-links > a:not(.btn):not(:last-child)` 靠「最后一个是切换控件」成立，结构不能挪）。

```html
<div class="lang-switch" role="group" aria-label="语言" hidden>
  <button type="button" data-lang="zh" aria-pressed="true">中</button>
  <button type="button" data-lang="en" aria-pressed="false">EN</button>
  <button type="button" data-lang="fr" aria-pressed="false">FR</button>
</div>
```

要点：

1. `hidden` 属性**写在源码里**，脚本初始化时移除——没有脚本时不显示一个点不动的控件（检查 C14 会在 `index.html` 源码里核对 `lang-switch` 标签带 `hidden`，并核对 `<html lang="zh-CN">` 原样保留）。脚本是 `</body>` 前的同步经典脚本，首绘前执行完，无闪烁。
2. 外层 `role="group"` + `aria-label`：无障碍名称来自词条键 `langSwitch.label`，脚本初始化时按当前语言写入（源码里先放中文默认值「语言」，检查 C2 会核对 en / fr 页面上该名称没有残留中文）。
3. 三个按钮的顺序固定 zh、en、fr（检查 C4 核对 `data-lang` 顺序）。
4. 按钮不加 `title`、`aria-label`——可见文字（中 / EN / FR）就是它的名称，各用本语言的名字，不随界面语言变（检查 C4 逐字核对）。
5. 按钮始终可用：当前语言那一颗不禁用（禁用会让键盘走不到三颗中的两颗，也拿不到焦点态），当前态只靠 `aria-pressed` 表达。

### 3.2 三种语言下的文字与状态

按钮文字固定为 中 / EN / FR；随界面语言变化的只有两处——外层无障碍名称和哪一颗是按下态：

| 界面语言 | 当前项（aria-pressed="true"） | 外层 aria-label（langSwitch.label） |
|----------|-------------------------------|-------------------------------------|
| 中文 | 中 | 语言 |
| English | EN | Language |
| Français | FR | Langue |

其余两颗 `aria-pressed="false"`（检查 C4 要求每颗的 `aria-pressed` 与是否当前语言严格一致，取值只能是 `true` / `false`）。

### 3.3 鼠标与键盘操作

| 操作 | 行为 |
|------|------|
| 鼠标点击任一按钮 | 切到该语言（§2.2 第 5 条），写入 `dt-site-lang`，焦点保持在被点的按钮上 |
| Tab | 三个按钮都是原生 `button`，按 DOM 顺序依次可达（…→ 打开应用 → 中 → EN → FR → …），不做 roving tabindex |
| Enter / 空格 | 激活当前聚焦的按钮，效果同点击（检查 C6 会从品牌链接连按 Tab 走到切换控件，先用 Enter 再用空格各切一次） |
| 方向键 | 不做——三个独立开关按钮、各自可 Tab 到达，屏幕阅读器靠 `aria-pressed` 就能知道当前项；方向键 roving 是给单 tab-stop 组控件的方案，这里用了反而让 Tab 语义和检查 C6 的走位不一致 |

地址栏不变、不跳转、不刷新（§2.2 第 5 条）。

### 3.4 焦点样式

```css
.lang-switch button:focus-visible { outline: 2px solid #6db3f2; outline-offset: 2px; }
```

1. 选择器必须带上 `lang-switch` 和 `:focus-visible`（§5 约定 5；检查 C9 在 styles.css 里核对存在选择器含 `lang` 的 `:focus-visible` 规则）。
2. 用 `:focus-visible` 而不是 `:focus`：键盘聚焦出 outline，鼠标点击不出——三颗按钮挨着，点击后的 focus 环会显得像第三个「当前项」。
3. outline 颜色用链接蓝 `#6db3f2`（页面链接同款），在暗底上与按下态的蓝色胶囊可区分。

### 3.5 当前项的高亮方式

```css
.lang-switch button[aria-pressed="true"] {
  background: rgba(25, 118, 210, 0.28); color: var(--text); font-weight: 700;
  box-shadow: inset 0 0 0 1px rgba(109, 179, 242, 0.55);
}
```

1. 按下态与未按下态至少一项计算样式不同（检查 C4 对比文字色、背景色、边框色、字重、阴影五项）：这里背景色 + 文字色 + 字重 + 阴影四项同时变化，判得稳。
2. 高亮是「胶囊在胶囊里」：外层容器细边框圆角，按下项填蓝色半透明底——与现有单按钮的视觉语言（圆角胶囊、细边框）一致，只是从一颗变三颗。
3. 未按下项 hover：`background: rgba(255, 255, 255, 0.06)`（替代旧 `.lang-toggle:hover` 的行为；旧样式整段删除，§5 约定 5）。
4. 高亮不能依赖只在宽屏生效的规则——检查 C4 在 320 宽也核对「按下的和没按下的看得出来区别」，§3.7 的窄屏规则只收紧尺寸，不改高亮配色。
5. 按下项另加一圈内侧细描边（v1.4，交付门控 W-1 整改，用户裁定）：半透明蓝底对导航背景只有 1.35:1，达不到非文字对比 3:1；加上 `box-shadow: inset 0 0 0 1px rgba(109, 179, 242, 0.55);` 后，描边渲染色对导航背景为 4.03:1，文字对按下态底色为 12.02:1。

### 3.6 桌面视觉基准

```css
.lang-switch {
  display: inline-flex; align-items: center; gap: 2px;
  border: 1px solid var(--line); border-radius: 999px; padding: 2px;
}
.lang-switch button {
  border: 0; background: transparent; color: var(--muted);
  border-radius: 999px; padding: 4px 12px; font-size: 0.8rem;
  font-family: inherit; font-weight: 600; cursor: pointer; white-space: nowrap;
  transition: color 0.2s, background-color 0.2s;
}
.lang-switch button:hover { color: var(--text); background: rgba(255, 255, 255, 0.06); }
.lang-switch button[aria-pressed="true"] {
  background: rgba(25, 118, 210, 0.28); color: var(--text); font-weight: 700;
  box-shadow: inset 0 0 0 1px rgba(109, 179, 242, 0.55);
}
.lang-switch button:focus-visible { outline: 2px solid #6db3f2; outline-offset: 2px; }
```

`white-space: nowrap` 是硬要求：检查 C7 会检测导航子元素文字是否折成两行（三颗按钮一折行即判失败）；导航里的其余链接与按钮同样保持不折行。三颗按钮三行文字顶对齐才会触发误报，横向排列下天然满足，nowrap 把边界情况也封死。

### 3.7 手机与窄屏（375 / 320）排布方案与取舍

**问题量级**：法文页面 375 宽不做处理时切换控件越出屏幕（两个口径见 §1.4：需求方实测 412、按 §6 最终文案复核实测 391）；320 宽英文现况也只剩 11 像素余量。三段式控件比单按钮宽约 85–90 像素（§1.4 复核实测），法文「打开应用」按钮更长——不处理必挂。

**方案**：全部写进现有 `@media (max-width: 560px)` 块（不新增断点、不换行、不抽屉、不隐藏切换控件）：

| 规则 | 值 | 作用 |
|------|----|------|
| .brand-name | display: none（只留 logo） | 单项回收约 100 像素，是唯一够量的手段 |
| .nav-inner | padding: 0 16px; gap: 12px（原 24 / 16） | 回收约 20 像素 |
| .nav-links | gap: 12px（原 18） | 回收约 12 像素 |
| .nav-links .btn-sm | padding: 5px 10px（原 6 / 14） | 「打开应用」按钮回收约 8 像素 |
| .lang-switch button | padding: 4px 10px; font-size: 0.78rem | 三段控件回收约 12 像素 |

**取舍说明**：

1. 不处理的溢出在两个口径下都成立（§1.4：412 / 391）；同一探针撤掉这五条规则时切换控件右缘到 391 > 375，溢出复现。套用这五条规则后，375 宽法文导航实测还余 16 像素（切换控件右缘 359，页面没有横向溢出；口径与检查脚本 C7 一致——导航条右缘减链接区右缘，本规格试跑时 C7 输出同值）；按构成推算，回收约 150 像素（品牌名约 100 + 内边距约 20 + 间距约 12 + 按钮内边距约 8 + 控件内边距约 12），控件变宽约 87 像素。375 是判定宽度，这 16 像素是给它留的。
2. 320 不是判定宽度（检查 C7 对 320 只记录），但同一套 ≤560 规则下 320 法文估算仍放得下（内容约 270 像素 ≤ 可用约 288 像素）。若实测字体更宽挤爆了，兜底是把 `.nav-links` gap 再收到 10 像素——本轮不预设，留给实测数据。
3. 手机上品牌只剩图形 logo，这是本方案唯一的代价。接受它，因为：品牌名在 Hero 主标题和页脚都还出现；≤560 宽本来就没有文字导航链接（≤900 已隐藏），导航信息密度低；而切换控件在检查 C4 里连 320 宽都要求可见且高亮可辨，**不能拿隐藏切换控件换品牌名**。
4. 不采用的方案及原因：隐藏「打开应用」按钮（核心转化入口）；导航改两行（抬高条高、Hero 偏移、检查 C7 对导航条高度变化敏感）；给 `html` / `body` 加 `overflow-x: hidden` 掩盖溢出（明确禁止，检查 C9 会抓）；缩短法文按钮文案来腾位置（「打开应用」的三语语义要对齐，不为布局牺牲文案）。
5. 方案已由负责人确认（2026-12-19）：560 像素以下导航只留 logo、不显示品牌名文字，收窄内边距与间距，按本节规则执行（确认同时登记于 §9 更新记录 v1.3）。

## 4. 文档语言标识、标题与描述

| 项 | 中文 | 英文 | 法文 | 应用时机 |
|----|------|------|------|---------|
| html lang 属性 | zh-CN | en | fr-CA | 每次 applyLang() |
| title 元素 | 词条 meta.title | 词条 meta.title | 词条 meta.title | 同上，document.title = t("meta.title") |
| meta description | 词条 `meta.description` | 词条 `meta.description` | 词条 `meta.description` | 同上，写入 `meta[name="description"]` 的 `content` |

1. 词条键 `meta.title`、`meta.description` 是**脚本消费键**，不是 `data-i18n` 节点——页面节点数保持 46 个不变；它们连同控件键 `langSwitch.label` 都必须在字典里（检查 C1 只认字典、C2 只核对节点，C10 按键名对账）。
2. 静态源码保持中文：`<html lang="zh-CN">` 与现中文标题 / 描述原样留在 `index.html`（检查 C14 核对 `lang="zh-CN"` 仍在源码里）；无脚本时整页是完整中文（标题描述也是）。
3. 三语的标题、描述必须互不相同（检查 C3 对三种语言两两比对）。§6 词条表的取值满足：zh 含中文品牌名、en / fr 以 DebateTimer 开头但语言与内容不同。
4. 法文用 `fr-CA` 而不是 `fr`：与应用的 locale 文件名（`fr-CA.json`）和加拿大法语用词一致；浏览器识别也按「以 fr 开头」宽松进入，展示标识则精确到地区。
5. 不做 hreflang / 分语言网址（§1.3），单一地址下 `<html lang>` 是辅助技术与搜索引擎判断页面语言的主要信号，所以每次切换都要同步改。

## 5. 实现约定（原文照录）与逐条理由

以下九条为需求方已定的实现约定，原文照录，逐条附理由。确定性检查脚本按这些核对。

1. **存储键 dt-site-lang，取值 zh、en、fr。只在用户点击切换时写入；按浏览器语言识别时不写。**
   【理由】沿用现官网已有的键，老访客存过的偏好不丢；「识别不写盘」保证首访访客的存储不被猜测污染（检查 C5 有专项）；「点击才写」让存储里的每个值都代表一次明确的人工选择，回访语义清晰（检查 C6）。

2. **识别顺序：存过的偏好优先；否则 navigator.language 以 zh 开头用中文，以 fr 开头用法文，其余用英文。存过的值无效时按浏览器语言识别。**
   【理由】偏好 > 浏览器语言，是语言识别的最小可靠规则；前缀匹配（zh*、fr*）把 zh-TW、fr-CA 这类地区变体都收进来（检查 C5 覆盖 fr-FR、fr-CA、zh-CN、zh-TW、en-US、de-DE 六种浏览器语言）；无效值回落识别而不是回落默认中文，避免「存了脏数据的老访客被钉死在中文」（检查 C5 用已存 `xx` 专项验证）。

3. **html 的 lang 属性：中文 zh-CN，英文 en，法文 fr-CA。标题（title）与 meta description 随语言变化，新增词条键 meta.title、meta.description。**
   【理由】`<html lang>` 影响读屏发音与拼写检查，法文用 fr-CA 与应用 locale 一致；标题与描述是搜索引擎结果里的门面，切了语言不切标题会出现「法文页面挂着中文标题」（检查 C3 核对三语标识互异且非空）。

4. **切换控件：外层 div（class 为 lang-switch，role 为 group，带 aria-label，带 hidden 属性）里放三个 button（type 为 button，data-lang 分别为 zh、en、fr，aria-pressed 为 true 或 false）。按钮文字固定为 中 / EN / FR（各用本语言的名字，不随界面语言变）。外层的无障碍名称用新词条键 langSwitch.label。当前语言的按钮 aria-pressed 为 true，并且有看得出来的高亮。hidden 由脚本初始化时去掉：没有脚本时不显示一个点不动的控件。**
   【理由】原生 button 拿白送的键盘与读屏语义（检查 C6 的 Enter / 空格 / Tab 走位零成本满足）；`data-lang` 给脚本稳定钩子，`aria-pressed` 给辅助技术当前态（检查 C4 逐颗核对）；按钮文字用各语言本名——语言名不该被翻译，中文用户也要能认出「EN」「FR」是语言入口；`hidden` 先藏后放是渐进增强，禁 JS 的访客面对的不是废物控件（检查 C14）；「看得出来的高亮」被检查 C4 落成按下与未按下按钮的计算样式必须不同，防止做出一个纯形式上的选中态。

5. **旧的 #langToggle 和词条 langBtn 去掉。styles.css 里 .lang-toggle 的旧样式删掉；键盘焦点样式的选择器要带上 lang-switch 和 :focus-visible。**
   【理由】旧按钮是两语循环切换的单颗按钮，与三段式控件职责重叠，留着会出现两套切换逻辑；`langBtn` 词条的唯一消费者就是旧按钮，控件删除后词条成了死键（检查 C10 要求字典与词条表逐键对账，死键会让对账失真）；旧样式删净防止三段控件叠上单按钮的边框 / 内边距（检查 C9 核对 `.lang-toggle` 不再出现）；焦点样式指名 `lang-switch` + `:focus-visible`，保证键盘用户在三颗小按钮上看得见焦点在哪（检查 C9 专项核对选择器）。

6. **字典仍然是 site/script.js 里的 var I18N = { zh, en, fr } 一个对象字面量。现有键名不变，中文、英文文案默认不改；新增 fr、meta.title、meta.description、langSwitch.label。**
   【理由】对象字面量让检查脚本能直接从源码取字典做静态对账（C1 / C10），不需要运行页面；现有键名与中英文案不动，把改动面压到最小——改动面小，zh / en 基线对比（检查 C11，只报告不判失败）才能干净地显示「只去掉 langBtn、新增 3 键」，法文翻译的错误也不会波及已验证的两语文案。

7. **演示板的元素 id（demoStageName、demoClocks、demoStations）和计时代码不动；切换语言后演示板的文字跟着变。**
   【理由】演示板是复刻应用大屏的核心演示资产，计时逻辑（阶段推进、自动交棒、锁定闪烁）与语言无关，动它只会引入风险；文字本来就全部出自字典（demo.* 与 stages[*]），切换语言重跑 `buildStations()` / `buildClocks()` 即可（检查 C8 会驱动演示板走完五个阶段，逐个阶段对照字典）。

8. **单一地址：不做按语言区分的网址，切换时不跳转、不刷新。**
   【理由】静态站点没有路由层，分语言网址意味着多份 HTML 或服务端协商，都超出「三个文件」的边界；不刷新让切换即时完成、页面滚动位置不丢（检查 C6 用页面内标记核对没有重载）；代价（分享出去的链接不带语言）由「存储偏好 + 浏览器语言识别」覆盖，访客点开仍会得到自己的语言。

9. **只改 site/index.html、site/script.js、site/styles.css 三个文件。**
   【理由】官网的物理边界就是这三个文件；检查 C9 用 `git status --porcelain -- site/` 核对改动范围，且要求三个文件都有改动（布局方案要动 CSS、词条要动 JS、控件要动 HTML，三个文件本来都该被触碰）。

## 6. 词条表（58 条）

格式说明（解析方按此读取）：

1. 表头固定为 `| 键 | zh-Hans | en | fr-CA |`，每行一个字符串，键用反引号包裹，嵌套键写点路径，数组写 `stages[0]` 到 `stages[4]`；表格到空行为止。
2. 共 58 键 = 现有 56 键去掉 `langBtn`（55 条，zh / en 值逐字不变）+ 新增 `meta.title`、`meta.description`、`langSwitch.label`；`meta.*` 的中文值取自现静态源码的标题与描述原文。
3. 源码里 en 字典的 `f4.d`、`f5.d` 排在 `f5.t` 之后（历史顺序与 zh 不同），本表按键名列出，顺序差异如实登记、不要求源码调整键序。
4. 键的消费者分三类：46 个 `data-i18n` 节点（含 `demo.following`）；脚本取用的演示板键（`demo.badgeAff`、`demo.badgeNeg`、`demo.sideAff`、`demo.sideNeg`、`stages[0..4]`）；脚本取用的文档键（`meta.title`、`meta.description`）与控件键（`langSwitch.label`）。
5. 法文为加拿大法语（fr-CA），撇号一律弯撇号（’），引号用 « »；用词与 `src/locales/fr-CA.json` 对齐（chrono、Pour / Contre、AFF / NÉG、phase、appairage、modèle、galerie、historique des matchs、débat libre、annonce vocale）。「中文」二字在 en / fr 词条里只以语言本名出现（`hero.note`、`f8.d`）。
6. zh / en 保留键与 `site/script.js` 现值逐字一致；`brand` 的法文值按品牌规则用 DebateTimer。

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `brand` | 辩论赛计时器 | DebateTimer | DebateTimer |
| `nav.features` | 功能特性 | Features | Fonctionnalités |
| `nav.guide` | 快速上手 | Get Started | Prise en main |
| `nav.selfhost` | 自部署 | Self-host | Auto-hébergement |
| `nav.app` | 打开应用 | Launch App | Ouvrir l’app |
| `hero.badge` | 赛制自由编排，适配各类辩论赛事 | Flexible formats for any debate | Formats composables pour tout type de débat |
| `hero.titlePro` | 辩论赛 | Debate Match | Chronomètre |
| `hero.titleCon` | 计时器 | Timer | de débat |
| `hero.tagline` | 大屏毫秒级同步 · 手机遥控 · 赛制模板广场——比赛计时这一件事，做到极致。 | Millisecond big-screen sync, phone remote control, and a format gallery — debate timing, done right. | Synchronisation à la milliseconde sur grand écran, télécommande par téléphone, galerie de formats — le chronométrage de débat, fait comme il faut. |
| `hero.cta1` | 立即使用 | Launch App | Lancer l’app |
| `hero.cta2` | GitHub 源码 | Source on GitHub | Code source sur GitHub |
| `hero.note` | 免费开源（MIT） · 无需安装 · 支持中 / 英 / 法三语 | Free & open source (MIT) · No install needed · English / 中文 / Français | Gratuit et open source (MIT) · sans installation · Français / English / 中文 |
| `features.title` | 功能特性 | Features | Fonctionnalités |
| `features.sub` | 从赛前赛制编排到赛后复盘，覆盖一场比赛的完整生命周期。 | From format design to post-match review — the full lifecycle of a debate. | De la conception du format à la revue après match — tout le cycle de vie d’un débat. |
| `f1.t` | 大屏实时同步 | Live Big-Screen Sync | Synchro en direct sur grand écran |
| `f1.d` | 意图帧 + 绝对锚点同步：操作秒级直达大屏，断线自动重连并重新校准。 | Command + anchor sync keeps every screen in step; auto-reconnect and recalibration on dropouts. | Synchro par commandes et points d’ancrage : les actions atteignent le grand écran à la seconde ; après une coupure, reconnexion et recalibrage automatiques. |
| `f2.t` | 手机遥控与配对码 | Phone Remote & Pairing | Télécommande par téléphone et code d’appairage |
| `f2.d` | 四位配对码即连，把手机变成瘦遥控器；同一网络自动走 WebRTC 直连。 | Pair with a 4-digit code and turn any phone into a slim remote; WebRTC direct link on the same network. | Un code à 4 chiffres suffit pour transformer un téléphone en télécommande légère ; sur un même réseau, la connexion passe en WebRTC direct. |
| `f3.t` | 自由辩论自动切换 | Free-Debate Auto Handover | Passage automatique du débat libre |
| `f3.d` | 停止一方后另一方自动起表，时间耗尽自动交棒——不必再喊「换表」。 | Stop one side and the other starts automatically — no more shouting “switch the clock”. | Arrêtez un côté et l’autre démarre automatiquement ; quand le temps est écoulé, le passage se fait tout seul — plus besoin de crier « changez de chrono ». |
| `f4.t` | 超时宽限期 | Grace Period | Période de grâce |
| `f4.d` | 可配置宽限秒数：短铃提醒 → 长鸣锁定，两级铃声语义分明，宽限相位同步大屏。 | Configurable grace seconds with two-level bells (warn, then lock) — synced to the big screen. | Secondes de grâce configurables, avec deux niveaux de cloche : rappel, puis verrouillage — le tout synchronisé avec le grand écran. |
| `f5.t` | 分级铃声与语音播报 | Tiered Bells & Speech Calls | Cloches graduées et annonces vocales |
| `f5.d` | 30 秒提醒 / 时间到 / 必须停分级提示音，可选 TTS 语音播报当前阶段。 | Distinct bells for 30s-left / time-up / hard stop, plus optional text-to-speech stage calls. | Cloches distinctes pour rappel 30 s, temps écoulé et fin obligatoire ; en option, annonces vocales de la phase en cours. |
| `f6.t` | 赛制模板与广场 | Formats & Gallery | Modèles de formats et galerie |
| `f6.d` | 自由编排阶段与计时模式，可发布到公开模板广场一键复用；预置 BP、奥瑞冈等赛制样例。 | Compose stages freely and publish to the public gallery; sample presets such as BP and Oregon. | Composez librement les phases et les modes de chronométrage ; publiez vos modèles dans la galerie publique pour les réutiliser en un clic. Formats d’exemple préinstallés, notamment BP et Oregon. |
| `f7.t` | 比赛记录与复盘 | Match Logs & Review | Historique des matchs et revue |
| `f7.d` | 自动统计各阶段计划 vs 实绩与超时次数，支持 CSV / JSON 导出。 | Planned vs actual time and overruns per stage, with CSV / JSON export. | Temps prévu et réel ainsi que dépassements pour chaque phase, avec calcul automatique et export CSV / JSON. |
| `f8.t` | 三语界面 | Trilingual UI | Interface en trois langues |
| `f8.d` | 中文 / English / Français 自由切换，阶段名可分别配置多语言文案。 | 中文 / English / Français, with per-stage translated names. | 中文 / English / Français, avec des noms de phase traduits pour chaque langue. |
| `f9.t` | PWA 与离线可用 | Installable PWA | PWA et mode hors ligne |
| `f9.d` | 可安装到桌面与主屏幕；断网时计时核心照常运行，恢复后自动重连云同步。 | Install to desktop or home screen; the timing core keeps working offline and reconnects automatically. | Installation sur le bureau ou l’écran d’accueil ; hors ligne, le chrono continue de fonctionner et se reconnecte automatiquement. |
| `guide.title` | 三步上手 | Get Started in 3 Steps | Démarrer en 3 étapes |
| `g1.t` | 注册即用 | Sign Up & Go | Créez un compte et lancez-vous |
| `g1.d` | 浏览器访问 debatetimer.tonyxyz.com/app/，注册后选一套模板或自建赛制即可计时。 | Visit debatetimer.tonyxyz.com/app/, sign up, then pick a preset or craft your own format. | Ouvrez debatetimer.tonyxyz.com/app/ dans le navigateur, créez un compte, puis choisissez un modèle prêt à l’emploi ou composez votre propre format. |
| `g2.t` | 大屏同步 + 手机遥控 | Go Live & Go Remote | Grand écran + télécommande |
| `g2.d` | 开启大屏同步，大屏扫码只读跟随；用配对码把手机连成遥控器，随时走位控场。 | Share a link so the big screen follows read-only; pair your phone as the remote. | Partagez un lien : le grand écran suit en lecture seule ; appairez votre téléphone comme télécommande, gardez la main en vous déplaçant. |
| `g3.t` | 赛后复盘 | Review the Match | Revoir le match |
| `g3.d` | 比赛记录自动留存：各环节计划 vs 实绩、超时次数一目了然，导出 CSV 深度复盘。 | Logs are saved automatically: planned vs actual per stage, overruns at a glance, CSV export. | L’historique du match est conservé automatiquement : temps prévu et réel par phase, dépassements d’un coup d’œil ; exportez en CSV pour aller plus loin. |
| `guide.cta` | 现在就开一场 → | Start a match now → | Lancer un match maintenant → |
| `sh.title` | 想自己部署？ | Want to self-host? | Vous voulez l’auto-héberger ? |
| `sh.sub` | 一条命令在你的服务器上跑起全栈（页面 + API + MongoDB），支持一体化与 Nginx 反代两种拓扑，适合内网与私有化部署。 | One script brings up the full stack (pages + API + MongoDB) on your own server — all-in-one or Nginx-proxy topologies. | Un script lance la pile complète (pages + API + MongoDB) sur votre serveur — topologie tout-en-un ou proxy Nginx, pour un réseau interne ou un déploiement privé. |
| `sh.docs` | 查看自部署手册 → | Read the self-hosting guide → | Lire le guide d’auto-hébergement → |
| `footer.stack` | React + Vite + Bun · Express + MongoDB | React + Vite + Bun · Express + MongoDB | React + Vite + Bun · Express + MongoDB |
| `footer.app` | 打开应用 | Launch App | Ouvrir l’app |
| `demo.following` | 跟随中 | Following | Diffusion en direct |
| `demo.badgeAff` | 正 | AFF | AFF |
| `demo.badgeNeg` | 反 | NEG | NÉG |
| `demo.sideAff` | 正方 | Affirmative | Pour |
| `demo.sideNeg` | 反方 | Negative | Contre |
| `stages[0]` | 一辩立论 | Opening | Discours d’ouverture |
| `stages[1]` | 一辩质询 | Cross-ex | Contre-interrogatoire |
| `stages[2]` | 二辩驳论 | Rebuttal | Réplique |
| `stages[3]` | 自由辩论 | Free Debate | Débat libre |
| `stages[4]` | 总结陈词 | Closing | Discours de clôture |
| `meta.title` | 辩论赛计时器 DebateTimer — 大屏同步 · 手机遥控 · 赛制模板 | DebateTimer — Big-Screen Sync · Phone Remote · Format Templates | DebateTimer — Synchro grand écran · Télécommande mobile · Modèles de formats |
| `meta.description` | 为华语辩论而生的开源计时系统：大屏毫秒级同步、手机遥控、赛制模板广场、比赛记录复盘。免费开源（MIT），可一键自部署。 | An open-source timing system built for Chinese-style debate: millisecond big-screen sync, phone remote control, a format gallery, and match records for review. Free and open source (MIT), self-host with one command. | Système de chronométrage open source conçu pour le débat en langue chinoise : synchro à la milliseconde sur grand écran, télécommande par téléphone, galerie de formats et historique des matchs pour la revue. Gratuit et open source (MIT), auto-hébergement en une commande. |
| `langSwitch.label` | 语言 | Language | Langue |

法文选词与现文案对照的几处说明：

1. `hero.titlePro` / `hero.titleCon`：法文语序是「Chronomètre de débat」（计时器在前），双色拆分点随之移到「Chronomètre | de débat」——保证 h1 整体是地道法文，拆分只在词边界。
2. `demo.following`：应用大屏跟随横幅的法文现值就是 Diffusion en direct（`src/locales/fr-CA.json` 的 `timer.display.following`），演示板复刻大屏，横幅同词。
3. `demo.badgeAff` / `demo.badgeNeg` / `demo.sideAff` / `demo.sideNeg`：与应用徽标 AFF / NÉG 与持方名 Pour / Contre 同词（`timer.affBadge`、`timer.negBadge`、`timer.affirmative`、`timer.negative`）。
4. `stages[1]` 用应用里质询环节的词 Contre-interrogatoire；st-name 有两行钳制与词内断行样式（overflow-wrap: anywhere），长站名实测能完整放下、不触发 C7 裁切（复核参考实现试跑无 clipped 项）；地铁线里越界的互换站胶囊盒由既有横向滚动容器裁掉，检查 C7 对这类被祖先裁掉的部分只记录不判失败（代码框的 pre 同属此类）。
5. `f3.d`、`f3.t` 的「换表 / 交棒」对应应用的 passage（`settings.ttsHandover` = Passage du débat libre），引号按法文习惯用 « »。
6. `f6.d` 保留「预置样例」的表述（BP、Oregon 与 en 现值一致），不引入任何赛制定位表述。
7. zh / en 基线在 f1.d、f7.d、meta.description 本就有出入（zh 的「操作秒级直达 / 自动统计 / 华语辩论按语言」对 en 的「keeps every screen in step / 无自动统计语 / Chinese-style debate 按风格」）；fr 从中文语义取舍，与 en 的差异属基线既有分歧，不按 en 改。g2.d 的机制描述同理（zh 扫码、en 分享链接），fr 取英文一侧的「分享链接」，句式与应用 share.desc「Partagez un chronomètre en lecture seule pour la projection…」（`src/locales/fr-CA.json` share 段）同构；链接本身对应 timer.session.copyUrl「Copier le lien écran」——Partagez 与 Copier 动词不同，与 copyUrl 只共享「lien」一词，不称「同词」。
8. 法文的问号、感叹号、分号、冒号前用窄不换行空格，避免标点孤行（U+202F；词条表 fr 列这些标点前的空格已按此标注）。

## 7. 不翻译的内容清单

以下内容三种语言下保持原样，不进词条翻译、不做本地化：

1. 代码框命令：`git clone https://github.com/xyztony999/debateTimer.git`、`cd debateTimer`、`bash deploy/selfhost/setup.sh`。
2. 代码框窗口栏的「bash」标签。
3. GitHub（导航链接、Hero 次按钮链接、页脚链接的文字）。
4. `MIT License © 2026`（页脚）。
5. 技术栈行 `React + Vite + Bun · Express + MongoDB`（`footer.stack` 三语同值）。
6. 网址与仓库地址：`debatetimer.tonyxyz.com/app/`、`github.com/xyztony999/debateTimer`、自部署手册链接。
7. 技术缩写与产品名：PWA、TTS、WebRTC、CSV / JSON、API、MongoDB、Nginx。
8. 赛制样例名：BP、Oregon（en 现值即 Oregon，fr 同）。
9. 品牌名：en / fr 用 DebateTimer（zh 用「辩论赛计时器」）；切换按钮的 中 / EN / FR 为各语言本名，固定不变。
10. 图片属性 `alt="DebateTimer logo"`（保持现状，不进词条表）；页脚装饰图 `alt=""` 维持空。

## 8. 自检表

「本轮结果」一列里：设计期已验证的项给出验证方式；标注「待代码阶段」的项由实现步骤执行检查脚本 `.zcode-site/site-i18n-check.mjs` 验收（本设计阶段不运行它——官网尚无三语实现，脚本此时必然报缺项，跑了也不是对本轮产物的验收）。

| # | 检查项 | 判定标准与方法 | 本轮结果 |
|---|--------|---------------|---------|
| 1 | 词条表可被确定性解析，恰为 58 键且与现有字典对账闭合 | 用检查脚本 C10 同款解析逻辑读本文件，与 `site/script.js` 现有字典（56 键 − `langBtn` + 3 新键）对键集 | ✅ 设计期已验证（命令与输出见本节末尾） |
| 2 | 法文文风：无直撇号；en / fr 列无 CJK 残留（「中文」二字作语言本名除外）；无空单元格 | 同上校验脚本逐格核对 | ✅ 设计期已验证（同一命令） |
| 3 | 三语字典键一致、值均为非空字符串 | 脚本 C1 | 待代码阶段 |
| 4 | 46 个 data-i18n 节点逐键有文案；en / fr 页面（文字、标题、描述、属性、控件名称、演示板）无中文或全角残留、无 undefined / NaN 一类泄漏 | 脚本 C2 | 待代码阶段 |
| 5 | `<html lang>`、`<title>`、meta description 三语齐备且两两不同 | 脚本 C3 | 待代码阶段 |
| 6 | 三段式控件结构（3 颗按钮、顺序 zh,en,fr、文字 中 / EN / FR、aria-pressed、group 名称）、当前项高亮可辨、旧 #langToggle 已移除；含 320 宽 | 脚本 C4 | 待代码阶段 |
| 7 | 语言识别 10 种组合（6 种浏览器语言 + 偏好优先 + 无效值回落）且识别不写存储 | 脚本 C5 | 待代码阶段 |
| 8 | 点击与键盘（Tab / Enter / 空格）切换即时生效、地址不变、不重载、刷新后保持 | 脚本 C6 | 待代码阶段 |
| 9 | 1280 / 768 / 375 × 三语：不横向溢出、导航不重叠不越界、文字不折两行不被裁切；且未用 html / body 横向裁切掩盖（320 只记录） | 脚本 C7 + C9 | 待代码阶段 |
| 10 | 演示板五阶段逐个出现且与字典一致、自由辩论双方名称正确 | 脚本 C8 | 待代码阶段 |
| 11 | 范围：site/ 下恰好三个文件有改动；script.js 语法正确；存在选择器含 lang-switch 的 :focus-visible；无 .lang-toggle 残留 | 脚本 C9 | 待代码阶段 |
| 12 | 实现文案与本词条表逐条一致 | 脚本 C10 | 待代码阶段 |
| 13 | zh / en 基线对比：改 0 条、去掉 langBtn、新增 meta.title / meta.description / langSwitch.label | 脚本 C11（只报告；以 --baseline 先采基线）。C11 的标题行会显示 en 从改动前的中文静态文案变为英文词条值（§4 设计行为），zh 标题行不变——描述不入 C11 输出，但基线文件里有字段；词条键层面仍应是改 0 条、去 langBtn、增 3 键 | 待代码阶段 |
| 14 | 法文全部用弯撇号 | 脚本 C12 | ✅ 词条表 fr 列已按弯撇号成文；实现后由 C12 复核 |
| 15 | 页面无未捕获异常 | 脚本 C13 | 待代码阶段 |
| 16 | 无脚本回退：index.html 源码里切换控件带 hidden、`<html lang="zh-CN">` 保留 | 脚本 C14 | 待代码阶段 |
| 17 | 文案红线：全文档不出现把产品定位成「遵循 / 按某赛事赛制」的表述（R22 红线，见需求约束）；「预置 BP、奥瑞冈等赛制样例」保持原样；zh / en 既有文案未改 | 人工核对 §6 与 C11 输出 | ✅ 设计期已核对（§6 说明 6；55 条保留键逐字转录；本文件含本行在内全文无该类定位表述） |

设计期校验命令与结果（第 1、2 项）：以 node 内联脚本复刻检查脚本的 `parseSpecTable`（`.zcode-site/site-i18n-check.mjs` 407-440 行）与 `extractDictFromSource`，对本文档与 `site/script.js` 现有字典做键集对账、fr 直撇号、en / fr 列 CJK、空单元格五项核对——输出 58 键全对、无违例（输出原文见本轮汇报）。

## 9. 更新记录

**变更类型词汇**：`initial` / `structural` / `action_added|changed|removed` / `field_added|changed|removed` / `copy_changed` / `route_changed`。

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v1.4 | 2026-12-19 | copy_changed | 发版事实登记（就地修订，规格零变更）：官网三语随发版 PR #93（master 提交 `c6a9d3b`，合并提交 `7499f3c`）于 2026-12-19 上线；Pages 部署后线上 `index.html`、`script.js`、`styles.css` 与仓库发版内容逐字一致（只读核对）；文档状态改「已发布」 |
| v1.4 | 2026-12-19 | copy_changed | R22 门控整改（用户裁定 2026-12-19：修掉再交付）：I-2 法文标点孤行——词条表 fr 列问号、感叹号、分号、冒号前的普通空格改为窄不换行空格（U+202F，f1.d、f2.d、f3.d、f4.d、f5.d、f6.d、f9.d、g2.d、g3.d、sh.title、meta.description 共 11 键 14 处；检查脚本比对词条表时忽略空白差异），§6 说明新增第 8 条「法文的问号、感叹号、分号、冒号前用窄不换行空格，避免标点孤行」，实现字典（site/script.js）同步；同批 W-1（切换控件选中项加细描边补对比度）为 site/styles.css 实现侧调整，本文件 §3.5 / §3.6 视觉基准同步补上按下态描边（§3.5 第 5 条与两处 CSS 基准块；主会话 2026-12-19 对齐实现）。58 键集合与 zh / en 词条不变 |
| v1.3 | 2026-12-19 | copy_changed | W-1 修订与负责人确认登记：更正 §3.7 取舍说明 1 的「余约 86 像素净空」——86 是复核探针量出的品牌区与链接区间隙（另一口径），被误引为净空；按检查脚本 C7 同口径（导航条右缘 − 链接区右缘）实测还余 16 像素（切换控件右缘 359，页面无横向溢出，C7 试跑输出同值），回收约 150 像素与控件变宽约 87 像素改为按构成推算表述；§3.7 增记「方案已由负责人确认（2026-12-19）：560 像素以下导航只留 logo、不显示品牌名文字，收窄内边距与间距」。§1.4 无引用 86 之处，无需同步；手机端排布方案本身不变 |
| v1.2 | 2026-12-19 | copy_changed | 二轮复核 2 条全部采纳，均为文档精度修订：①「不处理即溢出」在 §1.4 与 §3.7 统一为双口径并列（需求方 2026-12-19 实测 412、按 §6 最终法文文案复核实测 391，注明 412 的测量夹具文案未随事实记录、无法复核，结论一致）；② §6 说明 7 的 g2.d 依据由「与 timer.session.copyUrl 同词」改为「与 share.desc 句式同构、链接对应 copyUrl」——Partagez 与 Copier 动词不同，与 copyUrl 只共享「lien」，「同词」不成立。词条表 58 键、四条 v1.1 修订的法文文案与实现锚点均不变 |
| v1.1 | 2026-12-19 | copy_changed | 设计复核轮（复核意见 7 条全部采纳）：g2.d 补「分享链接」机制（Partagez un lien，对齐 en）；f4.d 用 le tout 点明 synchronisé 的指代；f5.t 改 Cloches graduées；meta.description 补 pour la revue 找回「复盘」；§6 说明 4 改为与检查脚本机制一致的裁切说明（st-name 两行钳制 + overflow-wrap:anywhere，无 clipped），新增说明 7 登记 zh / en 基线在 f1.d、f7.d、meta.description、g2.d 的既有分歧与 fr 取舍；§1.4 / §3.7 控件宽度改用复核实测值（126 对 39、113 对 39，375 净空约 86 像素）；§8 第 13 项补充 C11 标题行的预期输出。58 键集合与实现锚点不变 |
| v1.0 | 2026-12-19 | initial | R22「官网三语」首次成文：字典 56→58（新增 fr、meta.title、meta.description、langSwitch.label，去掉 langBtn）；切换控件单按钮改三段式（lang-switch，含键盘 / 焦点 / 高亮规格与 375 / 320 排布方案）；html lang、标题、描述随语言变化；语言识别扩展法文；手机窄屏 ≤560 规则（隐藏品牌名、收紧间距）；58 条三语词条表与不翻译清单 |
