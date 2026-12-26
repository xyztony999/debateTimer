# PageSpec — 站点品牌应用层（全站全局组件）

| 属性 | 值 |
|------|-----|
| 文档性质 | 【R26】已发布（2026-12-22，PR #97）。设计会话实读盘点（设计前全代码库零处品牌动态化——`document.title` 在 `src/` 零写入、favicon 与 theme-color 为 `index.html` 静态值、大屏无品牌元素；以上为本设计会话实读）。规格基准 = P-08 API v1.0 的匿名公开出口（BRANDING-PUBLIC-CURRENT / LOGO）与管理读取（BRANDING-CURRENT）+ 设计方案 [R26-站点品牌与部署形态定制设计说明.md](../../../prd/R26-站点品牌与部署形态定制设计说明.md) §1（D256~D263） |
| 版本 | v1.0 |
| 状态 | 【R26】D4 已发布（2026-12-22，PR #97） |
| 最后更新 | 2026-12-21 |
| 上游依据 | AA v1.8 §2.4.8（P-08-02 品牌解析与公开出口，D225）与 §2.4.7（D227）；P-08 PRD v1.0 §5.3（两级配置与来源三值）、§5.7（缓存）、§5.9（匿名出口五字段）、§5.10（主色注入与静态托管降级，D242）；api-P-08-branding.md v1.0 §4.4.5/§4.4.6（公开两端点契约）、§4.4.2（管理读取视图）；P-07 PRD v1.0（D237——形态开关的作用面在服务端，本册不含）；用户裁定（2026-12-21）四处跟随（标签页 title、应用内品牌区、PWA 安装名、邮件品牌字样——PWA 与邮件的落点分别在 P-08 PRD §5.10 与 P-06 PRD v1.3，本册只管浏览器可见面） |
| 归档分组 | `global/`（沿 R21 公告横幅先例）：**品牌应用层是跨全部用户类型、全部页面族的全局组件，不属于任何单一既有 PageSpec**——并入任一页册会把同一消费逻辑碎片化；宿主页 / 宿主组件只登记挂载点（§6） |
| 模块编码 | P-08-02 品牌解析与公开出口（AA v1.8 §2.4.8；FL v1.10 的呈现面散布于计时台 / 登录 / 大屏各行——全局层不单独对应 FL 行） |
| 用户类型 | 全部五类（品牌对谁可见与登录态无关；写入口不在本册——管理面在 admin-page v4.0 §5.5） |
| 实现锚点（规划落点） | `src/services/brandingService.js`（新：`fetchSiteBranding()` 拉取公开出口 + 进程内缓存一次）、`src/context/SiteBrandingContext.jsx`（新：Provider + `useSiteBranding()`）、`src/App.jsx`（挂载 Provider，App 根一次拉取）、`src/utils/brandColor.js`（新：主色派生与对比度纯函数，单测）、`src/utils/siteTitle.js` 或并入 context（`document.title` / favicon / theme-color 副作用）、`src/components/AuthShell.jsx`（品牌行与渐变改造，:98-105 与 :29-31）、`src/TimerControlPage.jsx`（AppBar 品牌行，:391）、`src/timer/display.css` 与 `TimerDisplayPage.jsx`（品牌角落，:193-215）、`src/theme.js`（`createAppTheme(mode, primary)` 接受主色参数，D242） |

> **栈适配声明**：同 S-02 册头注——React 19 + MUI 组件如实登记。
>
> **交互确认说明**：d4 Step 4 七项确认以「负责人裁定（2026-12-21 四处跟随）+ P-08 PRD §5.9/§5.10 + 本册 §8.0 设计结论」替代；本组件非路由页面，d4 页面框架按全局组件规格裁剪（§9）。

## 1. 组件元信息

