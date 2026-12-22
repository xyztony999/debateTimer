# Gate 1 验证报告 — 增量轮 R26「站点品牌与部署形态定制」（设计→代码门控）

| 属性 | 值 |
|------|-----|
| 判定 | **WARN**（无阻断项；4 组登记 / 计数 / 渲染级缺陷，按「计数/登记/表述级修订后换人复查」口径处理后可入代码阶段） |
| 检查时间 | 2026-12-21（validation，门控检查员） |
| 检查范围 | 本轮新增或修订的设计产物（历史文档未改动部分不在范围）：架构 BA v1.7 / AA v1.8 / FL v1.10；PRD 新增 P-08 v1.0、P-07 v1.0，增量 P-06 v1.3 / P-04 v1.5 / D-02 v1.4 / S-01 v1.5；API 新增 api-P-08-branding v1.0，增量 P-04 API v1.6 + changelog、P-06 API v1.3 + changelog；三池 enum-pool v1.8 / common-enums v1.7 / select-pool v1.9；交互 admin-page v4.0、新建 global/site-branding v1.0；横切 R26 设计说明 v1.0；workspace/INDEX.md |
| 方法与编号源 | validation skill（ai-project-engine 1.2.1）Gate 1 节；检查项编号以 `payload/rules/engine-rules.md` G1-01~G1-11 为唯一编号源；profile 绑定 debate-timer + react-vite-web（`.claude/settings.json` ACTIVE_PROFILE / ACTIVE_STACKS，栈规则 R1~R6 已加载） |
| 范围界定方法 | `git -c core.quotepath=false diff HEAD -- workspace/...`（16 个修改文件 + 5 个新增路径，419+/127-）逐文件读 diff 与全文；不改任何产物 |
| 判定（第 2 轮复查） | **WARN**（第 1 轮 W-1~W-4 与 I-3 全部核验闭合、G1-05 / G1-11 转 PASS；新增 1 项渲染级 W-5——修订轮自注三行表格拉断；修复三行后即可入代码阶段，详见 §六） |
| 复查时间（第 2 轮） | 2026-12-21（validation，换人复查；第 1 轮发现清单逐项闭合核验 + G1 与 ①~⑧ 全量重跑，非抽样） |
| 判定（第 3 轮复查） | **PASS**（第 2 轮唯一遗留 W-5 三行全部修复并逐行列数复验通过、全表列数扫描无新增拉断行、无新增待确认项；按既定口径进入代码阶段，详见 §七） |
| 复查时间（第 3 轮） | 2026-12-21（validation，换人复查；W-5 闭合核验 + G1-01~G1-11 与 ①~⑧ 全量重跑，非抽样） |

## 一、检查项 ①~⑧ 逐条结论

### ① 需求摘要用户裁定逐条落实 —— PASS

R26 设计说明 §2.1 八条裁定各有落点，落点经实读核实：

1. **两级配置（后台优先 + env 兜底、保存即生效）**：P-08 PRD v1.0 §5.3（P-08-site-branding.md:113-125）、API §4.1.4（api-P-08-branding.md:220-227）、R26 说明 §4（:249-284）；「保存即生效」PRD §5.5（:146）+ admin-page FX-094 词条 `saved`「已保存，立即生效。」（admin-page.md:891,825）；无首次部署向导（PRD §3.2 第 1 条，:55）。
2. **站点名称四处跟随、已保存自定义模板不自动变**：标签 title 与应用内品牌区 site-branding §2 SB02 / §4（site-branding.md:34,62-74）；PWA 安装名两形态均降级为构建期默认（D267，R26 §6 矩阵 :338-339——裁定第 3 条已授权「静态托管下哪些位置能换由设计定并写清」，降级在 P-08 PRD §5.10（:212-213）逐位写明且文案不声称）；邮件品牌字样 P-06 PRD v1.3 §5.5 第 4½ 步（P-06-mail-sending.md:433）+「已保存的自定义模板不做品牌替换」（:433 与 AA v1.8 §2.4.6.1）。
3. **Logo 一张图多处置换、不裁剪、不新增前端依赖、静态托管降级写清**：仅 PNG 三检（PRD §5.1/§5.2 :96-107）、不做服务端裁剪（:108）、零新增依赖（PRD §10 :323、API DA-5/§1.2 :38,26）、降级矩阵 R26 §6 十三呈现位两形态（:330-343）。
4. **对外地址登记与中立化、运营资产不动**：字段与三层关系 PRD §5.4（:127-139）+ API D254（:72）；中立化登记于 P-08 PRD §1（:22）与 AA v1.8 §2.4.8（application-arch.md §2.4.8）——落点清单由代码阶段 grep（D268，R26 §2.3 :204）；运营资产不动 PRD §3.2（:65）。
5. **主色可配、重验对比度与深浅主题**：注入单一 primary（R26 §1.1 D256 :22-31）、对比度三口径浅深两套分别算（D257 :33-41）、深色不足自动提亮下限（:29）、警告不阻止（D235，PRD §5.11 :223）。
6. **范围边界**：隐私说明可配另轮（PRD §3.2 :66）、页脚/关于另轮、范围外十八项（R26 §8 :376-378）。
7. **官网开关与形态判定**：功能归 P-07（D227/D237，P-07 PRD §4 三形态表 :50-58）、Pages 禁用常驻原因句（admin-page FX-091 :822）、进程托管可用、线上不受影响（P-07 PRD §1/§3.2 :20,48）。
8. **两条门控口径**：R26 §2.1 第 6 条（:181）；本轮门控由本报告执行。

### ② 品牌定制设计要素齐全 —— PASS

- **app_settings 单例结构与不变量**：PRD §7 字段表（:271-282）与第二部分六条不变量（:389）；API §4.1.1/INV-1~INV-6（:187-218）两处一致（`_id='site_branding'`、logo `{data,width,height,size}`、数值时间戳）。
- **两级解析与来源显示**：解析次序伪代码 API §4.1.4 与 R26 §4.1 逐字可对；来源三值判定式（R26 §4.2 :280-286）；来源句三态 FX-086（admin-page:817）。
- **env 兜底键与同口径规范化**：D231 三键 `SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL`（+`PUBLIC_ORIGIN` 次级兜底）、Logo 与 siteMode 无 env（R26 §4.3 :288-295）；共用同一校验函数 DA-21（:54），env 非法视同未设置。
- **缓存失效**：DA-12 + §4.1.4 第 4 步（键含 `updatedAt` 与 env 指纹，SAVE/CLEAR 后失效）；PRD §5.7。
- **审计事件概要与五处登记点**：两事件 detail 五键（`nameLength`/`hasLogo`/`color`/`publicBase`/`mode`）——白名单与五校验器 P-04 API v1.6 §4.4.2/§4.4.5（diff 行 66-67）；enum-pool §3.7 两行（机械计数 **35 行**，脚本输出「§3.7 表事件行数 = 35」）；common-enums 消费矩阵 P-04 行 + P-07/P-08 新行（diff）；select-pool SP-12 `brand` 分组位于 `mail` 与 `audit` 之间 + SP-13 恒成功注记（脚本核验均 true）；admin-page §8.14.1 单测行 + select-pool 回填三键（`audit.event.site_branding_*` ×2 + `audit.eventGroup.brand`，select-pool v1.9）；P-04 两册（API v1.6 + PRD v1.5 事件 #31/#32）齐。
- **接口鉴权与门控**：DA-7（requireAuth+requireAdmin、不入 `GATE_EXEMPT`、不限流）；§3.3 权限矩阵含匿名 401 / 非管理员 403 / 门控 `GATE_REQUIRED` 三分支；`server/lib/authGates.js:39` GATE_EXEMPT 现无 `/admin` 条目（实读证实）。
- **匿名出口限流**：per-IP 120/min 两端点共用（DA-8）、429+`Retry-After`、env 可调——enum-pool EP-PROTECT-05 `siteBranding` 行（:481，**该行有表格拆断缺陷，见 W-1**）。
- **上传格式/大小校验与 SVG 风险**：仅 PNG（魔数 8 字节 + IHDR 前 33 字节零依赖）、≤512 KB / ≤2048 px、SVG 整类风险以「只收 PNG」消除（PRD §3.2 :60、§5.2、A1/A2 验证方式）；客户端同检不发请求（FX-088）。
- **清除恢复默认语义**：整份删除、确认、幂等（无记录 200 不写事件 DA-10）、与 `mail_templates`/`mail_smtp` 单例隔离（INV-5）。

