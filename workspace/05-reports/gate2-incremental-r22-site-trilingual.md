# Gate 2 验证报告 — 代码→交付门控（增量轮 R22「官网三语」）

**模块**：官网首页（`site/` 三文件 + 交互规格 site-home.md v1.3）——现有中 / 英双语官网改三语（中 / EN / FR），切换控件单按钮改三段式
**检查时间**：2026-12-19
**检查口径**：确定性检查 `.zcode-site/site-i18n-check.mjs`（C1–C14）已由实现步骤跑过并全部通过；本 Gate 不重跑代替判断，而是补命令判不了的部分（范围、回归、代码质量、无障碍量化、截图人工审读、规格逐条比对）。确定性脚本本身按 ask 要求以 `--allow-external` 重跑两遍取真实环境证据
**检查项编号源**：`.claude/rules/engine-rules.md`（GR-01~06 机制层 + G/G1/G2 编号体系）；validation 技能 Gate 2 一节的 BE-xx / FE-xx 清单面向 Java 后端与 React 管理端表单列表页，对「无构建、无依赖、无测试框架」的静态官网不适用，按规格 site-home.md:16 的裁剪声明执行本轮适用的子集（范围 / 回归 / 质量 / 无障碍 / 文案红线）；Profile 绑定已确认（`.claude/settings.json`：`ACTIVE_PROFILE=debate-timer`、`ACTIVE_STACKS=react-vite-web`）
**上游 Gate 1**：PASS（第 2 轮，规格 v1.3；报告 `workspace/05-reports/gate1-incremental-r22-site-trilingual.md`）

---

## 一、检查范围

| 产物 | 状态 | 本轮角色 |
|------|------|---------|
| site/index.html、site/script.js、site/styles.css | 已修改（`git diff` 共 245 行：index.html 7 行、script.js 120 行、styles.css 30 行） | 实现产物 |
| workspace/02-detailed/interaction/guest/site-home/site-home.md v1.3 | 新增（未跟踪） | 交互规格，比对基准 |
| .zcode-site/site-i18n-check.mjs | 未改动（只读运行两次） | 验收锚点 |
| .zcode-site/shots-r22/（33 个截图 + 4 个 sheet html） | 本次 `--allow-external` 重跑（2026-12-19 17:12–17:13 本地）重新生成 | 外观审读对象 |
| .zcode-site/shots-r22-before/（12 个截图）、site-i18n-baseline.json（capturedAt 07:43:48Z，zh / en 各 56 键） | 改动前基线 | 回归比对对象 |

---

## 二、执行的检查与命令（全部本会话实际运行）

| # | 检查 | 命令 / 方法 | 结果摘要 |
|---|------|------------|---------|
| 1 | 改动范围 | `git status --porcelain -- site/`；`git diff -- site/`（245 行通读）；`git status --porcelain` 全量 + `grep -v` 过滤并行流水线路径；`git status --porcelain -- .github/ public/ e2e/` | site/ 恰三文件；site/ 外无本轮改动 |
| 2 | 确定性检查（外部字体模式） | `node .zcode-site/site-i18n-check.mjs --allow-external`（跑了两次） | 两次均 14/14 通过；两次 C7 均输出「外部字体被拦截，布局测量与截图用的是本机回退字体」 |
| 3 | 字体加载失败原因诊断 | `curl -s -o /dev/null -w "%{http_code}" -x http://127.0.0.1:10808 https://fonts.googleapis.com/...`（代理 200，4.8s）；同 URL 直连（200，1.0s）；读脚本字体判定逻辑（site-i18n-check.mjs:867-868 按 `robotoLoaded` 判；:493 `waitUntil: "load"` + `settle()` 等文案） | 网络可达、Roboto 仍没赶上脚本的测量窗口 |
| 4 | 回归（对照 diff 逐段） | 通读 `git diff -- site/` 与三文件全文（script.js 412 行、index.html 172 行、styles.css 394 行）；`git show HEAD:site/script.js \| grep -n '"f[45]\.'` 对照历史键序 | 见 §四 逐项结论 2 |
| 5 | 残留与全局变量 | `grep -rn "lang-toggle" site/`（空）；`git grep -n "langToggle" -- .`（仅 .zcode-site 检查脚本）；`git grep -n "langBtn" -- site/ src/ server/`（空）；`grep -n "window\.\|global\." site/script.js`（仅既有 ：18 `window.caches`）；`grep -n "location\.\|hreflang\|JSON-LD" site/script.js site/index.html`（空） | 无残留、无新全局、单一地址保持 |
| 6 | 语法 | `node --check site/script.js` | 输出 SYNTAX_OK |
| 7 | 对比度计算 | node 内联脚本（WCAG 相对亮度公式；输入取 styles.css:2-14 变量、:35 导航底 rgba(11,16,23,0.78)、:62-64 按下底 rgba(25,118,210,0.28)、:61 hover、:66 focus outline；另算 body 顶部蓝色径向渐变 rgba(25,118,210,0.13) 染色后的合成底） | 数值见发现 W-1 |
| 8 | 无障碍结构与键盘 | 读 index.html:32-36（role=group + aria-label + hidden + 三颗原生 button）、script.js:246-252（aria-label 随语言、aria-pressed 逐颗写、移除 hidden）、script.js:261-269（原生 button click 监听，Enter / 空格由浏览器派生 click）；脚本 C4 / C6 判定（本次运行输出） | 结构与键盘达标；对比度见 W-1 |
| 9 | 截图审读 | Read 查看 .zcode-site/shots-r22/ 下：sheet-nav.png、sheet-tablet.png、sheet-mobile.png、fr-desktop.png、fr-mobile.png、fr-desktop-nav.png、fr-mobile-nav.png、fr-small-nav.png、zh-desktop.png、zh-mobile.png、en-desktop.png、en-mobile.png；对照 shots-r22-before/ 的 zh-desktop.png、zh-mobile.png、en-desktop.png、en-mobile.png | 见 §四 逐项结论 5/6 |
| 10 | zh / en 基线对比 | 读 .zcode-site/site-i18n-result.json（generatedAt 09:13:08Z，allowExternal=true）C7 与 C11 两个结果的原始对象；读 site-i18n-baseline.json（capturedAt 07:43:48Z）确认基线为改动前快照 | 见 §四 逐项结论 6 |
| 11 | 法文成稿文本级扫描 | 临时目录 node 脚本（只读 site/script.js 的 fr 块）：词内直撇号、弯撇号计数、CJK 键清单、« » 配对、乱码标记、感叹号 | 0 直撇号 / 17 弯撇号；CJK 仅 hero.note、f8.d；«» 1 对；0 乱码；0 感叹号 |
| 12 | 红线扫描 | `grep -rn "UOMDC\|遵循\|按.*赛制" site/` | 0 命中 |
| 13 | 规格比对 | 通读 site-home.md v1.3 全文，§2 / §3 / §4 / §5 逐条对照代码（识别顺序 script.js:203-216、写存储时机 :265、hidden :32+:248、单一地址、§3.6 / §3.7 样式逐值对照 styles.css:51-66 / :383-387）；实现者两条声明偏离单独核证 | 见发现 I-3 |

