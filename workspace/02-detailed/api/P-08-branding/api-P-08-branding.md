# API 设计 — 站点品牌（P-08-branding）

| 属性 | 值 |
|------|-----|
| 版本 | v1.1 |
| 日期 | 2026-12-25 |
| 模块编码 | P-08（平台支撑域；子模块 P-08-01 品牌配置管理、P-08-02 品牌解析与公开出口；文件夹 `P-08-branding`） |
| 状态 | 【R26】D3 增量已发布（2026-12-22，PR #97）；v1.1【R27】已发布（2026-12-26，PR #98）——生效站点对外地址新增一个消费方（S-01 通行密钥），本模块接口与校验零变更 |
| 输入 | P-08 PRD v1.0（含 §5.1 校验、§5.2 Logo、§5.3 两级配置、§5.4 对外地址关系、§5.5 保存与恢复、§5.6 siteMode 字段、§5.7 缓存、§5.8 审计、§5.9 匿名出口、§5.10 注入与降级、§5.12 安全边界、§13 D230~D236/D239~D242）+ AA v1.8 §2.4.8（D224~D226/D228）+ §2.4.7（D227）+ FL v1.10 §2.3.3.4（D229）+ P-07 PRD v1.0（D237）+ P-06 PRD v1.3（D232/D238）；本轮 D3 决策 D243~D255（§1.3 与 §6）；【R27】P-08 PRD v1.1 §5.4（D296）与 S-01 API v1.5 §3.4（D3 决策 D307——本文 DA-23 为其模块落点） |
| 功能类型 | 主数据类（单实例单例管理 + 纯机制解析 + 匿名只读出口；无审批、无导出、无列表筛选；承 P-08 PRD 第三部分完备性检查） |
| 实现索引（规划落点） | `server/lib/siteBranding.js`（新：读取视图/保存校验/生效解析/缓存/Logo PNG 头校验，形态沿 `server/lib/mailSettings.js` 先例）、`server/routes/admin.js` 扩展（三个管理端点）、`server/routes/siteBranding.js`（新路由文件：两个匿名公开端点，`server/index.js` 挂载并接限流器）、`server/lib/rateLimits.js` 扩展（品牌公开限流器）、`server/lib/auditLog.js`（白名单扩两事件与五校验器）、`server/.env.example`（三个兜底键 + 两个限流键）、`src/services/brandingService.js`（新：管理面与公开面读取）、`src/theme.js` 消费（运行时主色，D242）、后台「站点设置」区域扩展（D4）、`src/utils/auditView.js` 增 `brand` 分组；**不新增任何前后端依赖**（Logo 校验读文件头，不用图像库；不用 multipart 解析器） |

> 章节裁剪依据 d3-api 分册裁剪矩阵（主数据类，单聚合根、无子流程）：第 1 章必填；第 2 章不适用；第 3 章必填；第 4 章必填（4.2 简化、4.3 不适用）；第 5 章给出集合与索引清单；第 6 章必填。

## 1. 模块设计概述

### 1.1 业务背景及目标

站点品牌配置（站点名称、Logo、品牌主色、站点对外地址、官网形态开关字段）走「后台配置 + 环境变量兜底」两级模式（负责人裁定 2026-12-21；AA v1.8 D224）：管理员在后台「站点设置」区域改、保存即生效；后台没有配置时回落环境变量；再没有时各呈现面维持内置现状（默认行为与现网逐字节一致）。接口面刻意很小：一份单例配置的读取 / 保存 / 恢复默认三个管理端点，加一组匿名可读的品牌出口（配置 JSON + Logo 字节），再加一组进程内解析函数（供 P-06 渲染与 P-07 形态判定消费）。复杂度在**两级解析与同一口径规范化**（env 映射与保存校验共用同一函数，沿 R25 W-5 教训）、**Logo 的安全收窄**（仅 PNG、存库不落盘、响应只给派生事实）与**形态约束**（官网形态开关只在页面由本进程托管的部署可变更，D237）。

### 1.2 边界说明

| 边界 | 说明 |
|------|------|
| 做什么 | `app_settings` 单例 `_id='site_branding'` 的存储与三个管理端点（读取 / 保存 / 恢复默认）；保存时逐项校验（封闭键集、名称、主色、地址口径、Logo PNG 头与尺寸上限、siteMode 封闭值与静态托管约束）与同一口径规范化；恢复默认（幂等）；匿名品牌出口两端点（配置 JSON、Logo PNG 字节，per-IP 限流）；生效品牌解析进程内函数（供 P-06 渲染、P-07 形态判定与前端消费）+ 进程内缓存（保存 / 恢复即失效）；两个审计事件接入 P-04 写入器 |
| 不做什么 | 不做 Logo 的环境变量兜底与 siteMode 的环境变量兜底（P-08 PRD §5.3，D231）；不做 SVG 与其他图片格式、不做服务端裁剪缩放（D233）；不做品牌配置的版本历史与草稿；不做每用户 / 每页面品牌变体；不做多域名绑定；不提供官网页面内容本身（site/ 三个文件不动，页面规格见 site-home PageSpec v1.4）；不做静态托管形态下的 siteMode 变更（D237——保存拒绝并说明）；公开出口不返回来源、更新人、环境变量原值与存储内部结构；不承担界面品牌区的接入位置清单与词条（D4） |
| 用户类型 | BRANDING-CURRENT / SAVE / CLEAR：管理员；BRANDING-PUBLIC-CURRENT / LOGO：匿名（未登录访客与登录用户同可用，只读）；`resolveSiteBranding()`（进程内）：无用户面（P-06 渲染、P-07 形态判定、后台端点调用） |
| 边界注记 | 「站点设置」区域的表单布局、三语词条、Logo 预览与上传控件由 D4 细化；本档只定接口契约、校验次序、两级解析与限流口径；主色在前端的注入方式与静态托管降级（D242）由前端落点承接，不在 HTTP 契约内 |

### 1.3 设计决策

