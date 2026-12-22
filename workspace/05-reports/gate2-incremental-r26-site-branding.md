# Gate 2 验证报告 — 代码→交付门控（增量轮 R26 站点品牌与部署形态定制）

| 属性 | 值 |
|------|-----|
| 模块 | P-08 站点品牌（P-08-01 管理面 / P-08-02 解析与公开出口）+ P-07 官网形态开关字段；横切设计说明 R26 |
| 轮次 | 增量轮 R26（B 后端 + F 前端完成后、交付前） |
| 检查时间 | 2026-12-22 |
| 规则编组 | 引擎规则（engine-rules ER-01~05 / GR-01~06 / DR-03）⊕ react-vite-web 栈规则（R1~R6，`payload/profiles/react-vite-web/rules/frontend-rules.md`）⊕ debate-timer 业务 profile（profile.yaml；workspace 约定与 ask 专项十条） |
| 确定性检查 | 按 ask 口径**未重跑全量**：单测、代码规范、构建、依赖公告扫描、端到端、界面走查由脚本先行执行且全过（ask 给定）。本轮自查只做**定向复跑与实读**（见「本轮实跑的命令」） |
| 判定 | **WARN（无阻断项）**——CRITICAL 全过；待确认 3 项（W-1~W-3，均为登记/文档回写级，无接口契约、数据边界、泄露面变化）+ 注记 3 项（I-1~I-3） |

---

## 1. ask 十项专项核对结果（逐条证据）

### ① 契约：管理/匿名/官网开关接口逐字段、错误码、鉴权、限流、STATUS —— PASS

- **管理三端点**：`server/routes/admin.js:884`（GET `/site-branding/current`）、`:899`（POST `/site-branding/save`）、`:967`（POST `/site-branding/clear`），挂载于 `router.use(requireAuth, requireAdmin)`（`admin.js:96`）之后；不入 `GATE_EXEMPT`（`server/lib/authGates.js:39-73` 仅新增两条公开 GET，见下）。
- **匿名两端点**：`server/routes/siteBranding.js:21`（GET `/branding/current`）、`:32`（GET `/branding/logo`）；`server/index.js:225` `app.use('/api/site', createSiteBrandingRateLimiter(), createSiteBrandingRouter({ appSettings }))`——限流器挂路由前，沿 display/gallery/privacy 先例。
- **读取视图逐字段**（api-P-08-branding.md §4.4.2 vs `siteBranding.js:297-313 toAdminBrandingView`）：`source` / `settings.{siteName,primaryColor,publicBaseUrl}` / `hasLogo` / `logo{width,height,size,updatedAt}`（元数据，无数据）/ `logoUrl` / `siteMode` / `siteModeAvailable` / `updatedAt` / `updatedBy` —— 全部对齐。
- **匿名五字段**（§4.4.5 vs `siteBranding.js:285-294 toPublicBrandingView`）：恰好 `name`/`color`/`hasLogo`/`logoUrl`/`logoUpdatedAt`；不返回 source/updatedBy/siteMode/siteModeAvailable/env 原值/存储结构（DA-17）。定向单测断言键集（`server/lib/siteBranding.test.js`「two-level」组）与 e2e 契约用例（`e2e/admin-site-branding.e2e.js:564`「answers exactly five fields」）双重锁定。
- **错误码逐条**（§3.4 错误码表 vs 实现）：未知键 400 `Unknown field`（无 field，`siteBranding.js:340-344`）；名称/主色/地址/形态/静态托管约束/`logoRemove` 类型/PNG/超 512 KB/超 2048 px/移除与替换同给，各自 message 与 `field` 与 §3.4 逐字一致（`siteBranding.js:346-386`）；Logo 未设置 404 `Logo not found`（`routes/siteBranding.js:36`）；401/403 由 admin 路由守卫；429 限流器 JSON + `Retry-After`（rateLimits 工厂既有行为）；字段级 400 包络 `{success:false,message,field?}` 无 `code`（`admin.js:952-958`）。定向单测「field errors in order, each with its field」全过。
- **鉴权三分支**：定向路由测试（`server/routes/adminSiteBrandingRoutes.test.js`）含匿名 401 / 非管理员 403 / 门控未过 403 `GATE_REQUIRED`（52/52 全过，见 §3 命令）。
- **限流口径**：`server/lib/rateLimits.js:62-67`——`BRANDING_RATE_WINDOW_MS` 默认 60_000、`BRANDING_RATE_MAX` 默认 120，两端点共用一器，与 D246 一致（PRD §5.9 的 `SITE_BRANDING_*` 命名是推荐稿、D246 终稿为 `BRANDING_RATE_*`，实现从终稿）。
- **官网开关能力与约束**：`siteModeAvailable` = `STATIC_DIR` 非空（`siteBranding.js:152-154`）；静态托管下变更 siteMode 保存整份 400（`siteBranding.js:362-369`），重述现值放行（DA-15）；客户端预校验拦截（`src/utils/siteBranding.js:161-169`）+ 服务端二次拒绝双防线。
- **STATUS 语义不变**：`mailReady` = `getMailStatus().userVisible` = `configured && MAIL_USER_VISIBLE`（`mailer.js:151-153`、`mailSettings.js:60` 常量 `false`）——本轮 `mailReady` 仍恒 false；S-01 API 契约零变更（D249）；品牌独立公开端点未并入 STATUS。`git status` 确认 `server/routes/auth.js` 的 STATUS 段未列入本轮改动面。

### ② 上传安全 —— PASS

- **格式与大小**：`server/lib/siteBranding.js:164-187 parseLogoImage`——严格 base64（正则 + 4 倍长）→ 8 字节 PNG 魔数 → IHDR chunk（bytes 12..16）→ 宽高非零 ≤2048 → 原始字节 ≤512 KB，次序即 DA-3；客户端三检同序同口径（`src/utils/siteBranding.js:48-90`，accept=`image/png` + FileReader 字节检查，不发请求——`SiteBrandingCard.jsx:266-301`）。定向单测负例（非 PNG/超大/超边三类）全过。
- **存 app_settings 单例、不落盘任意路径**：写入只有一处 `admin.js:928` `updateOne({_id:'site_branding'},…,{upsert:true})`（`$set.logo` 子文档或 `$unset`）；`server/lib/siteBranding.js`、`server/routes/siteBranding.js` 无任何 fs/path 使用（grep 零命中）；无新集合、无新索引（API §5.3）。
- **SVG 风险**：仅收 PNG（魔数不符即 `Logo must be a PNG image`），SVG 字节流过不了第一关——整类风险以「不收该格式」消除（A2）；e2e 非 PNG 用例（`e2e/admin-site-branding.e2e.js`「non-PNG bytes…refused locally」）锁定。
- **响应与日志不回显内部结构**：两个视图构造器只输出派生事实（`siteBranding.js:285-313`）；logo 数据只经「文件读取 → 请求体 → 文档字段」两站（`SiteBrandingCard.jsx:278-300`、`admin.js:916-926`）。**console 过一遍**（本轮改动后端文件 grep `console`）：`routes/siteBranding.js:27,52` 与 `admin.js:52-57 sendError` 仅在 5xx 记录 `error` 对象（数据库/校验异常，不含请求体与 Logo 数据）；全库品牌相关代码无 `console.log(body/logo)` 形态。审计 detail 只记概要（`admin.js:935-947`：`nameLength`/`hasLogo`/`color`/`publicBase`/`mode`——名称只有长度、Logo 只有布尔）。

### ③ 两级配置 —— PASS