### ③ 归属与边界有依据 —— PASS

- 品牌机制归 P-08：AA v1.8 §2.4.8（D224，依据 d1 归类 Q4 + R23 D89 / R25 D171 先例，不并入 P-03/P-06/P-07/D-02 的理由逐条写明）。
- 邮件品牌字样替换落点：D226 → P-06-02 渲染（AA §2.4.6.2）；默认文案所有权仍属 S-01（S-01 PRD v1.5 §5.12 增量条 + P-06 PRD v1.3 §13 D238，R24 D120 边界表述两处一致）；已保存自定义模板不自动改写三处一致。
- 官网形态开关归 P-07：AA §2.4.7 D227 裁定注记（application-arch.md diff :90-91）+ P-07 PRD §8；字段存储归 P-08、取值语义归 P-07 的分工在 P-08 PRD §5.6 / P-07 PRD §5 / D-02 PRD FR-5 三处一致。
- 与 `PUBLIC_ORIGIN` / 发信「站点链接基址」的关系：D254 三层总述（API :72——不是同一字段；发信优先级 linkBase > 生效站点对外地址 > 无；对外地址自身兜底链）+ P-06 API v1.3 §4.1.8 linkBase 行改述与 D202【R26 修订】（diff）+ 管理员签发链接不读本解析（PRD §5.4 :138）。既有部署未设新键时行为逐字节不变，三册口径一致。

### ④ 交互设计 —— PASS（2 条 INFO 级行号漂移）

- **frontend-design 方法与自查**：先方案（R26 §1，v0.1）后规格（两册 PageSpec）；§1.6 对照需求自查七条俗套改动含「改了什么、为什么」（:156-166），自查结论声明无保留俗套项。
- **线框与规格一致**（逐项比对）：五字段行序、96px 1:1 预览、8 枚色票（两处色值清单逐字同）、双色小样三件套、渐变透明度档位（浅 0.12/0.16、深 0.22/0.70）、品牌行字号档（AuthShell subtitle2/24px、AppBar h6/22px、大屏 0.75rem `--dt-muted`/16px）、来源句三态——R26 §1.4 与 admin-page §5.5 / site-branding §4 逐项相符（设计说明更新记录自declared「§1 未改写、实读核对逐项相符」，本门控独立复核成立）。
- **对比度验收口径与深浅主题**：三口径表（R26 §1.1 :35-41）+ FX-090 即时警告 + `brandColor.test.js` 单测计划（默认色 `#1e3a5f`/`#90caf9` 零变化回归——实读 `src/theme.js:59-66` 两令牌在位）。
- **官网开关禁用文案**：常驻一句说明原因、不收 tooltip、无实现词——词条 `modeDisabled` 三语与线框句逐字一致（admin-page:889）。
- **e2e 清单与目录现状**：`ls e2e/*.js` 实数 **18**（17 规格 + mocks.js），与 §8.14.1 清单逐文件对上；「新增 admin-site-branding.e2e.js」为设计稿规划、尚不存在（正确）；逐文件核对引用事实——`e2e/admin-home.e2e.js:203`「the home page asks only the overview aggregate」用例存在；`e2e/admin-areas.e2e.js:100`「each area pulls only its own data」+ `asked.push('registration')`（:112）存在；`e2e/mocks.js` 无任何 branding mock（grep 0 命中）、`authStatus` :14-19、`overviewSummary` :331+、`mailSettingsCurrent` :410-418 与引用相符；`registration-toggle.e2e.js:54-55` goto `/admin/settings` + h1「Site settings」存在；14 份「不改」规格 grep "branding" 全部 0 命中；e2e 断言英文文案逐条与 §5.5 词条 en 列及 `src/locales` 现值相符（`Couldn’t load`/`Try again`/`Please confirm`/`Unsaved changes` 均为 locale 现值）。
- 代码锚点抽验（设计依据的现网事实）：`server/index.js:36` STATIC_DIR、`:223-225` 静态挂载、`:56` express.json 1mb、`:172-186` gallery/privacy 挂载；`server/lib/rateLimits.js:33-55`；`server/lib/mailSettings.js:268` resolveEffectiveMailSettings / `:290` invalidate / `:341` 校验次序 / `:414-428` linkBase；`server/lib/resetTokens.js:105-124` publicLinkBase/isValidPublicOrigin；`server/scripts/backup.js:38` COLLECTIONS 含 `app_settings`；`server/lib/mailTemplates.js:293` 表头跳过字面量 `'Debate Match Timer'`——**全部与实读相符**。前端：`AuthShell.jsx` 品牌行 BrandMark 20px（:105 附近）、`TimerControlPage.jsx:391` BrandMark 22px + xs 隐藏、`AdminLayout.jsx:92-99` 浅色 AppBar `color="primary"`、`TimerDisplayPage.jsx:193` dt-bar 无品牌元素、`display.css` `--dt-*` 变量、`index.html:10-25`（favicon ×2 :10-11、theme-color #1a237e :13、apple-touch-icon :18、`apple-mobile-web-app-title` :22、`<title>辩论赛计时器</title>` :25）、`vite.config.js:11-13/:29+`、`apiClient.js:6` VITE_API_BASE_URL——**实质全部成立**；`document.title` 赋值在 `src/` 递归 grep **零命中**（文档「全代码库当前零处品牌动态化」声明成立）。

### ⑤ 版本、计数与决策编号 —— WARN（W-1/W-3）

- 版本互引机械核对 17 册全部一致（脚本逐册输出 OK）：BA v1.7 / AA v1.8 / FL v1.10 / P-08 PRD v1.0 / P-07 PRD v1.0 / P-08 API v1.0 / P-04 API v1.6 / P-06 API v1.3 / P-04 PRD v1.5 / P-06 PRD v1.3 / D-02 v1.4 / S-01 v1.5 / admin-page v4.0 / site-branding v1.0 / enum-pool v1.8 / common-enums v1.7 / select-pool v1.9。
- 计数：AA 模块标题 **16**、子模块标题 **34**（脚本计数，与「15→16 / 32→34」一致）；FL 菜单表数据行去重 **35**（脚本计数，「34→35」一致）；EP-AUDIT-01 §3.7 表 **35 行**；admin.siteBranding 词条表 **43 行**（与声明总数 43 一致；分项拆解算术错，见 W-3）。
- 决策编号：脚本扫描 R26 全部产物，**D224~D268 无断号**（「未出现的编号：无」）；INDEX 决策索引（INDEX.md:157）已同步 D224~D268 及各册落点映射；无重号（唯一多册「定义式标记」D231 为 R26 §4.3 对 P-08 PRD §13 同一决策的落点注记，非重号）。