| # | 决策 | 理由 |
|---|------|------|
| DA-1 | 存储为 `app_settings` 单例 `_id='site_branding'`；文档不存在 = 未配置（生效配置按兜底链解析） | 沿 D-02 DS-1 单文档模式与 P-06 DA-1 单例先例（D230）；不存默认值副本，「默认」只在代码与 env 里 |
| DA-2 | 保存 = 整份覆盖（`updateOne upsert`，无逐项合并）；恢复默认 = 删除文档 | P-08 PRD §5.5（D230）；沿 P-06 DA-2 整份替换先例 |
| DA-3 | 校验次序固定：封闭键集 → siteName → primaryColor → publicBaseUrl → siteMode（含静态托管约束）→ logo（提供时：base64 解码 → PNG 魔数 → IHDR 宽高 → 字节数上限）→ Logo 交叉规则 → 读保存前后台记录 → 内容比较 → 写入 → 缓存失效 → 审计 → 响应；任一步 400、**不写库不写审计** | 沿 P-06 DA-3/DA-18 固定次序先例（D245）；「不合规存不进去」 |
| DA-4 | 错误包络 `{success:false, message}` **无 `code` 字段**；字段级 400 追加可选 `field`（输入键名） | 沿 admin 路由 DA-6 / P-06 DA-9、DA-18 惯例（D-01 API §3.4） |
| DA-5 | Logo **只收 base64（JSON 字段），不做 multipart**：`logo` 缺省或 null = 沿用当前；提供字符串 = 替换；`logoRemove:true` = 移除（与 `logo` 数据互斥，同给 400） | D244；整份保存语义与 MAIL-SET-SAVE 同形；multipart 需新增 body 解析依赖（busboy/multer），违「不新增依赖」门槛；512 KB 原始字节 ≈ 683 KB base64，落在既有 `express.json({limit:'1mb'})`（`server/index.js:56`）之内 |
| DA-6 | Logo 只回派生事实：`hasLogo` + 元数据 `{width, height, size, updatedAt}` + `logoUrl`（API 根下相对路径）；**原始 base64 数据与存储结构永不进任何响应** | P-08 PRD §5.2/§5.12（D233/D240）；预览经 logo 端点取字节 |
| DA-7 | 三个管理端点均 `requireAuth + requireAdmin`、**不入 `GATE_EXEMPT`**、**不限流** | 沿 P-06 DA-21 先例（D246）：保存是一次单文档写入 + 一次文件头读取，没有外部副作用，限流不减少任何威胁面 |
| DA-8 | 匿名出口两端点挂 per-IP 内存滑动窗口限流器（新器 `createSiteBrandingRateLimiter`，默认 60 秒 120 次，env 可调），429 + `Retry-After`（P-02 统一格式） | D246：匿名公开面沿 display/gallery/privacy 先例——每个未登录页面加载都要取一次品牌，必须限流；Logo 单次可达数百 KB，也属应节流的载荷 |
| DA-9 | 「内容没变不写事件」的比较基准是**保存前的后台记录**（六字段生效值 + Logo 沿用结果全同才不写）；此前没有后台记录（来源 env/default）时，首次保存一律写事件 | 沿 P-06 DA-19（D195）同款口径；D255 |
| DA-10 | 恢复默认幂等：文档本就不存在时成功返回读取视图、**不写审计事件** | 沿 P-06 DA-11/DA-20 幂等先例（D241）；幂等重放不产生事件（P-04 §5.2） |
| DA-11 | 审计记概要（nameLength/hasLogo/color/publicBase/mode），**不记 Logo 图片数据与站点名称全文** | 沿 P-04 §3.2「用户内容」负面清单与 P-05 DA-6、P-06 DA-12 先例（D239）；内容全貌以单例文档当前值与 14 天备份为准 |
| DA-12 | 进程内缓存生效配置整份（含来源三值与 siteModeAvailable）；保存 / 恢复成功后整份失效；无多实例（单进程部署） | 沿 P-06 DA-13 与 `resolveEffectiveMailSettings` 缓存形态（`server/lib/mailSettings.js:268-291`）（P-08 PRD §5.7） |
| DA-13 | 时间字段 epoch 毫秒数值、`updatedBy` 存管理员用户名字符串 | 沿 P-05 DA-10 / P-06 DA-14 口径（数值时间戳不入备份日期还原清单） |
| DA-14 | 生效解析为进程内函数 `resolveSiteBranding()`，供管理端点、匿名出口、P-06 渲染（站点名称与对外地址，D232/D238）与 P-07 形态判定（siteMode，D237）调用；非 HTTP | P-08 PRD §5.7；沿 P-06 D140/D198「进程内入口非 HTTP」先例 |
| DA-15 | 官网形态开关的能力判定读 `STATIC_DIR`（`server/index.js:36` 既有读取，进程启动后为常量）：非空 = `siteModeAvailable:true`；空 = `false`。保存时若 `siteModeAvailable===false` 且请求 `siteMode` ≠ 当前生效值 → 400（`field:'siteMode'`）；等于当前值可保存（重述现值不算变更） | D237/D250；形态判据是部署期事实，前端不自行推断；P-07 PRD v1.0 §4 |
| DA-16 | siteMode 默认值恒为 `site`（未配置即官网占根——与现网一致）；无环境变量兜底 | D237；P-07 PRD v1.0 §3.2/§5——开关默认是部署形态的内置事实不是可配项 |
| DA-17 | 管理读取视图与匿名出口是**两个视图**：管理视图（来源、更新时间与人、Logo 元数据、siteModeAvailable）只进管理端点；匿名出口只给五字段最小集（name/color/hasLogo/logoUrl/logoUpdatedAt） | P-08 PRD §5.9（D236）；最小必要——来源与更新人不进公开面 |
| DA-18 | 未配置（来源 `default`）时匿名出口的 `name` / `color` 为 `null`——前端各呈现面维持内置现状，保证默认行为与现网逐字节一致 | P-08 PRD §5.1/§5.9（D234）；零行为变化的默认 |
| DA-19 | 匿名出口是**独立公开端点**，不扩展 S-01 STATUS | D249：① STATUS 的 `mailReady` 语义不变（第二级、本轮恒 false——P-06 PRD §5.9.5），品牌不是邮件可用性的一部分，塞进 STATUS 会耦合两个模块的契约；② STATUS 由 AuthContext 在全部页面（含登录后）拉取，品牌只有匿名 / 品牌面需要，独立端点可单独限流与缓存，不给 STATUS 的每次调用加载荷；③ S-01 API 契约零变更 |
| DA-20 | 对外地址的解析优先级：品牌配置的 `publicBaseUrl`（后台记录）→ `SITE_PUBLIC_URL`（env）→ `PUBLIC_ORIGIN`（env，既有键向后兼容）→ 无（`null`）。发信侧：后台发信记录 `linkBase` 整份最优先（R25 D174 不变）；发信走服务器默认配置时其链接基址 = 本解析结果（D232） | P-08 PRD §5.4；一层站点级登记 + 一层发信级覆盖，职责不重叠 |
| DA-21 | env 映射与保存校验**共用同一规范化与校验函数**（主色 trim+正则+小写、地址同一来源校验）；env 值不合法视同未设置（不告警、不阻塞启动） | 沿 R25 W-5 教训（`server/lib/mailSettings.js:173-208` 的 `buildEnvEffective` 同款口径）；D231 |
| DA-22 | `resolveSiteBranding()` 的进程内契约：`resolveSiteBranding(appSettings) → { source, settings:{siteName, primaryColor, publicBaseUrl}, logo:{width,height,size,updatedAt}\|null, siteMode, siteModeAvailable }`（供 P-06 取 `settings.siteName` 与 `settings.publicBaseUrl`、P-07 取 `siteMode`；不新增轮询） | D198 同款进程内契约先例；缓存见 DA-12 |
| 【R27】DA-23 | 生效站点对外地址新增一个消费方：S-01 通行密钥的适用域与来源由 `resolveSiteBranding()` 解析出的 `settings.publicBaseUrl` 派生（适用域 = 主机名、来源 = 该地址）。本模块**不为此收紧保存校验**——`http://` 或 IP 形式的地址仍可保存，只是这样的地址下通行密钥停用；S-01 也不直接读后台品牌记录与环境变量链 | P-08 PRD v1.1 §5.4（D296）；S-01 API v1.5 §3.4（D37，全局 D307）。沿 R26 D253 的先例：邮件链接基址同样只消费本模块的解析结果 |

**全局决策编号（接续自 D242，本文 DA 列为其模块落点）**：