---

## 三、逐项结论

| # | 检查项 | 结论 | 依据 |
|---|--------|------|------|
| 1 | **改动范围**：site/ 恰三文件；site/ 外无本轮改动 | ✅ 过 | `git status --porcelain -- site/` 输出仅 `M site/index.html / M site/script.js / M site/styles.css`。site/ 外的全部改动经逐项核对均为并行 R21「站内公告」流水线产物（server/src/e2e/workspace 设计文档/INDEX）或本轮自有文档（site-home/ 未跟踪目录、gate1 报告）；`.github/`、`public/` 无任何改动（`git status --porcelain -- .github/ public/ e2e/` 仅命中 e2e/mocks.js 与 e2e/announcements.e2e.js，均为公告流水线文件）。未发现根目录下与官网三语相关的新文件 |
| 2a | **回归**：旧 SW 注销与清缓存逻辑未被改坏 | ✅ 过 | script.js:5-23（注销根 scope 旧注册 + 清 caches）不在 diff 中，逐行未动；diff 中 script.js 的改动全部集中在 i18n 区（字典、识别、applyLang、控件绑定） |
| 2b | **回归**：演示板计时、交棒、重建行为不变，只换文案来源 | ✅ 过 | script.js:279-411（MODES / SINGLE_DUR / FREE_DUR / LOCK_HOLD / tick / advanceStage / resetStage / buildClocks / buildStations / updateClock）不在 diff 中；diff 仅把 `demoStageName`/站台文案改为经 `t()` 取值，`applyLang` 末尾重跑 `buildStations()+buildClocks()`（:253-254），计时状态对象 `remain` / `locked` 不受重建影响（boxHtml 用当前 `fmt(remain)` 渲染，切换语言不打断走表）；脚本 C8 三语五阶段逐个对照字典通过（本次运行输出） |
| 2c | **回归**：无脚本时页面是完整中文页且不显示切换控件 | ✅ 过 | index.html:32 控件源码带 `hidden`，:2 `lang="zh-CN"`、:6-7 中文标题 / 描述原样；只有 script.js:248 移除 hidden——JS 不跑则控件不显示；脚本 C14 通过（本次运行输出） |
| 2d | **回归**：已存 dt-site-lang 为 zh / en 的老访客仍见原语言 | ✅ 过 | script.js:211-212：`saved === "zh" || saved === "en" || saved === "fr"` 时直接采用；旧版只会写入 zh / en，均命中；脚本 C5 偏好优先场景通过（本次运行输出） |
| 3a | **质量**：风格与原文件一致 | ✅ 过 | 新代码沿用全文件既有 ES5 风格（var / function / 字符串拼接 / 中文注释），与相邻段落无缝（script.js:203-216、230-269；styles.css:50-66 注释风格同 :104-113 演示板注释段） |
| 3b | **质量**：无多余全局变量 | ✅ 过 | 全部新变量（I18N.fr、HTML_LANGS、langSwitch、langButtons、saved、browserLang、循环变量）都在既有 IIFE + `"use strict"` 内；`grep window.` 仅既有 :18 |
| 3c | **质量**：事件绑定稳妥、反复切换不重复绑定不泄漏 | ✅ 过 | 绑定只在初始化跑一次（script.js:261-269），per-button IIFE 闭包捕获正确的 btn（避开 var 循环陷阱）；`applyLang` 不含任何 addEventListener；反复切换只重设属性与 innerHTML，无监听器累积；脚本 C6 反复点击 / 键盘切换通过（本次运行输出） |
| 3d | **质量**：每次切换都更新标题与描述 | ✅ 过 | script.js:241-243：`document.title = t("meta.title")`、meta description 写回，位于 `applyLang()` 体内，每次切换（含初始化）都执行；脚本 C3 三语标题 / 描述两两互异且随语言通过（本次运行输出） |
| 4a | **无障碍**：外层 role=group、名称随语言；aria-pressed 正确 | ✅ 过 | index.html:32 `role="group" aria-label="语言" hidden`；script.js:247 aria-label 每次按 `langSwitch.label` 写入（en→Language、fr→Langue，C2 无中文残留通过）；:249-251 逐颗按 `data-lang === lang` 写 `aria-pressed`（只产出 "true"/"false"）；脚本 C4 通过（本次运行输出） |
| 4b | **无障碍**：键盘能走到并操作 | ✅ 过 | 三颗原生 `button`（index.html:33-35）无 tabindex / disabled，DOM 顺序即 Tab 序；Enter / 空格由浏览器对 button 派生 click，被 :263 的监听处理；脚本 C6（Tab 走位 + Enter + 空格 + 刷新保持）通过（本次运行输出）；焦点样式 `.lang-switch button:focus-visible` 2px #6db3f2（styles.css:66），outline 对导航底对比 **8.52:1** |
| 4c | **无障碍**：对比度定量 | ⚠️ WARN（W-1） | 文字全部达标：选中文字对胶囊底 **12.06:1**、未选中文字对导航底 **7.42:1**、hover 文字对 hover 底 **14.29:1**（均 ≥4.5）；**但按下胶囊块对导航底仅 1.35:1**（导航底受 body 蓝色渐变染色口径 1.37:1），低于 ask 设定的 3:1——见发现 W-1 |
| 5a | **外观**：导航三种宽度整齐、控件像页面原生元素 | ✅ 过（回退字体口径） | sheet-nav.png：改动前单按钮 vs 改动后三段式，1280 / 768 / 375 / 320 × 三语逐格对照——三段控件沿用单按钮时代的圆角胶囊细边框（styles.css:51-54 与被删的 .lang-toggle 同视觉语言），当前项蓝底加粗一眼可辨；三语三宽度无折行、无重叠、无越界；C7 通过且余量输出（桌面 / 平板 24px、手机 / 窄屏 16px 三语同值）与规格 §3.7 预测的 16px 同值 |
| 5b | **外观**：法文长文案断行、演示板阶段名完整 | ✅ 过 | fr-desktop.png / fr-mobile.png / sheet-tablet.png：hero.tagline、f6.d（最长词条）、Contre-interrogatoire（地铁线站名，两行钳制 + 词内断行，完整可读）均无难看断行；演示板大屏标题、地铁线、当前站名三语完整（sheet-tablet.png fr 段、fr-mobile.png）；唯一瑕疵见发现 I-2（sh.title 的「?」孤行） |
| 6 | **zh / en 回归**：C11 每处变化都是规格说明过的；布局除切换控件外不变 | ✅ 过 | C11（result.json 原文）：zh「相同 55 / 改 0 / 去 1（langBtn）/ 增 3（meta.title、meta.description、langSwitch.label）」，标题前后同为中文静态原文；en 同分布，标题由改动前中文静态文案变为英文词条值——与规格 §8 项 13 的预期输出逐字吻合，亦与 §4 条 2（静态源码保持中文）一致。截图对：zh-desktop / zh-mobile / en-desktop / en-mobile 改动前后各一对，逐段比对页面主体（hero、演示板、九卡、三步、自部署、页脚）位置与折行零变化，唯一差异在导航内部（≤560 品牌名让位 + 三段控件，恰为 §3.7 设计内容） |
| 7a | **规格**：脚本比对覆盖外的约定 | ✅ 过 | 识别顺序（偏好严格校验 → zh* → fr* → 其余 en，script.js:206-216 与 §2.1 表逐行一致）；只在点击时写存储（唯一 `setItem` 在按钮监听器内 :265，识别路径无写盘，C5 全新上下文存储为空通过）；hidden（源码 ：32 带、脚本 :248 移除，C14 通过）；单一地址（全文件无 `location` / `hreflang` / JSON-LD，`applyLang` 不触碰地址栏，C6 地址不变通过） |
| 7b | **规格**：实现者声明偏离逐条判断 | ✅ 两条均合理 | 见发现 I-3 |
| 8 | **法文成稿** | ✅ 过 | 截图口径：fr-desktop.png / fr-mobile-nav.png 等图中 ç / é / è / ê / ï 重音清晰无乱码、`Ouvrir l’app` 弯撇号、`« changez de chrono »` 书名号；文本口径：fr 块词内直撇号 0、弯撇号 17、乱码标记 0、CJK 仅 hero.note / f8.d（恰为 §6 说明 5 允许的两键）、无感叹号；页面无中文 / 英文残留（C2 通过，本次运行输出）；技术缩写与品牌词按 §7 清单保持原文 |