| # | 项 | 值 |
|---|----|----|
| 1.1 | 组件 | `SiteBrandingContext`（Provider + hook）——App 根挂载一次，向全部消费面供给「生效品牌视图」：`{ name, color, hasLogo, logoUrl, logoUpdatedAt }`（公开出口五字段原样）。**不感知登录态**：品牌对访客与管理员是同一份（api-P-08-branding.md DA-17——公开出口五字段即全部可见事实） |
| 1.2 | 覆盖面 | ① 浏览器标签页标题与 favicon 与 `theme-color`（document 级副作用）② 登录 / 引导 / 验证 / 重置四页的品牌行与背景渐变（AuthShell）③ 计时台 AppBar 品牌行 ④ 投影大屏品牌角落（自定义态才渲染，D260）⑤ 后台 AppBar（不额外加品牌元素——浅色模式它整条是 `palette.primary` 底色，`AdminLayout.jsx:99`，颜色即品牌） |
| 1.3 | 排除面 | 站点设置区域的管理表单（admin-page v4.0 §5.5——它读管理读取视图 BRANDING-CURRENT，不走本 Provider 的公开出口；两视图字段集不同，DA-17）；大屏的钟面 / 时间线 / 阶段名（D260：大屏不换主色，`--dt-*` 变量不动）；PWA 安装名与安装图标、iOS 主屏标题与触摸图标（静态托管降级，D242——本册不实现、不声称） |
| 1.4 | 页面类型 | 全局组件规格（非路由页；d4 列表 / 表单 / 详情框架裁剪，见 §9） |
| 1.5 | 刷新时机 | App 挂载后拉取一次公开出口（SB01）；**无轮询、无推送**——品牌变更在下次页面加载被看到（管理页保存后的即时刷新见 SB03：仅当管理员在本轮保存成功，Provider 就地重取一次，让同页的 AppBar 与标签页即时跟随，不等待下次加载）。SPA 内切换页面不重复请求（单实例共享状态） |

## 2. Action 定义

| 编码 | 名称 | 触发交互 | 调用接口 | 成功反馈 | 失败反馈 | 规划锚点 |
|------|------|---------|---------|---------|---------|---------|
| SB01 | fetchBranding | App 挂载后自动一次（每个页面加载一次） | BRANDING-PUBLIC-CURRENT `GET /api/site/branding/current`（匿名、per-IP 限流 120/min——api-P-08-branding.md §4.4.5） | 记录五字段到 Provider 状态；随后执行 SB02 的各面应用 | **静默**：维持现状内置值（不弹错、不重试按钮——登录页主任务是登录，品牌是氛围）；下次页面加载自然重试；限流命中（429）同静默（P-08 PRD §9 降级哲学） | `brandingService.js` / `SiteBrandingContext.jsx` |
| SB02 | applyBranding | SB01 成功且 `source` 有值（`name` 或 `color` 非 null）时的副作用链 | **无接口**（纯客户端） | ① `document.title` = `name`（`name` 为 null 不写）② `<link rel="icon">` 两条 `href = logoUrl?v=<logoUpdatedAt>`（`hasLogo=false` 不写）③ `<meta name="theme-color">` = `color`（null 不写）④ AuthShell 品牌行换 Logo+名称、背景渐变基准换主色派生（D259）⑤ 计时台 AppBar 品牌行换 Logo+名称 ⑥ 大屏品牌角落渲染（D260：有 `name` 或 `hasLogo` 才渲染）⑦ 主题工厂以 `color` 重建（浅深两套 primary.main = `color`，派生档按 `brandColor.js` 规则——D256/D242） | 任一面应用失败（如 DOM 元素缺失）只跳过该面，不阻塞其余面与页面功能 | `SiteBrandingContext.jsx` / `siteTitle.js` / `brandColor.js` |
| SB03 | refreshAfterSave | 管理员在站点设置区域保存 / 恢复默认成功（admin-page v4.0 §5.5 FX-094/096 调用） | BRANDING-PUBLIC-CURRENT（重取一次） | 同 SB01+SB02——同页的 AppBar、标签页、favicon 即时跟随；不等待下次加载 | 同 SB01 静默 | `SiteBrandingContext.jsx` |

无其他动作：品牌不可点击展开、无用户级偏好（不做每用户主题，D224 清单外）、无管理入口（管理在 admin-page v4.0 §5.5）。

## 3. 显示判定与状态（核心规格）

### 3.1 判定式（公开出口五字段驱动）

```
自定义态 = name != null || color != null || hasLogo == true   （即 source ∈ {admin, env}）
默认态   = name == null && color == null && hasLogo == false  （即 source = default）
```