| # | 决策 |
|---|------|
| D243 | 路径与资源模型：管理面三段式 `/api/admin/site-branding/<current\|save\|clear>`——资源 `site-branding`（单例，连字符沿 `mail-settings` / `password-reset` 先例）、读操作 `current`（状态词，沿 D134/D191 先例）、写操作 `save` / `clear`（「恢复默认」用 `clear` 不用 `reset`——恢复后回到服务器默认配置或内置现状，不是恢复某个内置默认值副本，沿 D191 的 clear/reset 区分）；接口编码 BRANDING-CURRENT / BRANDING-SAVE / BRANDING-CLEAR。公开面三段式 `/api/site/branding/<current\|logo>`——域 `site`（站点级公开面）、资源 `branding`、操作 `current`（状态词）与 `logo`（取该资源当前值，沿 `current` 与 `/api/display/:token/stream` 的资源取值词先例）；接口编码 BRANDING-PUBLIC-CURRENT / BRANDING-PUBLIC-LOGO |
| D244 | Logo 上传形态 = JSON 内 base64 字段，不做 multipart（DA-5）：无需新增 body 解析依赖；整份保存语义与固定校验次序保持；512 KB 原始字节 ≈ 683 KB base64，在既有 1 MB JSON 限制内；超限请求体由 `express.json` 既有 413（`entity.too.large`）承接，不入本模块校验层 |
| D245 | 保存校验次序与字段级 400：封闭六键（`siteName` / `logo` / `logoRemove` / `primaryColor` / `publicBaseUrl` / `siteMode`）→ 名称 → 主色 → 对外地址 → siteMode（封闭值 + 静态托管约束）→ Logo（解码 → 魔数 → IHDR → 上限）→ Logo 交叉规则（`logoRemove:true` 与 `logo` 数据同给 400）→ 比较 → 写入；任一步 400 不写库不写审计；字段级 400 追加可选 `field`，无 `code`（DA-3/DA-4） |
| D246 | 限流：管理三端点不限流（EP-PROTECT-05 不新增——单文档写入无外部副作用，DA-7）；公开两端点新增 per-IP 限流器 `createSiteBrandingRateLimiter`（`BRANDING_RATE_WINDOW_MS` 默认 60_000、`BRANDING_RATE_MAX` 默认 120，沿 `server/lib/rateLimits.js` 既有命名模式与 gallery 120/min 量级），EP-PROTECT-05 增 `siteBranding` 行（D3 入池） |
| D247 | 管理读取视图（DA-17）：`source` 取新枚举 EP-BRAND-01 三值（`admin` / `env` / `default`——「站点默认」= 无后台记录且无 env 值，呈现面维持内置现状；与 EP-IDENT-04 两值不同构，按 common-enums §2 规则 3 差异即新枚举、不入本册跨模块清单）；`settings` 三字段未配置时为 `null`；`logo` 只给元数据；`siteMode` 恒有生效值（默认 `site`）；`siteModeAvailable` 表能力 |
| D248 | 匿名出口契约（DA-18）：`{name, color, hasLogo, logoUrl, logoUpdatedAt}`；`logoUrl` 为 API 根下的固定相对路径 `/api/site/branding/logo`，前端以其 API 基址拼接并附 `?v=<logoUpdatedAt>` 缓存戳（`src/services/apiClient.js:6-11` 的 `VITE_API_BASE_URL` 为拼接基址——跨域 Pages 部署下相对路径必须由前端补全，拼接方式由 D4 落实）；两端点 `Cache-Control: no-cache`（与自托管静态非资产策略一致，`server/lib/staticSite.js` setHeaders 同款）；Logo 响应 `Content-Type: image/png` + `X-Content-Type-Options: nosniff` |
| D249 | 独立公开端点而非扩展现有 STATUS（DA-19）：S-01 STATUS 的 `mailReady` 语义不变（第二级、本轮恒 false——P-06 PRD v1.2 §5.9.5），S-01 API 契约零变更；品牌与邮件可用性是两件事，且匿名出口需要独立的限流与缓存口径 |
| D250 | siteMode 能力判定与禁用语义（DA-15/DA-16）：能力字段 `siteModeAvailable` 随 BRANDING-CURRENT 返回；静态托管形态下变更 siteMode 的保存整份 400 并说明原因，其余品牌字段照常保存（P-08 PRD §5.6）；取值的作用语义归 P-07（根路径占用，D237——P-07 PRD v1.0） |
| D251 | 审计接入：`site_branding_updated`（detail `nameLength` / `hasLogo` / `color` / `publicBase` / `mode`）与 `site_branding_cleared`（无 detail）入 P-04 白名单，EP-AUDIT-01 33→**35**；`FIELD_VALIDATORS` 扩五键（`nameLength` 非负整数、`hasLogo` 布尔、`color` 严格 `#rrggbb`、`publicBase` 复用对外地址来源校验、`mode` 取 EP-BRAND-02）；均恒 success 类（`AUDIT_FAILURE_TYPES` 不扩入）——P-04 API v1.6（D251）为其落点 |
| D252 | 枚举入池（enum-pool.md v1.8）：新组 §3.10 站点品牌（EP-BRAND）【R26】——EP-BRAND-01 `siteBrandingSource`（`admin` / `env` / `default`；单模块消费，不入 common-enums 跨模块清单）、EP-BRAND-02 `siteMode`（`site` / `app`；跨 P-08 / P-07 两模块，入 common-enums v1.7 §3）；EP-AUDIT-01 扩至 35 值；select-pool.md v1.9 SP-12 增 `brand` 分组（两事件三语标签设计稿，词条随 D4 定稿）、SP-13 注记两事件恒成功 |
| D253 | P-06 API v1.3 行为注记（无契约变化）：MAIL-SET 生效配置解析中，来源为服务器默认配置时的链接基址改为**生效站点对外地址**（`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 兜底链，D232）；后台发信记录的 `linkBase` 整份语义不变；`missing` 的 `link_base` 类别判定随兜底链（链上无合法值才算缺）；请求 / 响应 / 路径 / 错误零变更 |
| D254 | 对外地址三层关系总述（写清「谁优先、是否同一字段」）：①「站点对外地址」（品牌配置 `publicBaseUrl`，本档）与「发信链接基址」（`mail_smtp.linkBase`，P-06）**不是同一字段**——前者是站点级登记（对外展示与兜底基址），后者是发信级覆盖；② 发信优先级：后台发信记录的 `linkBase`（整份，最优先）> 生效站点对外地址（服务器默认配置路径的链接基址）> 无（发信按未配置完整处理）；③ 站点对外地址自身的兜底：后台记录 > `SITE_PUBLIC_URL` > `PUBLIC_ORIGIN` > 无 |
| D255 | 幂等与比较基准：BRANDING-SAVE 内容相对保存前的后台记录没变（六字段生效值 + Logo 沿用结果全同）→ 不写 `site_branding_updated`；首次保存一律写；BRANDING-CLEAR 无后台记录时幂等成功不写事件（DA-9/DA-10） |
| 【R27】D307 | 生效站点对外地址新增一个消费方：S-01 通行密钥的适用域与来源由本模块 `resolveSiteBranding()` 的解析结果派生；本模块不为此收紧保存校验，接口与校验契约零变更（模块落点 DA-23，见上表 §1.3 首表） |

### 1.4 领域对象总览

| 对象 | 分类 | 说明 |
|------|------|------|
| 站点品牌配置 | 聚合根（单实例） | `app_settings` 文档 `_id='site_branding'`：siteName、logo（或无）、primaryColor、publicBaseUrl、siteMode、updatedAt、updatedBy；单文档即完整一致性边界 |
| Logo 数据 | 域内对象·值对象 | `{data, width, height, size}`（base64 PNG 与元数据）；整体替换或删除；原始数据不进任何响应 |
| 生效品牌配置 | 域内对象·值对象（读取时派生，不落库） | 后台记录 → env 映射 → 「未设置」三段兜底后的那一份，带来源 `source` 与 `siteModeAvailable`；进程内缓存 |
| 审计事件 | 关联领域对象 | 经 `recordAudit` 写入 `audit_logs`（P-04）；品牌文档不存审计字段 |

### 1.5 上下文映射

| 外部上下文 | 集成关系 | 映射模式 |
|-----------|---------|---------|
| P-06 邮件发送 | 渲染默认文案与内置测试文案时经 `resolveSiteBranding()` 取生效站点名称（D238，P-06 API v1.3 §4.1.8 注记）；发信走服务器默认配置时链接基址取 `settings.publicBaseUrl`（D232/D253） | OHS（本模块提供生效配置读取，不感知邮件业务规则） |
| P-07 官网 | 形态判定经 `resolveSiteBranding()` 取 `siteMode` 与本进程托管事实（D237/D250，P-07 PRD v1.0 §4）；字段的存储与校验归本模块、取值语义归 P-07 | OHS |
| P-04 审计日志 | BRANDING-SAVE / CLEAR 在业务写入成功后调用 `recordAudit`；白名单扩两事件、校验器扩五键（§4.4.7） | 遵奉者 |
| D-02 系统配置 | 存储语义归 D-02（app_settings 单文档模式、备份随集合名单），字段校验与解析归本模块（D-02 PRD v1.4 FR-5） | 遵奉者 |
| D-01 权限与用户治理 | 三个管理端点挂 admin 路由（requireAuth+requireAdmin 整体拦截）；「站点设置」区域呈现归属 D-01 治理面外壳内（区域分组归 D-02 语义，沿 R24 D122）；后台卡片首页摘要**不读品牌配置**（D-01 API 本轮零变更） | 遵奉者 |
| S-01 账号与准入 | 无接口耦合：STATUS `mailReady` 语义不变（第二级、恒 false），品牌出口不经 STATUS（D249）。【R27】通行密钥的适用域与来源取 `resolveSiteBranding()` 解析出的 `settings.publicBaseUrl` 派生——只消费解析结果，不读后台品牌记录与环境变量链；STATUS 新增的 `passkeyReady` 由 S-01 计算，品牌出口仍不经 STATUS | OHS（本模块提供生效配置的读取；R26 时无集成） |
| S-01 登录后门控 | 三个管理端点挂载于门控中间件之后、无放行条目（`server/lib/authGates.js` 现无 `/admin` 条目）；匿名公开端点在 `/api` 门控之外按公开面处理（沿 display/gallery/privacy 先例——门控只作用于登录后的 API，`server/index.js:157` 的挂载点仅拦 `/api` 且公开读端点在各自路由内自管限流，与 privacy 路由同构） | 遵奉者 |
| P-02 接口防护 | 管理三端点无新增限流器（DA-7）；公开两端点新增 `createSiteBrandingRateLimiter`（DA-8，EP-PROTECT-05 增 `siteBranding` 行） | 引用 |
| 备份脚本 | `app_settings` 已在 `COLLECTIONS`（`server/scripts/backup.js:38`）；数值时间戳无需日期复活；无孤儿清洗（不存账号 id——`updatedBy` 为用户名字符串） | 遵奉者 |

## 2. 跨聚合根设计（裁剪：不适用）

单一聚合根（站点品牌配置），无跨聚合根不变量或编排。与 `mail_templates`、`mail_smtp` 两份单例的关系是一条不变量——恢复品牌默认不读写另两份文档（P-08 PRD §5.5，由本模块端点只操作自己的 `_id` 保证，§4.1.3 INV-5）。无跨聚合根编排，本章裁剪。

## 3. 应用/基础设施层设计

### 3.1 接口规范

| 项 | 规范 |
|----|------|
| 管理面前缀与挂载 | `/api/admin`，三端点在 `server/routes/admin.js` 内、`router.use(requireAuth, requireAdmin)` 之后（与 A1~A9、MAIL-SET-* 同位） |
| 公开面前缀与挂载 | `/api/site/branding`，两端点在新路由文件 `server/routes/siteBranding.js`、`server/index.js` 挂载（`app.use('/api/site', createSiteBrandingRateLimiter(), createSiteBrandingRouter(...))`——限流器挂路由前，沿 `/api/gallery`、`/api/privacy` 的挂载先例 `server/index.js:172-186`）；匿名、不挂 requireAuth |
| 路径格式 | 三段式（api-path-rules.md §2 第 2 条）：管理 `/api/admin/site-branding/<current\|save\|clear>`（D243）；公开 `/api/site/branding/<current\|logo>`（D243——`logo` 为「取该资源当前值」的资源取值词，沿 `current` 与 display 流 `stream` 先例） |
| HTTP 方法 | 读 GET，写 POST（清除亦 POST——写操作，沿 P-06 D191 先例） |
| 响应包络 | 成功 `{success:true, data}`；失败 `{success:false, message}`（无 `code`，DA-4）；BRANDING-SAVE 字段级 400 另带可选 `field` |
| 时间戳 | epoch 毫秒整数（`updatedAt` / `logoUpdatedAt`） |
| 标识 | 单例文档 `_id` 固定、不外泄（响应不返回它）；公开出口无标识概念 |

### 3.2 依赖与约束

| 依赖 | 类型 | 约束 |
|------|------|------|
| app_settings 集合（`_id='site_branding'`） | 存储 | 无新增索引（单例文档，默认 `_id` 索引足够，§5.3）；集合已在备份名单（`server/scripts/backup.js:38`） |
| `STATIC_DIR` | 部署事实 | 进程启动常量（`server/index.js:36`），只读——能力判定 DA-15；不新增构建期标记 |
| `isValidPublicOrigin`（`server/lib/resetTokens.js:105-124`） | 组件 | 对外地址校验与归一（管理校验、env 映射、审计 `publicBase` 校验器共用同一函数——DA-21 同一口径） |
| `recordAudit` / `consentOf`（P-04） | 组件 | 白名单扩两事件、校验器扩五键（§4.4.7）；写入失败则请求 500（P-04 PA-6） |
| `requireAuth`、`requireAdmin` | 组件 | `createAuthMiddleware` 提供，`server/index.js` 注入同一实例 |
| 登录后门控中间件 | 组件 | 管理端点无放行条目（DA-7）；公开端点沿公开面处理（§1.5） |
| `express.json({limit:'1mb'})`（`server/index.js:56`） | 既有约束 | Logo base64 ≈ 683 KB 在限制内；超限 413 由既有行为承接（DA-5） |
| 环境变量 `SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL` / `BRANDING_RATE_WINDOW_MS` / `BRANDING_RATE_MAX` | 配置 | 前三个为兜底键（`server/.env.example` 补条目，D231）；后两个为限流键（沿 rateLimits env 命名模式，D246）；既有 `PUBLIC_ORIGIN` 作对外地址次级兜底（键名与语义不变） |

### 3.3 权限模型

| 角色 | BRANDING-CURRENT / SAVE / CLEAR | BRANDING-PUBLIC-CURRENT / LOGO | `resolveSiteBranding()`（进程内） |
|------|--------------------------------|-------------------------------|----------------------------------|
| 管理员 | ✓（读取视图：生效字段 + 来源 + Logo 元数据 + siteModeAvailable） | ✓（五字段最小集 / PNG 字节） | —（非 HTTP） |
| 注册用户 / 计时操作员 | ✗ 403 `Admin access required` | ✓（同访客——品牌全站生效，无需登录态差异） | — |
| 访客 | ✗ 401 `Authentication required` | ✓（per-IP 限流，429 + Retry-After） | — |
| 会话仍有待办步骤 | ✗ 403 `GATE_REQUIRED`（不在放行清单，DA-7） | ✓（公开面不受门控影响） | — |
| P-06 / P-07 调用方 | — | — | ✓（进程内调用） |

数据权限：单例、无行级归属；管理员之外无人可写；公开面只读五字段。`updatedBy` 记录最后保存人，不做归属隔离，且不进公开面。

### 3.4 公共规范

**错误码语义表**（本模块全量；管理面无 `code` 字段，DA-4）：

| HTTP | 触发 | message |
|------|------|---------|
| 400 | BRANDING-SAVE 请求体含六个输入键之外的键（含 `updatedAt` / `updatedBy` / `_id` 等存储字段名） | `Unknown field`（`field` 缺省） |
| 400 | `siteName` 缺失、trim 后空白或超 100 字符（`field:'siteName'`） | `Invalid site name` |
| 400 | `siteName` 含控制字符或换行（`field:'siteName'`） | `Invalid site name` |
| 400 | `primaryColor` 缺失或不是 `#RRGGBB`（`field:'primaryColor'`） | `Invalid brand color` |
| 400 | `publicBaseUrl` 缺失、不是合法来源或带登录信息（`field:'publicBaseUrl'`） | `Invalid site address` |
| 400 | `siteMode` 不在 EP-BRAND-02 内（`field:'siteMode'`） | `Unknown site mode` |
| 400 | 静态托管形态下试图变更 `siteMode`（`field:'siteMode'`） | `Site mode cannot be changed on this deployment` |
| 400 | `logoRemove` 不是布尔（`field:'logoRemove'`） | `Invalid logo remove flag` |
| 400 | `logo` 不是 base64 可解码、或解码后不是 PNG（文件头魔数不符）（`field:'logo'`） | `Logo must be a PNG image` |
| 400 | Logo 原始字节超 512 KB（`field:'logo'`） | `Logo is larger than 512 KB` |
| 400 | Logo 宽或高超 2048 px（IHDR 解析；`field:'logo'`） | `Logo is larger than 2048 pixels` |
| 400 | `logoRemove:true` 且同时提供了 `logo` 数据（`field:'logo'`） | `Remove and replace cannot be combined` |
| 401 | 匿名调用管理端点 | `Authentication required` |
| 403 | 非管理员 | `Admin access required` |
| 403 | 门控未过（全局中间件，仅管理端点） | `Additional steps are required before continuing`（带 `code:'GATE_REQUIRED'` 与 `gates`，中间件自身行为） |
| 404 | 匿名 Logo 端点在未设置 Logo 时 | `Logo not found` |
| 413 | 保存请求体超 1 MB（`express.json` 既有行为，DA-5） | `Payload too large`（框架默认形态） |
| 429 | 公开端点命中 per-IP 限流（siteBranding） | 限流器 JSON body（P-02 统一格式，含 Retry-After） |
| 500 | 数据库异常、Logo 元数据解析异常或审计写入失败 | error.message |