---

## 四、发现

### W-1（WARN，无障碍量化）：按下态高亮胶囊对导航背景 1.35:1，低于 3:1 建议
- **证据**：node 计算（输入 styles.css:35 导航底 rgba(11,16,23,0.78) 合成 ≈ rgb(11,16,23)、styles.css:62-64 按下底 rgba(25,118,210,0.28) 合成 ≈ rgb(15,45,75)）：胶囊对导航底 **1.35:1**（计入 body 顶部蓝色径向渐变染色的更严口径 **1.37:1**）；对比之下选中文字对胶囊底 12.06:1、未选中文字对导航底 7.42:1、hover 14.29:1、focus outline #6db3f2 对底 8.52:1、当前项与未选中项文字互比 2.2:1。把透明度单纯调高到 0.6 也只有 2.22:1——半透明品牌蓝压在近黑底上到不了 3。
- **判断**：ask 给本 Gate 设的量 bar 是「高亮块对背景至少 3:1」，此项不达。但**不构成对本轮规格的偏离**：规格 §3.5 对「看得出来的高亮」的验收定义是按下与未按下至少一项计算样式不同（C4，本次通过——色 / 底 / 字重三项同时变化），规格与检查脚本均未设 3:1；截图中高亮借「蓝底 + 文字变亮变粗」三重线索可辨（sheet-nav.png 各宽度格）。风险在于仅靠色彩感知的访客（含部分低视力场景）对按下态的辨识被压在 1.35:1 的底色差上。
- **建议**（供确认，非阻断）：给按下项加同色系描边或提亮填充，例如按下态加 `box-shadow: inset 0 0 0 1px rgba(109,179,242,0.55)`（描边对底可过 3:1），或改实色 `#1e88e5`（对导航底 5.19:1，但需同步把按下文字改纯白以满足文字 4.5:1——现文字色对 #1976d2 实色为 3.94:1，不够）。任一改法须同步复核 C4 与三宽截图。