- **优先级与整份语义**：`siteBranding.js:264-277 resolveSiteBranding`——有后台记录整份取记录（`source:'admin'`）；无记录走 env 映射（任一字段有值 → `source:'env'`，全空 → `default` 三字段 null）；不逐项跨源合并（`recordBrandingView`/`envBrandingView` 二选一）。定向单测三来源 + 混合负例全过。
- **env 兜底链**：`sitePublicBase` 走 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 次级兜底（`siteBranding.js:132`），既有部署未设新键行为不变（D231/D253）；Logo 与 siteMode 无 env（`envBrandingView` logo 恒 null、siteMode 恒 `'site'`）。
- **来源三态与读取视图一致**：`source` 判定式与 `toAdminBrandingView` 输出一致；三态头行走 `src/utils/siteBranding.js:127-135 siteBrandingHeadState`（admin/env/default），与 FX-086 一致；走查截图 `admin-custom-1280-zh.png`（admin 态来源句含人名时间）、e2e 三态用例（`admin-site-branding.e2e.js:74,100,113`）。
- **env 与保存同一口径**：`envSiteBranding` 复用 `normalizeSiteName` / `normalizePrimaryColor` / `normalizePublicBaseUrl`——与 `validateSiteBrandingInput` 是**同一批函数**（`siteBranding.js:125-134` vs `:346-354`，DA-21）；env 非法视同未设置不告警。单测「大写色值/带路径地址/超长名称 env 负例读 null」全过。
- **清除幂等**：`admin.js:967-990`——先查 `hadAdminRecord`，删 `_id='site_branding'` 后仅此前有记录才写 `site_branding_cleared`；无记录时 200 回填不写事件；只动品牌单例（mail 两单例不变量有路由测试断言，B5）。
- **缓存失效**：`admin.js:929`（save 写库后）与 `:976`（clear 后）都调 `invalidateSiteBrandingCache()`；缓存键含 `admin:<updatedAt>` / `env` 标记 + env 指纹（`siteBranding.js:247-276`）；`mailSettings.js:289-327` 的邮件侧缓存键也并入品牌记录 `updatedAt`（`site:<updatedAt>`），品牌保存后下一次邮件解析即取新值（单测「a branding save is visible to the next mail resolution without a restart」全过）。

### ④ 名称跟随四处 + 匿名出口回落默认 —— PASS

- **标签页 title / favicon 两条 / theme-color**：`src/utils/siteTitle.js:49-80 applyBrandDocumentEffects`——`name` 写 `document.title`、两条 `rel=icon` href 写 `logoUrl?v=<logoUpdatedAt>`、theme-color 写主色；null 各面跳过并回置首次捕获的 index.html 基线（中途恢复默认回到内置值）；**刻意不碰** PWA manifest 与 apple-touch-icon/apple-mobile-web-app-title（`siteTitle.js:12-14` 注释，D242/D267 降级不声称；`vite.config.js`、`index.html` 不在本轮改动清单，git status 未列 → 构建期默认逐字节未动）。
- **应用内品牌区**：AuthShell 品牌行（`AuthShell.jsx:122-150`，Logo 24px contain / 无 Logo 内置 BrandMark 20px + `t('timer.title')`）+ 背景渐变主色派生（`:29-62`，同透明度档 0.12/0.16、0.22/0.70——D259）；计时台 AppBar 品牌行（`TimerControlPage.jsx:413-435`，22px，xs 以下隐藏文字断点不变）；大屏品牌角落自定义态才渲染（`TimerDisplayPage.jsx:29,231-236` + `display.css:87-110`，0.75rem `--dt-muted`、16px logo、aria-hidden——D260，钟面与 `--dt-*` 色板未动）。
- **邮件品牌字样**：默认文案替换、已保存自定义模板不受影响——`mailTemplates.js:473` `customHtml ? cleaned : withBrand(cleaned, escapeBrandValue(brand))`（替换发生在净化之后且先 HTML 转义，A6；`escapeBrandValue` :262-269）；主题行纯文本直接替换（`:478`）；内置测试文案同跟随（`mailer.js:373-386`）。单测「default templates carry the configured site name, custom copies do not」全过。
- **匿名出口未配置回落默认**：`normalizeSiteBrandingView` + `DEFAULT_SITE_BRANDING`（`brandingService.js:80-103`）把五字段收敛为内置现状；默认态 `source` 不写 title/favicon/theme-color（`siteTitle.js` 基线回置）、渐变维持硬编码（`AuthShell.jsx:60-62`）、大屏角落不渲染。走查 `walk-log-r2.json` favicon 节实测：默认态 title「辩论赛计时器」、icons `/favicon.ico`+`/favicon.svg`、themeColor `#1a237e` 全部维持；自定义态三者变为 `/api/site/branding/logo?v=…`、「辩论社杯计时器」、`#7b1fa2`。e2e `site-branding.e2e.js:87`（默认标签三件套不变）、`:97`（读取失败静默零变化）。

### ⑤ 品牌主色注入与对比度 —— PASS

- **注入方式**：唯一注入点 `createAppTheme(mode, primaryColor)` → `brandPalette(color, mode)` 填 `palette.primary` 四档（`theme.js:58-85`），浅深两套共用同一 main（D242）；null/非法回落内置令牌（与现网逐字节一致，DA-18）；secondary/error/background/text/圆角/阴影全部不动（`theme.js:86-142` 与设计 §1.1 一致）。
- **派生规则**：`src/utils/brandColor.js:137-147`——light `+12%/−10%L`、dark `+18%/−8%L`；`contrastText` 按主色相对亮度 ≥0.35 → 深墨 `#0d1b2a`，否则白（`:196-198`，含设计表格箭头方向更正的注记）；深色对纸色 <3:1 自动提亮 +5%L 步进、+25%L 上限（`:150-161`）。默认色回归（`#1e3a5f`/`#90caf9` 零变化）有单测锁定。
- **对比度三口径**：`brandContrastReport`（`:216-235`）按 D257 口径——按钮底叠 contrastText ≥4.5、文字叠纸面 ≥4.5、UI 构件 ≥3，浅深两套分别算，深色按提亮后的 main 计量；消费方为预览卡即时黄字警告（`SiteBrandingCard.jsx:395-405,709-712`，不阻止保存——D235）。走查 r2 实测两种警告文案（`warnLight`/`warnDarkTexts`）与截图 `admin-custom-1280-zh.png`（深色小样黄字）一致。
- **双色小样卡**：两条真实令牌三件套（按钮/链接/焦点环）输入即算（`SiteBrandingCard.jsx:549-566,662-716`，aria-hidden 样段、`data-testid` 供 e2e）；8 枚色票取自设计 §1.6 ① 清单（`src/utils/siteBranding.js:21-23`），点选回填小写（walk `swatchBackfill: "#7b1fa2"`）。
- **补充实现点（设计文档未预写的走查修复，已登记于代码注释）**：计时台钟面卡/阶段时间线/遥控器是普通 CSS、原硬编码内置主色——自定义品牌时把生效主色（含深色提亮）注入页面根 `--app-primary*` 变量（`TimerControlPage.jsx:93-106` + `timer-box.css:13-17,40-44`、`timer-control.css:11-17` 等，默认站点不注入、CSS 兜底值逐字节不变）。这是对 §1.1「注入点只有一个」的**页面级补充**而非第二主题通道——同一 `palette.primary.main` 的搬运；默认行为零变化有 e2e 与走查默认态截图背书。设计文档本身未回写此点（归入 W-3 文档回写项）。

### ⑥ 官网形态开关语义 —— PASS（含一处 W-1）