全部校验类 message 的三语界面文案由 D4 定（服务端 message 为英文技术基准，界面不直出——沿 P-06 §3.4 先例）。

**枚举定义**（登记入池 enum-pool.md v1.8，编号如下）：

| 枚举 | 池编号 | 值 |
|------|-----|------|
| siteBrandingSource | EP-BRAND-01（新增，§3.10） | `admin` / `env` / `default`（`default` = 无后台记录且 env 无值——呈现面维持内置现状；与 EP-IDENT-04 两值不同构，不跨模块复用，D247） |
| siteMode | EP-BRAND-02（新增，§3.10） | `site` / `app`（官网形态开关取值；默认 `site`；跨 P-08 / P-07，入 common-enums v1.7 §3） |
| auditEventType（扩值） | EP-AUDIT-01 | 增 `site_branding_updated` / `site_branding_cleared`（33→**35** 值，enum-pool.md v1.8 §3.7） |
| protect key（扩值） | EP-PROTECT-05 | 增 `siteBranding` 行（公开出口 per-IP 限流器键；D246） |
| 配置来源（相关但不复用） | EP-IDENT-04 | `env` / `admin`（发信服务配置与注册开关的来源两值——品牌来源是三值，**不复用**本编号，D247） |

**配置项**：`SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL`（兜底键，D231）；`BRANDING_RATE_WINDOW_MS` / `BRANDING_RATE_MAX`（限流键，默认 60_000 / 120，D246）；既有 `PUBLIC_ORIGIN` 作对外地址次级兜底（键名与取值不变）；常量见 §4.1.6。**不新增密钥**（品牌无敏感值）。