### ⑥ 界面文案三语与直白性 —— PASS

- `admin.siteBranding.*` 43 键 × 3 语逐行核验：无空语种、每行 4 列（脚本核验「词条行数 = 43；空语种 = 0」）。
- 实现细节词扫描（env 键名 / `PUBLIC_ORIGIN` / `STATIC_DIR` / base64 / JSON / API / `/api/` / 环境变量 / 数据库 / `siteMode` / EP 编号 / `mailReady` / `requireAuth` 等 19 个模式）：**0 命中**；面向管理员的 env 兜底用「服务器默认配置」表述（`sourceEnv`：「现在使用服务器默认配置。在此保存一份即可覆盖。」）。
- 错误提示给出路：`logoTooLarge`「请压缩后再上传」、`logoTooBig`「请缩小后再上传」、`logoReadFailed`「请重试」、`errColor` 给格式与示例、`errUrl` 给格式与「结尾不要带路径」。
- 禁用态原因句说处境不说实现（`modeDisabled`），与线框、原则 3、R26 §6 矩阵三处逐字一致。
- 禁用语（UOMDC 定位表述、合规结论类）：R26 全部产物 + 三架构册 + INDEX 扫描 **0 命中**。

### ⑦ 接口三段式、既有接口变更摘要、禁改文件 —— PASS

- 五条新路径机械核验全部在册且三段式：`/api/admin/site-branding/<current|save|clear>`、`/api/site/branding/<current|logo>`（脚本逐条 OK；资源连字符、读操作状态词、`clear`/`logo` 取值词的先例依据 D243 已写明）。
- 既有接口变更写变更摘要：P-04 changelog.md v1.6 行 + 逐章对比节（「逐章对比说明（相对 v1.5）」9 行）；P-06 changelog.md v1.3 行（rule_changed、契约零变更）；两 API 册 §6 各有结构化行；S-01/D-01/D-02 API 零变更的声明与 diff 一致（`git status` 无 S-01/D-01/D-02 API 文件改动）。
- 禁改文件核验（本轮执行命令与结果）：`git diff HEAD -- server/lib/privacyNotices.js public/CNAME site/` 输出**为空**；`git status --porcelain server src e2e scripts` **0 行**——本轮全部改动仅在 workspace/ 设计文档（另见 §三 红线）。

### ⑧ 隐私红线与敏感信息 —— PASS

- 不新增设计清单以外个人数据：品牌字段均为站点级配置；`updatedBy` 为管理员用户名（沿注册开关/邮件模板/发信配置既有口径）；审计只记概要五键，负面清单补「Logo 图片数据 + 站点名称全文」（P-04 PRD §3.4 :378）；匿名出口五字段不含来源/更新人/siteMode/env 原值（DA-17）。
- mailReady 语义不变：P-08 API DA-19/D249/§1.5 三处声明「恒 false、S-01 API 契约零变更」；P-06 v1.3 与 S-01 v1.5 均为行为注记/归属注记、无契约变更；`git diff` 无 S-01 API 文件改动——语义一致。
- 密码与令牌类示例：新增文档敏感信息扫描（password/secret/token/key 赋值、AWS AKIA、PEM 头）**0 命中**；域名仅 `example.org`/`example.com`/`debate.example.org`/`smtp.example.com` 占位（`.env` 键名与限流键名为键名登记非凭据）。

## 二、G1-01~G1-11 逐项判定

| 编号 | 检查项 | 判定 | 依据 |
|------|--------|------|------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA v1.8 §2.4.8（P-08-01/P-08-02）↔ P-08 PRD/API 模块编码与子模块划分一致；P-07 形态开关、D-02 FR-5、P-03/P-06 注记与各册一致；架构树 P-08 三行在位（AA diff :139-141）；FL 归组 D229 一致 |
| G1-02 | PRD 覆盖业务场景与角色 | PASS | P-08 PRD 第三部分 G1~G5 5/5、P-07 PRD 5/5（自报，本门控复核角色表、做什么/不做什么、领域对象与关系实际在位）；T1a 被引用关系列全（P-06/P-07/前端/审计/D-02） |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | PASS | 五端点路径/请求体封闭六键/响应字段表/错误码语义表 13 行（含 401/403/404/413/429/500）齐；DA-22 行有未转义竖线的渲染缺陷（W-4），不影响契约内容 |
| G1-04 | 交互设计覆盖页面类型 | PASS | 管理表单（§5.5 FX-085~100）+ 全局组件册（site-branding，非路由页按裁剪声明）；列表/详情不适用均已声明 |
| G1-05 | API 字段与交互规格字段对齐 | PASS | 提交体六键（FX-087）= §4.4.3；读取视图字段集（source/settings.*/hasLogo/logo/logoUrl/siteMode/siteModeAvailable/updatedAt/updatedBy）= §4.4.2；公开五字段 = §4.4.5；e2e 断言字段/文案一致。**例外：admin-page §2 Action 表缺三项新 Action 行（W-2）** |
| G1-06 | 状态机定义完整 | PASS | 两态生命周期（未配置↔已配置）+ 保存整份覆盖 + 恢复默认幂等 + siteMode 非状态迁移声明（API §4.2、PRD §6、P-07 PRD §6 一致） |
| G1-07 | 枚举统一无冲突 | PASS | EP-BRAND-01/02 入池 §3.10（单模块/跨模块分册处理正确，与 EP-IDENT-04 不复用有依据 D247）；EP-AUDIT-01 35 值三册（enum-pool/common-enums/select-pool）+ P-04 两册一致；无重复定义。enum-pool :480-481 表格拆断属登记缺陷（W-1），取值本身无冲突 |
| G1-08 | 接口路径三段式 | PASS | 五条新路径全部 `/api/<域>/<资源>/<操作>`；既有路径未动 |
| G1-09 | 设计文档 changelog 已填写 | PASS | P-04 API changelog v1.6、P-06 API changelog v1.3、新 API §6 v1.0 initial、各 PRD 更新记录、admin-page §9 v4.0、site-branding v1.0 initial、R26 说明 v0.1/v1.0 均在 |
| G1-10 | 状态索引已更新 | PASS | INDEX 阶段状态 D1~D4 行、文档版本表（BA/AA/FL/R26 说明/S-01/D-02/P-08/P-07/站点品牌 API/站点品牌应用层各行）、决策索引 :157 已同步（本轮门控行由本报告追加） |
| G1-11 | 跨阶段模型一致性 | WARN | 领域对象两册一致（PRD 第二部分 ↔ API §4.1）；PageSpec Action ↔ API 接口：**§5.5 消费映射在，但 §2 Action 定义表缺三行且 M2 计数错（W-2）**；e2e 清单与目录一致 |

## 三、发现清单（待修订项；均非阻断）

**W-1 表格行拆断（enum-pool.md:480-481，本轮引入，未随「三处在途缺陷当场修复」修掉）**
`EP-PROTECT-05` 表（表头 7 列，:475）中：`mailTest`【R24 追加】行（:480）丢失末列「来源」（6≠7）；新插入的 `siteBranding`【R26】行（:481）多出第 8 列——mailTest 行的来源列 `P-06 API v1.1 §4.4.6（R24 追加 D161）` 被并到该行且 `|P-06` 无前导空格。核验方式：strip `\|` 后逐行列数统计（verify2.js 输出 :480 cells=6、:481 cells=8）。修复：来源列移回 mailTest 行、siteBranding 行删除多余列。