### I-1（INFO）：真实字体（Roboto）下的外观未能验证——两跑 `--allow-external` 均回退
- **证据**：两次 `node .zcode-site/site-i18n-check.mjs --allow-external` 均全部通过，但两次 C7 首行均输出「外部字体被拦截，布局测量与截图用的是本机回退字体（比 Roboto 略宽，检查偏严）」——该消息按页面 `document.fonts` 里 Roboto 是否 `loaded` 判（site-i18n-check.mjs:867-868）。只读诊断：`curl` 经 `https_proxy=http://127.0.0.1:10808` 取 Google Fonts CSS 返回 200（4.8s），直连 200（1.0s）——网络可达；脚本导航用 `waitUntil: "load"` 后等文案即测量（:493、:447-457），慢代理下字体文件没赶上测量窗口，且 `.zcode-site/` 脚本不可改。本报告 §三-5 全部截图结论均为**回退字体（更宽、更严）口径**。
- **处置建议**：无需返工——回退字体是脚本自述的偏严口径，C7 三语三宽仍全绿、余量 16px 与规格预测同值；如需 Roboto 真像，可在字体缓存预热后的网络环境重跑一次 `--allow-external` 看输出首行是否变为「截图与布局测量使用网页字体 Roboto」。

### I-2（INFO）：法文 375 宽（回退字体）sh.title 的「?」孤行
- **证据**：fr-mobile.png 与 sheet-mobile.png fr 段中「Vous voulez l’auto-héberger」折行后「?」单独成行；词条值问号前是普通可断空格 U+0020（临时脚本逐码点输出：`…berger ?` 末三字符 `r`、U+0020、`?`），与规格词条表逐字一致（site-home.md:286）。法语排版惯用窄不换行空格（U+202F）可杜绝孤行。
- **判断**：实现未偏离规格（C10 逐字对账通过）；C7 的折行判定只覆盖导航，不覆盖区块标题；Roboto（略窄）在位时可能自然消解（I-1 未验证，无法确认）。属回退字体下的外观瑕疵，建议随 W-1 的后续微调一并斟酌（若采纳需先改规格词条再动实现）。

### I-3（INFO）：实现者两条声明偏离的核证
- **「en 字典 f4/f5 历史键序保留不动」**——不是偏离：规格 §6 说明 3 明文允许（site-home.md:239「顺序差异如实登记、不要求源码调整键序」）。核证：`git show HEAD:site/script.js` 与现文件对照，en 段 f4.t(:104→106)、f5.t(:105→107)、f4.d(:106→108)、f5.d(:107→109) 键序逐行未动，仅行号随新增 3 键平移。
- **「script.js 首行注释『中英双语』改『三语』」**——合理：该行是文件头代码注释（script.js:1），不是用户可见文案，不在「55 条保留键逐字不动」「不改中英文案」的约束对象（词条值与 data-i18n 节点）之内；改后描述与实际形态一致，属必要的同步。
- 除上述两条外，实现者声明的其余做法经逐条对照均为规格明文，无未申报的偏离（识别顺序、写存储时机、hidden、aria-pressed、HTML_LANGS 映射、§3.6 六条与 §3.7 五条规则逐值核对一致，见 §三-7a 与命令 5/13）。

### I-4（INFO）：截图中小字号页脚的判读口径
- sheet 与整页截图中页脚技术栈行约 13px，缩放状态下难以逐字辨读（「React」疑读成「Réact」属抗锯齿观感）；判读以源码为准——script.js:187 逐字 `React + Vite + Bun · Express + MongoDB`（三语同值，§7 不翻译清单第 5 项），C10 已对词条表逐键对账通过。

---

## 五、没验证的内容

- **真实字体（Roboto）下的渲染与布局**：两跑 `--allow-external` 字体均未加载成功（I-1）；本报告全部外观结论为回退字体口径。
- **真实设备**：无 iOS / Android 真机或模拟器验证（触控目标尺寸、移动端字体渲染、系统缩放）。
- **Safari 与 Firefox**：检查脚本基于 chromium；`backdrop-filter`（styles.css:36-37）与 `:focus-visible` 在两引擎下的表现未测。
- **屏幕阅读器**：role / aria-label / aria-pressed 经 DOM 与脚本 C4 核对正确，但未在实际读屏（NVDA / VoiceOver）下走查。
- **线上部署**：按 ask 约束未访问线上站点；`<title>` / meta description / `hidden` 的线上生效情况待部署后核对。
- **手动浏览器会话**：键盘 / 切换行为以脚本 C6 的判定加代码通读双口径确认，检查员本人未另开浏览器手工操作。

---

## 六、总结

**判定：WARN（无阻断项，可交付；W-1 待确认）**

- 确定性验收：`node .zcode-site/site-i18n-check.mjs --allow-external` 两次运行均 **14/14 通过**（C11 基线对比为参考项，输出与规格 §8 项 13 预期逐字吻合）。
- 范围、回归、代码质量、规格符合性、法文成稿：全部通过（§三 表 1–3、5–8 项），无规格偏离、无红线命中、无残留。
- 1 条 WARN（W-1）：按下态高亮胶囊对导航底 1.35:1，低于 ask 的 3:1 建议值；文字对比与焦点环全部达标，高亮借三重线索在截图中可辨，不构成规格偏离，按 WARN 语义列出待确认，改进建议已附量化数据。
- 2 条 INFO（I-2 法文问号孤行 / I-1 真字体未验证）与 2 条注记（I-3、I-4），均不判级。

## 待主会话登记

并行流水线结束后，请将以下内容补进 `workspace/INDEX.md` 与功能清单（本检查未改动 INDEX）：