## 4. 聚合根详细设计

### 4.1 领域模型

#### 4.1.1 表结构组合

**app_settings · `_id='site_branding'`**（聚合根存储，单例文档，随集合已有文档并存）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `_id` | string | 恒为 `'site_branding'` | 固定单例标识（D-02 DS-1：非 24-hex，备份往返存活） |
| `siteName` | string | 1–100 字符（trim 后） | 站点名称 |
| `logo` | object 或不存在 | `{data, width, height, size}`；`data` 为 base64 PNG（原始 ≤512 KB）、`width`/`height` ≤2048 | Logo；不存在 = 未设置。**永不以数据形态出现在任何响应**（DA-6） |
| `primaryColor` | string | `#rrggbb`（小写规范化） | 品牌主色 |
| `publicBaseUrl` | string | 合法来源、无结尾斜杠 | 站点对外地址 |
| `siteMode` | string | `site` / `app`（EP-BRAND-02） | 官网形态开关取值（默认 `site`；语义归 P-07，D237/D250） |
| `updatedAt` | number | epoch 毫秒 | 最近保存时间 |
| `updatedBy` | string | 管理员用户名 | 最近保存人 |

#### 4.1.2 领域对象及角色

| 对象 | 角色 | 说明 |
|------|------|------|
| 站点品牌配置 | 聚合根 | 单例文档；整份读写 |
| Logo 数据 | 域内对象·值对象 | 整体替换或删除；`data` 只在保存请求内短暂存在（解码校验后即封存进文档字段）、读取路径不返回 |
| 生效品牌配置 | 域内对象·值对象（派生） | `resolveSiteBranding()` 输出，进程内缓存（DA-12） |
| 审计事件 | 关联领域对象 | P-04 写入器（§4.4.7） |

#### 4.1.3 不变量

