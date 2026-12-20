# Gate 2 验证报告 — 代码→交付门控（增量轮 R24：设置与后台分区、邮件模板与注册邮箱验证）

| 属性 | 值 |
|------|-----|
| 检查轮次 | R24 代码阶段 Gate 2（validation，第 1 轮完整复查） |
| 检查时间 | 2026-12-20 |
| 检查人 | 交付检查员（validation 技能，Gate 2 一节） |
| 规则分层 | 引擎机制（validation 技能 Gate 2 清单 + GR 口径）⊕ 激活栈 react-vite-web（`.claude/rules/frontend-rules.md` R1~R6）⊕ 业务 debate-timer（`profiles/debate-timer/profile.yaml` + CLAUDE.md 知识注入） |
| 扫描范围 | ask 列名的后端 20 项、前端 30 项（含 2 个删除文件与 4 个 e2e 新文件）、设计文档 30 项（实现前全部重读）；走查截图 `.zcode-site/r24-walk/shots`（274 张，抽读与本轮疑点相关者） |
| 确定性检查 | 按 ask 约定**未重跑全量**：单测、代码规范、构建、端到端、依赖公告扫描（0 条）、前端零新增依赖均由脚本先行执行并全部通过。本轮执行的是定向脚本比对与逐文件实读（命令与输出在正文逐条给出） |

## 判定：**WARN（无阻断项）**

- CRITICAL 检查项全部通过（10 组专项，见下）。
- 待负责人确认 7 项（W-1~W-7，均为契约边缘输入、文档回写、词条登记与界面裁定级，无数据风险、无泄露面变化）。
- 注记 3 项（I-1~I-3，观察记录）。

---

## 1. 契约（检查 1）——PASS（1 项边缘偏离列 W-1）

逐字段对读五组接口（文档：P-06 API v1.1、S-01 API v1.3、D-01 API v1.3）：

| 接口 | 结论 | 证据 |
|------|------|------|
| MAIL-TPL-CURRENT `GET /api/admin/mail-templates/current` | PASS | 六键固定顺序、`edited`/`subject`/`html`/`updatedAt`(epoch null 兜底)/`updatedBy`/`defaultSubject`/`defaultHtml`/`mailReady` 逐字段一致——`server/routes/admin.js:588-612`、键序 `server/lib/mailTemplates.js:453-455` |
| MAIL-TPL-SAVE `POST …/save` | PASS | 校验次序（键集→主题 1–200→正文 1–65,536→原始输入 {{link}} 计数→净化→落库前 INV-3 复含断言）在 `server/lib/mailTemplates.js:352-380`；`$set templates.<key>` + upsert + 缓存失效 + 审计 `{type,language,subjectLength,bodyLength}`（bodyLength=净化后长度）——`admin.js:618-670`；错误 message 四类逐句一致（`Unknown mail template`/`Invalid template subject`/`Invalid template body`/`Template must contain the {{link}} placeholder`）；400 不写库不写审计有测试（adminMailRoutes.test.js:258） |
| MAIL-TPL-RESET `POST …/reset` | PASS（W-1 例外） | `$unset` + 幂等不写审计（`admin.js:675-714`，DA-11 有测试 :328）；未知 **type** 400 有测试（:342）。**W-1：未知 language 不 400**——见发现清单 |
| MAIL-TEST `POST /api/admin/mail/test` | PASS | 处理顺序 503→400→429→同步 SMTP→审计→响应逐条对齐（`admin.js:723-764`）；503/400 message 逐字一致；投递失败 200 `sent:false`+`reason`=`describeDeliveryError` 摘要；审计 `mail_test_sent` result 可 failure；审计写入失败 500（PA-6）；per-账号限流（`server/lib/rateLimits.js:132-135`，默认 3600000/5，env 可覆盖）；八类测试样例（追加需求 §1.6）逐条有测试（adminMailRoutes.test.js:356-505，含「429 在 503/400 之后才计数」:455） |
| REGISTER 可选 email | PASS | 次序固化：registerEmail 限流（mailReady 且带值才计数）→开关→同意→用户名/口令→EMAIL_FORMAT→用户名查重→**仅查已验证地址**的占用预检→建号随写 emailPending→迁移→审计两条→会话→201→**响应之后**后台投递→投递成功才写 `email_bind_requested`(action=register)——`server/routes/auth.js:224-383`；409 message `This email is already in use` 与 API v1.3 独立措辞一致（:288） |
| EMAIL-VERIFY 免登录 | PASS | 无 requireAuth、按 `emailPending.tokenHash`+未过期定位（无 `_id` 前置）、管道条件更新、E11000→409 `EMAIL_TAKEN`、统一 `LINK_INVALID`、审计 consent=候选所属账号——`auth.js:1147-1225`；部分索引 `server/index.js:125-128`；GATE_EXEMPT (b) 组 `server/lib/authGates.js:66`；响应 `{email, action}` 一致 |
| A1 邮箱状态 | PASS | `emailStatus` 三态读出派生（email→verified、emailPending→pending、否则 unbound）、`emailPendingMasked` 仅 pending 有值、完整地址不出域——`admin.js:45-65`，三态测试 adminOverviewRoutes.test.js:82 |
| A10 总览 | PASS | 七项实时聚合、只读不写审计、announcement 投影 `{revision,text,link,level,publishedAt}`（`routes/announcements.js:160-167` 的 userView，不含 lastAction）、撤下/自动下线读作无公告、来源失败整体 500——`admin.js:171-218`；测试 adminOverviewRoutes.test.js:133/184/201 |
| 错误码/限流/鉴权/门控 | PASS | 三模板端点+MAIL-TEST 均在 `router.use(requireAuth, requireAdmin)` 之后（admin.js:81），GATE_EXEMPT 无任何 `/admin` 条目（authGates.js:39-71 实读）；四端点 401/403 测试 adminMailRoutes.test.js:128-150 |

## 2. 模板与净化（检查 2）——PASS（1 项回写缺失列 W-2）