- **R22 实现轮**：site/ 三文件按 site-home.md v1.3 实现官网三语（中 / EN / FR）；确定性验收 14/14 通过（两跑 `--allow-external`，回退字体口径）；Gate 2 = **WARN**（W-1：按下态高亮对背景 1.35:1，低于 3:1 建议，文字对比与焦点环达标，待确认后可选加固）；报告 `workspace/05-reports/gate2-incremental-r22-site-trilingual.md`
- **site-home.md 状态改写建议**：文档头「状态：设计稿（待实现）」→「已实现（R22，2026-12-19；Gate 2 WARN：W-1 高亮对比度待确认）」
- **INDEX gates 表建议行**：`gate2-incremental-r22-site-trilingual | WARN | W-1 高亮胶囊对导航底 1.35:1（≥3:1 建议）待确认；确定性检查 C1–C14 全过`
- 遗留跟进（不阻断发版）：① W-1 若采纳加固，按发现 W-1 附带条件复核 C4 与三宽截图；② I-1 在可加载 Google Fonts 的网络环境重跑 `--allow-external` 复核真字体口径；③ I-2 若决定消灭法文问号孤行，先改规格词条（U+202F）再动实现。

---

## 用户确认记录（2026-12-19）

以下为 Gate 2 报出三条意见（W-1 / I-1 / I-2）的用户裁定与本轮整改结果，只追加本节，不改写上文任何内容。

- **W-1（按下态高亮对导航底 1.35:1）**：用户裁定修掉后再交付。整改：按下态保留蓝底与亮字不变，加一圈细描边 `box-shadow: inset 0 0 0 1px rgba(109, 179, 242, 0.55)`（site/styles.css）。对比度（WCAG 2.x 相对亮度，导航底按 #0b1017，即整改前 1.35:1 的同一口径）：描边渲染色 rgb(67,119,167)（叠在按下底 rgb(15,45,75) 上）对导航底 **4.01:1**（≥3:1 达标；若按描边色直接叠导航底口径为 3.33:1，亦达标）；按下底对导航底 1.35:1 不变；文字 #e8eef6 对按下底 **12.06:1**（≥4.5:1 达标），对导航底 16.35:1。
- **I-2（法文问号孤行）**：用户裁定修掉后再交付，并明确本次允许改规格两处。整改：词条表 fr 列问号、感叹号、分号、冒号前的普通空格改窄不换行空格 U+202F（f1.d、f2.d、f3.d、f4.d、f5.d、f6.d、f9.d、g2.d、g3.d、sh.title、meta.description 共 11 键 14 处），§6 说明新增第 8 条「法文的问号、感叹号、分号、冒号前用窄不换行空格，避免标点孤行」，更新记录登记 v1.4；site/script.js 的 fr 字典同步 14 处。检查脚本比对词条表忽略空白差异，C10 仍逐条一致。
- **I-1（真实字体下的外观没有验证）**：主会话已更新检查脚本（等待 `document.fonts.ready`），本轮以 `node .zcode-site/site-i18n-check.mjs --allow-external` 在 Roboto 加载成功下复跑（C7 输出「截图与布局测量使用网页字体 Roboto」），14 项全部通过；默认（拦截外部字体）模式亦复跑一次，14 项全部通过。
- **整改后目检**：Roboto 截图下 1280 / 768 / 375 / 320 四种宽度 × 三语导航条逐一查看（sheet-nav 及 fr-desktop-nav、fr-tablet-nav、zh-mobile-nav、en-small-nav 原图）——选中项描边在胶囊圆角处完整跟随形状、无裁切、不粗糙；fr 手机整页（sheet-mobile 法文列）标题「Vous voulez l’auto-héberger ?」换行后问号随「héberger」同行，孤行消失。

---

---

# 第 2 轮交付复查（整改后全量复查，追加于 2026-12-19）

**复查口径**：实现按用户意见整改（W-1 描边、I-2 U+202F、I-1 检查脚本等字体）后，按 Gate 2 清单对整改后的当前状态做完整复查；确定性检查按 ask 以 `--allow-external` 重跑取证（Roboto 真实字体环境），其余为命令判不了的人工检查。只追加本节，不改写上文任何内容；本检查未改动任何代码与规格。

## 七、检查范围（第 2 轮）

| 产物 | 状态 | 本轮角色 |
|------|------|---------|
| site/index.html（172 行）、site/script.js（413 行）、site/styles.css（397 行） | 已修改（`git diff --stat`：7 / 120 / 32 行，共 138 增 21 删；较第 1 轮净增 styles.css 描边 2 行 + script.js fr 字典 14 处空白字符替换） | 实现产物（整改后） |
| workspace/02-detailed/interaction/guest/site-home/site-home.md v1.4（词条表 + §6 说明 8 + 更新记录） | 更新（未跟踪目录内） | 交互规格，比对基准 |
| .zcode-site/site-i18n-check.mjs | 主会话已更新（新增等 `document.fonts.ready`，:463；`robotoLoaded` 判定 ：231） | 验收锚点 |
| .zcode-site/shots-r22/ | 本次 `--allow-external` 重跑（2026-12-19T10:06:45Z）重新生成，Roboto 已加载 | 外观审读对象 |
| .zcode-site/shots-r22-before/、site-i18n-baseline.json | 改动前基线（未变） | 回归比对对象 |
| .zcode-site/shot-el.mjs、probe-fr-*.png | 实现侧一次性探针（截元素图核问号孤行）；`git check-ignore` 确认 .zcode-site 不入库 | 范围观察项，非仓库产物 |

## 八、执行的检查与命令（第 2 轮，全部本会话实际运行）