| # | 不变量 | 强制点 |
|---|--------|--------|
| INV-1 | 存储记录的 `logo.data` 必是校验通过的 PNG（魔数 + IHDR 已验）的 base64，任何读取路径不把图片数据交给日志、审计或非图片响应 | 保存校验 + 响应构造（DA-6） |
| INV-2 | `siteName` / `primaryColor` / `publicBaseUrl` 恒满足 §3.4 校验（写入前校验；env 值同一函数校验，不合法视同未设置） | `validateSiteBrandingInput()`（§4.4.6） |
| INV-3 | `siteMode` ∈ {site, app}；`siteModeAvailable===false` 时记录内取值不可经保存变更 | 保存交叉规则（DA-15） |
| INV-4 | 数值时间戳；至多一份记录，整份替换不留历史 | DA-2/DA-13 |
| INV-5 | 与 `mail_templates`、`mail_smtp` 互相独立——本模块端点只读写 `_id='site_branding'` | 路由实现约束 |
| INV-6 | 未配置时 `resolveSiteBranding()` 的 `settings` 三字段为 `null`、`siteMode` 为 `site`——默认行为与现网逐字节一致 | 解析函数（DA-18） |

#### 4.1.4 生效解析与缓存（进程内，非 HTTP）

`resolveSiteBranding(appSettings)`（DA-22）解析次序：

1. 后台记录存在（`_id='site_branding'`）→ 生效字段整份取自记录，`source:'admin'`。
2. 无记录 → 按 env 映射：`SITE_NAME`（经名称校验）→ `siteName`；`SITE_PRIMARY_COLOR`（经主色校验+小写）→ `primaryColor`；`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`（次级兜底，同一来源校验）→ `publicBaseUrl`；三者全空 → `source:'default'`、三字段 `null`，否则 `source:'env'`（任一 env 字段有值即为 env——来源是整份属性）。Logo 无 env 兜底；`siteMode` 无 env 兜底（恒 `'site'`）。
3. `siteModeAvailable` = `STATIC_DIR` 非空（进程常量）。
4. 缓存：键含后台记录 `updatedAt`（无记录时为 `'env'` 标记）与 env 指纹（沿 `envFingerprint` 形态，`server/lib/mailSettings.js:247-259`）；SAVE / CLEAR 写库成功后 `invalidateSiteBrandingCache()`（DA-12）。

#### 4.1.5 对外地址的解析与消费（D254 总述的接口落点）

- 本模块解析出的 `settings.publicBaseUrl` 的消费方：匿名出口（经管理读取与公开端点间接呈现为站点地址的事实）、**发信的服务器默认配置路径**（P-06 生效配置解析改读本解析结果——`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 兜底链，D232/D253）。
- 发信侧优先级不变式：后台发信记录的 `linkBase`（整份）> 本模块解析结果 > 无（发信按未配置完整处理，`missing` 含 `link_base`）。管理员签发密码重置链接（D-01 A8）基址规则不变（R23 M-4），不读本模块。
- 「站点对外地址」与「发信链接基址」**不是同一字段**：前者站点级登记（本模块），后者发信级覆盖（P-06-03）；只在「无后台发信记录」这一分支上后者**读取**前者。
- 【R27】第三个消费方：S-01 通行密钥的适用域与来源，由 `settings.publicBaseUrl` 派生（适用域 = 主机名，来源 = 该地址；主机名不能是 IP 地址，来源须 `https` 或 `http://localhost`）。本模块的保存校验**不因此收紧**——`http://` 或 IP 形式的地址仍可保存（邮件链接等用途允许），只是这样的地址下通行密钥停用（S-01 API v1.5 §3.4）。站点对外地址换了主机名，旧域名下添加的通行密钥即不可用——凭据在协议上绑定添加时的域名，它们留在列表里可删除、不自动清除（P-08 PRD v1.1 §5.4）。

#### 4.1.6 业务常量

| 常量 | 值 | 用途 |
|------|-----|------|
| `SITE_BRANDING_DOC_ID` | `'site_branding'` | 单例标识 |
| `SITE_NAME_MAX` / `SITE_NAME_MIN` | 100 / 1 | 名称长度界 |
| `LOGO_MAX_BYTES` | 512 × 1024 | Logo 原始字节上限 |
| `LOGO_MAX_EDGE` | 2048 | Logo 边长上限 |
| `PNG_MAGIC` | `89 50 4E 47 0D 0A 1A 0A` | PNG 文件头魔数（8 字节） |
| `PRIMARY_COLOR_RE` | `/^#[0-9A-Fa-f]{6}$/` | 主色格式 |
| `SITE_MODES` | `['site','app']` | EP-BRAND-02 权威集合 |
| `SITE_MODE_DEFAULT` | `'site'` | 未配置时的形态取值 |

#### 4.1.7 枚举池核对（强制）

本档引用枚举：EP-BRAND-01（新增，enum-pool.md v1.8 §3.10）、EP-BRAND-02（新增，v1.8 §3.10；跨模块入 common-enums v1.7 §3）、EP-AUDIT-01（扩值 33→35，v1.8 §3.7）、EP-PROTECT-05（扩 `siteBranding` 行）、EP-IDENT-04（相关不复用——来源三值差异即新枚举，§3.4 注记）。无重复定义；单模块私有枚举（EP-BRAND-01）只在总册（common-enums §1 规则）。

#### 4.1.8 冗余字段完整性检查

单例无冗余：`updatedBy` 是唯一的非规范化字段（用户名字符串，沿注册开关 / 邮件模板 / 发信配置同口径，账号删除后显示既有用户名快照不追溯匿名化——单管理员场景）；Logo 元数据（width/height/size）是 `data` 的派生缓存、写入时一次计算，接受（读取路径零解码）。

### 4.2 状态模型（简化：无状态机）

品牌配置两态（P-08 PRD §6）：

```
未配置（无文档；source=env 或 default；siteMode 生效值恒 site）
   ──BRANDING-SAVE（校验通过）──→ 已配置（source=admin；保存即生效）
已配置 ──BRANDING-SAVE──→ 已配置（整份覆盖；内容没变不写事件）
已配置 ──BRANDING-CLEAR（确认由界面承担）──→ 未配置（删除文档；幂等）
未配置 ──BRANDING-CLEAR──→ 未配置（幂等，不写事件）
```

`siteMode` 的变更不是状态迁移——它随整份保存；静态托管形态下不可变更（INV-3）。

### 4.3 子流程设计（裁剪：不适用）

无子流程。生效解析（§4.1.4）是读取路径上的纯函数式步骤；保存与恢复默认是聚合根上的直接操作。

### 4.4 接口设计

#### 4.4.1 接口清单

| 编码 | 方法与路径 | 角色 | 限流 | 审计 |
|------|-----------|------|------|------|
| BRANDING-CURRENT | GET `/api/admin/site-branding/current` | 管理员 | 无（DA-7） | 无 |
| BRANDING-SAVE | POST `/api/admin/site-branding/save` | 管理员 | 无（DA-7） | `site_branding_updated`（内容没变不写，DA-9） |
| BRANDING-CLEAR | POST `/api/admin/site-branding/clear` | 管理员 | 无（DA-7） | `site_branding_cleared`（有记录才写，DA-10） |
| BRANDING-PUBLIC-CURRENT | GET `/api/site/branding/current` | 匿名 | per-IP 120/min（DA-8） | 无（读取不审计） |
| BRANDING-PUBLIC-LOGO | GET `/api/site/branding/logo` | 匿名 | 同一限流器（DA-8） | 无 |