**W-2 admin-page §2 Action 定义表缺【R26】三行 + M2 计数错（admin-page.md，本轮引入）**
§9 v4.0 更新记录 ③ 与 M2 自检行均声称「§2 新增三项 Action（getSiteBranding / saveSiteBranding / clearSiteBranding）」，但全册检索这三个 Action 名除更新记录/自检行外**零命中**，§2 表仍止于【R25】clearMailSettings（实读 :27-60，表数据行 25 行）；M2 行末「（本册 Action 共十三项）」与实际不符（v1.0 为 13 项，R26 落实后应为 28 项）。G1-11/CT 类登记缺口——语义消费在 §5.5 已写（读取走 BRANDING-CURRENT…），仅表格未落。

**W-3 词条分项计数算术错（admin-page.md:902 与 :1062，本轮引入）**
「卡片头与来源 5 + 字段标签与说明 9 + Logo 控件 10 + 主色与预览 6 + 形态组 5 + 保存/清除/未保存 5 + 校验文案 5」= **45 ≠ 43**（声明总数与实际表行数均为 43，已机械核验）。按实际键分组的正确拆解为 5+9+9+4+5+6+5=43（Logo 控件 9、主色与预览 4、保存/清除/未保存 6）。R24 W-11 同类计数缺陷；两处（§5.5 合计行、§9 v4.0 行）需同改。

**W-4 单元格内竖线未转义（本轮新增 6 行，渲染成多余列）**
按册内惯例应写 `\|` 的位置写了裸 `|`：`P-08-site-branding.md:12`（规划落点行，5≠2）、`:358`（D236 行，4≠3）、`:360`（D240 行，5≠3）；`api-P-08-branding.md:55`（DA-22 行 `updatedAt}|null`，4≠3——同表达式在 :381 已正确转义）；`INDEX.md:206`（R26 D3 更新行 `<current|save|clear>`，5≠2——同册 :72 阶段状态行已正确转义）；`R26 设计说明:245`（C4 行 `ls e2e/*.js | wc -l`，5≠4）。核验：strip `\|` 后列数统计。

**I-1（INFO，非本轮）** 历史遗留同类未转义/列数不齐行：enum-pool.md:469、INDEX.md:221（R24 行）、P-04 API:536（v1.4 行）、admin-page:157（FX-034）/679（FX-064）——不在本轮范围，仅登记备代码阶段顺手清理。

**I-2（INFO）** 行号漂移：R26 §8.14.1 ④「口径同 :553-555 注释惯例」——`mockBaseApi` 现在 :634（R25 收尾新增两份 e2e mock 后漂移）；R26 §1.0 引 `AuthShell.jsx:29-31` 渐变（实际 rgba 在 sx 块内略靠后）。两处均落在册内「行号会漂移，以引文定位」免责口径内，实质事实成立。

**I-3（INFO）** R26 设计说明 :45「是四 个消费面」多一个空格（文字级）。

## 四、核对过程存档（本报告全部结论的执行命令与输出）

- 范围界定：`git -c core.quotepath=false diff HEAD -- workspace/`（三份 diff 文件逐行读：架构 264 行、三池 210 行、api/prd 505 行、INDEX 132 行）。
- 机械核对脚本（临时目录，未入仓）：决策链扫描（D224~D268 无断号、无重号）、17 册版本互引逐册比对、EP-AUDIT-01 表行计数（35）、SP-12 分组顺序核验（brand 在 mail 与 audit 之间）、AA 模块/子模块标题计数（16/34）、FL 菜单去重计数（35）、admin.siteBranding 词条 43 行 × 4 列 × 三语非空、实现细节词 19 模式扫描（0 命中）、禁用语扫描（0 命中）、表格列数全量扫描（strip `\|` 后定位 W-1/W-4，并排除历史行）、e2e 目录 `ls`（18 文件）与逐文件 grep、代码锚点 26 项逐条 sed/行号比对、复用词条三语存在性与现值比对、敏感信息与域名扫描、`git status --porcelain`（禁改文件与代码目录为空）。
- 隐私/CNAME/官网内容：`git diff HEAD -- server/lib/privacyNotices.js public/CNAME site/` 输出为空（检查 ⑦）。

## 五、判定

**WARN** —— 按 2026-12-21 负责人门控口径（R26 §2.1 第 6 条）：非 PASS 项均为计数 / 登记 / 渲染级（W-1 表格拆断、W-2 Action 表缺行与计数、W-3 分项算术、W-4 未转义竖线），不涉及接口契约 / 枚举取值 / 路径结构，不触发「停下等裁定」；按「计数/登记/表述级全部修订后换人复查」处理——修复 W-1~W-4 后由另一会话复查本报告第三节清单即可进入代码阶段（B1）。G1-01~G1-11 中 G1-05 / G1-11 随 W-2 修复后转 PASS，其余全 PASS。

## 六、第 2 轮完整复查（2026-12-21，validation，换人复查）——判定 **WARN**（新增 1 项渲染级 W-5，无阻断）

### 0. 复查口径与范围

- 复查对象：第 1 轮 W-1~W-4 / I-3 修订后的当前工作树（16 个修改文件 + 5 个新增路径，与第 1 轮同一清单；修订轮声明「五册各 +1 注记行、INDEX +1 行、版本号不变」——经 17 册版本重验成立）。
- 方法：对第 1 轮报告 §三 清单逐项闭合核验 + G1-01~G1-11 与 ①~⑧ 机械核对**全部重跑**（非抽样）；检查项编号源不变（`payload/rules/engine-rules.md` G1-01~G1-11）。本轮未改动任何设计产物；只追加本节、文档头两行与 INDEX 门控记录一行。

### 1. 第 1 轮发现逐项闭合核验 —— W-1~W-4、I-3 全部闭合

**W-1 闭合**：EP-PROTECT-05 表（enum-pool.md，表头 :475 七列）逐行列数：`mailTest【R24 追加】` 行（:480）与 `siteBranding【R26】` 行（:481）strip 转义竖线后均 **7 列**，与表头一致；:480 来源列已补回「P-06 API v1.1 §4.4.6（R24 追加 D161）」，:481 为 60 000 ms / 120 次 / `BRANDING_RATE_WINDOW_MS`、来源列归位。取值、窗口、阈值零变更。修订注记行 enum-pool.md:689（v1.8，版本号不变）格式完好（3 列 = 表头）。

**W-2 闭合**：admin-page.md §2 Action 定义表实数 **28 数据行**（:33-:60；:31 为表头行），无重名；【R26】三行各 5 列在位——getSiteBranding（:58，`GET /api/admin/site-branding/current` → P-08 BRANDING-CURRENT）、saveSiteBranding（:59，`POST …/save`，封闭六键、`logo` 为 base64 或省略、`logoRemove` 布尔）、clearSiteBranding（:60，`POST …/clear`，无请求体）；§2 末行（:62）「本册 Action 共 **28 项**（v1.0 13、R20 3、R21 4、R23 1、【R24 追加】1、R25 3、【R26】3）」加总 = 28 ✓；§9 v4.0 行③（:1066）「25→**28**」一致；旧文「本册 Action 共十三项」全册检索 0 命中。三处口径一致。