- **默认态下五个消费面全部维持现状内置值**：标签页 title「辩论赛计时器」（`index.html:25` 静态值不写）、favicon 与 theme-color 不写、AuthShell 品牌行用内置 BrandMark + `t('timer.title')`、渐变维持现状硬编码（`AuthShell.jsx:29-31`）、计时台 AppBar 用现状、大屏角落不渲染——**默认行为与现网逐字节一致**（api-P-08-branding.md DA-18；`env` 来源有任一值即进自定义态，`default` 只在「无后台记录且 env 无值」时出现）。
- **自定义态**：四处跟随同一份数据；`name` 与 `hasLogo` 可独立存在（只配名称 = 只换文字；只配 Logo = 只换图与 favicon）。

### 3.2 状态矩阵

| 场景 | 表现 |
|------|------|
| 请求进行中 | 各面维持现状内置值（不渲染骨架、不闪变——品牌在页面首帧就位与否不影响任务） |
| `source = default`（五字段全空） | 各面维持现状内置值（§3.1 默认态） |
| `source = env` / `admin`，任一字段有值 | 自定义态：四处跟随（§2 SB02 副作用链；`null` 字段对应的面跳过） |
| 请求失败 / 429 | 各面维持现状内置值，静默（SB01） |
| 管理页保存 / 恢复成功 | SB03 就地重取一次，同页即时跟随 |
| 大屏页（任意来源） | 钟面 / 时间线 / 阶段名与 `--dt-*` 色板不动（D260）；仅品牌角落按 §3.1 判定渲染 |

## 4. 各消费面规格

| 面 | 默认态 | 自定义态 | 规格要点 |
|----|--------|---------|---------|
| 标签页标题 | `辩论赛计时器`（index.html 静态，不写） | `document.title = name` | 纯文本写入；无截断处理（浏览器标签自身截断）；`name` null 跳过 |
| favicon（两条 `rel=icon`） | `favicon.ico` + `favicon.svg`（静态） | 两条 `href = logoUrl + '?v=' + logoUpdatedAt`（PNG 单源——SVG 条此时也指 PNG，与安装图标降级一致） | 缓存戳防陈旧；`hasLogo=false` 跳过；`logo` 端点 404 时浏览器显示默认缺图图标，前端下次加载自然重取（不额外兜底交换） |
| `theme-color` meta | `#1a237e`（静态） | `content = color` | 移动端浏览器 chrome 着色；`color` null 跳过 |
| AuthShell 品牌行（登录 / 引导 / 验证 / 重置四页） | BrandMark 20px + `t('timer.title')`（现状） | Logo 24px 高（contain）+ `name`（`subtitle2`，现状同位同档） | 无 Logo 时只显示名称；渐变基准换主色派生（浅 `0.12/0.16`、深 `0.22/0.70` 同透明度档——D259） |
| 计时台 AppBar 品牌行 | BrandMark 22px + `t('timer.title')`（现状） | Logo 22px 高 + `name` | xs 以下隐藏文字的现行断点不变（`TimerControlPage.jsx:391`） |
| 后台 AppBar | 浅色 `color="primary"`（现状） | 同左（primary.main 已是品牌色——颜色即品牌，不加 Logo） | 深色模式纸色 AppBar 不变（现状） |
| 投影大屏 | 无品牌角落（现状） | `dt-bar` 右端 `[Logo 16px] name`，0.75rem、`--dt-muted`；钟面与色板不动（D260） | `name` null 时只显示 Logo；两者皆无不渲染 |
| PWA / iOS 安装 | 构建期默认 | **不跟随**（静态托管降级，D242——manifest 与 apple-touch-icon 是构建期产物） | 站点品牌表单文案不声称安装名跟随（不撒谎） |
| 邮件品牌字样 | 内置「Debate Match Timer」 | 渲染时以生效站点名称填充（P-06 API v1.3 §4.1.4 第 4½ 步，D238） | 服务端机制，不在本册（登记衔接） |

## 5. 可访问性与质量底线

- 品牌行的 Logo 图 `alt = 站点名称`（数据即文案，无新词条）；`hasLogo` 且 `name` 都在时 Logo `alt=""`（装饰，名称由相邻文字承担——沿 `BrandMark.jsx` aria-hidden 先例）。
- 大屏品牌角落 `aria-hidden`（投影氛围元素，读屏不重复播报）；文字对比沿 `--dt-muted` 既有档（≥3:1 对 `--dt-bg`，现状值不变）。
- 主色三口径检查与警告在管理面承担（admin-page v4.0 §5.5 FX-090）；本应用层不做运行时拦截——管理员的颜色选择与程序派生规则（深色不足自动提亮至 3:1 上限，D256）共同保证下限。
- `prefers-reduced-motion`：品牌切换无动画（即时替换，无过渡）——天然满足。
- 请求失败与限流静默降级，页面任务（登录 / 计时 / 投影）零阻塞（SB01）。