服务接口判定：`resolveSiteBranding()` 与 `invalidateSiteBrandingCache()` 为进程内函数（DA-14/DA-22），无工作流回调、无 MQ。

#### 4.4.2 BRANDING-CURRENT — GET /api/admin/site-branding/current

权限：requireAuth + requireAdmin（§3.3）。无请求参数。

响应 200：

| 字段 | 类型 | 说明 |
|------|------|------|
| `source` | string（EP-BRAND-01） | `admin` / `env` / `default` |
| `settings.siteName` | string \| null | 生效站点名称；来源 `default` 时为 `null`（DA-18） |
| `settings.primaryColor` | string \| null | 生效主色 `#rrggbb`；`default` 时 `null` |
| `settings.publicBaseUrl` | string \| null | 生效对外地址；`default` 时 `null` |
| `hasLogo` | boolean | 是否设置 Logo |
| `logo` | object \| null | `{width, height, size, updatedAt}`——元数据；**不含数据本身**（DA-6）；`hasLogo=false` 时 `null` |
| `logoUrl` | string \| null | `/api/site/branding/logo`（API 根下相对路径，管理面预览用；D248） |
| `siteMode` | string（EP-BRAND-02） | 生效形态取值（恒有值；来源 admin 记录或默认 `site`） |
| `siteModeAvailable` | boolean | 本进程托管页面与否（DA-15）；`false` 时界面禁用开关并显示原因（文案 D4） |
| `updatedAt` / `updatedBy` | number / string \| null | 最近保存时间与人；未配置时 `null` |

错误：401 / 403（§3.4）。读取失败 500。

#### 4.4.3 BRANDING-SAVE — POST /api/admin/site-branding/save

权限：requireAuth + requireAdmin。

请求体（JSON，封闭六键，DA-5）：

| 键 | 类型 | 必填 | 说明 |
|----|------|------|------|
| `siteName` | string | 是 | 新站点名称（trim 后 1–100） |
| `primaryColor` | string | 是 | `#RRGGBB`（规范化小写存储） |
| `publicBaseUrl` | string | 是 | 合法来源（去结尾斜杠存储） |
| `siteMode` | string | 是 | `site` / `app`（静态托管形态下只能重述当前值，DA-15） |
| `logo` | string \| null | 否 | 新 Logo 的 base64（原始 ≤512 KB PNG）；缺省或 `null` = 沿用当前 |
| `logoRemove` | boolean | 否 | `true` = 移除 Logo（与 `logo` 数据互斥）；缺省 = 不动 |

校验次序（DA-3，任一步 400 不写库不写审计）：键集（未知键 400 `Unknown field`）→ `siteName` → `primaryColor` → `publicBaseUrl` → `siteMode`（EP-BRAND-02 → 静态托管约束：`siteModeAvailable===false` 且与当前生效值不同 → 400）→ `logoRemove` 类型 → `logo`（解码 → PNG 魔数 → IHDR 宽高 → 字节上限）→ 交叉规则（`logoRemove:true` 且提供 `logo` 数据 → 400）→ 读保存前后台记录 → 比较（DA-9）→ 写入（upsert 整份，`updatedAt`/`updatedBy` 刷新）→ `invalidateSiteBrandingCache()` → 审计（内容有变化时）→ 响应。

响应 200：同 BRANDING-CURRENT 的读取视图（保存后的生效状态，`source:'admin'`）。

错误：字段级 400 见 §3.4（可选 `field`）；401/403/413/500。

#### 4.4.4 BRANDING-CLEAR — POST /api/admin/site-branding/clear

权限：requireAuth + requireAdmin。无请求体。

语义（DA-10）：删除 `_id='site_branding'` 文档 → `invalidateSiteBrandingCache()` → 此前有记录才写 `site_branding_cleared` → 返回恢复后的读取视图。幂等：无记录时同样 200、不写事件。只动品牌配置：`mail_templates` / `mail_smtp` 两份单例不受影响（INV-5）。界面确认由 D4 承担。

响应 200：同 BRANDING-CURRENT（恢复后：env 有值 → `source:'env'`；否则 `source:'default'`）。错误：401/403/500。

#### 4.4.5 BRANDING-PUBLIC-CURRENT — GET /api/site/branding/current

权限：匿名；per-IP 限流（DA-8）。无请求参数。

响应 200：

| 字段 | 类型 | 说明 |
|------|------|------|
| `name` | string \| null | 生效站点名称；来源 `default` 时 `null`（前端维持内置现状，DA-18） |
| `color` | string \| null | 生效主色 `#rrggbb`；`default` 时 `null` |
| `hasLogo` | boolean | 是否设置 Logo |
| `logoUrl` | string \| null | `/api/site/branding/logo`（API 根下相对路径；前端以其 API 基址拼接并附缓存戳，D248）；`hasLogo=false` 时 `null` |
| `logoUpdatedAt` | number \| null | Logo 最近更新时间（缓存戳 `?v=` 的值） |

**不返回**：`source`、`updatedAt`/`updatedBy`、`siteMode`、`siteModeAvailable`、任何 env 原值与存储结构（DA-17）。响应头 `Cache-Control: no-cache`（D248）。

错误：429（限流）、500。

#### 4.4.6 BRANDING-PUBLIC-LOGO — GET /api/site/branding/logo

权限：匿名；同一 per-IP 限流器（DA-8）。

语义：未设置 Logo → 404 `Logo not found`（前端回落内置品牌 SVG）；设置 → PNG 字节流，头 `Content-Type: image/png`、`Cache-Control: no-cache`、`X-Content-Type-Options: nosniff`（D248）。不返回任何 JSON 包络与存储结构。缓存戳由客户端 `?v=` 携带、服务端忽略其值（只用于客户端缓存破坏）。

错误：404 / 429 / 500。

#### 4.4.7 校验规则汇总与审计接入

`validateSiteBrandingInput(body, previous)`（进程内，形态沿 `validateMailSettingsInput`，`server/lib/mailSettings.js:341`）：固定次序（DA-3）返回待写字段与 Logo 处置方式（`logoMode: 'none' | 'new' | 'remove' | 'keep'`——`keep` 为缺省沿用、含首次保存时无 Logo）。比较基准（DA-9）：六字段生效值 + Logo 处置结果全同 → 不写事件；无后台记录时首次保存一律写。

审计接入（P-04 API v1.6 为其落点，D251）：

| 事件 | 调用点 | actor | subject | consent | detail |
|------|--------|-------|---------|---------|--------|
| `site_branding_updated` | BRANDING-SAVE（写入成功后，且内容相对保存前后台记录确有变化——DA-9） | 管理员 | null | `consentOf(admin)` | `{ nameLength, hasLogo, color, publicBase, mode }`（保存后的值：名称 trim 后长度、是否有 Logo、生效主色 `#rrggbb`、生效对外地址 origin、形态取值；**不记 Logo 图片数据与名称全文**——P-04 PRD v1.5 §3.4 负面清单；恒 success） |
| `site_branding_cleared` | BRANDING-CLEAR 且本次调用删除了后台记录（幂等重放不写——DA-10） | 管理员 | null | `consentOf(admin)` | `{}`（恒 success） |

IP 记录沿 P-04 §4.1.4 既有策略（管理员操作按操作者同意状态判定）；写入失败则请求 500（D64）。

#### 4.4.8 服务方法规格（进程内）