**W-3 闭合**：§5.5 词条合计行（admin-page.md:905）现作「43 键（卡片头与来源 5 + 字段标签与说明 9 + Logo 控件 9 + 主色与预览 4 + 形态组 5 + 保存 / 清除 / 未保存 6 + 校验文案 5）」= 5+9+9+4+5+6+5 = **43** ✓；§9 v4.0 行⑤（:1066）同式更正 ✓；旧式「5+9+10+6+5+5+5」全册仅存于 :1065 修订注记行内作为被更正值的引用（正确做法）。词条表机械复核维持 43 行 × 4 列 × 三语非空 × 键名唯一（本轮重跑，与第 1 轮一致）。

**W-4 闭合（六处全部）**：`P-08-site-branding.md:12`（规划落点行，strip 后 2 列 = 表头 2 列；`<current\|save\|clear>` 与 `<current\|logo>` 均已转义）、`:358`（D236 行 3 列 = 表头 3 列）、`:360`（D240 行 3 列 = 表头 3 列）；`api-P-08-branding.md:55`（DA-22 行 3 列 = 表头 3 列，`updatedAt}\|null` 已转义）；`INDEX.md` D3 更新行（修订轮在更新记录表顶部插入两行后移至 :208，2 列 = 表头 2 列，两条路径已转义）；`R26 设计说明` §3 C4 行（:245，4 列 = 表头 4 列，`ls e2e/*.js \| wc -l` 已转义）。全量列数扫描（21 份在册文件，strip 转义竖线后逐行与所在表表头比对）：除五处已登记历史行（I-1）与下述 W-5 三行外，其余全部「行 = 表头」。

**I-3 闭合**：R26 设计说明:45「四个消费面」多余空格已删；「四 个」仅存于 :402 修订注记行的引用中。

**I-1 / I-2 按口径维持（本轮不改，登记在案）**：五处历史同类行原样保留——enum-pool.md:469（3≠4）、api-P-04-audit.md:536（4≠5）、admin-page.md:160 与 :682（5≠3；因 W-2 三行插入自 :157/:679 后移 3 行）、INDEX.md:223（4≠2；因第 1 轮门控行与修订轮行插入自 :221 后移 2 行）；I-2 两处行号漂移引用原样保留——admin-page §8.14.1 mocks 行引「口径同 :553-555 注释」（:976、:1027），`mockBaseApi` 实位 e2e/mocks.js:634（本轮实读证实）；R26 说明 :17/:112 引 `AuthShell.jsx:29-31`。实质事实均成立，维持不改符合口径。

### 2. 新发现（第 2 轮）

**W-5 修订轮为登记修复而自加的三行更新记录注记自身表格拉断（本轮修订引入，同类于 W-4；渲染级、无阻断）**

全表列数扫描发现三行第 1 轮不存在的拉断行，恰为修订轮注记行自身：

1. `api-P-08-branding.md:430`（§6 变更记录 v1.0 修订注记行）——strip 后 **6 列 ≠ 表头 5 列**（:428 版本|日期|变更类型|变更说明|目标节）：行内 `logo:{…, updatedAt}|null` 与「转义为 `` `|` ``」两处竖线未转义，且缺第 5 列「目标节」；
2. `P-08-site-branding.md:436`（更新记录 v1.0 修订注记行）——**5 列 ≠ 表头 3 列**（:434 版本|日期|更新说明）：行体带「变更类型」第 4 列（该表无此列）且「转义为 `` `|` ``」竖线未转义；
3. `R26-站点品牌与部署形态定制设计说明.md:402`（更新记录 v1.0 修订注记行）——**5 列 ≠ 表头 3 列**（:400 同为三列）：行体带「变更类型」第 4 列且 `ls e2e/*.js | wc -l` 竖线未转义。

对照：同用途的 admin-page.md:1065 与 enum-pool.md:689 两行注记格式完好——属三册个别笔误而非口径问题。讽刺点：三行内容本身正是在描述「竖线要转义」。修复：各自补转义 `\|`、PRD 与 R26 两行去掉「变更类型」列、API 行补「目标节」列（或按所在表表头重排），改后逐行列数扫描复验即可，无需整轮重查（沿 R23 W-2 / R21 W-4「点验个别行」先例）。

**INFO-4（登记级观察，不判级）**：INDEX 门控记录表（§门控记录（gates））缺第 1 轮 R26 行——第 1 轮门控结果仅登记于更新记录行，未按 R25 三轮先例在 gates 表落行；本轮按 ask「只追加本轮的行」补第 2 轮一行，第 1 轮行是否补登留负责人裁定。另：阶段状态表「Gate 1 门控」行现仍为 R25 第 3 轮口径，未随 R26 更新（同属登记缺口，本轮不代改）。

### 3. G1-01~G1-11 重跑判定（全部本轮重跑）

| 编号 | 检查项 | 判定 | 本轮依据 |
|------|--------|------|----------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA 模块标题机械重数 **16**（`#### 2.x.y`）、子模块 **34**（`##### 2.x.y.z`），P-08 = §2.4.8 + 2.4.8.1/2.4.8.2 在位（:434/:442/:448）；FL 概览行（:11）「16/34」与实数一致 |
| G1-02 | PRD 覆盖场景与角色 | PASS | 第 1 轮结论维持；修订轮对 P-08 PRD 只动三处转义与一行注记、P-07 PRD 零改动（全表列数扫描与词条扫描未见结构变化） |
| G1-03 | API 设计完整 | PASS | 五条路径三段式本轮重验在册；:431 changelog 行转义正确；错误码与字段表结构未动 |
| G1-04 | 交互设计覆盖页面类型 | PASS | 第 1 轮结论维持；admin-page 除 §2 三行与计数外无结构变化、site-branding 零变化 |
| G1-05 | API 字段与交互规格字段对齐 | **PASS（第 1 轮 WARN → 转 PASS）** | W-2 闭合后 §2 三 Action 与 P-08 API BRANDING-CURRENT/SAVE/CLEAR 一一对应（:58-:60 实读）；字段消费（FX-087 六键 = §4.4.3）维持第 1 轮结论 |
| G1-06 | 状态机定义完整 | PASS | 第 1 轮结论维持（两态生命周期、整份覆盖、幂等清除、siteMode 非状态迁移） |
| G1-07 | 枚举统一无冲突 | PASS | EP-AUDIT-01 事件行机械重数 **35**；五登记点逐一重验：enum-pool :546-547 两事件 + :556「现为 35 值」；common-enums :42（35 值）/:50（EP-BRAND-02）/:69-70（P-07/P-08 矩阵行）；select-pool SP-12 :129 分组序「auth registered announce recovery mail **brand** audit」（brand 介于 mail 与 audit）+ :136 回填三键；P-04 API :137（siteMode EP-BRAND-02）/:461-462（两事件与 detail 五键）；P-04 PRD :97-98（#31/#32）+ :100（35 值尾注）；admin-page :1066 ⑤（43 键拆解已随 W-3 更正） |
| G1-08 | 接口路径三段式 | PASS | `/api/admin/site-branding/<current\|save\|clear>` 与 `/api/site/branding/<current\|logo>` 五条本轮重验全部在册三段式 |
| G1-09 | 设计文档 changelog 已填写 | PASS | P-04 changelog v1.6 + 「逐章对比说明（相对 v1.5）」（:29）在册；P-06 changelog v1.3（:5/:7/:8）；P-08 API :431；六册修订注记行在册——其中三行渲染缺陷见 W-5（内容完整，属渲染级） |
| G1-10 | 状态索引已更新 | PASS | INDEX 文档清单 15 处 R26 相关行逐一在册且版本一致（:84 AA v1.8、:85 FL v1.10、:88 R26 说明 v1.0、:93 S-01 v1.5、:98 D-02 v1.4、:102 P-04 v1.5、:104 P-06 v1.3、:105 P-08 v1.0、:106 P-07 v1.0、:128 P-04 API v1.6、:133 P-08 API v1.0、:134 enum-pool v1.8、:135 common-enums v1.7、:145 admin-page v4.0、:148 site-branding v1.0）；阶段状态 D2/D3/D4 行 R26 增量口径在位（:71-:73）；决策索引与 D224~D268 链一致；顶部注记（:12）与 §2.3 补充决策 D267/D268 一致（R26 说明 :8/:177/:179/:185 重验）；门控记录本轮补追加（INFO-4） |
| G1-11 | 跨阶段模型一致性 | **PASS（第 1 轮 WARN → 转 PASS）** | PageSpec Action ↔ API 接口随 W-2 闭合全对齐；e2e 清单与目录重验一致：`ls e2e/*.js \| wc -l` = **18**、mocks.js branding 0 命中（规划中新增属设计稿）、其余 14 份规格 branding 0 命中；引用事实逐条实读相符——admin-home.e2e.js:203 用例在、admin-areas.e2e.js:100 用例 + :112 `asked.push('registration')` 在、registration-toggle.e2e.js:54-55 `goto('/admin/settings')` + h1「Site settings」在、mocks.js:14 `authStatus({ mailReady = true … })`、:331/:410-:418 mailSettingsCurrent 区（:418 `source: 'env'`）；admin-page §8.14.1（:1019）声称 18 文件与实数一致；e2e 断言文案与现值相符（`Couldn’t load`/`Try again`/`Please confirm`/`Unsaved changes` 在 src/locales/en.json 在位，三语键数 753/753/753 相等） |