- **能力判定与禁用语义**：按 §4.5——能力位随 BRANDING-CURRENT 返回（DA-15），禁用态两项单选禁用 + 常驻原因句「这种部署方式下，站点根路径不由本服务决定，此开关不可用。」（`SiteBrandingCard.jsx:589-608`；走查 `admin-mode-locked-375-zh.png` 截图与 walk `modeLocked: {reason:true, 两 radio disabled:true}` 实测）；变更保存服务端 400（`field:'siteMode'`）+ 客户端预校验拦截不发请求；375 宽单列布局、恢复默认/保存按钮随宽度换行正常。
- **我们线上（Pages 官网占根）行为不变**：`git diff --stat -- site/ public/CNAME server/lib/privacyNotices.js` 输出为空（本轮实跑，exit 0 无输出）→ 三处运营资产零改动；静态托管形态 `siteModeAvailable=false`、开关禁用，线上不可触碰该开关。
- **W-1（本轮最重要发现）**：`siteMode` 的**运行时消费点不存在**——`server/lib/staticSite.js`（47 行）与 `server/index.js` 均未读取 siteMode，保存的取值当前对根路径服务行为**没有任何作用**。设计侧事实：P-07 PRD:12,37 把「自托管形态的根路径服务逻辑」的落点写为「由 D3 论证」，而 D3 产物 api-P-08-branding.md 只定了字段的存储/校验/能力位（其 §1.2 边界明确「不提供官网页面内容本身」、§1.5 说「取值语义归 P-07」但 P-07 侧无接口契约成文），**托管细节的论证与实现两头都悬空**；R26 设计说明 §6 矩阵却把自托管行写成「可用：保存即生效」。核对影响面：我们线上与现有自部署（产物只含应用、无官网内容）行为均不受影响（P-07 §5 本就「取 site 而产物无官网内容时按应用回退」=现状）；但自托管部署者在唯一可用的形态下保存了开关却看不到任何效果，且没有任何文档登记「本轮不实现根路径托管」。**非接口契约违背（无 API 条款要求本轮实现根路径服务），但属「实现偏离设计未回写」且界面呈现（modeDesc「先看到官网还是直接进入应用」）超出了当前实现事实**——列 W-1，处置建议：在 P-07 PRD / R26 说明 §6 就地补登记「根路径托管本轮未实现、siteMode 为预置字段」，或补实现（后者超出本轮 ask 清单，不建议在本交付内做）。

### ⑦ 审计登记点 —— PASS（含一处 W-2）

逐处核对（本轮实读）：

| 登记处 | 证据 | 结果 |
|---|---|---|
| 白名单与校验器 | `server/lib/auditLog.js:222-223`（`site_branding_updated` 五键 / `site_branding_cleared` 空白名单）、`:159-163` 五校验器（nameLength 非负整数/hasLogo 布尔/color 严格 #rrggbb/publicBase 复用 `isValidPublicOrigin`/mode 取 `SITE_MODE_VALUES`）、`:67` `SITE_MODE_VALUES` 单点定义、`:232` FAILURE_TYPES 未扩入（恒 success） | ✅ |
| enum-pool | v1.8：EP-AUDIT-01 35 值（`:546-547,556`）、§3.10 EP-BRAND-01/02（`:629-642`）、EP-PROTECT-05 增 siteBranding（覆盖对照 `:679-683`、更新记录 `:690`） | ✅ |
| common-enums | v1.7 §3 EP-BRAND-02（`:50`）、消费矩阵 P-04/P-07/P-08 行（`:66-70`）、v1.7 行（`:82`）；EP-BRAND-01 单模块不入册（规则一致） | ✅ |
| select-pool | v1.9 SP-12 35 选项 + `brand` 分组位于 mail 与 audit 之间（`:129`）、两事件三语标签（`:136`，与 `src/locales` 三语逐字一致——本轮实读比对）、SP-13 恒成功注记、v1.9 行（`:171`） | ✅ |
| admin-page 词条与分组 | §5.5 词条表 43 键（`:861-903`）+ 三语合计句（`:905`）；Action 3 项（`:58-60`，总计 28）；审计三键注明随代码落 locales | ✅（词条）；**W-2：§4.6 审计筛选行（`:267` 一带）仍记「八组/33 选项」（R25 口径），未随 R26 更新为九组/35 选项与 brand 分组——实现已是九组 35（`src/utils/auditView.js:45` + `auditView.test.js:15-31` 断言 35 与组序）** |
| P-04 两册 | PRD v1.5 事件目录 #31/#32（`:97-98`）与 §3.3 述评行（`:100`）+ v1.5 行；API v1.6：§3.4 枚举 35 值（`:125`）、`siteMode` 校验器行（`:137`）、AUDIT_EVENT_TYPES/DETAIL_KEYS（`:250-251`）、事件接入表两行（`:461-462`）、changelog v1.6 行与逐章对比 | ✅ |
| 前端落点 | `src/utils/auditView.js:13,45` brand 组两事件；三语词典 `audit.event.site_branding_*`/`audit.eventGroup.brand` 与 select-pool 设计稿标签逐字一致（本轮脚本比对） | ✅ |

### ⑧ 界面呈现 —— PASS

- **走查截图实读**（`.zcode-site/r26-walk/shots/`，116 张）：`login-custom-1280-zh.png`——品牌行 Logo 24px + 「辩论社杯计时器」、整页渐变与登录按钮变主色紫、深浅两态各有（`login-dark-custom-*`）；`admin-custom-1280-zh.png`——站点品牌第二卡完整：来源行 admin 态、名称/主色小写/8 色票/双色小样三件套/深色黄字警告/对外地址/官网形态单选/恢复默认+保存；`admin-mode-locked-375-zh.png`——375 单列、单选禁用+常驻原因句可见；`timer-custom-768-zh.png`——AppBar 品牌 22px 行、控件主色化；默认态全组（`login-default-*`/`timer-default-*`/`admin-default-*`/`user-settings-default-*`）维持内置。走查员五条疑点均为截图/mock 痕迹（字体回退、无 emoji 字体、favicon 拉取方式、sticky 全页截屏、mock 两视图不一致），复核成立、不计缺陷。
- **键盘与焦点**：walk `walk-log-r2.json` `interactions.tabWalk` 80 步——注册开关→名称→上传→主色→8 色票（每枚 `outline: solid 2px` 可见焦点环，`aria-label` 为色值）→地址→单选→保存→返回所有设置→AppBar 出口，顺序合理；代码侧焦点规则与 FX-099 一致（预校验/字段 400 焦点到第一错字段 `SiteBrandingCard.jsx:259-262,316-321`、整份被拒焦点到提示条 `:216-219,611`、保存成功焦点留按钮——按钮 `aria-disabled` 保焦点 `:640-648`）。
- **三份词典**：`admin.siteBranding.*` 43 键 ×3 文件键集零差、与 admin-page §5.5 词条表清单逐键对上（多一个不多少一个不少）；品牌面用到的 `common.*`/`admin.mail.unsaved*`/`settings.confirmTitle` 复用键全部可解析（脚本扫描 t() 字面键，unresolved=none）；审计三键三语与 select-pool 设计稿逐字一致。
- **文案口径**：直白、说清结果与下一步（「图片超过 512 KB，请压缩后再上传。」「这种部署方式下，站点根路径不由本服务决定，此开关不可用。」）；无实现细节词（无「base64」「env」「STATIC_DIR」「app_settings」入界面）；`UOMDC 赛制`/「已合规/确保合规/符合 PIPL/GDPR/PIPEDA」零命中（本轮 grep，仅既有 `i18n.security.test.js:66-67` 的守卫自身）；同一件东西前后同叫法（官网形态/官网/应用，站点品牌/站点名称/品牌主色贯穿卡片、词典与 e2e 断言）。新写 MUI 布局属性全部经 `sx` 注入（SiteBrandingCard 全文件无新 styled 组件/无裸 style 布局）。

### ⑨ 端到端测试 —— PASS