| 函数 | 签名 | 消费方 |
|------|------|--------|
| `resolveSiteBranding(appSettings)` | `→ { source, settings:{siteName, primaryColor, publicBaseUrl}, logo:{width,height,size,updatedAt}\|null, siteMode, siteModeAvailable }`（DA-22） | 本档三管理端点、P-06 渲染（`settings.siteName` / `settings.publicBaseUrl`——D238/D232）、P-07 形态判定（`siteMode`——D237）、后台前端经 BRANDING-CURRENT 间接消费；【R27】S-01 通行密钥的适用域与来源派生（`settings.publicBaseUrl`，D307） |
| `invalidateSiteBrandingCache()` | `→ void` | BRANDING-SAVE / CLEAR 写库成功后调用（DA-12） |
| `validateSiteBrandingInput(body, previous)` | `→ { siteName, primaryColor, publicBaseUrl, siteMode, logoMode, logoParsed?, changed }`；失败抛 `SiteBrandingInputError(message, field)`（status 400） | BRANDING-SAVE；env 映射复用其内的同一校验函数（DA-21） |

#### 4.4.9 服务依赖确认

`siteBranding.js` 依赖：`appSettings` 句柄（`server/index.js` 注入，同 mailSettings 形态）、`isValidPublicOrigin`（resetTokens）、`STATIC_DIR`（进程常量）、`recordAudit`/`consentOf`（auditLog）。不依赖 nodemailer、sanitize-html 或任何图像库。

### 4.5 领域事件与集成

- 无 MQ、无 SSE。审计写入不广播；品牌变更的「前端即时跟随」由下次页面加载或前端主动重取实现（拉取节奏由 D4 定，不做服务端推送）。
- 仓储：`appSettings` 集合直访（单例 upsert / deleteOne），与既有模块一致。
- 备份：`_id='site_branding'` 随 `app_settings` 集合走（`COLLECTIONS` 已含）；无孤儿清洗。

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 形态 | 消费方 |
|------|------|--------|
| BRANDING-CURRENT | HTTP（管理员） | 后台「站点设置」区域（admin-page PageSpec，D4） |
| BRANDING-SAVE | HTTP（管理员） | 同上 |
| BRANDING-CLEAR | HTTP（管理员） | 同上 |
| BRANDING-PUBLIC-CURRENT | HTTP（匿名） | 登录页 / 引导页等品牌区、标签页与 favicon 注入（前端消费点清单由 D4 定） |
| BRANDING-PUBLIC-LOGO | HTTP（匿名） | 同上（`logoUrl` 指向） |
| `resolveSiteBranding` | 进程内函数 | P-06 渲染（D238/D232）、P-07 形态判定（D237）、S-01 通行密钥的适用域与来源派生（【R27】，DA-23） |
| `invalidateSiteBrandingCache` | 进程内函数 | 本模块 SAVE / CLEAR |
| `validateSiteBrandingInput` | 进程内函数 | BRANDING-SAVE；env 映射共用其校验函数 |

### 5.2 集合操作清单

| 集合 | 操作 | 位置 |
|------|------|------|
| `app_settings` | `findOne({_id:'site_branding'})` | 解析与管理读取 |
| `app_settings` | `updateOne({_id:'site_branding'}, {$set:...}, {upsert:true})` | BRANDING-SAVE |
| `app_settings` | `deleteOne({_id:'site_branding'})` | BRANDING-CLEAR |

### 5.3 索引

无新增索引（单例文档默认 `_id` 索引足够，沿 P-06 §5.3 先例）。

## 6. 更新记录

**变更类型词汇表**：`initial` 为首次生成；`interface_added`、`field_added`、`enum_added`、`rule_added` 等按引擎分册。

**版本号规则**：`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.1 | 2026-12-25 | rule_added | 【R27】（设计稿、未实现；D3 决策 D307，本文 DA-23 为其模块落点）生效站点对外地址新增一个消费方：S-01 通行密钥的适用域与来源由 `resolveSiteBranding()` 解析出的 `settings.publicBaseUrl` 派生。本模块接口、请求与响应结构、保存校验、缓存、索引**零变更**——不为通行密钥收紧对外地址的保存校验（`http://` 或 IP 形式的地址仍可保存，只是这样的地址下通行密钥停用）；§1.5、§4.1.5、§4.4.8、§5.1 补登消费方 | §1.3、§1.5、§4.1.5、§4.4.8、§5.1 |
| v1.0 | 2026-12-21 | copy_changed | 【W-4 就地修订（Gate 意见，版本号不变）】§1.3 DA-22 行内返回类型 `logo:{…, updatedAt}\|null` 的竖线转义为 `\|`（同文件 §4.4.8 同表达式此前已正确，可作样例）——表格列数恢复，契约零变更 | §1.3 |
| v1.0 | 2026-12-21 | initial | 【R26】（设计稿、未实现；决策 D243~D255，接续自 D242）P-08 首份 API 设计：管理三端点 `/api/admin/site-branding/<current\|save\|clear>`（requireAuth+requireAdmin、不限流、字段级 400 带 `field`、整份覆盖与恢复默认幂等）+ 匿名两端点 `/api/site/branding/<current\|logo>`（per-IP 120/min 新限流器 `siteBranding`、五字段最小集、`Cache-Control: no-cache`、Logo PNG + nosniff、404 回落）；Logo base64 形态不做 multipart（D244）；siteMode 能力判定读 `STATIC_DIR`、静态托管下变更 400（D250）；与 STATUS 的关系（D249——`mailReady` 语义不变恒 false）；对外地址三层优先级（D254）；审计两事件接入（D251，P-04 API v1.6 落点）；枚举 EP-BRAND-01/02 入池 v1.8 §3.10、EP-AUDIT-01 扩 35、EP-PROTECT-05 增 `siteBranding`（D252）；P-06 API v1.3 行为注记（D253——env 链接基址兜底链）。领域模型=站点品牌配置聚合根（单例 `_id='site_branding'`，INV-1~INV-6） | 全文 |

### 模板符合性自检记录（M1~M5）

| # | 自检项 | 结果 |
|---|--------|------|
| M1 | 章节结构完整：第 1 章（1.1~1.5）、第 2 章标注裁剪、第 3 章（3.1~3.4）、第 4 章（4.1~4.5，4.2 简化、4.3 标注不适用）、第 5 章（5.1~5.3）、第 6 章更新记录 | ✅ |
| M2 | 接口路径三段式：`/api/admin/site-branding/<current\|save\|clear>`、`/api/site/branding/<current\|logo>`——新增接口全部三段式（`logo` 为资源取值词，沿 `current`/`stream` 先例，D243 注明） | ✅ |
| M3 | 枚举引用有定义：EP-BRAND-01/02（新增并已登记入池计划 enum-pool.md v1.8 §3.10）、EP-AUDIT-01（扩值 35，v1.8 §3.7）、EP-PROTECT-05（扩 `siteBranding`）、EP-IDENT-04（引用并注明不复用）——无未登记引用；【R27】零新增枚举引用（只是解析结果多一个消费方） | ✅ |
| M4 | 占位符残留 | ✅ 无（🔒 章节无未替换的模板占位标记） |
| M5 | 变更记录：§6 含 v1.1 行（2026-12-25【R27】设计稿）与 v1.0 initial 行 | ✅ |