| # | 检查 | 命令 / 方法 | 结果摘要 |
|---|------|------------|---------|
| 1 | 改动范围 | `git status --porcelain -- site/`；`git status --porcelain`（全量）；`git status --porcelain -- .github/ public/ e2e/`；`git check-ignore .zcode-site/shot-el.mjs` | 见 §九-1 |
| 2 | diff 通读 | `git diff --stat -- site/`；`git diff -- site/`（159 行变更全读） | 改动仅字典 / 识别 / applyLang / 绑定 / 控件与样式，SW 与演示板代码零 hunk |
| 3 | 语法 | `node --check site/script.js` | SYNTAX_OK |
| 4 | 确定性检查（真字体） | `node .zcode-site/site-i18n-check.mjs --allow-external` | **14/14 通过**，C7 首行「截图与布局测量使用网页字体 Roboto」；余量 1280/768 三语各 24px、375/320 三语各 16px |
| 5 | result.json 取证 | node 读 `.zcode-site/site-i18n-result.json`（generatedAt 2026-12-19T10:06:45.579Z） | `allowExternal:true`；12 个页面条目（zh/en/fr × desktop/tablet/mobile/small）`robotoLoaded:true` 全真 |
| 6 | 对比度计算 | node 内联脚本（WCAG 相对亮度；输入 styles.css:3,20,35,61,63,65,68） | 见 §十 F-1 |
| 7 | 法文码点扫描 | node 脚本（临时文件 `gate2-r22-frscan.js`，只读 site/script.js fr 块） | 见 §九-8 / §十 F-2 |
| 8 | 残留与红线 grep | `grep -c data-i18n site/index.html`；`git grep langToggle`；`grep -rn lang-toggle site/`；`git grep langBtn -- site/ src/ server/`；`grep "window\.\|global\." site/script.js`；`grep "location\.\|hreflang\|ld+json" site/*`；`grep -rn "UOMDC\|遵循.*赛制\|按.*赛制" site/` | 46 节点；其余全部 0 命中（window 仅既有 ：18） |
| 9 | 规格比对 | 通读 site-home.md v1.4 全文；识别顺序（script.js:206-216）、写存储时机（:265）、hidden（index.html:32 + script.js:248）、单一地址、§3.6 样式（styles.css:51-68）、§3.7 五条（:383-389）逐值对照 | 见 §九-7 / §十 I-6、I-5 |
| 10 | 截图审读 | Read 查看 shots-r22/ 下 sheet-nav、fr-desktop-nav、fr-mobile-nav、zh-mobile-nav、zh/ en/ fr-desktop、zh/ en/ fr-tablet、zh/ en/ fr-mobile（11 张整页 + 4 张导航特写）；对照 shots-r22-before/ 的 zh-desktop、zh-mobile、en-desktop、en-mobile | 见 §九-5/6 |

## 九、逐项结论（第 2 轮）

| # | 检查项 | 结论 | 依据 |
|---|--------|------|------|
| 1 | **改动范围** | ✅ 过 | `git status --porcelain -- site/` 恰三文件；site/ 外全部改动逐项核对为并行公告流水线（server/src/e2e/workspace 设计文档）或本轮自有文档（site-home/、两份 r22 gate 报告）；`.github/`、`public/` 零改动；e2e/ 两项均为公告流水线文件；未发现根目录下官网三语相关新文件。实现侧探针 shot-el.mjs / probe-fr-*.png 在 git 忽略的 .zcode-site/ 内，非仓库产物 |
| 2a | 回归：SW 注销与清缓存 | ✅ 过 | script.js:5-23 不在任何 diff hunk 中，逐行未动 |
| 2b | 回归：演示板行为 | ✅ 过 | MODES/SINGLE_DUR/FREE_DUR/LOCK_HOLD/tick/advanceStage/resetStage（:279-411）零 diff；applyLang 末尾 buildStations()+buildClocks()（:253-254）仅按当前字典重渲染，`remain`/`locked` 状态对象不被触碰（boxHtml 用当前 `fmt(remain)` 渲染）；C8 三语五阶段通过（本次运行输出） |
| 2c | 回归：无脚本回退 | ✅ 过 | index.html:32 控件源码带 hidden、:2 lang="zh-CN"、:6-7 中文标题/描述原样；仅 script.js:248 移除 hidden；C14 通过（本次运行输出） |
| 2d | 回归：老访客偏好 | ✅ 过 | script.js:211-212 存过 zh/en/fr 之一即采用；旧版只可能写入 zh/en，均命中；C5 偏好优先场景通过（本次运行输出） |
| 3a | 质量：风格一致 | ✅ 过 | 新代码沿用全文件 ES5 风格（var/function/字符串拼接/中文注释），描边注释（styles.css:64）沿用同文件注释口径 |
| 3b | 质量：无多余全局变量 | ✅ 过 | 新变量全在 IIFE + "use strict" 内；`grep window.\|global.` 仅既有 ：18 |
| 3c | 质量：绑定稳妥、不重复不泄漏 | ✅ 过 | 绑定仅初始化一次（script.js:259-269，per-button IIFE 捕获 btn）；applyLang 无 addEventListener；反复切换只重设属性与 innerHTML；C6 反复点击/键盘通过（本次运行输出） |
| 3d | 质量：每次切换更新标题与描述 | ✅ 过 | script.js:240-243 位于 applyLang 体内（含初始化）；C3 三语标题/描述两两互异（本次运行输出） |
| 4a | 无障碍：group 名称与 aria-pressed | ✅ 过 | index.html:32 role=group；script.js:247 aria-label 按 langSwitch.label 随语言写入（:249-251 逐颗按 data-lang 写 aria-pressed，仅产出 true/false）；C2/C4 通过（本次运行输出） |
| 4b | 无障碍：键盘可达可操作 | ✅ 过 | 三颗原生 button（index.html:33-35）按 DOM 顺序 Tab，Enter/空格原生 click；C6 Tab+Enter+空格+刷新保持通过（本次运行输出）；focus-visible outline 2px #6db3f2（styles.css:68）对导航底 **8.52:1** |
| 4c | 无障碍：对比度定量 | ✅ 过（W-1 已修复） | 文字全部达标：选中文字对胶囊底 **12.02:1**、未选中文字对导航底 **7.42:1**、hover 文字对 hover 底 **14.32:1**、未选中对 hover 底 6.50:1（均 ≥4.5）；**高亮块对背景：描边渲染色（叠按下底 rgb(67,119,167)）对导航底 4.03:1**（计入 body 蓝渐变染色的严口径 3.80:1；描边色直接叠导航底口径 3.35:1），≥3:1 达标——见 §十 F-1 |
| 5a | 外观：真字体下导航三宽整齐 | ✅ 过（**Roboto 已加载**，I-1 已解决） | 本次运行 C7 明示「截图与布局测量使用网页字体 Roboto」且 12 页面 robotoLoaded:true；sheet-nav.png：改动前单按钮 vs 改动后三段式，1280/768/375/320 × 三语逐格对照，全部单行、无折行无重叠无越界；375/320 只留 logo（§3.7 设计内容）；fr-desktop-nav.png / zh-mobile-nav.png 特写：描边在胶囊圆角处完整跟随、不裁切 |
| 5b | 外观：控件像页面原生元素、法文断行、阶段名完整 | ✅ 过 | 三段控件沿用单按钮时代圆角胶囊细边框视觉语言（styles.css:51-54）；fr-desktop/fr-mobile/fr-tablet：hero.tagline、f6.d（最长词条）无难看断行；fr-tablet.png 地铁线五个法文站名完整；「Vous voulez l’auto-héberger ?」问号随词同行（fr-desktop.png、fr-mobile.png） |
| 6 | zh/en 回归（C11 + 截图） | ✅ 过 | C11（本次运行输出）：zh「相同 55 / 改 0 / 去 1（langBtn）/ 增 3（meta.title、meta.description、langSwitch.label）」，标题前后同为中文静态原文；en 同分布，标题由中文静态文案变为英文词条值——与规格 §8 项 13 预期逐字吻合。截图：zh-desktop/zh-mobile/en-desktop/en-mobile 改动前后逐段比对，页面主体（hero、演示板、九卡、三步、自部署、页脚）位置与折行零变化，唯一差异在导航内部（三段控件 + ≤560 品牌名让位，恰为 §3.7 设计内容） |
| 7a | 规格：脚本覆盖外约定 | ✅ 过 | 识别顺序（严格校验偏好 → zh* → fr* → 其余 en，script.js:206-216 = §2.1 表）；写存储唯一 setItem 在按钮监听器内（:265），识别路径不写（C5 全新上下文存储为空通过）；hidden 源码带/脚本移除（:32/:248，C14 通过）；单一地址（无 location/hreflang/JSON-LD，C6 地址不变通过） |
| 7b | 规格：声明偏离核证 | ✅ 合理 | ① styles.css:65 描边不在规格 §3.5/§3.6 CSS 块内——v1.4 更新记录明文登记为「site/styles.css 实现侧调整，§3.5/§3.6 不在本次允许的两处之内、未改」，且系用户裁定「修掉再交付」的直接结果，判定合理（见 §十 I-6）；② en 字典 f4/f5 历史键序保留（script.js:106-109）= §6 说明 3 明文允许；③ script.js:1 首行注释「三语」为代码注释非用户文案，必要同步 |
| 8 | 法文成稿 | ✅ 过 | 截图：ç/é/è/ê/ï 清晰无乱码、`Ouvrir l’app` 弯撇号、`« changez de chrono »` 书名号；码点扫描：**U+202F 共 14 处，分布恰为 v1.4 登记的 11 键**（f1.d×2、f2.d/f3.d/f4.d/f5.d/f6.d/f9.d×1、g2.d×2、g3.d×2、sh.title/meta.description×1）；词内直撇号 0、弯撇号 16；CJK 仅 hero.note、f8.d（「中文」语言本名，§6 说明 5）；无感叹号、«» 1 对、无 U+FFFD/组合锐符/尖括号/U+00A0；页面无中英文残留（C2 通过） |