- **数量与覆盖**：`e2e/admin-site-branding.e2e.js` 19 例——覆盖设计 §8.14.1 十六组全部（三态预填/名称校验/主色小写与非法/对比度警告/真实 PNG 上传入提交体/非 PNG·超 512KB·超边长三拒/移除/logoRemove/siteMode 可用与锁定两态/保存六键封闭+回填+SB03 刷新+焦点/字段级 400/无 field 整份拒绝/恢复默认确认/未保存守卫先于清除确认/离开守卫+注册开关不触发/读取失败重试/公开出口恰五键+logo 404）+ 既有用例未删弱（`e2e/admin-areas.e2e.js:116-137` 站点设置请求断言扩为 `['admin/site-branding','registration']` 且带例外说明注释；`e2e/mocks.js:70-105,273-380` 新增公开两套 mock——`siteBrandingCurrent` 默认 default 态 + `customBrandingCurrent`/`CUSTOM_BRANDING` 自定义态——与管理读取三态 + `BRANDING_FIELD_ERROR`/`LOGO_NOT_FOUND`，`mockBaseApi` 默认路由兜住 App 根拉取，STATUS/overview 等既有 mock 未动）。
- **新增公开面规格**：`e2e/site-branding.e2e.js` 10 例（默认标签三件套不变/读取失败静默/名称跟随 title 与登录壳/计时台 AppBar/大屏角落仅自定义态且色板不动/只有 Logo 无名称/主色进主题浅深共用一 main/theme-color 与登录壳渐变/favicon 两条带缓存戳/iOS 安装面维持构建期默认）——ask 第 9 条「匿名读取两套 mock」满足。
- **迁移清单落实偏差**（并入 W-3）：设计 §7.3/§8.14.1 记「mocks/admin-areas/admin-home 三处调整、新增 admin-site-branding.e2e.js、14 份不改」，实际 **admin-home.e2e.js 未改**——其「只请求 A10」断言本就以 `/api/admin/` 前缀过滤（`admin-home.e2e.js:203-215`），品牌公开拉取不在断言范围内、语义（后台首页在后台接口中只发 A10）仍然成立且全量 e2e 已过；实际另**新增 `site-branding.e2e.js`**（设计清单没有的正面增量）。e2e 目录 18→**20** 文件（本轮 `ls e2e/*.js | wc -l` = 20）。偏离未回写 R26 §7.3 / admin-page §8.14.1（W-3 处置点）。
- 确定性结论：全量 e2e 由脚本执行全过（ask 给定），本轮未重跑。

### ⑩ 文档同步、INDEX、决策编号、依赖与隐私边界

- **版本与计数**：INDEX 文档清单已含 R26 四册（说明 v1.0 `INDEX.md:88`、P-08 PRD v1.0 `:105`、P-08 API v1.0 `:133`、site-branding PageSpec v1.0 `:148`），版本与文件头一致；enum-pool v1.8 / common-enums v1.7 / select-pool v1.9 / P-04 PRD v1.5 / P-04 API v1.6(+changelog) / P-06 PRD v1.3 / P-06 API v1.3(+changelog) 登记在案且与文件实读一致。四册状态列仍写「设计稿（…未实现）」——已实现的事实登记属主会话交付收尾（沿 R25 W-8 口径），本轮仅追加阶段状态注记与门控行（见 §5）。
- **决策编号**：D224~D268 连续无断号（本轮脚本扫描 workspace 全部 md，224..268 零缺失）。
- **依赖**：`git diff --stat -- server/package.json server/bun.lock package.json bun.lock` 输出为空（本轮实跑）→ 前后端**零新增依赖**（两把锁文件未动）；Logo 校验读文件头、base64 走 JSON，未引图像库/multipart 解析器（C2 兑现）。依赖公告 0 条由脚本轮给定，未重跑。
- **隐私边界**：`git diff --stat -- server/lib/privacyNotices.js` 为空（本轮实跑）→ 隐私说明零改动、无版本常量变化；本轮新增数据面（站点名称/主色/地址/Logo/siteMode）全部在设计清单内，无清单外个人数据；`server/.env.example:89-100` 五个新键注释齐备且口径与实现一致（可选、默认即用、`SITE_PUBLIC_URL` 回落 `PUBLIC_ORIGIN`）。
- **未回写的实现偏离**（W-2/W-3，均登记/文档级）：
  - W-2 admin-page §4.6 审计筛选行未更新（九组/35 选项，见 ⑦）；
  - W-3 e2e 清单偏离（admin-home 未按清单调整、新增 site-branding.e2e.js、目录 18→20）未回写 R26 §7.3 / admin-page §8.14.1；
  - W-1 siteMode 运行时消费缺失未在任何文档登记（见 ⑥）。

## 2. 前端规则扫描（react-vite-web R1~R6 + 引擎 ER-04）

| # | 检查项 | 结果 | 证据 |
|---|--------|------|------|
| R1 | lint / build | 脚本轮全过，未重跑；本轮定向单测 70/0 | ask 给定 + §3 命令 |
| R2 | 组件内不写死接口地址/密钥 | PASS | 品牌端点全走 `siteBrandingService`（`brandingService.js:15,26,44,67`），地址由 apiClient 基址拼接（`resolveLogoSrc` :111-118） |
| R3 | 异步两态可见反馈、禁静默失败（品牌读取的静默是**设计规定**的降级，SB01） | PASS | 表单 loading/error/重试（`SiteBrandingCard.jsx:100-108`）；保存/清除 busy 与成功/失败提示齐备；App 根品牌读取静默属 PageSpec §2 SB01 规定 |
| R4 | 暗色适配 | PASS | 主色派生浅深两套 + 深色纸面提亮下限 + 双色小样深条；深色走查组齐备（`login-dark-custom-*` 等） |
| R5 | 依赖走锁文件 | PASS | 两把锁文件 diff 为空 |
| R6 / ER-04 | 人话文案三禁 | PASS | 见 ⑧ 文案口径 |
| 栈约束 | 新写 MUI 用 sx 注入布局属性 | PASS | SiteBrandingCard/SettingsArea/AuthShell 改动均为 sx；MONO 常量经 `slotProps.input.sx` 注入 |

## 3. 本轮实跑的命令与输出（自查证据，非全量）

| 命令 | 结果 |
|---|---|
| `git diff --stat -- site/ public/CNAME server/lib/privacyNotices.js` | 空输出（三项零改动） |
| `git diff --stat -- server/package.json server/bun.lock package.json bun.lock` | 空输出（零新增依赖） |
| `cd server && bun test lib/siteBranding.test.js routes/siteBrandingRoutes.test.js routes/adminSiteBrandingRoutes.test.js` | **52 pass / 0 fail**（440 expect；含 PNG 三检、两级解析与缓存、校验次序与字段级 400、审计两事件白名单、邮件侧 D232/D253/D238 消费、备份往返） |
| `bun test src/utils/brandColor.test.js src/utils/siteBranding.test.js src/services/brandingService.test.js src/utils/auditView.test.js` | **70 pass / 0 fail**（223 expect；含对比度三口径与提亮步进/上限、默认色零变化回归、客户端三检与提交体六键、35 事件与 brand 组序） |
| 词典比对脚本（bun -e，Set 差集 + t() 字面键解析） | 43/43/43 键零差；branding 面 t() 键三语全可解析；审计三键三语与 select-pool 逐字一致 |
| 决策编号扫描（node，workspace 全 md） | D224~D268 零断号 |
| 禁用语 grep（UOMDC/已合规/确保合规/符合 PIPL/GDPR/PIPEDA） | 新增文案零命中（仅既有 i18n 守卫测试自身） |
| `ls e2e/*.js \| wc -l` | 20（18 + admin-site-branding + site-branding） |
| 走查产物实读 | `walk-log-r2.json`（favicon/appbar/interactions/overflow=0/console 各节）+ 4 张关键截图（login-custom-1280-zh / admin-custom-1280-zh / admin-mode-locked-375-zh / timer-custom-768-zh） |

**未重跑**（按 ask 口径由脚本轮给定）：全量单测、`bun run lint`、`bun run build`、依赖公告扫描、全量 `bun run e2e`、构建产物走查（走查员按 build/ 产物走查，ask 原文写 dist/ 系笔误——`vite.config.js` 的 outDir 为 build/，与走查员结论一致）。

## 4. 没验证的内容