- **保存与发信同一份净化**：`sanitizeTemplateHtml`（`mailTemplates.js:222-226`）与渲染路径 `renderRecord`（:417-420）用同一个 `SANITIZE_OPTIONS`（:173-214）；哨兵往返两侧一致（SENTINEL_LINK :36）。
- **白名单与设计说明**：35 标签/12 全局属性/a-img-td-th 专属属性/协议表逐项与 R24 §6.1、P-06 API §4.1.6 相同。**W-2 两处增量**：`allowedStyles` 实装 22 项（20 + `border-top` + `padding-top`，:201-209，代码注释说明默认骨架落款线需要）；`allowProtocolRelative: false`（:194，文档未提及协议相对地址）。方向均为收紧/必要，未回写三处文档（R24 §6.1:461、P-06 API §4.1.6:247-249、P-06 PRD:114 仍列 20 项——且 R24 §4.1 骨架源码 :356 本身就用了 `padding-top`/`border-top`，文档内部相抵）。
- **设计说明 §6.4 测试样例**：18 条中 1~16、18 逐条有命名测试（`server/lib/mailTemplates.test.js:81-206`），#17 的保存集成由 validateTemplateInput 全组（:209-257，含「占位符只在被丢弃内容里→拒绝保存」:247-251）与 SAVE 路由测试（adminMailRoutes.test.js:212-296）覆盖；另有大小写/截断变体注入组（:170-206）超出清单。
- **{{link}} 只在服务端发信时替换**：模板存储持字面量（INV-3 断言 :376-378）；渲染第 4 步才换真实链接（:420）；前端仅预览用假地址 `https://link-placeholder.invalid/x`（`src/utils/mailTemplates.js:29`），不产生请求（`<style>a{pointer-events:none}</style>` :116）。测试 #18 哨兵无损往返（mailTemplates.test.js:157-168）。
- **回退路径**：取模板/净化/派生任一步失败→整份放弃用默认重走、不写审计（`mailTemplates.js:437-450`）；测试：库挂掉（:334）、无效正文（:345）、未知语言（:328）、未知类型抛错交调用方（:357）。
- **六份默认模板逐字一致 + 纯文本三语逐字一致**：本轮执行的定向脚本 `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24-mailcopy-check.mjs`（自 R23 §8.2/§8.3 代码块提取三语正文、占位符换测试链接）输出 **36/36 全过**：mailer.js 注册文案 vs R23 文档逐字（6 主题+6 正文）、每份默认模板净化后派生纯文本 vs 同一文档逐字（6）、主题逐字（6）、HTML 含 {{link}/无 {{RESET_LINK}} 字面量/无外部 href（6）。单测同基线钉死（mailTemplates.test.js:53-77，对比源=mailer.js 既有函数）。
- **console 全查**：本轮 8 个后端改动文件共 37 处 console 逐条过目——投递/数据库错误一律 `describeDeliveryError`（auth.js:360/376/938/1020/1096/1114/1222、admin.js:40 redact:true 路径 :762）；register 外层 500 兜底记录原始错误（auth.js:380）但其路径不含邮箱全文（emailPending 无唯一索引、username 唯一键非红线项）；mailTemplates.js/mailer.js 零 console；scripts 的 15 处只涉用户名与目录名（非红线：正文/链接/令牌/邮箱全文/口令均无）。

## 3. 注册邮箱（检查 3）——PASS

- **同意/开放注册/字段校验次序未被改坏**：开关（auth.js:246-250）→同意两条（:254-263）→用户名/口令（:265-272）→EMAIL_FORMAT（:273-276）→查重（:278-282）→占用预检（:287-290）→建号（:295-312）。带邮箱时 registerEmail 限流**先于一切**计数（:234-244，无论占用与否——符合 R24 §9.1）。
- **不填邮箱逐字节兼容**：`mailReady=false` 或留空时 `candidate=null`，请求体无 `email` 键（`src/services/authService.js:53` 的条件展开）、响应同为 `sessionUser`（auth.js:343-344）；e2e 断言请求体键集（e2e/registration-email.e2e.js:84-102 「no email key in the request」）与后端测试（authPasswordRoutes.test.js:1299 「without an email nothing changes」）双向钉死。
- **响应之后发信**：`res.status(201).json` 在 :344，`deliverInBackground` 在 :351-378；测试 :1332（candidate stored, session response unchanged, verification mail delivered after the response）；投递失败→脱敏日志、不写事件、不回滚（:359-363）。
- **免登录令牌归属与失效**：按 tokenHash+未过期定位无 `_id` 前置（:1157-1160）；24h 过期惰性清除（:1163-1166、:1200-1203）；完成即转正清除；重新发起覆盖即作废（EMAIL-REQUEST-VERIFICATION `$set emailPending` 既有逻辑）；口令重置完成连带清除（既有 `$unset` 组合，:993）。注册来源判定读审计尾行 `action:'register'`（:1128-1141，候选子文档不带来源字段——与 S-01 §1.4「来源记审计」一致；审计停用或投递失败时回落 `bind`，代码注释已登记，列 I-3）。
- **限流**：per-IP 既有 register 键 + per-归一化邮箱 registerEmail 键（rateLimits.js:119-123，默认 5/h）；EMAIL-VERIFY 不限流（无 limiter，契约一致）；M-3 同款「五次 409 烧配额第六次 429」测试在案（authPasswordRoutes.test.js:1025）。
- **占用提示与泄露面**：409 独立 message + 前端两条出路文案（`auth.emailTakenError`，LoginPage.jsx:142-145；e2e :127「both ways out」）；预检只查 `email.address`，待验证候选互不阻塞（测试 :1446 双分支）。
- **审计事件**：`registered`+`privacy_consented`（consent=consented，:322-339）→后台 `email_bind_requested`（detail `{action:'register', maskedAddress}`，:364-372）；完成 `email_bind_completed`（consent=候选所属账号，:1209-1217）。与 P-04 API §4.4.5 两行逐项一致。
- **唯一索引冲突**：E11000→409、候选保留（:1187-1196）；竞态测试 :1247。

## 4. 网址与守卫（检查 4）——PASS

- `/settings` 默认落「赛制模板」栏（`src/settings/tabs.js:17-29` 兜底 index 0）、三栏三网址（:5-9）；`?ownerId=`/`?name=` 只落赛制模板栏并自动切换（SettingsPage.jsx:58-63；`carriesTemplateDeepLink` tabs.js:35-37）；e2e：settings-tabs.e2e.js:42（默认栏）、admin-deeplink.e2e.js:80-99（本人无横幅+预选、他人横幅保留、**落在别的栏也自动切回并保留参数**——补齐了迁移清单要求的 FX-15d 断言）。
- `/admin` 七网址 + 六子区域：`src/components/admin/navItems.js:5-13` 与 App.jsx:107-122 布局路由逐条一致；`/admin` 原地变总览不重定向（App.jsx:105-106 注记 + security.e2e.js:657-659 断言 URL `/admin$` 与总览「12 in total」）。
- 非管理员送回：ProtectedRoute adminOnly 包裹整个布局（App.jsx:110）；e2e admin-areas.e2e.js:163「a plain user is sent away from every admin URL」。
- 手机抽屉：<md temporary Drawer + 汉堡（AdminLayout.jsx:54、:214-221、:238-250），关闭后焦点回汉堡（:84-88）；e2e :176 + 截图 drawer-open/drawer-esc。
- 键盘与焦点：导航为可聚焦链接 + `aria-current="page"`（:119-133）；设置页切栏后焦点落栏标题（SettingsPage.jsx:131）；走查 kb-admin-*/kb-settings-* 键盘逐步截图在案（未逐张复核，走查员已走通）。
- 未保存改动：设置页跨栏保留（editor 状态在 Tabs 之上，SettingsPage.jsx:65 + App.jsx:10-11 注记）+ 离页确认 + beforeunload 兜底（:81-107）；后台编辑视图经 UnsavedGuardProvider 挂到导航/返回计时台/退出三个出口（AdminLayout.jsx:41、:123-131、:179-190、:264-270；MailArea.jsx:403-406）；两处均有 e2e（settings-tabs :82/:96、mail-templates :208）。

## 5. 预览安全（检查 5）——PASS

- iframe `sandbox=""`（全限制、无 allow-scripts）+ `srcDoc` 注入——`src/components/admin/MailArea.jsx:508-516`；全仓 changed 前端文件无 `dangerouslySetInnerHTML`（grep 零命中）；未保存的编辑内容只进 iframe 文档（useMailTemplateEditor.js:70-83 previewDocument 仅喂 srcDoc）。
- e2e 钉死：mail-templates.e2e.js:90「the preview is a sandboxed iframe fed by the edited text, never the page document」。
- 预览中 {{link}} 为不可点占位条（utils/mailTemplates.js:109-158，链接指向假地址 + pointer-events:none），截图 mail-edit-default-zh-Hans-1280 可见。

## 6. 前端（检查 6）——PASS（词条登记缺口列 W-3）

- **三份词典键集合一致**：定向脚本 `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24-locale-check.mjs` 输出 `zh=684 en=684 fr=684`，两两差集为空；改动的 22 个前端文件中全部字面量 `t('…')` 键可解析（唯一标记项 `settings.pidStation_` 为动态拼接键 `'settings.pidStation_' + type`（TemplatesTab.jsx:654），三个后缀 auto/interchange/normal 均在 zh-Hans.json:213-215）。
- **逐状态核对（含邮件通道未启用）**：注册页邮箱栏仅 `mode==='register' && status.mailReady===true`（LoginPage.jsx:252）；后台邮件区域未启用→横幅恒显+表单不渲染（MailArea.jsx:119-123、:226-230）；总览第四行未启用灰字（OverviewArea.jsx:126-135）；`admin.mail.channelOn/Off` 与总览/邮件区域同一对词（D117）。e2e registration-email :105、admin-areas :196 分别钉死两态。
- **审计视图收录新事件**：`src/utils/auditView.js` 增 mail 组三事件（diff 实读：`{ id: 'mail', types: ['mail_template_updated','mail_template_reset','mail_test_sent'] }`），与 EP-AUDIT-01 31 值、SP-12 八组一致。
- **文案口径**：admin.mail.* / admin.overview.* / settings.* 实读未见实现细节词（无 env 键名、无「UOMDC」类表述、无合规结论式措辞）；禁用语两扫由确定性脚本先行执行零命中，本轮未重跑。

## 7. 端到端测试（检查 7）——PASS

- **迁移清单（R24 §11.2）逐项落实**（逐文件实读）：account-admin.e2e.js:44 `/settings/account`、:77 `/admin/<area>`；announcements.e2e.js:47 `/admin/announcements`、:78 `/settings/account`；registration-toggle.e2e.js:54 `/admin/settings`；admin-deeplink.e2e.js:80-99 三例（含新增「深链自动切到赛制模板栏」）；security.e2e.js:657-659；password-recovery.e2e.js:357-450 verify-email 五例按 §5.4 新状态机重写（登录自动完成、死链+注册来源小字恒显、**未登录直接完成不绕登录页**、未登录死链同卡+去登录、地址被占 takenNote）——原「未登录被送登录」例已按规格整例改写；mocks.js:11/14/327-339/353-365/407-408（overview/summary、mail/test 三态、mail-templates/current、authStatus mailReady 覆写）。未发现删弱断言；原「邮箱状态」用例改按新结构断言。
- **新增用例覆盖面**：settings-tabs 5 例（三栏网址/默认栏/切换/未保存跨栏保留/离开确认/保存后自由离开）；admin-areas 7 例（七区域导航与网址、总览逐行、**各区域只拉自己的数据**、普通用户全网址被送回、抽屉、邮件区域关/开两态+测试发送）；mail-templates 8 例（列表+?edit=、已修改标记、**沙箱预览不进页面文档**、缺 {{link}} 与超长主题、保存回填净化结果并提示、恢复默认、未保存拦截、失效参数回列表）；registration-email 5 例（带邮箱注册请求体逐键断言、空邮箱无 email 键、未启用页面如旧、409 两条出路、格式错误）。注册来源完成的令牌链路由单测钉死（authPasswordRoutes.test.js:1556「the token from the sign-up mail completes anonymously and names the register source」、:1616 换 bind 分支）。

## 8. 文档同步（检查 8）——PASS（W-2/W-3 两处缺口 + I-1）

- INDEX 文档清单版本与文件头逐一吻合（11 处抽验：BA v1.5/AA v1.6/FL v1.8/P-06 PRD v1.1/P-06 API v1.1/S-01 API v1.3/D-01 v1.3/P-04 PRD v1.3/enum-pool v1.6/common-enums v1.5/select-pool v1.6；交互五册与 R24 两册在文档重读时逐一核对头表）。
- 实现偏离设计的**已回写**项：admin-page §4.9/§4.10 的 5 个代码阶段补记键与注记在案（:460-465、:529、:562，与本轮 ask 的改动说明一致）；横幅白名单四条正则与横幅册 v1.1 §1.2 一致（src/utils/announcement.js:18-23）。
- **未回写**：W-2（净化白名单两处增量）、W-3（4 个编辑控件键未入词条表，连带计数声明 67/71 与实测差 4）。
- 部署文档：本轮无必配配置变化（R24 §13「没有新的环境变量」成立；限流 env 均有默认值）；I-1 指出 deploy/baota/README.md:152 的限流清单未列两个新可选变量，属文字级完备性。

## 9. 依赖（检查 9）——PASS

- 后端唯一新增依赖 `sanitize-html ^2.19.0`（server/package.json dependencies；bun.lock:182 解析 2.19.0，依赖树 escape-string-regexp/htmlparser2/is-plain-object/launder/postcss 纯 JS 包，与 P-06 API §6.3 论证一致）；公告扫描 0 条由脚本先行执行（parse5 回退方案未触发）。
- 前端 package.json 依赖清单与 R23 发版态一致，零新增（实读 dependencies 块）。

## 10. 隐私边界（检查 10）——PASS

- `server/lib/privacyNotices.js`：`git diff -- server/lib/privacyNotices.js` 与 `git diff HEAD --stat -- server/lib/privacyNotices.js` 均零输出（开场与收尾各执行一次）；版本常量未动。
- 本轮新增个人数据均在设计清单内：注册路径的 `emailPending` 候选（S-01 PRD §5.14/§7）、审计 `maskedAddress`（R24 §9.5）、A1 投影 `emailPendingMasked`（DA-14，脱敏）；无清单外字段（users 子文档结构未扩、无新集合、无新 localStorage 键——改动的 settings/admin/Login/EmailVerify 文件 grep 零命中新 setItem）。
- 邮件通道启用条件未变：`isMailReady` 三键判定原样（mailer.js:123-134）；.env.example 新增两行仅为限流可选参数（:81-85），SMTP 注释块未改。

## 走查疑点复核（ask 附 4 项，本人看图 + 代码）

| # | 疑点 | 复核结论 | 证据 |
|---|------|---------|------|
| 1 | 邮件编辑视图上下仍渲染通道状态块与找回密码说明块，线框 §1.4⑥ 只画编辑卡 | 属实。实现有意在编辑态保留区域上下文（AreaHead+横幅+通道状态+编辑卡+说明卡无条件按序渲染），规格未明文要求编辑态隐藏其余两块；作为区域上下文可用的判断成立，**是否偏离规格请负责人裁定**（W-4） | 截图 mail-edit-default-zh-Hans-1280；src/components/admin/MailArea.jsx:116-162 |
| 2 | 1280 下后台各区域内容约 690px，与 FX-005「maxWidth 1200」不符 | 部分属实、表述过宽。内容容器确为 1200（AdminLayout.jsx:279，1280 减 220 导航后实宽约 1010，邮件区域卡片截图量得与此相符）；**总览区域**内容另有内层 720px 读数栈（OverviewArea.jsx:84，截图量得分隔线宽约 720px——走查的 690 接近此值）。720 内层收窄是规格未登记的实现取舍，观感符合「值班看板」设计意图，是否按 1200 放开或回写规格请负责人裁定（W-5） | 截图 admin-overview-zh-Hans-1280、admin-mail-zh-Hans-1280 |
| 3 | 设置页 AppBar 在 375 折两行、后台同宽单行 | 属实。设置页 Toolbar `flexWrap:'wrap'`（SettingsPage.jsx:152），后台无 wrap（AdminLayout.jsx:237）；两处均可用，规格未规定窄屏 AppBar 行数，是否统一请负责人裁定（W-6） | 截图 settings-timer-zh-Hans-375 vs admin-mail-zh-Hans-375 |
| 4 | 同意勾选「隐私说明」四字看不出链接样式 | 属实。链接真实可点（MUI Link component="button" 打开说明弹窗），但静止态无下划线（`underline="hover"`）且未设主色，与正文同色同重——辨识度不足的判断成立。该实现为 R20 既有（非本轮新增），是否加常显下划线/主色请负责人裁定（W-7） | src/LoginPage.jsx:299-312（Link 定义）、:189（splitConsentLabel）；截图 register-mail-on-zh-Hans-375 |

## 发现清单

### 待确认（WARN，无阻断项）

| # | 发现 | 建议 |
|---|------|------|
| W-1 | **MAIL-TPL-RESET 对非法 language 返回 200 而非契约的 400**：`defaultTemplate` 对未知语言回退 en 不抛错（mailTemplates.js:163-168），RESET 路由只经它校验（admin.js:679），`POST /api/admin/mail-templates/reset {type:'password_reset', language:'de'}` 得 200+en 默认全文；P-06 API §4.4.2（SAVE 与 RESET 共用键校验）与 §4.4.8 明确 400 `Unknown mail template`。SAVE 侧无此问题（validateTemplateInput :355-357 查集合）；未知 type 的 RESET 已正确 400（测试 :342 只覆盖 type）。无数据风险（存储键不可能含非法语言，$unset 为空操作）、 shipped UI 不可触发 | RESET 入口补一次语言集合校验（一行）；补一例 400 测试 |
| W-2 | **净化白名单两处实现增量未回写文档**：① `allowedStyles` 实装 22 项（+`border-top`/`padding-top`，mailTemplates.js:201-209——默认骨架落款线所需，且 R24 §4.1 骨架源码 :356 本身就用了这两个属性，文档白名单与其骨架相抵）；② `allowProtocolRelative:false`（:194，拒绝协议相对地址，文档未提及）。三处文档仍写 20 项：R24 §6.1:461、P-06 API §4.1.6:247-249、P-06 PRD:114 | 三处文档按实装 22 项 + 协议相对拒绝回写（白名单制与安全方向不变） |
| W-3 | **admin-page 词条表漏登 4 个实现新增键**：`admin.mail.save`/`admin.mail.reset`/`admin.mail.previewTab`/`admin.mail.sourceTab`（MailArea.jsx:491-492/:552/:562；zh-Hans.json:437-438 等）。词条计数声明（R24 D159=67、admin-page 补记注 71）与实测差 4——实测：admin.mail.* 38（规格 33 + channel 补记 1 + 未登记 4）、admin.overview.* 10（6+4 补记 ✓）、其余族与声明一致 | 词条表补 4 行三语，计数随实测更正（沿 R21 W-5/R23 W-1 口径） |
| W-4 | 邮件编辑视图保留区域上下文两块（走查疑点 1） | 负责人裁定：保留（在 §4.11 补一句「编辑态其余两块照常显示」）或编辑态隐藏其余两块 |
| W-5 | 总览内容内层 720px 收窄未登记；走查「各区域 690px」表述过宽（走查疑点 2） | 负责人裁定：回写 §1.4③/FX-40 为「读数栏 720」或放开到 1200 |
| W-6 | 375 下设置页与后台 AppBar 形态不一致（走查疑点 3） | 负责人裁定：统一 wrap 或登记差异 |
| W-7 | 同意勾选「隐私说明」链接静止态无辨识度（走查疑点 4；R20 既有实现） | 负责人裁定：加常显下划线或主色 |

### 注记（不判级）

| # | 内容 |
|---|------|
| I-1 | deploy/baota/README.md:152 的限流 env 清单未列本轮两个新可选变量（`AUTH_REGISTER_EMAIL_RATE_*`、`MAIL_TEST_RATE_*`，均有默认值、非必配；与 R24 §13「无新环境变量」不冲突） |
| I-2 | MailArea 的 `mailReady` 取自 AuthContext 的 STATUS（MailArea.jsx:53）而非规格 §4.10「数据」栏所写 MAIL-TPL-CURRENT 响应字段（admin.js:608 两处返回同一 `isMailReady()`）；通道只随服务重启变化，两源等价 |
| I-3 | 注册来源完成事件 `action:'register'` 的判定读审计尾行（auth.js:1128-1141）；审计停用或注册投递失败时回落 `'bind'`——行为与「来源记审计、不落子文档字段」设计一致，代码注释已登记，无进一步动作 |

## 没验证的内容

- 真实 SMTP 投递（本轮 MAIL-TEST/注册验证邮件均为测试桩；线上通道按裁定保持关闭）。
- 各家邮件客户端对 HTML 邮件的实际显示（R24 §5 为规范而非实测矩阵；预览仅 Chromium 沙箱形态）。
- 真实设备与屏幕阅读器（键盘路径有 kb-* 逐步截图与 e2e，未做真机/AT 实测）。
- 线上部署（本轮不访问线上站点）。
- 真库上的并发（注册时待验证邮箱的唯一性竞态由 fakeCollection + E11000 映射测试覆盖，未在真实 MongoDB 上做并发注入）。

## 确定性检查的执行口径声明

单测（前后端全量）、`bun run lint`、`bun run build`、`bun run e2e`、依赖公告扫描、前端零新增依赖核验均由流水线脚本在本轮之前执行并通过；按 ask 约定未重跑。本轮亲自执行的命令与其输出已在正文引用：

1. `git diff -- server/lib/privacyNotices.js` 与 `git diff HEAD --stat -- …` → 零输出（两次）。
2. `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24-mailcopy-check.mjs` → 36/36 全过（六份默认模板与 R23 §8.2/§8.3 逐字、派生纯文本逐字）。
3. `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24-locale-check.mjs` → 684/684/684 零差集、族计数、字面量键解析（1 项动态拼接已人工核实）。
4. 定向 grep/sed 实读（console 全查、白名单比对、路由/守卫/限流/索引、e2e 断言、词条表、部署文档）——输出见正文各节。

---

---

# 第 2 轮完整复查（2026-12-20，W-1~W-7 与 I-1 修订后）

| 属性 | 值 |
|------|-----|
| 检查轮次 | R24 代码阶段 Gate 2（validation，第 2 轮完整复查——第 1 轮 W-1~W-7、I-1 与界面走查 6 处修订、走查复核员重新截图之后） |
| 检查时间 | 2026-12-20 |
| 检查人 | 交付复查员（validation 技能，Gate 2 一节；规则分层同第 1 轮：引擎 GR ⊕ react-vite-web R1~R6 ⊕ debate-timer 知识注入） |
| 本轮范围 | ask 十组检查项**全部重跑**（不是只查修订点）；设计文档按 ask 清单重读（R24 两册、R23 §7/§8、P-06/S-01/D-01/P-04 四册 API 与 changelog、枚举三册、交互六册、INDEX）；走查复核截图 15 张（`.zcode-site/r24-walk/shots/recheck`）抽看 7 张 |
| 确定性检查 | 仍按 ask 约定未重跑全量：单测、代码规范、构建、端到端、依赖公告扫描由脚本先行执行并通过；前端零新增依赖本轮实读核验（见 §9） |

## 判定：**WARN（无阻断项）**

- 第 1 轮 W-1~W-7 与 I-1：**全部核验闭合**（逐项证据见 §0；W-3 有一处一行级残留，列 W-9）。
- 十组检查项重跑全过（§1~§10）。
- **新增待确认 2 项（W-8、W-9）+ 注记 1 项（I-4）**——均为呈现/文字级：邮件语言条款未落地（W-8）与一处旧计数残留（W-9），无数据风险、无泄露面变化、无契约主路径偏离。

---

## §0 修订点核验（W-1~W-7、I-1 与走查 6 处）

| # | 修订 | 核验结论 | 证据（本轮实读/实跑） |
|---|------|---------|----------------------|
| W-1 | MAIL-TPL-RESET 对非法 language 返回 400 | **闭合**。RESET 入口在取默认值之前先过 `isKnownTemplateKey(type, language)`，集合外（未知 language 在内）400 `Unknown mail template`、不写库不写审计；专用测试在案 | `server/routes/admin.js:676-687`（校验+注释）、`server/lib/mailTemplates.js:61-63`（SAVE/RESET 共享键集，注释明言「defaultTemplate 的 en 回退属渲染路径，管理键集必须 400」）；`server/routes/adminMailRoutes.test.js:354-357`（known type + `language:'fr'` → 400）；P-06 API §6 changelog v1.1 行（:460，W-1 回写——节号引用笔误见 I-4） |
| W-2 | 白名单 22 项 + 协议相对，回写三处文档 | **闭合（三处全回写）** | 代码 `mailTemplates.js:211-219`（22 属性逐字，含 border-top/padding-top）、`:205`（allowProtocolRelative:false）；R24 §6.1:463-464；P-06 API §4.1.6:247-255 + changelog:460；P-06 PRD:114-115 + changelog:332 |
| W-3 | 词条表补登 4 键、计数按实测更正 | **闭合，残留一处（W-9）** | admin-page.md:548-551 补登 save/reset/previewTab/sourceTab 三语行；v2.1 changelog（:663）记 admin.mail 33→**38**、admin.overview 6→**10**；§4.9 补记注（:465）同步 6→10；R24 D159（:260）与 §2.2（:289）合计 67→**76**（分项 8+10+38+7+5+4+3+1=76 核对相符）；INDEX 顶注与 D4 行同口径。本轮词典脚本实测 admin.mail=38、admin.overview=10、admin.nav=8——与更正后声明一致。**残留 W-9**：admin-page.md:566 补记注仍写「计入上方 §4.9 注记的 71 键合计」，71 在全册已无出处 |
| W-4 | 编辑视图保留其余两块 + 补写规格 | **闭合** | `MailArea.jsx:125`（通道状态卡恒渲染）、`:152-161`（找回密码说明卡恒渲染）；R24 §1.4 ⑥ 注记:199；admin-page §4.11:499（W-4 裁定保留现状） |
| W-5 | 总览读数栏保持 720 + 补写规格 | **闭合** | `OverviewArea.jsx:84`（maxWidth 720）；R24 §1.4 ③ 注记:125；admin-page §4.9:440（外层 1200、读数栏 720） |
| W-6 | 窄屏顶栏差异登记、不改代码 | **闭合** | `AdminLayout.jsx:237`（无 wrap）、`SettingsPage.jsx:152`（flexWrap wrap）两侧代码未改；admin-page FX-18f:97、S-01-account FX-15g:160 + changelog:433 |
| W-7 | 同意勾选「隐私说明」链接常显下划线+链接色 | **闭合** | `src/LoginPage.jsx:293-297`（`underline="always"` + `color="primary"`，:291-292 带裁定注记） |
| I-1 | 部署文档补限流变量 | **闭合** | `deploy/baota/README.md:152`（AUTH_REGISTER_EMAIL_RATE_* 与 MAIL_TEST_RATE_*，均注「可选，默认值即可」） |
| 走查 6 处 | 已修正并经走查复核员重新截图核查 | **复核通过（本人抽看 recheck 7 张）** | settings-375-zh：三栏 Tab 全名完整（对应 SettingsPage.jsx:218-222 改可滚动+自动滚动按钮，代码注释「走查 W」在案）；templates-375 删除确认弹窗完整入屏；audit-375：筛选完整、事件卡含「发送测试邮件（失败/成功）/修改邮件模板」等新事件；users-1280：邮箱状态两行式+行操作完整；back-adminnav-1280、back-settings-375 返回入口正常。窄屏顶栏标题省略号仍在——属第 1 轮已登记的范围外观察（ask 明示不改），与裁定一致 |

---

## §1 契约（检查 1）——PASS（1 项新发现列 W-8）

逐字段重对五组接口（本轮重读 P-06 API v1.1 含 W-1/W-2 回写、S-01 API v1.3、D-01 API v1.3）：

| 接口 | 结论 | 证据 |
|------|------|------|
| MAIL-TPL-CURRENT | PASS | 六键固定顺序、`edited`/`subject`/`html`/`updatedAt`（epochMs null 兜底）/`updatedBy`/`defaultSubject`/`defaultHtml`/`mailReady` 逐字段一致——`admin.js:589-613`；键序源 `mailTemplates.js:462-465` |
| MAIL-TPL-SAVE | PASS | 校验次序（键集→主题 trim 1–200→正文 1–65,536→原始输入 {{link}} 计数→净化→还原后复含断言）`mailTemplates.js:362-390`；`$set templates.<key>`+upsert+缓存失效+审计四概要字段（bodyLength=净化后长度）`admin.js:619-671`；四类 400 message 逐字一致；400 不写库不写审计（adminMailRoutes.test.js:212-296 组） |
| MAIL-TPL-RESET | PASS（W-1 已闭合） | 键集入口校验（§0 W-1）→ `$unset`+幂等不写审计（`admin.js:688-705`）→ 返回默认全文 |
| MAIL-TEST | PASS（W-8 语言项例外） | 处理顺序 503→400→429→同步 SMTP→审计（success/failure）→响应逐条对齐（`admin.js:732-773`）；503/400 message 逐字一致；投递失败 200 `sent:false`+`reason=describeDeliveryError`；per-账号限流（`rateLimits.js:132-137`，默认 3600000/5，env 可覆盖）；固定内置三语测试文案与追加需求 §1.2 逐字一致（`mailer.js:306-352`，无 HTML 版、含发信时间、无密钥）；八类测试样例在案（adminMailRoutes.test.js:356-505 区段，含 429 晚于 503/400 计数） |
| REGISTER 可选 email | PASS | 次序固化：registerEmail 限流（mailReady 且带值才计数，`auth.js:234-244`）→开关→同意两条→用户名/口令→EMAIL_FORMAT→用户名查重→**仅查已验证地址**占用预检（:287-290）→建号随写 emailPending（:302-311）→迁移→审计两条→会话→201（:344）→响应之后后台投递→投递成功才写 `email_bind_requested(action='register')`（:364-372）——与 S-01 API REGISTER 处理顺序①~⑨逐条一致 |
| EMAIL-VERIFY 免登录 | PASS | 无 requireAuth、按 tokenHash+未过期定位（无 `_id` 前置，`auth.js:1157-1160`）、管道条件更新（:1179-1185）、E11000→409 `EMAIL_TAKEN`（:1187-1196）、统一 LINK_INVALID、审计 consent=候选所属账号（:1208-1217）、响应 `{email, action}`——与 S-01 API EMAIL-VERIFY 步 1~4 逐条一致；部分索引 `server/index.js:125-128`；GATE_EXEMPT (b) 组 `authGates.js:66` |
| A1 邮箱状态 | PASS | `emailStatus` 三态读出派生、`emailPendingMasked` 仅 pending 有值、完整地址不出域——`admin.js:46-66`；与 D-01 API AdminUser 九字段一致 |
| A10 总览 | PASS | 七项实时聚合、只读不写审计（`admin.js:168-219`）；announcement 投影=`userView`（`announcements.js:160-167`，五字段、不含 lastAction）；撤下/自动下线读作无公告；来源失败整体 500——与 D-01 API A10 表逐项一致 |
| 错误码/限流/鉴权/门控 | PASS | 四端点均在 `router.use(requireAuth, requireAdmin)` 之后（`admin.js:82`）；GATE_EXEMPT 无任何 `/admin` 条目（`authGates.js:39-67` 全表实读）；`/auth/email/verify` 为 (b) 组唯一新增；429 带 Retry-After（`admin.js:745`）；错误包络无 `code`（DA-9） |

**W-8（本轮新发现）**：三处文档写明测试邮件/注册验证邮件「语言随界面语言，缺失或非法回退 en」（R24-追加 §1.2:32、P-06 API §4.4.6 步 4:372、S-01 API:581「`lng` 随注册请求界面语言」），但两处客户端都不携带语言：`mailTemplateService.js:19` 只发 `{address}`、`authService.js` register 只发 username/password/agree/privacyVersion/email；服务端读 `req.body?.lng`（`admin.js:753`、`auth.js:352`）恒为 undefined → 恒回落 en（测试钉死 adminMailRoutes.test.js:377 `lng: undefined`；apiClient 无语言拦截器，:13-21 实读仅响应拦截）。结果：中文界面的管理员收到的测试邮件、中文注册页发出的验证邮件都是英文。**文档自身有内在张力**：P-06 §4.4.6 请求体与 admin-page §2 Action 表都只定义 `{address}`、S-01 REGISTER 请求体也无 `lng` 字段——「随界面语言」条款在现契约的请求体下不可实现。属呈现级偏离（无数据与安全面），请负责人裁定：① 前端两处补发 `lng`（随注册页/后台当前语言，参照 `authService.js:86-90` 既有做法，各一行）；② 或文档改记「邮件语言恒 en、lng 为服务端预留」。

## §2 模板与净化（检查 2）——PASS

- **保存与发信同一份净化**：`SANITIZE_OPTIONS` 单份配置被保存侧（`sanitizeTemplateHtml`，mailTemplates.js:232-236）与渲染侧（`renderRecord`，:428-430）共同使用；哨兵常量同一（:36）；白名单制解析重建、注释明言不用正则（:182-187）。
- **白名单与设计说明一致（W-2 修订后）**：35 标签（:188-191 逐项点数相符）/13 全局属性/a-img-td-th 专属属性/协议表（:203-205）/22 项 style 属性（:211-219 逐字与 R24 §6.1:463、P-06 API §4.1.6:248-255、P-06 PRD:114 三处一致）/nonTextTags 五类连内容丢弃（:223）。
- **§6.4 测试样例在测试里都有**：#1~#16、#18 命名测试在 `mailTemplates.test.js:81-168`（本轮逐条 grep 标题核对）；#17 保存集成由 validateTemplateInput 全组（:209-257，含 INV-3「占位符只在被丢弃内容里→拒绝保存」:247-251）与 SAVE 路由组覆盖；另有大小写/截断变体注入组（:170-206）超出清单。
- **{{link}} 只在服务端发信时替换**：存储持字面量（INV-3 落库前断言 :386-388）；渲染第 4 步才换真实链接（:430）；前端预览用假地址 `https://link-placeholder.invalid/x`（utils/mailTemplates.js:29）+ 禁点样式（:116）。
- **回退路径有测试**：库挂掉（:334）、无效正文（:345）、未知语言回落 en（:328）、未知类型抛错交调用方（:357）、缺文档读作空集（:284）、缓存单次读取+失效（:265）。
- **六份默认模板逐字一致 + 纯文本备用逐字一致**：本轮新写定向脚本 `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24b-mailcopy.mjs`（对照源=mailer.js 既有三语纯文本函数，即 R23 §8.2/§8.3 登记文案的代码载体；R23 文档同句抽查命中）→ **36/36 全过**：6 主题逐字、6 派生纯文本逐字、每份含 {{link}}、无旧占位符字面量、除 {{link}}/锚点外无外部 href、渲染后哨兵无残留。
- **console 全查（正文/链接/令牌/邮箱全文/口令不进日志）**：本轮重跑 grep——mailTemplates.js/mailer.js/auditLog.js/rateLimits.js/authGates.js 零 console；auth.js 21 处逐条过目：注册路径 :360/:376 投递与后台失败一律 describeDeliveryError 脱敏，:380 外层 500 记原始错误但其可达错误集（用户名唯一键竞态、审计/会话失败）不含五类红线项（用户名非红线，沿第 1 轮口径）；:923/:938/:943/:1020/:1096/:1114/:1222 同为脱敏；admin.js 仅 :41 sendError（MAIL-TEST 调用点 redact:true，:771）；index.js 15 处为启动提示与迁移计数，无红线项。

## §3 注册邮箱（检查 3）——PASS

- **同意/开放注册/字段校验次序未被改坏**：开关（auth.js:246-250）→同意两条（:254-263）→用户名/口令（:265-272）→EMAIL_FORMAT（:273-276）→查重（:278-282）→占用预检（:287-290）→建号（:295-312）；带邮箱时 registerEmail 限流先于一切计数（:234-244，R24 §9.1 口径）。
- **不填邮箱逐字节兼容（断言未被改弱）**：留空或 mailReady=false 时 candidate=null，请求体无 email 键（authService.js register 条件展开实读）、响应同为 sessionUser（auth.js:343-344）；后端整对象断言（authPasswordRoutes.test.js:1299-1327「without an email nothing changes」）；e2e 断言请求体键集（registration-email「no email key in the request」）。
- **验证邮件在响应之后发**：`res.status(201).json` 在 :344，deliverInBackground 在 :351-378；测试 :1332 组；投递失败→脱敏日志、不写事件、不回滚（:359-363）。
- **令牌归属与失效条件**：tokenHash+未过期定位（:1157-1160）；24h 惰性清除（:1163-1166、:1200-1203）；完成即转正清除；重新发起覆盖作废；口令重置完成连带清除（:993）。注册来源判定读审计尾行（:1128-1141）——单测三例钉死：注册来源匿名完成 action='register'（authPasswordRoutes.test.js:1556-1580）、设置页来源 bind/换绑 change（:1611-1628）、重发覆盖后完成不继承 register（:1630 起）。
- **限流**：per-IP register 键 + per-归一化邮箱 registerEmail 键（rateLimits.js:119-124，默认 5/h，无论占用与否计数）；EMAIL-VERIFY 不限流（契约一致）；「五次 409 烧配额」与无论成败计数测试在案（authPasswordRoutes.test.js:1443-1485、:1487 起）。
- **占用提示与泄露面**：409 独立 message（auth.js:288）+ 前端两条出路文案（`auth.emailTakenError` zh-Hans.json:275，与 login.md FX-52e:183 逐字一致）；预检只查 `email.address`（:287），待验证候选互不阻塞（测试两账号同址候选都 201、两封邮件都发）。
- **审计事件**：registered+privacy_consented（:322-339）→后台 email_bind_requested（detail `{action:'register', maskedAddress}`，:364-372）→完成 email_bind_completed（consent=候选所属账号，:1208-1217）——与 P-04 API 事件源行逐项一致；auditLog.test.js:36-54 断言三事件 detail 键白名单。
- **唯一索引冲突**：E11000→409、候选保留（:1187-1196）；部分唯一索引 email.address（index.js:110-112）。

## §4 网址与守卫（检查 4）——PASS

- `/settings` 默认落「赛制模板」栏（tabs.js:17-29 兜底 index 0）、三栏三网址（:5-9）；`?ownerId=`/`?name=` 只落赛制模板栏并自动切换、查询串保留（SettingsPage.jsx:58-63；carriesTemplateDeepLink tabs.js:35-37）；e2e：settings-tabs 默认栏例 + admin-deeplink.e2e.js:80-99（含 :96-97 落在别的栏自动切回并保留参数）。
- `/admin` 七网址 + 六子区域：navItems.js:5-13 与 App.jsx:107-122 布局路由逐条一致；`/admin` 原地变总览不重定向（App.jsx:105-106；security.e2e.js:662-663 断言 URL `/admin$` 与「12 in total」）。
- 非管理员送回：ProtectedRoute adminOnly 包裹整个布局路由（App.jsx:110）；e2e「a plain user is sent away from every admin URL」。
- 手机抽屉：<md temporary Drawer + 汉堡（AdminLayout.jsx:54、:214-221、:238-250），关闭后焦点回汉堡（:84-88）；e2e 抽屉例在案。
- 键盘与焦点：导航可聚焦 RouterLink + aria-current="page"（:119-133）；设置页切栏后焦点落栏标题（SettingsPage.jsx:131）；后台 AppBar 标题=当前区域名与导航同名（:253-255）。
- 未保存改动：设置页 editor 状态在 Tabs 之上跨栏保留（SettingsPage.jsx:65 + App.jsx:10-11 注记）+ 离页三语确认 + beforeunload 兜底（:81-107）；后台编辑视图经 UnsavedGuardProvider 挂导航/返回计时台/退出三出口（AdminLayout.jsx:41、:123-132、:179-187、:264-270）+ MailArea 安装守卫（:403-406）+ beforeunload（:415-424）；unsavedGuard.jsx:13-33 实读。

## §5 预览安全（检查 5）——PASS

- iframe `sandbox=""`（全限制、无 allow-scripts）+ srcDoc 注入——MailArea.jsx:508-516（注释明言「Edited text lives only here — never inside the page's own document」）；改动前端文件 grep 无 dangerouslySetInnerHTML。
- 未保存的编辑内容只进 iframe：useMailTemplateEditor.js:74-83 previewDocument 仅由 500ms 停顿后的静默副本构建、只喂 srcDoc；buildMailPreviewDocument（utils/mailTemplates.js:137-158）纯字符串整形、注释明言净化是服务端职责。
- 预览中 {{link}} 为不可点占位条（utils/mailTemplates.js:109-158）；e2e 钉死「the preview is a sandboxed iframe fed by the edited text, never the page document」（用例标题实读）。

## §6 前端（检查 6）——PASS

- **三份词典键集合一致**：本轮新写脚本 `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24b-locale.mjs` → `zh=684 en=684 fr=684`，两两差集为空；族计数 admin.nav=8、admin.overview=10、admin.mail=38（含 test 7）与更正后声明一致；改动前端文件字面量 t('…') 键全部可解析，动态键 2 项人工核实：`settings.pidStation_+type`（TemplatesTab.jsx，三后缀三语齐全 zh-Hans.json:213-215 等）、`audit.event.${type}`（OverviewArea.jsx:147，词典 audit.event.* 恰 31 键全配、8 分组与 SP-12 一致）。
- **逐状态核对（含邮件通道未启用）**：注册页邮箱栏仅 `mode==='register' && status.mailReady===true`（LoginPage.jsx:252）；后台邮件区域未启用→横幅恒显+测试表单不渲染（MailArea.jsx:119-123、:226-230）；总览第四行未启用灰字（OverviewArea.jsx:116-122）；channelOn/Off 同一对词三处共用（MailArea.jsx:223、OverviewArea.jsx:118）；用户表邮箱状态两行式（users-1280 截图 + A1 字段）。
- **审计视图收录新事件**：src/utils/auditView.js:36 mail 组三事件，与 EP-AUDIT-01 31 值、SP-12 八组、admin-page §4.6 八组 31 选项一致（audit-375 截图可见「发送测试邮件」事件卡）。
- **文案口径**：admin.mail.*/admin.overview.*/settings.*/auth.email.* 实读直白、说结果与下一步（emailTakenError 两条出路、missingLink 说原因与做法）、无实现细节词（无 env 键名、无赛制定位表述、无合规结论式措辞）；三对状态词全站同名（§6 各处引文）。

## §7 端到端测试（检查 7）——PASS

- **迁移清单（R24 §11.2）逐项落实（本轮重抽查）**：account-admin.e2e.js:44 `/settings/account`、:77 逐区域网址；announcements.e2e.js:47 `/admin/announcements`、:78 `/settings/account`；registration-toggle.e2e.js:54 `/admin/settings`；admin-deeplink.e2e.js:80/:87/:96-97 三例；security.e2e.js:662-663；password-recovery.e2e.js verify-email 五例按 §5.4 状态机在案（:357/:375/:400/:423/:443——登录自动完成、死链+注册来源小字恒显、未登录直接完成不绕登录页、未登录死链同卡+去登录、地址被占 takenNote）；mocks.js 新增组：overview/summary（:327）、mail/test 三态（:353-365）、mail-templates current+save+reset（:407-431）与路由挂载（:560-565）。未发现删弱断言。
- **新增用例覆盖面（用例标题逐条实读）**：settings-tabs 5 例（三栏网址/默认栏/切换往返/未保存跨栏保留/离开确认/保存后自由离开）；admin-areas 7 例（七区域导航与网址、总览逐行、各区域只拉自己的数据、普通用户全网址被送回、抽屉、邮件区域关/开两态+测试发送）；mail-templates 9 例（列表+?edit=、已修改标记、沙箱预览不进页面文档、缺 {{link}} 与超长主题、保存回填净化结果、恢复默认、未保存拦截、失效参数回列表）；registration-email 5 例（带邮箱注册逐键、空邮箱无 email 键、未启用页面如旧、409 两条出路、格式错误）。注册来源完成的令牌链路由单测三例钉死（§3）。

## §8 文档同步（检查 8）——PASS（W-9 残留 + I-4 注记）

- **INDEX 文档清单版本与文件头逐一吻合（本轮 20 处全量抽验）**：BA v1.5、AA v1.6、FL v1.8、P-06 PRD v1.1、P-06 API v1.1、S-01 API v1.3（changelog v1.3）、D-01 v1.3、P-04 PRD v1.3、P-04 API v1.4（changelog v1.4）、enum-pool v1.6、common-enums v1.5、select-pool v1.6、admin-page v2.0（v2.1 就地修订行在更新记录）、S-01-account v1.2、login v1.3、password-recovery v1.1、banner v1.1、S-02 v1.3——awk 提取清单版本列 vs 各文件头 grep 输出比对，零漂移。
- **实现偏离设计的回写（第 1 轮缺口已闭合）**：W-2 三处（§0）、W-3 词条与计数（§0，残留 W-9）、W-4/W-5/W-6 规格注记（§0）、W-1 changelog（§0，节号笔误 I-4）。
- **枚举与词条登记**：EP-AUDIT-01 31 值四处一致（P-04 API:123/:246/:251、enum-pool:505-555、common-enums:42/:64、select-pool:128-141）；EP-PROTECT-05 增 registerEmail/mailTest 两行（enum-pool:478-482）；admin-page §4.6 八组 31 选项（:240）；横幅白名单四正则与横幅册 v1.1 §1.2:24 逐字一致（announcement.js:18-23）。
- **部署文档**：I-1 已闭合（README:152）；R24 §13「无新必配环境变量」仍成立（.env.example:81-85 两行均为注释可选键）。

## §9 依赖（检查 9）——PASS

- 后端唯一新增依赖 `sanitize-html ^2.19.0`（server/package.json:20）；bun.lock:182 解析 2.19.0，依赖树 escape-string-regexp/htmlparser2/is-plain-object/launder/postcss 纯 JS 包（与 P-06 API §6.3 论证一致）；公告扫描 0 条由脚本先行执行（本轮未重跑，沿 ask 约定）。
- 前端零新增依赖：`bun -e` 实读根 package.json dependencies 16 项与 R23 发版态一致，无新增。

## §10 隐私边界（检查 10）——PASS

- `server/lib/privacyNotices.js`：本轮重跑 `git diff -- server/lib/privacyNotices.js` 与 `git diff HEAD --stat -- …` 输出均 **0 字节**（wc -c 在案）；版本常量未动。
- 本轮新增个人数据均在设计清单内：注册路径 emailPending 候选（auth.js:302-311）、审计 maskedAddress（:371/:1216）、A1 投影 emailPendingMasked（admin.js:62-64，脱敏）；users 子文档结构未扩、无新集合、无新 localStorage 键（改动前端文件 grep 仅命中 EmailCard 既有注释行）。
- 邮件通道启用条件未变：isMailReady 三键判定原样（mailer.js:123-134 实读）；.env.example 新增两行仅为限流可选参数（:81-85），SMTP 注释块未改。

---

## 发现清单（第 2 轮新增）

### 待确认（WARN，无阻断项）

| # | 发现 | 建议 |
|---|------|------|
| W-8 | **测试邮件与注册验证邮件的「语言随界面语言」条款未落地，邮件恒为英文**：三处文档写明该条款（R24-追加 §1.2:32、P-06 API §4.4.6 步 4:372、S-01 API:581），但两处客户端都不带语言——mailTemplateService.js:19 只发 `{address}`、注册请求体无 `lng`；服务端读 `req.body?.lng`（admin.js:753、auth.js:352）恒 undefined → 恒回落 en（测试钉死 adminMailRoutes.test.js:377；apiClient 无语言注入）。文档自身也有张力：三处的请求体规格都不含 `lng` 字段，条款按现契约不可实现。影响为呈现级（中文界面用户收到英文邮件），无数据与安全面 | 负责人二选一：① 前端两处补发 `lng`（随注册页/后台当前语言，参照 authService.js:86-90 既有做法，各一行+测试微调）；② 文档改记「邮件语言恒 en、lng 字段为服务端预留」。若取①，同步补 MAIL-TEST 语言断言 |
| W-9 | **admin-page.md:566 代码阶段补记注残留旧计数**：「计入上方 §4.9 注记的 **71 键**合计」——W-3 修订后全册已无 71 的出处（R24 合计 76、admin.mail 38、§4.9 注记 6→10），该括注未随更，且「上方 §4.9 注记」指向与 admin.mail 族不符 | 一行文档修订：删括注或改为「计入 R24 D159 的 76 键合计」 |

### 注记（不判级）

| # | 内容 |
|---|------|
| I-4 | P-06 API §6 changelog v1.1 行（:460）把 W-1 落点写作「§4.4.3 MAIL-RESET」——MAIL-TPL-RESET 详情实际在 §4.4.5（§4.4.3 是 MAIL-TPL-CURRENT）；正文 §4.4.2/§4.4.8 的封闭集合规则本身已覆盖 RESET，仅 changelog 行节号引用笔误，一行可修 |
| I-5 | 第 1 轮注记 I-2（MailArea 的 mailReady 取自 STATUS 而非 MAIL-TPL-CURRENT 响应字段，两源等价）与 I-3（注册来源判定读审计尾行、审计停用或投递失败回落 bind）复核仍在：MailArea.jsx:50-53、auth.js:1128-1141 本轮重读未变，维持原判 |

## 没验证的内容

- 真实 SMTP 投递（MAIL-TEST/注册验证邮件均为测试桩；线上通道按裁定保持关闭）。
- 各家邮件客户端对 HTML 邮件的实际显示（R24 §5 为规范而非实测矩阵；预览仅 Chromium 沙箱形态）。
- 真实设备与屏幕阅读器（键盘路径有 kb-* 截图与 e2e，未做真机/AT 实测）。
- 线上部署（本轮不访问线上站点）。
- 真库上的并发（注册时待验证邮箱的唯一性竞态由 fakeCollection + E11000 映射测试覆盖，未在真实 MongoDB 上做并发注入）。

## 本轮亲自执行的命令与输出

1. `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24b-mailcopy.mjs` → **36/36 全过**（六份默认模板：主题/派生纯文本与 mailer.js 登记文案逐字、{{link}} 存在、无旧占位符、无外部 href、渲染后无哨兵残留——各 6）。
2. `bun C:/Users/zhang/AppData/Local/Temp/gate2-r24b-locale.mjs` → `zh=684 en=684 fr=684` 零差集；族计数 admin.nav=8 / admin.overview=10 / admin.mail=38（test 7）；字面量键零缺失，动态键 2 项人工核实。
3. `git diff -- server/lib/privacyNotices.js` 与 `git diff HEAD --stat -- …` → `wc -c` 均 **0**。
4. console 全查 grep（本轮 8 个后端改动文件 + index.js）→ 输出逐条过目（§2 末条）。
5. INDEX 清单版本核对：awk 提取文档清单版本列 vs 20 个文件头 grep → 零漂移（§8）。
6. 定向实读：admin.js（邮件四端点+总览+A1）、auth.js（注册+EMAIL-VERIFY+console）、mailTemplates.js、mailer.js（sendTestMail/isMailReady）、rateLimits.js、authGates.js、auditLog.js(+test)、index.js（索引）、.env.example、package.json/bun.lock、前端 settings/admin 组件与服务、e2e 七文件锚点与四个新文件用例标题、设计文档 17 册（R24 两册/R23 抽查/四册 API+changelog/枚举三册/交互六册/INDEX）、deploy README、走查复核截图 7 张——引文见各节。
7. 按 ask 约定未重跑：前后端全量单测、`bun run lint`、`bun run build`、`bun run e2e`、依赖公告扫描（脚本先行执行并通过）。