### 4. ①~⑧ 重跑维持 PASS（要点与新增证据）

- **① 用户裁定八条**：修订轮只动表格与文字、零语义改动，第 1 轮落点全部维持；本轮补验 D267/D268 在 R26 说明 :8/:177/:179 与 §2.3（:185）及 INDEX 顶部注记（:12）四处一致。
- **② 设计要素**：单例结构、两级解析、env 三键、缓存失效、审计概要、鉴权门控、匿名限流、仅 PNG 三检、清除语义全部维持；EP-PROTECT-05 `siteBranding` 行修复后 7 列语义正确（W-1）。
- **③ 归属与边界**：D-02 FR-5 三处（:9 关联行、:22 ⑤ 段、:35 FR-5 条）「存储宿主归本域、校验/解析/出口归 P-08、siteMode 取值语义归 P-07」重验一致；S-01 §5.12（:274）+ 更新记录（:675）D238 归属注记在位；P-06 API D253（:83）与 D202【R26 修订】（:84）链接基址兜底链改述在位。
- **④ 交互设计**：线框一致性与对比度口径维持（第 1 轮逐项比对成立、本轮相关内容零改动）；§8.14.1 e2e 清单与目录重验一致（证据同 G1-11 行）；错误提示给出路重验（logoTooLarge「请压缩后再上传」:874、logoTooBig「请缩小后再上传」:875、logoReadFailed「请重试」:876、errColor 给格式与示例 :851/:896、errUrl 给格式与去尾斜杠 :852）。
- **⑤ 版本、计数、决策编号**：17 册自称版本逐册重验全部一致（修订轮「版本号不变」成立）；AA 16/34、FL 菜单 35 行（34 个唯一名，「全站公告横幅」两章各一行属设计继承）、EP-AUDIT-01 35、词条 43；决策 D224~D268 全链无断号、表行式定义无跨册重号。
- **⑥ 文案三语与直白性**：词条 43×3 重验 0 空语种；词条三语列实现细节词扫描 **0 命中**（FX 规格行的 `siteMode`/`BRANDING-*`/`base64` 等为设计者面规格语与提交体字段名，不属界面文案；env 兜底在界面的表述仍是「服务器默认配置」，admin-page :62 与 :905 区词条维持）；定位表述禁令 0 命中——裸词「UOMDC」的命中均为事实性提法（FL:233 预置赛制列举「UOMDC/BP/奥瑞冈」、select-pool:120 预置文件登记 `uomdc-standard.json`、D-02:16 同前、INDEX 历史门控行的转述），无「遵循/按 UOMDC 赛制」类定位句；合规结论类禁语 0 命中。
- **⑦ 接口三段式、变更摘要、禁改文件**：五路径重验；P-04/P-06 changelog 与逐章对比在册；`git diff HEAD -- server/lib/privacyNotices.js public/CNAME site/` 输出为空、`git status --porcelain -- server src e2e scripts` 0 行（本轮重跑）。
- **⑧ 隐私红线**：mailReady 语义重验——P-08 API :52（DA-19）/:67（D249）/:93 三处「恒 false、S-01 API 契约零变更」在册；敏感信息扫描（password/secret/token 赋值、AKIA、PEM 头）0 命中；审计五键 detail 白名单与负面清单（Logo 图片数据 + 站点名称全文不进审计）在 P-04 PRD :97 与 P-08 API :461 重验在位。

### 5. 核对过程存档（本轮全部结论的执行命令与输出）

- 列数全量扫描：临时脚本（bun，未入仓）以「单反斜杠 + 竖线」为转义口径 strip 后逐行比对所在表表头列数，覆盖 21 份在册 md——定位 W-5 三行与五处 I-1 历史行，其余全部「行 = 表头」。说明：本轮初版扫描正则把转义口径误配为「双反斜杠 + 竖线」，首跑误报 W-4 六处未修复；修正口径后复跑定案，W-4 六处确认全部已转义。
- 计数脚本：AA `#### 2.x.y` = 16、`##### 2.x.y.z` = 34；FL 菜单表数据行 = 35（唯一名 34）；EP-AUDIT-01 事件行 = 35；`admin.siteBranding.*` = 43 行 × 4 列 × 三语非空 × 键唯一；Action 表 28 数据行（:33-:60）无重名。
- 决策链扫描：`D2(2[4-9]|3[0-9]|4[0-9]|5[0-9]|6[0-8])` 全 workspace md 扫描，D224~D268 无缺号；表行式定义（`| D2xx |`）无跨册重定义。
- 版本核对：17 册文档头自称版本逐一与预期表比对，全部 OK。
- 词扫描：词条三语列实现细节词模式 0 命中；定位表述与合规结论类禁语 0 命中（裸词命中逐条人工分类）；敏感信息 5 模式 0 命中。
- e2e 与代码锚点：`ls e2e/*.js | wc -l` = 18；branding 相关 grep（mocks.js 与 14 份不改规格）0 命中；引用用例、选择器、跳转地址与代码锚点 30 余项逐条实读（server/index.js:36/:56/:223、server/lib/authGates.js:39 GATE_EXEMPT 无 `/admin` 条目、rateLimits.js:33-55、mailSettings.js:268/:290、resetTokens.js:105、backup.js:38 集合名单含 `app_settings`、mailTemplates.js:293、src/theme.js:59 `#90caf9` / :65 `#1e3a5f`、`document.title` 在 src/ 递归 0 命中、index.html:10/:13/:22/:25、e2e/mocks.js `mockBaseApi` 实位 :634）。
- locale：src/locales/{en,zh-Hans,fr-CA}.json 键数 753/753/753；四条 e2e 断言文案在 en.json 在位。
- 禁改与越界：`git diff HEAD -- server/lib/privacyNotices.js public/CNAME site/` 空；`git status --porcelain -- server src e2e scripts` 空。