- **真实多浏览器与真机**：favicon 在真实浏览器标签的表现、PWA 安装名/安装图标的真机安装表现（iOS 主屏快照、Android Chrome 安装提示）、theme-color 在移动浏览器 chrome 的实际着色——头壳浏览器截图与 DOM 实测不能替代。
- **GitHub Pages 生产环境下的运行时降级**：静态托管形态下品牌公开出口跨域拉取（`VITE_API_BASE_URL` 拼接）、`/api/site/branding/*` 经 Pages 域名到 API 的真实链路、`siteModeAvailable=false` 的线上真实形态——本地 preview 与 mock 不能替代，且本轮被明确禁止访问线上站点探测。
- **屏幕阅读器**：品牌行 Logo alt 规则、大屏品牌角落 aria-hidden、焦点环的实际读屏播报未经读屏器验证（DOM 属性实读齐备）。
- **线上部署后的行为**：上线只读核对（匿名出口 default 五字段、logo 404、保存后字段变化）属发版流程，本轮未做。
- **siteMode 的根路径运行时效果**：实现中无消费点（W-1），「保存 siteMode 后根路径变化」这一行为本身不存在、也就无法验证。
- 备份/还原链路对品牌单例的实际往返（单测以 fake 集合模拟 docsToNdjson 往返；真库备份轮未跑）。

## 5. 判定与处置建议

**判定：WARN（无阻断项）**——CRITICAL 全过；沿本项目「计数与登记级全部修订后交付、非 PASS 停下等裁定」的既定口径（D119/D170），三项待确认均为登记/文档回写级：

| 编号 | 内容 | 建议处置 |
|---|---|---|
| W-1 | `siteMode` 已可配置与校验，但根路径运行的消费点本轮未实现（`staticSite.js` 未动、无任何代码读取生效 siteMode）；P-07 PRD 把该落点写为「由 D3 论证」而 D3 未产出，R26 说明 §6 矩阵的「保存即生效」与界面 `modeDesc` 描述超出当前实现事实；线上与既有自部署行为不受影响 | 就地登记而非补实现：P-07 PRD §3.1/§5 与 R26 说明 §6 补注「根路径托管本轮未实现，siteMode 为预置字段」（或在更新记录补一行 copy_changed）；若要真实现另立项 |
| W-2 | admin-page §4.6 审计筛选行仍记「八组/33 选项」（R25 口径），未随 R26 的 brand 分组更新为九组/35 选项；实现与测试已是九组 35 | admin-page §4.6 该行补【R26】尾注（选项 33→35、八组→九组、brand 分组两事件） |
| W-3 | e2e 实际清单与设计清单不一致未回写：admin-home 未按 §7.3/§8.14.1 调整（其断言以 `/api/admin/` 前缀过滤、语义仍成立）、新增设计清单外的 `site-branding.e2e.js`（正面增量）、目录 18→20；另计时台 CSS 变量注入（`--app-primary*` 走查修复）未回写 R26 §1.1 | R26 说明 §7.3/§1.1 与 admin-page §8.14.1 各补一段代码阶段实况（3 改→2 改 + 新增公开面规格；注入点补页面级变量搬运一句） |

注记：

- I-1 api-P-08-branding.md §1.5 与 P-08 PRD §5.9 写匿名端点「在 /api 门控之外按公开面处理」；实现为挂载在 `/api` 门控中间件之后、以 `GATE_EXEMPT` 两条公开 GET 放行（`authGates.js:71-72`）——对匿名者行为等价（无会话不设门），且额外保证「仍欠门控步骤的会话也能取品牌」（与 P-08 API §3.3「公开面不受门控影响」一致）。契约行为达标，仅机制描述与实现字面不同，可在两册就地补一句机制落点。
- I-2 R25 已确立的「」走查修复注释（`TimerControlPage.jsx:93`）以中文写于代码注释——引擎 ER-04 明确代码注释不在自然性约束内，仅登记知悉。
- I-3 四册 R26 文档状态列仍为「设计稿（未实现）」；按 R25 惯例由主会话在交付收尾统一回填为已实现并更新 INDEX 阶段表 B/F 行——本轮已按 ask 只追加阶段状态注记与门控行，未改写既往行。

**CRITICAL 违规：0 项；待确认 3 项（均为登记级）；注记 3 项。无接口契约、数据边界、泄露面、流程次序变化。

---

# 第 2 轮完整复查（换人复查，2026-12-22）

| 属性 | 值 |
|------|-----|
| 轮次 | Gate 2 第 2 轮（第 1 轮 WARN 的 W-1/W-2/W-3 经负责人裁定处置后，按 ask「完整复查并把新结果追加到同一份报告」执行） |
| 复查人 | 交付复查员（第 2 轮，换人） |
| 规则编组 | 同第 1 轮：引擎规则（`payload/rules/engine-rules.md` ER-01~05 / GR-01~06 / DR-03，本轮实读）⊕ react-vite-web 栈规则（`.claude/rules/frontend-rules.md` R1~R6，本轮实读）⊕ debate-timer 业务 profile（`profiles/debate-timer/profile.yaml` + ask 专项十条） |
| 确定性检查 | 按 ask 口径**未重跑全量**（全量单测 / lint / 构建 / 依赖公告 / e2e / 界面走查由脚本先行执行且全过）；本轮只做定向复跑与实读（见「本轮实跑的命令」） |
| 判定 | **WARN（无阻断项）**——第 1 轮 W-1/W-2/W-3 处置全部核验闭合；ask 十项逐条重验全过；**新增待确认 1 项 W-4（登记级）** + 注记 2 项（I-4/I-5），沿袭 I-3 |

## 6. 第 1 轮三项处置的核验（本轮逐一实读）

| 编号 | 处置声明 | 核验证据 | 结果 |
|---|---|---|---|
| W-1 | 就地补登记：P-07 PRD、R26 说明 §6 矩阵与 §9 上线说明、界面文案三处改为如实描述；运行时行为零改动 | ① P-07 PRD 规划落点行（`P-07-official-site.md:12` 交付边界段）、§3.1 生效与作用行（`:37`）、§5 生效时机（`:64`）三处注记 + 更新记录 `v1.0 补记 \| 2026-12-22` 行（`:142`）；② R26 说明 §6 矩阵 siteMode 行改「**可用（保存与展示）**……根路径布局切换【登记待实现】（2026-12-22 Gate 2 W-1 就地更正……当前版本保存 `siteMode` 不改变任何运行时行为）」（`R26-…设计说明.md:343`）、矩阵要点行与 §9 上线说明例外句（`:390`）、§10 回滚步骤 2「残留取值里的 siteMode 同样无害」（`:396`）；③ 界面三处 = `admin.siteBranding.modeDesc` 三语改为「……此项可先保存；根路径布局切换将在后续版本支持后生效。」（`src/locales/zh-Hans.json:542`、`en.json:542`、`fr-CA.json:542`，与 admin-page v4.0 §5.5 词条表 `:889` 逐字一致）；④ 运行时零改动实读：`grep -rn siteMode server/ --include="*.js"`（排除测试）仅命中 `siteBranding.js`（存储/校验/视图）与 `admin.js`（保存/审计）——`staticSite.js`、`index.js` 根路径服务无任何消费点；`git diff --stat -- server/lib/staticSite.js` 为空 | **闭合** |
| W-2 | admin-page §4.6 改九组/35 | `admin-page.md:267` 事件类型行现记「九组（……站点品牌 brand【R26】……），**35** 个选项」，历史扩值链补到「33→**35**、八组→**九组**」，尾注【2026-12-22 Gate 2 W-2：本行原记「八组/33」系 R25 口径，随 R26 实现就地回写】；`:88` 与 `:136` 两处联动行同步为 35 值；实现侧 `src/utils/auditView.js:42-45`（brand 组位于 mail 与 audit 之间）与 `auditView.test.js:15-31` 断言一致 | **闭合** |
| W-3 | e2e 清单与 §1.1 CSS 变量注入回写 | ① `admin-page.md:1023` 新增【代码阶段实况（2026-12-22 Gate 2 W-3 回写）】段（admin-home 未调整的两点理由、新增 `site-branding.e2e.js` 10 例正面增量、目录 18→**20**）；② R26 说明 §7.3 同一段回写（`R26-…设计说明.md:372`，注明「汇总视图同步在 R26 设计说明 §7.3」）；③ R26 说明 §1.1 新增【代码阶段补记（界面走查修复，2026-12-22 Gate 2 W-3 登记）】（`:33`）：`--app-primary/--app-primary-hover/--app-primary-ring` 注入点 `TimerControlPage.jsx:93-106`、消费点 `timer-box.css`/`timer-control.css` 原硬编码处、默认站点不注入逐字节不变、大屏不注入——与实现实读一致（本轮重读 diff：`timer-box.css` 四处 `var(--app-primary, 兜底)`、`timer-control.css` `--st-route`/`rm-clock--live`/`rm-badge` 同式，兜底值与 HEAD 逐字节同值） | **闭合** |