## 6. 挂载点登记（宿主页 / 宿主组件）

| 宿主 | 挂载内容 | 现状锚点 |
|------|---------|---------|
| `src/App.jsx` | `SiteBrandingContext.Provider`（App 根，SB01 一次拉取） | `OfflineBanner` 同位先例（announcement-banner §1.1） |
| `src/components/AuthShell.jsx` | 品牌行 Logo/名称替换 + 背景渐变主色派生（登录 / 引导 / 验证 / 重置四页共用） | `:98-105`（品牌行）、`:29-31`（渐变） |
| `src/TimerControlPage.jsx` | AppBar 品牌行替换 | `:391` |
| `src/components/admin/AdminLayout.jsx` | 无新增元素（浅色 AppBar 底色即品牌） | `:92-99` |
| `src/TimerDisplayPage.jsx` + `src/timer/display.css` | `dt-bar` 品牌角落（自定义态） | `:193-215`、`display.css:22-26` |
| `document`（title / favicon / theme-color） | SB02 副作用写入 | `index.html:10-25` 静态初值 |
| 站点设置区域（管理） | 保存 / 恢复成功触发 SB03 | admin-page v4.0 §5.5 FX-094/096 |

## 7. 词条

**零新增**。品牌行的名称与 Logo 是数据（公开出口字段），不是界面文案；本册不引入任何 `t()` 键。宿主页既有品牌行词条 `timer.title` 保留（默认态仍用）；管理面 43 键在 admin-page v4.0 §5.5；审计筛选三键在 select-pool v1.9。

## 8. 交互确认记录（§8.0）与自检

| # | 设计结论（d4 七项的替代确认） |
|---|-------------------------------|
| 8.1 | 显示判定：公开出口五字段驱动、来源三态折叠为「默认态 / 自定义态」二元（§3.1）——管理面的三值来源展示是 admin-page §5.5 的事，应用层不需要区分 admin 与 env |
| 8.2 | 拉取节奏：每页面加载一次、无轮询、失败静默（SB01，沿公告横幅 B01 先例）；管理保存后就地重取一次（SB03，R25「保存即生效」语义的界面兑现） |
| 8.3 | 大屏取舍：品牌角落自定义态才出现、色板不动（D260——投影可读性优先，设计方案 §1.2） |
| 8.4 | 降级：PWA / iOS 安装面不跟随且文案不声称（D242）；logo 端点 404 不额外兜底（§4） |
| 8.5 | 焦点与动效：品牌应用无焦点移动、无动画（即时替换）；Logo alt 规则见 §5 |

### 输出自检记录（d4 输出校验）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构（全局组件规格裁剪：无列表/表单/详情章） | ✅ 元信息 / Action / 显示判定 / 各消费面 / 可访问性 / 挂载点 / 词条 / 确认与自检 |
| M2 | 接口编码 | ✅ SB01/SB03 对读 api-P-08-branding.md v1.0 BRANDING-PUBLIC-CURRENT；SB02 无接口（客户端副作用） |
| M3 | 枚举引用 | ✅ 无枚举消费（五字段是自由值；source 三值折叠为二元判定，EP-BRAND-01 在管理面消费） |
| M4 | 占位符残留 | ✅ 无 |
| M5 | 变更记录 | ✅ §6 表含 v1.0 initial（见下方更新记录） |

## 更新记录

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v1.0 | 2026-12-21 | initial | 【R26】新建（设计稿、未实现）：站点品牌应用层独立成册（沿 R21 公告横幅 global 分组先例）——Provider 一次拉取公开出口五字段（SB01）、七面应用副作用链（SB02：标签页标题 / favicon / theme-color / 登录壳品牌行与渐变 / 计时台 AppBar / 大屏品牌角落 / 主题工厂重建）、管理保存后就地重取（SB03）；默认态与现网逐字节一致（DA-18）、大屏不换主色只加自定义态角落（D260）、PWA 与 iOS 安装面降级不声称（D242）、挂载点七处登记、词条零新增 |