### 6. 判定（第 2 轮）

**WARN** —— 第 1 轮四组修订（W-1~W-4）与 I-3 全部核验闭合，G1-05 / G1-11 随 W-2 闭合转 PASS；I-1 / I-2 按口径维持。新增 **W-5**（修订轮自注三行表格拉断，渲染级、不涉契约内容）与 INFO-4（INDEX 门控记录缺第 1 轮行、阶段状态 Gate 1 行仍为 R25 口径——登记级观察）。按第 1 轮同一负责人口径：**修复 W-5 三行（补转义 / 补列，逐行列数复验）后即可进入代码阶段（B1），无需整轮重查**；INFO-4 的两条是否补登 / 回写由负责人裁定。

## 七、第 3 轮完整复查（2026-12-21，validation，换人复查）——判定 **PASS**（W-5 三行闭合，无新增待确认项）

### 0. 复查口径与范围

- 复查对象：第 2 轮 W-5 三行修订后的当前工作树（`git status --porcelain` 与前两轮同一清单：20 个修改文件 + 6 个新增路径/文件，全部在 workspace/ 与 .claude/，另 .zcode/plans 1 个未跟踪文件）。修订轮声明「三行注记各自补转义 / 补列，版本号不变」。
- 方法：对第 2 轮报告 §2 W-5 三行逐项闭合核验 + 全表列数全量扫描（21 份在册文件）重跑 + G1-01~G1-11 与 ①~⑧ 机械核对**全部重跑**（非抽样）；检查项编号源不变（`payload/rules/engine-rules.md` G1-01~G1-11）。本轮未改动任何设计产物；只追加本节、文档头两行与 INDEX 门控记录一行。

### 1. W-5 三行闭合核验（全部本轮逐行实读 + 列数机械复验）

1. **api-P-08-branding.md:430 闭合**：strip 转义竖线后 **5 列 = 表头 5 列**（:428 `版本|日期|变更类型|变更说明|目标节`）；行内容为 `| v1.0 | 2026-12-21 | copy_changed | 【W-4 就地修订…】§1.3 DA-22 行内返回类型 ` + "`logo:{…, updatedAt}\\|null`" + ` 的竖线转义为 …——表格列数恢复，契约零变更 | §1.3 |`——两处竖线均已转义、**「目标节」列已补（§1.3）**。全文检索该行无残留裸 `|`。
2. **P-08-site-branding.md:436 闭合**：strip 后 **3 列 = 表头 3 列**（:434 `版本|日期|更新说明`）；「变更类型」列已去除，行内「转义为 `` `\|` ``」竖线已转义。
3. **R26-站点品牌与部署形态定制设计说明.md:402 闭合**：strip 后 **3 列 = 表头 3 列**（:400 同为三列）；「变更类型」列已去除，`ls e2e/*.js \| wc -l` 已转义；I-3 的「四 个」仅存于本注记行引用中（正文 :45 已删）。

### 2. 全表列数全量扫描（21 份在册文件，strip `\|` 后逐行与所在表表头比对）

**除 1 处已登记历史行外全部「行 = 表头」**：唯一异常 `INDEX.md:224`（4≠2）即第 1 轮 I-1 登记的历史行——行号随第 2 轮门控行插入自 :223 漂移至 :224（内容实读为「R24 Gate 1 第 5 轮 W-15 与注记 I-16 修订处置完毕」行，含未转义竖线，**非本轮引入**，按口径维持不改）。W-4 六处转义状态维持、W-1 两行（enum-pool.md:480/:481 各 7 列）修复状态维持——本轮扫描均未再报异常。（注：本门控会话在 INDEX 追加第 3 轮门控行后，该历史行再漂移至 :225；追加行本身 5 列与门控表头一致，报告与 INDEX 复扫通过。）

### 3. G1-01~G1-11 重跑判定（全部本轮重跑，机械脚本 + 实读）

| 编号 | 检查项 | 判定 | 本轮依据 |
|------|--------|------|----------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA 模块标题 **16** / 子模块 **34**（脚本重数）；架构树 P-08 三行在位（application-arch.md:513-515）；FL 概览「16 个功能模块、34 个功能子模块」（:11）与实数一致；BA v1.7 零变更登记行（:271）；FL v1.10 更新记录行（:460）与 §2.3.3.4「站点品牌」行（:265-:273）在位 |
| G1-02 | PRD 覆盖业务场景与角色 | PASS | 第 2 轮结论维持：修订轮对 P-08/P-07 PRD 仅动注记行转义与列结构，语义零改动（全表列数扫描未见结构变化）；P-08 PRD 第三部分自报 G/T/N 全过复核成立 |
| G1-03 | API 设计完整 | PASS | 五条路径机械核验全部在册；:430 修复后 §6 结构完好；错误码语义表 17 行（§3.4 :145-166 实读）未动 |
| G1-04 | 交互设计覆盖页面类型 | PASS | admin-page §5.5 FX-085~100 在位；site-branding v1.0 全册零变化（更新记录仅 v1.0 initial 一行，:120-:124 实读） |
| G1-05 | API 字段与交互规格字段对齐 | PASS | FX-087 提交体封闭六键（admin-page:821）= API §4.4.3（:313-:322）；读取视图字段集 = §4.4.2；公开五字段 = §4.4.5；§2 三 Action 行（:58-:60）与 BRANDING 三端点一一对应 |
| G1-06 | 状态机定义完整 | PASS | 两态生命周期 + 整份覆盖 + 幂等清除 + siteMode 非状态迁移声明三册一致（维持） |
| G1-07 | 枚举统一无冲突 | PASS | EP-AUDIT-01 §3.7 表事件行机械重数 **35**（enum-pool.md:513-:547 脚本计数）；EP-BRAND-01/02 入池 §3.10（:629/:642 实读）；EP-PROTECT-05 `siteBranding` 行 7 列维持（:481）；common-enums :42（35 值）/:50（EP-BRAND-02）/:69-70（矩阵行）、select-pool :128-:129（35 选项 + brand 组序）/:136（回填三键）重验在位；决策链扫描无重复定义 |
| G1-08 | 接口路径三段式 | PASS | `/api/admin/site-branding/<current\|save\|clear>` 与 `/api/site/branding/<current\|logo>` 五条脚本重验全部在册三段式 |
| G1-09 | 设计文档 changelog 已填写 | PASS | P-04 changelog v1.6 行（:14）+「逐章对比说明（相对 v1.5）」（:29 起）在册；P-06 changelog v1.3 行（:10）在册；P-08 API §6 v1.0 initial（:431）；六册修订注记行渲染全部完好（W-5 闭合后） |
| G1-10 | 状态索引已更新 | PASS | INDEX 文档清单 15 处 R26 相关行版本逐一一致（:83-:148 实读）；决策索引（:157）含 D224~D268 及各册落点；顶部注记（:12）与 R26 §2.3 D267/D268 一致；门控记录本轮按 ask 追加本轮行（INFO-4 维持：第 1 轮行是否补登留负责人裁定；阶段状态 Gate 1 行 :74 仍为 R25 口径，同留裁定） |
| G1-11 | 跨阶段模型一致性 | PASS | Action 表 **28 数据行**（脚本精确计数 §2 区间；三处口径一致 :62/:1065/M2 :1087）；词条 **43 行 × 4 列 × 三语非空 × 键唯一**（脚本）；locale 三语键 **753/753/753**（脚本）；e2e 目录 **18 文件**、mocks.js 与 14 份「不改」规格 branding **0 命中**（脚本）；引用事实实读——admin-home.e2e.js:203「the home page asks only the overview aggregate」、admin-areas.e2e.js:100 用例 + :112 `asked.push('registration')`、registration-toggle.e2e.js:54-55 `goto('/admin/settings')` + h1「Site settings」、mocks.js:634 `mockBaseApi`（I-2 实读证实）；en.json 断言文案四条在位（grep 12 行命中） |