## 7. ask 十项专项重验结果（第 2 轮，逐条证据均为本轮实读/实跑）

### ① 契约 —— PASS

重读 `api-P-08-branding.md` §4.4.2/§4.4.3/§4.4.5 与实现逐字段比对：管理读取视图十键（`server/lib/siteBranding.js:297-313`）、匿名出口恰五键（`:285-294`）、保存校验次序与 §3.4 错误码表逐条对应（`:336-420`——键集→名称→主色→地址→形态（封闭值+静态托管约束 `:367-369`）→logoRemove 类型→logo 三检（`:164-187`）→移除/替换互斥→比较基准含 Logo 沿用结果（`:388-408`，DA-9/DA-255））；管理三端点挂 `requireAuth+requireAdmin` 之后（`server/routes/admin.js:884/899/967`），字段级 400 包络无 `code`、可选 `field`（`admin.js:952-958`）；匿名两端点限流器挂路由前（`server/index.js:225`）、`GATE_EXEMPT` 恰好两条公开 GET（`server/lib/authGates.js:71-72`）；限流键 `BRANDING_RATE_WINDOW_MS`/`BRANDING_RATE_MAX` 默认 60_000/120（`server/lib/rateLimits.js:62-67`）。**STATUS**：`git diff --stat -- server/routes/auth.js` 输出 0 行（本轮实跑）→ S-01 契约零变更；`MAIL_USER_VISIBLE = false` 常量未动（`server/lib/mailSettings.js:60`）→ `mailReady` 恒 false；品牌独立公开端点未并入 STATUS（D249）。

### ② 上传安全 —— PASS

`parseLogoImage`（`siteBranding.js:164-187`）：严格 base64（正则+4 倍长）→ 8 字节 PNG 魔数 → IHDR（bytes 12..16）→ 宽高非零 → ≤2048 px → ≤512 KB，与 DA-3 次序一致；SVG/JPEG/WebP 字节流过不了魔数关（A2 整类消除）；客户端三检同序（`src/utils/siteBranding.js:54-90`，accept=`image/png`）。写入仅 `admin.js:928` 一处 `updateOne({_id:'site_branding'},…,{upsert:true})`；`siteBranding.js`/`routes/siteBranding.js` 无 fs/path 使用。**console 过一遍（本轮实跑 grep）**：品牌相关仅 `routes/siteBranding.js:27,52` 与 `admin.js:55`（`sendError`，既有）在 5xx 记 error 对象——不含请求体与 Logo 数据；无 `console.log(body/logo)` 形态。审计 detail 只记概要五键（`admin.js:940-946`：`nameLength`/`hasLogo`/`color`/`publicBase`/`mode`）。

### ③ 两级配置 —— PASS

`resolveSiteBranding`（`siteBranding.js:264-277`）：有记录整份取记录（admin）、无记录走 env 映射（任一非空 → env、全空 → default 三字段 null）、不逐项跨源合并；env 兜底链 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`（`:132`）；**env 与保存同一批规范化函数**（`normalizeSiteName/normalizePrimaryColor/normalizePublicBaseUrl` 在 `:125-134` env 映射与 `:346-354` 保存校验两处共用，DA-21）；清除幂等（`admin.js:967-990`——先查 `hadAdminRecord`，删文档后仅此前有记录才写 `site_branding_cleared`，只动品牌单例）；缓存保存/清除后失效（`admin.js:929`、`:976` 均调 `invalidateSiteBrandingCache()`），邮件侧缓存键并入品牌 `updatedAt`（`mailSettings.js` recordKey `site:<updatedAt>` 分支，本轮 diff 实读）——品牌保存后下一次邮件解析即取新值。

### ④ 名称跟随四处 + 匿名出口回落 —— PASS

标签页 title、两条 favicon、theme-color：`src/utils/siteTitle.js:49-80`——null 各面跳过并回置首次捕获的 index.html 基线；**刻意不碰** PWA manifest 与 apple-touch-icon/apple-mobile-web-app-title（`siteTitle.js:12-14` 注释；`vite.config.js`、`index.html` 不在本轮改动面，git status 未列）。应用内品牌区：AuthShell 品牌行（Logo 24px contain、alt 规则、无 Logo 回内置 BrandMark + `t('timer.title')`）与渐变主色派生（同透明度档 0.12/0.16、0.22/0.70——diff 实读）；计时台 AppBar 22px 行（`TimerControlPage.jsx:413-435`）；大屏品牌角落仅自定义态、`aria-hidden`（`TimerDisplayPage.jsx:29,231-236`）。邮件品牌字样：`mailTemplates.js` 替换发生在净化之后且先转义（`withBrand(cleaned, escapeBrandValue(brand))`）、`customHtml ? cleaned : branded` 即已保存自定义模板不替换；主题行纯文本直接替换；内置测试文案同跟随（`mailer.js` `testMailMessage(lng, now, siteName)` + `siteBrandName()` 防读取失败兜回内置）。匿名出口未配置全回落默认：`normalizeSiteBrandingView` + `DEFAULT_SITE_BRANDING`（`brandingService.js:80-103`）；走查 `walk-log-r2.json` favicon 节实测默认态 title「辩论赛计时器」/icons `/favicon.ico`+`/favicon.svg`/themeColor `#1a237e` 全维持、自定义态三者变为 `/api/site/branding/logo?v=…`/「辩论社杯计时器」/`#7b1fa2`（本轮实读）。

### ⑤ 品牌主色 —— PASS

注入唯一通道 `createAppTheme(mode, primaryColor)` → `brandPalette` 四档（`src/theme.js` diff 实读；null/非法逐字节回内置令牌，secondary/error/background/text 不动）；派生规则与 §1.1 表一致（`src/utils/brandColor.js:137-147`：light +12%/−10%L、dark +18%/−8%L）；contrastText 相对亮度 ≥0.35 → 深墨（`:196-198`）；深色对纸色 <3:1 自动提亮 +5%L 步进、+25%L 上限（`:150-161`）；三口径 `brandContrastReport`（`:216-235`：按钮底 ≥4.5、文字叠纸面 ≥4.5、UI 构件 ≥3，浅深两套、深色按提亮后 main 计量）；消费方为预览卡即时黄字警告不阻止保存（`SiteBrandingCard.jsx`）。走查截图复核：`card-color-warn-dark-1280-zh` 组黄字警告、双色小样三件套、8 枚色票与 `admin-custom-1280-zh.png`（本轮实读 4 张关键图 + 深浅登录壳各 1 张）一致；计时台页面级 `--app-primary*` 变量搬运已随 W-3 回写登记（§1.1 补记）。

### ⑥ 官网形态开关 —— PASS