## 十、发现（第 2 轮）

### F-1（W-1 关闭确认，PASS）：按下态描边补足了非文字对比
- **证据**：styles.css:62-66 按下态新增 `box-shadow: inset 0 0 0 1px rgba(109, 179, 242, 0.55)`；本次对比度计算（导航底按 rgba(11,16,23,0.78) 合成 rgb(11,16,23)，与第 1 轮 1.35:1 同口径）：按下底对导航底 1.36:1（不变），**描边渲染色 rgb(67,119,167)（叠按下底）对导航底 4.03:1**、严口径（body 蓝渐变染色）3.80:1、描边色直接叠导航底口径 3.35:1，均 ≥3:1；文字 12.02:1 / 7.42:1 / 14.32:1、焦点环 8.52:1 全达标。数值与第 1 轮同口径计算存在 ±0.04 舍入差（1.35/1.36、12.06/12.02、4.01/4.03），无矛盾。
- **判断**：W-1 修复有效，整改未引入新问题——描边为同色系 1px 细线，三宽三语截图（sheet-nav.png、fr-desktop-nav.png、zh-mobile-nav.png）中跟随胶囊圆角、不裁切，C4 高亮判定仍通过（本次运行输出）。

### F-2（I-2 关闭确认，PASS）：法文标点孤行已消除
- **证据**：码点扫描 U+202F 恰 14 处、11 键分布与 v1.4 更新记录逐字吻合（含此前人工清点易漏的 g3.d 冒号——实际为 2 处，总计对上 14）；fr-mobile.png（375 宽）「Vous voulez l’auto-héberger ?」折行后问号与 héberger 同行；fr-desktop.png 问号同行；C10 忽略空白差异逐条一致（本次运行输出）。
- **判断**：修复有效且实现与规格 v1.4 同步（site/script.js fr 字典 14 处、site-home.md 词条表与 §6 说明 8）。

### F-3（I-1 解决确认，PASS）：真实字体口径已验证
- **证据**：主会话更新检查脚本等待 `document.fonts.ready`（site-i18n-check.mjs:463）；本次 `node .zcode-site/site-i18n-check.mjs --allow-external` 14/14 通过，C7 明示使用 Roboto，result.json 12 页面 `robotoLoaded:true`（generatedAt 2026-12-19T10:06:45.579Z，allowExternal:true）；§九-5/6 的全部外观结论均为 **Roboto 真字体口径**（第 1 轮为回退字体口径）。