### 4. ①~⑧ 重跑维持 PASS（要点）

- **① 用户裁定八条**：R26 §2.1 落点表（:176-:183）维持；本轮修订零语义改动，各落点（两级配置、四处跟随与模板不自动变、Logo 三检与降级、对外地址与中立化、主色对比度、范围边界、官网开关、两条门控口径）第 2 轮实读结论全部维持。
- **② 设计要素**：单例结构与六不变量（PRD §7/第二部分 ↔ API §4.1.1/INV-1~INV-6）、两级解析与来源三值（API §4.1.4 ↔ R26 §4.1 逐字可对）、env 三键同口径（DA-21）、缓存失效（DA-12）、审计五处登记点（enum-pool/common-enums/select-pool/admin-page/P-04 两册）逐一重验在位；鉴权门控（DA-7 + `server/lib/authGates.js` 无 `/admin` 条目实读）、匿名限流（EP-PROTECT-05 行 7 列）、仅 PNG 三检、清除恢复默认语义维持。
- **③ 归属与边界**：D-02 FR-5 三处（:9/:22/:35/:101-:108）重验一致；S-01 §5.12（:274）归属注记在位；P-06 D238/DA-24（:144/:85）与 D253/D202【R26 修订】（:83-:84）与 §4.1.8 linkBase 行（:404）重验在位；D254 三层关系（API :72）维持；`backup.js` COLLECTIONS 含 `app_settings` 实位 **:38**（实读证实）。
- **④ 交互设计**：R26 §1.6 自查 **7 行**在位（:156-:166）；线框与规格一致维持（本轮相关内容零改动）；对比度三口径与深浅主题维持（§1.1 :33-:41、FX-090 :824）；禁用态常驻原因三语（modeDisabled :892）与线框（:95）逐字一致维持；e2e 清单与目录现状核对见 G1-11 行（逐文件引用事实本轮重验相符）。
- **⑤ 版本、计数、决策编号**：17 册文档头自称版本与 INDEX 文档清单逐一比对全部一致（脚本）；各册文档头「最后更新 2026-12-21」不早于本轮更新行（GL-001a 维持）；AA 16/34、FL 菜单 35（唯一名 34）、EP-AUDIT-01 35、词条 43、Action 28、locale 753×3 全部脚本重验；决策 D224~D268 **无断号无重号**（脚本）。
- **⑥ 三语文案与直白性**：词条 43×3 非空（脚本修正口径后复验「三语齐 = 43，异常行：无」）；词条三语列实现细节词 19 模式扫描 **0 命中**（脚本）；错误提示给出路维持（logoTooLarge「请压缩后再上传」:874、logoTooBig「请缩小后再上传」:875、logoReadFailed「请重试」:876、errColor 给格式与示例 :896、errUrl 给格式与「结尾不要带路径」:897）；定位表述与合规结论禁语 **0 命中**（脚本）。
- **⑦ 接口三段式、变更摘要、禁改文件**：五路径重验在册；P-04/P-06 changelog 结构化行 + 逐章对比在册；`git diff HEAD -- server/lib/privacyNotices.js public/CNAME site/` 输出**为空**（exit 0）；`git status --porcelain -- server src e2e scripts` **0 行**（本轮重跑）。
- **⑧ 隐私红线**：mailReady 语义重验——P-08 API「恒 false」4 处（DA-19 :52、D249 :67 等）在册、git status 无 S-01 API 文件改动；敏感信息模式扫描 **0 命中**（脚本）；审计概要五键与负面清单（Logo 图片数据 + 站点名称全文不进审计）维持（P-04 PRD :97-:98、P-04 API :461-:462）。

### 5. 核对过程存档（本轮全部结论的执行命令与输出）

- 机械脚本（bun，临时目录 E:\Temp\gate1-r26-r3\verify.js 与 verify2.js，未入仓）：①全表列数扫描——verify.js（21 份在册 md，strip `\|` 后逐行与所在表表头列数比对）唯一异常 INDEX.md:224（已登记历史行行号漂移）；本轮追加 INDEX 门控行后以 verify2.js 复扫 22 份（含本报告），唯一异常为同一历史行漂移位 INDEX.md:225（脚本按已登记口径排除），其余全部「行=表头」，追加行 5 列与门控表头一致；②W-5 三行所在表表头定位与行列数复验（5/3/3 = 表头）；③决策链扫描 D224~D268（无缺号）+ 表行式定义跨册重号（无）；④计数——AA `#### 2.x.y`=16、`##### 2.x.y.z`=34、FL 菜单数据行 35（唯一名 34）、EP-AUDIT-01 事件行 35（awk :513-:547）、`admin.siteBranding.*` 43 行 × 4 列 × 三语非空、Action 表 28 数据行（awk §2 区间）、locale 753×3；⑤17 册版本互引比对（全部 OK）；⑥词条实现细节词 19 模式、定位/合规禁语 4 模式、敏感信息 5 模式（全部 0 命中）；⑦五路径在册核验、mailReady「恒 false」计数；⑧e2e 目录 18 文件、branding grep（mocks 与 14 份规格 0 命中）。
- 实读核验：W-5 三行完整行内容（api:430 补「目标节 §1.3」列、prd:436 与 r26:402 去除「变更类型」列）；INDEX.md:224 历史行内容确认；`server/scripts/backup.js:38` COLLECTIONS；`e2e/mocks.js:634` mockBaseApi；admin-page :62/:1065/:1087 三处 Action 28 口径；R26 §1.6 自查 7 行；site-branding 更新记录仅 initial 一行；enum-pool :475 表头与 :480/:481 两行 7 列。
- git 红线：`git diff HEAD -- server/lib/privacyNotices.js public/CNAME site/` 空；`git status --porcelain -- server src e2e scripts` 空。

### 6. 判定（第 3 轮）

**PASS —— R26 设计门控通过，可进入代码阶段（B1）**。第 2 轮唯一待修复项 W-5 三行全部修复并逐行列数复验闭合；第 1 轮 W-1~W-4 / I-3 闭合状态维持；G1-01~G1-11 与 ①~⑧ 全量重跑无新增待确认项。登记级观察（不判级、留负责人裁定）：I-1 历史行 INDEX.md:224 行号漂移（内容不变，维持不改口径）；INFO-4 两条——INDEX 门控记录缺第 1 轮 R26 行（第 1 轮仅登记于更新记录）、阶段状态表 Gate 1 行（:74）仍为 R25 第 2 轮口径。本轮未改动任何设计产物；只追加本节、文档头两行与 INDEX 门控记录一行。