能力位 `siteModeAvailable` = `STATIC_DIR` 非空（`siteBranding.js:152-154`）；静态托管下变更 siteMode 保存整份 400 `field:'siteMode'`（`:367-369`）、重述现值放行；客户端预校验拦截 + 服务端二次拒绝（`src/utils/siteBranding.js:161-169` + 路由测试）；禁用态两项单选禁用 + 常驻原因句（`SiteBrandingCard.jsx:589-608`；走查 `admin-mode-locked-375-zh.png` 本轮实读：375 单列、原因句「这种部署方式下，站点根路径不由本服务决定，此开关不可用。」可见）。**我们线上行为不变**：`git diff --stat -- site/ public/CNAME server/lib/privacyNotices.js` 输出为空（本轮实跑）→ 三处运营资产零改动；siteMode 运行时消费点未实现一事已按 W-1 登记为后续轮事项（§6 核验），运行时行为零改动。

### ⑦ 审计登记点 —— PASS（W-2 已闭合）

白名单与校验器：`server/lib/auditLog.js:67`（`SITE_MODE_VALUES` 单点）、`:159-163` 五校验器（nameLength 非负整数/hasLogo 布尔/color 严格小写 `#rrggbb`/publicBase 复用 `isValidPublicOrigin`/mode 取 SITE_MODE_VALUES）、`:222-223` 两事件 detail 白名单、`:228-233` `AUDIT_FAILURE_TYPES` 未扩入（本轮 grep 实读）；enum-pool v1.8 §3.10 EP-BRAND-01/02 + EP-AUDIT-01 35 值 + EP-PROTECT-05 siteBranding 行（`:629-642,546-547,556,481,679-683,690`）；common-enums v1.7 §3 EP-BRAND-02 + 消费矩阵 P-04/P-07/P-08 行（`:50,66-70,82`）；select-pool v1.9 SP-12 brand 分组两事件三语标签（`:129,136,171`）——与 `src/locales` 三语逐字一致（本轮脚本比对）；admin-page §4.6 九组/35（W-2 闭合）+ §5.5 词条 43 键与三语合计句（`:905`）；P-04 两册（PRD v1.5 事件目录 #31/#32 `:97-98`、API v1.6 枚举/校验器/事件接入表 `:137,251,461-462`）；`src/utils/auditView.js:13,45` brand 组。detail 只记概要（②已核）。

### ⑧ 界面 —— PASS（截图与词典本轮重验）

走查截图实读（`.zcode-site/r26-walk/shots/`，116 张中本轮实读 7 张）：`login-custom-1280-zh.png`（品牌行 Logo+「辩论社杯计时器」、登录按钮与整页渐变主色紫）、`login-dark-custom-1280-zh.png`（深色主色自动提亮档、深色渐变）、`admin-custom-1280-zh.png`（品牌卡完整：来源行 admin 态、名称/色票/双色小样三件套/深色黄字警告/对外地址/形态单选/恢复默认+保存）、`admin-mode-locked-375-zh.png`（单列、单选禁用+常驻原因句）、`timer-custom-768-zh.png`（AppBar 品牌 22px 行、钟面/时间线/遥控主色化）、`timer-default-1280-zh.png`（默认态内置蓝、 AppBar 中央到站播报槽照常）、`display-custom-1280-zh.png`（大屏品牌角落 16px+muted、钟面色板不动）。走查员五条疑点复核成立、不计缺陷（与第 1 轮结论一致）。键盘与焦点：walk-log `interactions.tabWalk` 80 步（本轮实读：每枚色票 `outline: solid 2px` 可见焦点环、aria 为色值、顺序合理）。三份词典：`admin.siteBranding.*` 43 键 ×3 零差集、全词典键集三语互差为 0（本轮脚本）；品牌面 t() 字面键三语全可解析（本轮脚本 unresolved=none）。文案口径：三语 modeDesc 已是如实描述（W-1 闭合）；禁用语零命中（本轮 grep，exit 1 = 零匹配）；叫法贯穿一致（站点品牌/站点名称/品牌主色/站点对外地址/官网形态/恢复默认——本轮通读 zh-Hans 词条全文复核）。新写 MUI 布局属性全部经 `sx`（本轮 grep SiteBrandingCard 716 行无 styled/裸 style 布局）。

### ⑨ 端到端测试 —— PASS

`e2e/admin-site-branding.e2e.js` 20 个用例（本轮实读用例名清单：三态预填/名称必填与上限+焦点/主色小写化与非法/小样随输重绘与警告分侧/真实 PNG 入提交体/非 PNG·超大·超边三拒/移除/logoRemove/siteMode 可用与锁定两态/保存六键封闭+回填+SB03+焦点/字段级 400/无 field 整份拒绝/恢复默认确认/未保存守卫先于清除确认/离开守卫/注册开关不触发守卫/读取失败重试/公开出口恰五键+logo 404）；`e2e/site-branding.e2e.js` 10 例（默认标签三件套不变/读取失败静默/名称跟随/AppBar/大屏角落/仅 Logo/主色浅深一 main/theme-color 与渐变/favicon 缓存戳/iOS 安装面维持默认）——两套 mock 齐备。既有用例未删弱（本轮 diff 实读）：`admin-areas.e2e.js` +15/−2，仅两条断言由 `['registration']` 扩为排序集 `['admin/site-branding','registration']` 且带例外说明注释，无删除；`mocks.js` +137 纯新增。迁移清单落实偏差已按 W-3 回写（admin-page:1023、R26 §7.3）。全量 e2e 由脚本执行全过（ask 给定），本轮未重跑。

### ⑩ 文档同步、INDEX、决策编号、依赖与隐私边界 —— PASS

- **回写核验**：W-1/W-2/W-3 六处落点全部落实（§6 表）；设计偏离均已回写。
- **INDEX 版本与计数**：文档清单 R26 四册（说明 v1.0 `:90`、P-08 PRD v1.0 `:107`、P-08 API v1.0 `:135`、site-branding PageSpec v1.0 `:150`）与文件头一致；enum-pool v1.8 / common-enums v1.7 / select-pool v1.9 / P-04 PRD v1.5 / P-04 API v1.6 / P-06 PRD v1.3 / P-06 API v1.3 与文件实读一致（本轮逐行核对 INDEX `:85-150`）。四册状态列仍为「设计稿（未实现）」——沿袭 I-3（主会话交付收尾回填）。
- **决策编号**：本轮实跑 node 扫描 workspace 全部 md——max D268、D224 之后零断号。
- **依赖**：`git diff --stat -- server/package.json server/bun.lock package.json bun.lock` 输出为空（本轮实跑）→ 前后端零新增依赖；后端无新增运行时依赖（PNG 校验读文件头、base64 走 JSON）；依赖公告 0 条由脚本轮给定。
- **隐私边界**：privacyNotices.js diff 为空（本轮实跑）；`server/.env.example:89-100` 五个新键（SITE_NAME / SITE_PRIMARY_COLOR / SITE_PUBLIC_URL / BRANDING_RATE_WINDOW_MS / BRANDING_RATE_MAX）注释齐备、口径与实现一致（可选、默认即用、回落链、限流默认值）；本轮无设计清单外个人数据。

## 8. 第 2 轮新发现

### W-4（新增，登记级）：计时台「到站播报槽」窄屏隐藏是本轮工作区内一处未登记的越界行为变化