### I-5（INFO，规格文档头滞后）：版本号头与更新记录不同步
- **证据**：site-home.md:6 文档头「版本 v1.3」、:7「状态：设计稿（待实现）」、:5 文档性质仍写「v1.3 增量设计稿」，而 §9 更新记录已登记 v1.4 行（site-home.md:364）且行序为 v1.3→v1.4→v1.2→v1.1→v1.0（新行插在 v1.3 之后而非表首）。
- **判断**：实现不偏离（实现比对的是 v1.4 的词条表与说明 8，均已落实）；属规格自身文档卫生问题。本检查按 ask 约束不改规格，留待主会话登记时一并修正（版本头 v1.3→v1.4、状态改「已实现」、v1.4 行移到表首）。

### I-6（INFO，已登记偏离）：按下态描边不在规格 §3.5/§3.6 视觉基准内
- **证据**：site-home.md:134-137（§3.5）与 ：147-162（§3.6）的 CSS 块无 box-shadow 行；v1.4 更新记录（site-home.md:364）明文登记「同批 W-1……为 site/styles.css 实现侧调整，本文件 §3.5 / §3.6 视觉基准不在本次允许的两处之内、未改」。
- **判断**：偏离已如实登记、系用户裁定的整改产物、C4 高亮判定不受影响——判定合理，无需返工；后续如再做规格文档轮，可顺手把 §3.6 基准块与实现对齐（非阻断）。

### I-7（INFO，两条量化注记）
- 描边渲染色与按下底填充的**相邻色**对比 2.96:1（略低于 3）；ask 设定的量 bar 是「高亮块对背景 ≥3:1」，该口径为 4.03:1 已达标，且当前态由蓝底+加粗+描边三重线索表达，WCAG 1.4.11 要求的是指示物对其毗邻背景达标，此项不构成问题，仅记录在案。
- fr 块弯撇号本次计数 16（第 1 轮报告记 17），系两轮扫描脚本对 demo 嵌套键的捕获口径差异；权威判定以 C12 为准（58 条全部弯撇号，本次通过），无实质影响。

## 十一、没验证的内容（第 2 轮）

- **默认（拦截外部字体）模式**：本轮按 ask 只重跑了 `--allow-external`；拦截模式未在第 2 轮重跑（整改记录称已跑过，本检查未复核）。
- **真实设备**：无 iOS / Android 真机或模拟器验证（触控目标尺寸、移动端字体渲染、系统缩放）。
- **Safari 与 Firefox**：检查脚本基于 chromium；`backdrop-filter`（styles.css:36-37）、`box-shadow: inset` 与 `:focus-visible` 在两引擎下的表现未测。
- **屏幕阅读器**：role / aria-label / aria-pressed 经 DOM 与脚本 C4 核对正确，未在实际读屏（NVDA / VoiceOver）下走查。
- **线上部署**：按 ask 约束未访问线上站点；`<title>` / meta description / hidden / U+202F 的线上生效情况待部署后核对。
- **手动浏览器会话**：键盘 / 切换行为以脚本 C6 加代码通读双口径确认，本检查未另开浏览器手工操作。

## 十二、第 2 轮总结

**判定：PASS（第 1 轮 WARN 项全部关闭，无阻断、无待确认项）**

- 确定性验收：`node .zcode-site/site-i18n-check.mjs --allow-external` 本次运行 **14/14 通过，且为 Roboto 真实字体口径**（第 1 轮 I-1 的遗留条件已满足）。
- 整改验证：W-1 描边对导航底 **4.03:1 ≥3:1**（F-1）、I-2 法文问号孤行消失且 U+202F 14 处与规格登记逐键吻合（F-2）、I-1 真字体已验证（F-3）。
- 范围、回归、代码质量、无障碍、外观、zh/en 回归、规格符合性、法文成稿：全部通过（§九 1–8 项），无规格偏离、无红线命中、无残留。
- 2 条 INFO（I-5 规格文档头滞后 / I-6 已登记偏离）与 1 条量化注记（I-7），均不判级、不阻断。

## 待主会话登记（第 2 轮更新，替代第 1 轮同节中 Gate 2 状态）

并行流水线结束后，请将以下内容补进 `workspace/INDEX.md` 与功能清单（本检查未改动 INDEX）：

- **R22 实现轮（终态）**：site/ 三文件按 site-home.md v1.4 实现官网三语（中 / EN / FR）；确定性验收 14/14 通过（`--allow-external`，Roboto 真字体口径，generatedAt 2026-12-19T10:06:45Z）；Gate 2 = **PASS**（第 2 轮复查：第 1 轮 WARN 项 W-1 已修复——按下态描边对导航底 4.03:1 ≥3:1；I-2 已修复——法文 U+202F 14 处、问号孤行消失；I-1 已解决——真字体口径验证）；报告 `workspace/05-reports/gate2-incremental-r22-site-trilingual.md`
- **site-home.md 状态改写建议**：文档头「版本 v1.3」→ v1.4、「状态：设计稿（待实现）」→「已实现（R22，2026-12-19；Gate 2 PASS）」、§9 更新记录 v1.4 行移至表首（现为 v1.3→v1.4→v1.2→v1.1→v1.0，见发现 I-5）
- **INDEX gates 表建议行**：`gate2-incremental-r22-site-trilingual | PASS | 第 1 轮 WARN（W-1 高亮 1.35:1、I-2 问号孤行）整改后第 2 轮复查关闭；真字体口径 C1–C14 全过`
- 遗留跟进（均不阻断发版）：① 规格文档头修正（I-5，登记时顺手改）；② 后续规格文档轮可把 §3.5/§3.6 视觉基准块与已实现的描边对齐（I-6，可选）；③ 未验证清单（§十一）中 Safari/Firefox、读屏、真机、线上部署留待常规验证渠道。