- **事实**：`src/TimerControlPage.jsx` 的工作区改动中，除品牌行与 `--app-primary*` 变量注入外，还把到站播报槽（`.st-announce`，`role="status"`、视口正中）的 `display: 'flex'` 改为 `display: { xs: 'none', md: 'flex' }`（diff 锚点：`- display: 'flex',` / `+ display: { xs: 'none', md: 'flex' },`），并留有「走查修复：实测 <900px 时右侧动作群会压进视口正中（768 zh 叠 26px、375 叠 65px）……≥900px 行为与此前逐字节一致」的代码注释——**900px 以下该槽不再渲染**。
- **为什么算越界**：该槽是 C-01 既有能力（`workspace/02-detailed/interaction/timer-operator/timer-console/timer-console.md:81`「`.st-announce`(绝对居中)……3 秒自动消隐；零推挤」，PRD `C-01-比赛计时-prd.md:376`「到站播报条(stageAnnounce) | 3 秒自动消隐」）——本轮 ask 的范围是站点品牌与部署形态定制，窄屏播报槽可见性不属于品牌定制，代码注释所称「走查修复」也不在 R26 走查疑点清单（ask 给定五条）与第 1 轮报告之中；全仓设计文档（R26 说明、admin-page、site-branding PageSpec、timer-console、C-01 PRD）均无此变更的登记（本轮 grep 实证：`st-announce` 在 workspace/02-detailed 与 00-architecture 仅命中 timer-console.md:81 原行）。
- **影响面**：默认视口 1280 的 e2e（`timer-control.e2e.js` 断言 `getByRole('banner').first()` 与 TTS 用例）不受影响、全量通过；≤900px 宽度的用户在阶段变化时仍有语音播报，但失去视觉横幅。属用户可见行为变化，无接口契约、数据边界、泄露面影响。
- **处置建议**：由负责人裁定——① 若确属走查发现的既有布局缺陷修复：在 `timer-console.md`（该槽行）与 R26 说明（§7 或新增「范围外顺带修复」小节）补登记「<900px 不渲染及实测依据」，归属本轮交付；② 若不该在本轮做：还原该一处 diff（其余品牌改动保留）。两项都属登记/一行 diff 级，不阻断。

### 注记

- **I-4**（登记样式一致性，可选）：本轮三处 Gate-2 回写中，P-07 PRD 用了规范的 `v1.0 补记 | 2026-12-22` 更新记录行，而 admin-page（§4.6 `:267`、§8.14.1 `:1023`）与 R26 说明（§1.1 `:33`、§6 `:343`、§7.3 `:372`、§9 `:390`）只在正文就地标注【2026-12-22 Gate 2 W-x】、未在各自 §9/更新记录补一行——就地标注已带日期与出处、可追溯，但与 P-07 及既往「就地修订入更新记录」的惯例不一。可选补齐，不阻断。
- **I-5**（证据时点）：走查截图摄于 2026-12-22 01:18（W-1 文案修复**之前**）——`admin-custom-1280-zh.png` 的官网形态说明句仍是旧两句中的第一句；当前三语 `modeDesc` 新文案以代码与词条表实读为证（`src/locales/*/json:542`、admin-page `:889`）。截图证据对 modeDesc 这一条以代码实读替代，其余截图证据不受影响。
- **I-3（沿袭）**：四册 R26 文档状态列仍为「设计稿（未实现）」，主会话交付收尾统一回填（沿 R25 W-8 口径）。

## 9. 本轮实跑的命令与输出（自查证据，非全量）

| 命令 | 结果 |
|---|---|
| `git status --porcelain` / 全量 `git diff` 逐文件 | 确认改动面与 ask 清单一致；新增文件 20 个 |
| `git diff --stat -- site/ public/CNAME server/lib/privacyNotices.js server/lib/staticSite.js server/package.json server/bun.lock package.json bun.lock server/routes/auth.js` | **空输出**（九处零改动：三处运营资产、staticSite、两把锁与两 package.json、auth.js/STATUS） |
| `grep -rn siteMode server/ --include="*.js"`（排除 test） | 仅 `siteBranding.js`（存储/校验/视图）与 `admin.js`（保存/审计）——无根路径运行时消费点（W-1 声明实证） |
| `grep -n "console\." server/lib/siteBranding.js server/routes/siteBranding.js server/routes/admin.js` | 仅 5xx `console.error` 三处（error 对象，不含请求体/Logo 数据） |
| 词典比对脚本（node：Set 差集） | `admin.siteBranding.*` 43 键 ×3 零差；全词典三语键集互差 0；审计三键三语与 select-pool v1.9 逐字一致 |
| t() 字面键解析脚本（node，5 个品牌面文件） | unresolved = none |
| 决策编号扫描（node，workspace 全部 md） | max D268；D224 之后零断号 |
| 禁用语 grep（UOMDC/已合规/确保合规/符合 PIPL/GDPR/PIPEDA，覆盖 locales + 品牌面 + 后端品牌文件 + .env.example） | 零命中（exit 1） |
| `ls e2e/*.js \| wc -l` | 20 |
| `git diff --stat e2e/admin-areas.e2e.js e2e/mocks.js` + 删除行清单 | +15/−2（两条断言扩为集合）与 +137（纯新增）——无删弱 |
| walk-log 实读（node 抽取 favicon/interactions/console/overflow/appbar 节） | 默认/自定义 favicon 三件套、tabWalk 80 步焦点环、console 均为 mock 字体 ERR_FAILED、overflow=[]、AppBar 逐词 runs 无 overlap |
| 走查截图实读 7 张 | 见 ⑧（4 张第 1 轮已读的复核 + 深色登录壳 + 默认计时台 + 大屏角落 3 张本轮新读） |

**未重跑**（按 ask 口径由脚本轮给定）：全量单测、lint、构建、依赖公告扫描、全量 e2e、界面走查重摄。

## 10. 没验证的内容（第 2 轮沿袭并更新）

- **真实多浏览器与真机**：favicon/theme-color 在真实浏览器标签与移动浏览器 chrome 的表现、PWA 安装名/安装图标与 iOS 主屏快照的真机表现——头壳截图与 DOM 实测不能替代。
- **GitHub Pages 生产环境下的运行时降级**：跨域品牌拉取（`VITE_API_BASE_URL` 拼接）、`/api/site/branding/*` 经 Pages 域名的真实链路、`siteModeAvailable=false` 的线上真实形态——本地 preview 与 mock 不能替代；本轮被明确禁止访问线上站点探测。
- **屏幕阅读器**：品牌行 alt 规则、大屏角落 aria-hidden、焦点环的实际读屏播报未经读屏器验证（DOM 属性实读齐备）。
- **线上部署后的行为**：上线只读核对（匿名出口 default 五字段、logo 404、保存后字段变化）属发版流程，本轮未做。
- **siteMode 的根路径运行时效果**：无消费点（W-1 已登记为后续轮事项），该行为不存在、也就无法验证。
- **到站播报槽窄屏修复的实测数据**：代码注释声称的「768 叠 26px、375 叠 65px」叠加量未在本轮复测（W-4 的裁定依据之一）；≤900px 设备上的实际呈现未在真机验证。
- 备份/还原链路对品牌单例的真库往返（单测以 fake 集合模拟；真库备份轮未跑）。

## 11. 第 2 轮判定

**判定：WARN（无阻断项）**——第 1 轮 W-1/W-2/W-3 处置全部核验闭合；ask 十项 CRITICAL 全过；新增 W-4 一项（登记/一行 diff 级，裁定后即可交付）+ 注记 I-4/I-5，沿袭 I-3。

| 编号 | 内容 | 建议处置 |
|---|---|---|
| W-4 | 计时台到站播报槽 <900px 隐藏（`TimerControlPage.jsx` diff）是本轮工作区内未登记的越界行为变化——不属品牌定制范围、五份设计文档零登记、代码注释所称「走查修复」不在 R26 走查疑点清单内；默认视口 e2e 不受影响 | 二选一：在 timer-console.md + R26 说明补登记（归属本轮交付）；或还原该一处 diff。裁定后本项即闭合 |
| I-4 | admin-page 与 R26 说明的 W-1/W-2/W-3 回写为正文就地标注、无更新记录行（P-07 有规范补记行）——惯例不一，可选补齐 | 可选 |
| I-5 | 走查截图摄于 W-1 文案修复前，modeDesc 一条的截图证据以三语代码与词条表实读替代 | 知悉即可；如需可重摄该一张 |
| I-3 | 四册 R26 文档状态列仍「设计稿」，主会话交付收尾回填 | 沿袭（主会话） |

**CRITICAL 违规：0 项；第 2 轮新增待确认 1 项（W-4，登记级）；注记 2 项 + 沿袭 1 项。无接口契约、数据边界、泄露面、流程次序变化。****
