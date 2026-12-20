# PageSpec — 管理后台页（管理员视角）

| 属性 | 值 |
|------|-----|
| 文档性质 | v1.0 部分为逆向归档：如实反映现有实现（组件、文案、交互均为现网事实）。v1.1 增量以【R20】标注，v1.2 增量以【R21】标注，v1.3 增量以【R23】标注，v1.4 增量以【R21-W3】标注（Gate 2 W3 用户裁定，已随代码实现）；v2.0 增量以【R24】标注（后台分区重构，已随 R24 上线——2026-12-20，PR #95） |
| 版本 | v2.0 |
| 状态 | 稳定（v1.0）+ 已发布（v1.1【R20】2026-11-24 PR #91；v1.2【R21】、v1.4【R21-W3】2026-12-19 PR #93；v1.3【R23】2026-12-19 PR #94，邮件通道待启用；v2.0【R24】2026-12-20 PR #95） |
| 最后更新 | 2026-12-20 |
| 用户类型 | 管理员（唯一可见/可操作角色；页面级双守卫，见 §7） |
| 覆盖页面 | 【R24 v2.0】后台七个区域，各自独立网址：`/admin` 总览、`/admin/users` 用户、`/admin/templates` 赛制模板、`/admin/announcements` 公告、`/admin/mail` 邮件（含模板编辑视图）、`/admin/audit` 审计日志、`/admin/settings` 站点设置——左侧导航骨架与手机抽屉见 §4.0；v1.4 的单页五卡布局由 v2.0 拆为七页（卡片内容原样搬迁、功能不变，对应关系见 §4.0 区域归属表）；页面顶部另有全局公告横幅，规格在 announcement-banner PageSpec（七个网址的白名单以 announcement-banner 册为准）；【R23】用户表「邮箱」列与「重置密码」行操作、签发后的链接弹窗（§4.8）；【R24】用户表「邮箱状态」（§4.1） |
| 上游依据 | FL v1.8 §2.3（后台左侧导航七区域与「后台总览」「邮件」两新菜单）；AA v1.6 §2.3.1（D-01 后台分区与只读总览）/ §2.4.6（P-06-01 邮件模板管理）；【R24】设计方案 R24-分区与邮件设计说明.md §1（视觉基线 D150、导航与路由模型 D151）、用户裁定 D116/D117、设计决策 D148/D149（A10/A1 增量）；api-D-01-admin.md v1.3（A1 含 `emailStatus`/`emailPendingMasked`、A10 总览聚合）、api-D-02-settings.md v1.2、api-S-03-gallery.md v1.1（GAL-UNPUBLISH）、api-S-01-auth.md v1.3（LOGOUT、TOTP-STATUS）、api-P-04-audit.md v1.4（AUDIT-LIST，EP-AUDIT-01 31 值）、api-P-05-announcement.md v1.1（ANN-DETAIL 含 `lastAction`、ANN-PUBLISH、ANN-UPDATE、ANN-WITHDRAW）、api-P-06-mail.md v1.1（MAIL-TPL-CURRENT/SAVE/RESET、MAIL-TEST【R24 追加】） |
| 实现锚点 | src/AdminPage.jsx（v2.0 改造为后台骨架 + 七区域）、src/services/adminService.js、src/services/GalleryService.js:76-92、src/components/ProtectedRoute.jsx、src/context/FeedbackContext.jsx、src/App.jsx（后台路由组）；【R20】`src/components/admin/AuditLogCard.jsx`、`src/services/auditService.js`；【R21】`src/components/admin/AnnouncementCard.jsx`、`src/services/announcementService.js`；【R23】`adminService.issuePasswordResetLink`；【R24】规划落点 后台导航骨架组件（永久 Drawer + temporary Drawer）、总览区域组件、邮件区域与模板编辑视图组件（新建，`src/components/admin/` 下）、`src/services/mailTemplateService.js`（新增，MAIL-TPL-* 三接口） |
| 交互确认方式 | d4 分册 Step 4 七项确认在本流水线运行中无交互用户，v1.0 以「逐项对代码核对」替代；v1.1 的【R20】增量依据用户裁定 D44、D45 与 R20 §11.1 的 Q6；v1.2 的【R21】增量依据用户裁定 D66/D67 与默认项 D71 及设计决策 D78~D82；v1.3 的【R23】增量依据用户裁定 D83/D87 与决策 D90/D99、D108~D111；v2.0 的【R24】增量依据用户裁定 D114/D116/D117（模板后台、后台七区域各自网址、frontend-design 方法）与设计决策 D148~D155、设计方案 §1 自查（D155），确认记录见 §8.0 |

> 组件命名说明：本栈（react-vite-web）无 d4 分册中的 ScmListPage/ScmCardPage 组件映射（📎 该映射为 vue3-engine 参考实现），页面按本栈规约为 MUI 函数组件 + hooks（profiles/react-vite-web/skills/frontend-specs/SKILL.md「组件与状态」）。下文组件均以实际 MUI 组件名如实登记。

## 1. 模块元信息（FX-001~005）

| # | 项 | 值 |
|---|----|----|
| FX-001 | 模块编码/名称 | 页面归属多模块（FL 菜单组「用户治理 / 配置治理」= D-01、「注册准入开关」= S-01-03、「广场下架」= S-03-04；【R20】「两步验证重置」= S-01-04、「审计日志」= P-04；【R21】「公告管理」= P-05-01），按页面归档为 `admin/admin-page`（input：FL §2.3；本页无独立模块编码，编码以 AA 为准挂在各域） |
| FX-002 | 所属 App / 技术栈 | debate-timer SPA（React 19 + Vite + MUI）。【R24 v2.0】后台路由组七条：`/admin`（总览）、`/admin/users`、`/admin/templates`、`/admin/announcements`、`/admin/mail`、`/admin/audit`、`/admin/settings`，均 `ProtectedRoute adminOnly` + `React.lazy`（规划：src/App.jsx 后台路由组；v1.x 的单条 `/admin` 由总览区域原地承接，不重定向——D151） |
| FX-003 | 业务类型 | master_data / 台账治理（承 api-D-01-admin.md「功能类型：台账+主数据治理」，无状态机单据、无审批流）；【R21】公告管理卡为主数据类单实体管理；【R24】邮件区域为主数据类单实例六键管理（承 api-P-06-mail.md「功能类型：主数据类」） |
| FX-004 | 页面类型 | 【R24 v2.0】config（后台骨架 = 左侧永久导航 + 各区域独立页；每区域页内为卡片/表格纵向堆叠，邮件区域含列表态与编辑态两态视图由查询参数 `?edit=<type>:<language>` 驱动。非 hybrid：无左树右表、无拖拽/画布/实时试算；v1.x 的「五卡单页」形态由本版废止，卡片内容按 §4.0 区域归属表搬迁） |
| FX-005 | 布局骨架 | 【R24 v2.0】≥900px：左侧永久导航 Drawer（宽 220px，浅色模式实心 `#1e3a5f`、暗色 `#1a2332`——D150 视觉基线）+ 右侧内容区（每区域 AppBar 留在内容区顶部：返回计时台移入导航底部，语言/暗色/退出留在 AppBar）+ 内容 maxWidth 1200 居中；<900px：导航收进 temporary Drawer，AppBar 加汉堡按钮（§4.0）。v1.x 骨架（AppBar + Container lg + Stack 五卡）由区域页继承（导航替代 AppBar 的标题位） |

## 2. Action 定义（FX-006~016）

> 命名对应 d4「前端维护完整按钮集合及事件映射」。本系统后端**无 operList 返回值**（api-D-01-admin.md §1.3 DA-1：权限为路由级双中间件，前端按钮可见性/可用性由**前端本地规则**计算）——逆向归档如实登记，见 §4.4 operList。

| Action | 触发控件 | 接口（API 文档编码） | 服务函数 | 前端锚点 |
|--------|---------|---------------------|---------|---------|
| listUsers | 页面载入 / 各操作成功后 refresh | GET /api/admin/users（D-01 A1） | adminService.listUsers（adminService.js:3-13） | AdminPage.jsx:66-70 |
| createUser | 「创建用户」提交按钮 | POST /api/admin/users（D-01 A2） | adminService.createUser（adminService.js:15-25） | AdminPage.jsx:97-112 |
| updateUserDisabled | 行按钮「禁用/启用」 | PATCH /api/admin/users/:id（D-01 A3，body `{disabled}`） | adminService.updateUser（adminService.js:27-37） | AdminPage.jsx:230-240 |
| updateUserRole | 行按钮「设为管理员/设为用户」 | PATCH /api/admin/users/:id（D-01 A3，body `{role}`） | 同上 | AdminPage.jsx:241-253 |
| deleteUser | 行按钮「删除」→ 确认弹窗 | DELETE /api/admin/users/:id（D-01 A4） | adminService.deleteUser（adminService.js:39-49） | AdminPage.jsx:254-274 |
| listAllConfigurations | 页面载入 / refresh | GET /api/admin/configurations（D-01 A5） | adminService.listAllConfigurations（adminService.js:51-61） | AdminPage.jsx:66-70 |
| deleteConfiguration | 行按钮「删除」→ 确认弹窗 | DELETE /api/admin/configurations/:id（D-01 A6） | adminService.deleteConfigurationById（adminService.js:89-101） | AdminPage.jsx:356-375 |
| unpublishGalleryTemplate | 行按钮「下架」（仅公开模板）→ 确认弹窗 | POST /api/gallery/:id/unpublish（S-03 GAL-UNPUBLISH，复用非本域端点，api-D-01-admin.md §5.1） | GalleryService.unpublish（GalleryService.js:76-92） | AdminPage.jsx:335-355 |
| getRegistrationSetting | 页面载入 / refresh | GET /api/admin/settings/registration（D-02 S1） | adminService.getRegistrationSetting（adminService.js:63-73） | AdminPage.jsx:66-70 |
| updateRegistrationSetting | 「开放注册」Switch | PUT /api/admin/settings/registration（D-02 S2） | adminService.updateRegistrationSetting（adminService.js:75-87） | AdminPage.jsx:114-125,388-399 |
| editOnBehalf（跳转） | 行按钮「编辑」 | 无接口——路由深链 `/settings?ownerId=<ownerId>&name=<name>`（api-D-01-admin.md §5.1 管理页深链约定） | — | AdminPage.jsx:309-317 |
| openDisplay（跳转） | 行按钮「打开」（仅 shareToken 存在） | 无接口——新开 `/display/<shareToken>`（noopener,noreferrer，AdminPage.jsx:322-329） | — | AdminPage.jsx:318-334 |
| logout | AppBar「退出」按钮 | POST /api/auth/logout（S-01 LOGOUT） | useAuth().logout（AuthContext.jsx:93-100） | AdminPage.jsx:156-158 |
| 【R20】getTotpStatus | 页面挂载（仅用于判断服务器是否配置了两步验证密钥） | GET /api/auth/totp/status（S-01 TOTP-STATUS） | accountService.getTotpStatus（新增） | AdminPage 挂载逻辑 |
| 【R20】resetTotp | 用户行按钮「重置两步验证」→ 确认弹窗 | POST /api/admin/totp/reset（D-01 A7，body `{userId}`） | adminService.resetTotp（新增） | 用户表操作列 |
| 【R20】listAuditLogs | 审计日志卡挂载、「应用」「上一页」「下一页」 | GET /api/audit/logs/list（P-04 AUDIT-LIST） | auditService.list（新增） | 审计日志卡（按需加载的组件） |
| 【R21】getAnnouncement | 公告管理卡挂载、每次公告操作成功后 | GET /api/announce/announcement/detail（P-05 ANN-DETAIL） | announcementService.getDetail（新增） | 公告管理卡（按需加载的组件） |
| 【R21】publishAnnouncement | 「发布公告」提交按钮 | POST /api/announce/announcement/publish（P-05 ANN-PUBLISH） | announcementService.publish（新增） | 公告管理卡 |
| 【R21】updateAnnouncement | 「保存修改」提交按钮 | POST /api/announce/announcement/update（P-05 ANN-UPDATE） | announcementService.update（新增） | 公告管理卡 |
| 【R21】withdrawAnnouncement | 「撤下」按钮 → 确认弹窗 | POST /api/announce/announcement/withdraw（P-05 ANN-WITHDRAW） | announcementService.withdraw（新增） | 公告管理卡 |
| 【R23】issuePasswordResetLink | 用户行按钮「重置密码」→ 确认弹窗 → 结果弹窗 | POST /api/admin/password-reset/issue（D-01 A8，body `{userId}`） | adminService.issuePasswordResetLink（新增） | 用户表操作列；成功后**不触发全量 `refresh()`**——台账数据未变（A1 响应不含链接），签发结果在结果弹窗内展示（§4.4【R23】）；审计由服务端写入（`password_reset_issued`） |
| 【R24 追加】sendTestMail | 邮件区域「发送测试邮件」按钮 | POST /api/admin/mail/test（P-06 MAIL-TEST，body `{address, lng}`，**同步等 SMTP 结果**） | mailTemplateService.sendTest（新增） | 邮件区域块一（§4.10）；成功 notify + 块内确认行；投递失败 200 `sent:false` + `reason` 块内 Alert 直显；审计由服务端写入（`mail_test_sent`，D162） |

Action 后置统一行为：成功 → `refresh()` 全量重载数据源（AdminPage.jsx:236,249,270,350,371）；失败 → `setError(message)` 页面级错误条（AdminPage.jsx:235,248,269,349,370）。错误消息为服务端英文机器串直显（api-D-01-admin.md §3.4；toServiceError 包装带前缀，apiClient.js:32-40）。【R20】`listAuditLogs` 不走页面级错误条，错误在卡内显示；【R20】`resetTotp` 成功后走 `refresh()`。【R21】公告管理卡四个 Action 同审计卡模式：不走页面级错误条、错误在卡内显示，成功后卡内自拉 `getAnnouncement` 刷新（不触发全量 `refresh()`——公告与其他台账数据无关），并以 notify success 反馈（§4.7）。

## 3. 字典Key清单（FX-017~020）

| Key | 来源 | 消费位置 |
|-----|------|---------|
| EP-IDENT-01 `role`（admin/user） | workspace/01-solution/common-spec/enum-pool.md §3.1 | 角色列 Chip 文案（AdminPage.jsx:223，i18n `admin.roleAdmin`/`admin.roleUser`）；创建表单角色 Select 选项（AdminPage.jsx:202-203，MenuItem 字面量 `user`/`admin`——选项集未入 select-pool，逆向如实登记） |
| EP-IDENT-03 `disabled`（true/false） | enum-pool.md §3.1 | 状态列文本（AdminPage.jsx:225-227，i18n `admin.disabled`/`admin.active`） |
| EP-IDENT-02 `registrationOpen`（true/false）+ `source`（env/admin） | enum-pool.md §3.1；api-D-02-settings.md §3.4 | 注册开关 Switch checked 与标签（AdminPage.jsx:391,396-398，i18n `admin.registrationOn`/`admin.registrationOff`）；`source`/`updatedAt`/`updatedBy` 字段已返回但**页面未展示**（逆向差异注记，见 §4.3） |
| EP-CONFIG-07 `shareEnabled`/`shareToken`/`isPublic` | enum-pool.md §3.4 | 投影链接列文本 + 广场公开 Chip（AdminPage.jsx:301-306，i18n `share.enabled`/`share.disabled`/`gallery.publicChip`）；「打开」按钮条件（AdminPage.jsx:318）；「下架」按钮条件（AdminPage.jsx:335） |
| 【R20】EP-AUDIT-01 审计事件类型（SP-12）、EP-AUDIT-02 审计结果（SP-13） | enum-pool.md §3.7；select-pool.md | 审计日志卡的筛选下拉与「事件」「结果」列（§4.6）；事件文案 `audit.event.<取值>` |
| 【R20】EP-IDENT-06 两步验证渠道 | enum-pool.md | 审计日志「详情」里 `channel` 的显示（原样显示 wire 值） |
| 【R20】EP-IDENT-01 `role`、EP-IDENT-03 `disabled`（审计详情复用） | enum-pool.md §3.1 | 审计详情里角色与状态的前后值，复用 `admin.roleAdmin`/`admin.roleUser`/`admin.active`/`admin.disabled` 文案 |
| 【R21】EP-ANN-01 `announceLevel`（normal/important） | enum-pool.md §3.8 | 公告管理卡级别 Select 选项（`admin.announceLevelNormal`/`admin.announceLevelImportant`）；状态展示区级别标签 |
| 【R21】EP-ANN-02 `announceStatus`（active/withdrawn） | enum-pool.md §3.8 | 公告管理卡状态 Chip（`admin.announceStatusLive`/`admin.announceStatusWithdrawn`）；「已自动下线」为读取时派生提示（`admin.announceAutoOfflinePassed`），不是存储状态（api-P-05-announcement.md §4.1.4） |
| 【R21】EP-AUDIT-01 公告三事件（`announce_published`/`announce_updated`/`announce_withdrawn`） | enum-pool.md §3.7（20→23 值）；select-pool.md SP-12（新增 `announce` 分组） | 审计日志卡「事件类型」下拉新增分组与三个选项（文案 `audit.event.<取值>`） |
| 【R23】EP-AUDIT-01 扩值五事件（`password_reset_issued`/`password_reset_email_requested`/`password_reset_completed`/`email_bind_requested`/`email_bind_completed`） | enum-pool.md v1.4 §3.7（23→28 值，在公告三事件之后追加）；select-pool.md v1.3 SP-12（新增 `recovery` 分组） | 审计日志卡「事件类型」下拉新增分组与五个选项（文案 `audit.event.<取值>`）；详情列 `channel`/`action`/`maskedAddress` 原样显示（wire 值/脱敏值） |
| 【R23】EP-IDENT-10 `passwordResetChannel`（admin/email/script） | enum-pool.md v1.4 §3.1 | 审计日志详情里 `password_reset_*` 事件 `channel` 的显示（原样显示 wire 值，与 EP-IDENT-06 的既有做法一致） |
| 【R23】A1 响应的 `emailMasked`（string 或 null） | api-D-01-admin.md v1.2 §4.4.2（DA-12） | 用户表「邮箱」列（§4.1 FX-025【R23】）；null 显示「—」；完整地址不在任何响应中 |
| 【R24】EP-IDENT-12 `emailStatus`（unbound/pending/verified） | enum-pool.md v1.5 §3.1 | 用户表「邮箱状态」（FX-025a：`admin.emailStatusUnbound/Pending/Verified`）；emailPendingMasked 为服务端脱敏值原样显示 |
| 【R24】EP-MAIL-01 `mailTemplateType`（password_reset/email_verify） | enum-pool.md v1.5 §3.9 | 邮件区域模板列表的类型名与编辑视图标题（`admin.mail.typeReset`/`admin.mail.typeVerify`）；六键封闭集合，未知键后端 400 兜底 |
| 【R24】P-06 MAIL-TPL-CURRENT/SAVE/RESET（【追加】MAIL-TEST） | api-P-06-mail.md v1.1 §4.4 | 邮件区域三块的数据源（§4.10/§4.11；【追加】测试发送表单亦在 §4.10）；`mailReady`/`edited`/`defaultHtml` 等字段的消费 |
| i18n 词条组 | src/locales/{zh-Hans,en,fr-CA}.json | `admin.*`（title/subtitle/usersTitle/usersDesc/templatesTitle/templatesDesc/role/roleUser/roleAdmin/status/active/disabled/actions/createUser/enable/disable/makeAdmin/makeUser/delete/owner/editTemplate/confirmDeleteUser/confirmDeleteTemplate/editingOtherUser/registrationTitle/registrationDesc/registrationOn/registrationOff）、`share.status/enabled/disabled/openDisplay`、`gallery.unpublish/unpublishConfirm/publicChip`、`settings.confirmTitle/templateCurrent/backToTimer`、`common.delete`、`auth.username/password/logout`、`timer.darkDark/darkLight`（zh-Hans 值经本文档会话逐一核读） |

下拉数据源获取（d4 §3.6 对照）：本页无字典批量接口、无 modalSelect——角色下拉为静态两值 MenuItems，其余展示字段均为列表接口直接投影。

## 4. 列表页（FX-021~051）

【R24 v2.0】本章原为单页五卡布局；v2.0 起后台拆为七个区域页，卡片内容**原样搬迁、功能不变**——下文 §4.1~§4.8 的卡片规格全部继续有效，只换了挂载位置（见 §4.0 区域归属表）；§4.9（总览）、§4.10（邮件区域）、§4.11（邮件模板编辑视图）为 v2.0 新增区域规格。两个台账区块仍是 `Table size="small"`。

### 4.0【R24 v2.0】后台骨架：导航、抽屉与区域归属（设计方案 §1.4 ①②）

**左侧导航**（≥900px 常驻，<900px 抽屉）：

| # | 项 | 规格 |
|---|----|----|
| FX-18a | 导航项清单（三语） | 七项，顺序固定——`admin.nav.overview` 总览（/admin）、`admin.nav.users` 用户（/admin/users）、`admin.nav.templates` 赛制模板（/admin/templates）、`admin.nav.announcements` 公告（/admin/announcements）、`admin.nav.mail` 邮件（/admin/mail）、`admin.nav.audit` 审计日志（/admin/audit）、`admin.nav.settings` 站点设置（/admin/settings）。纯文字（无图标）、无分组无眉标（D151/设计方案 §1.6-2） |
| FX-18b | 选中态 | 当前网址对应的导航项：文字全亮 + 左侧 3px 圆角短条（浅色 `#90caf9`、暗色 primary）；悬停为 8% 白色叠加；不使用阴影与圆角卡片块（D151） |
| FX-18c | 常驻形态（≥900px） | MUI 永久 Drawer，宽 220px，浅色模式实心 primary `#1e3a5f`（文字反白）、暗色 `#1a2332`；「返回计时台」文字按钮固定在导航**底部**（从 v1.x AppBar 返回箭头位迁入，D151）；AppBar 保留语言/暗色/退出（标题位由当前区域名取代，AppBar 本身并入内容区顶部） |
| FX-18d | 抽屉形态（<900px） | MUI temporary Drawer + 蒙层；AppBar 左端汉堡 IconButton（`aria-label` 三语 `admin.nav.openMenu`）；选择导航项后自动收起并聚焦内容区标题；Esc 与点蒙层关闭（关闭后焦点回汉堡按钮） |
| FX-18e | 键盘操作 | 导航项为 `role="navigation"` 列表内可聚焦链接（Tab 顺序=显示顺序，Enter 触发跳转）；当前项带 `aria-current="page"`；抽屉打开时焦点进入第一个导航项、Tab 循环圈定在抽屉内（MUI Modal 焦点陷阱默认行为）、关闭后焦点回落汉堡按钮；全程无鼠标依赖 |
| FX-18f | 旧链接兼容 | `/admin` 由总览区域原地承接（不重定向）；v1.x 收藏或外链到 `/admin` 的人看到的是总览（内容变化的说明见区域归属表注记）。窄屏顶栏形态（【2026-12-20 W-6 负责人裁定】保留现状不改代码）：后台 AppBar 在 375 等窄屏下保持**单行**，与设置页顶栏的折两行（语言选择器掉到第二行，见 S-01-account §5.0 FX-15 注记）形态不同系有意保留——后台 AppBar 右侧控件少（语言/暗色/退出），放得下一行 |
| FX-18g | 公告横幅 | 登录后全局横幅（announcement-banner PageSpec）在七个网址上照常显示于 AppBar 之上——其路径白名单需把 `^/admin$` 扩为七个后台网址（横幅册增量，本册只登记依赖） |

**区域归属表**（v1.x 卡片 → v2.0 区域页，内容规格不变）：

| v2.0 区域 | 网址 | 承接的 v1.x 内容 | 规格所在节 |
|-----------|------|------------------|-----------|
| 总览 | `/admin` | （新增区域，v1.x 无对应卡） | §4.9 |
| 用户 | `/admin/users` | 用户卡（创建表单 §5.1 + 用户台账 §4.1 + 重置密码流程 §4.8） | §4.1/§4.8/§5.1 |
| 赛制模板 | `/admin/templates` | 模板台账卡（§4.2）+ 广场下架行操作 | §4.2 |
| 公告 | `/admin/announcements` | 公告管理卡（§4.7） | §4.7 |
| 邮件 | `/admin/mail` | （新增区域：通道状态、邮件模板、找回密码说明三块） | §4.10/§4.11 |
| 审计日志 | `/admin/audit` | 审计日志卡（§4.6；筛选值域随 EP-AUDIT-01 **31** 值【R24 追加】） | §4.6 |
| 站点设置 | `/admin/settings` | 注册开关卡（§5.2） | §5.2 |

注记：`refresh()` 全量重载（§2 Action 后置行为）按区域拆分——用户区域拉 A1、赛制模板区域拉 A5、站点设置区域拉 D-02 S1，各区域**只拉自己要的数据**（后台与设置页分区裁定的同一原则；A10 总览自聚合）。各卡自管三态（审计卡/公告卡/邮件区域）不受影响。

### 4.1 用户台账（「用户」Card → v2.0「用户」区域，AdminPage.jsx:168-282）

| # | 项 | 现网实现 |
|---|----|---------|
| FX-021 | 数据源 | GET /api/admin/users 全量（无查询条件、无分页——量级约束，api-D-01-admin.md §3.2；响应按 createdAt 升序） |
| FX-022 | 查询条件 | **无**（d4 §3.1 推断规则不适用：A1 无参数，逆向如实登记） |
| FX-023 | 刷新机制 | 挂载即查（AdminPage.jsx:89-95）+ 每次写操作成功后全量 refresh（§2 Action 后置行为） |
| FX-024 | 列序 | v1.0：用户名 → 角色 → 状态 → 操作（右对齐，AdminPage.jsx:211-216）。与 d4 列序通则差异：无序号列/编码链接列（id 不出列，仅作 React key 与请求参数），逆向如实登记。【R20】v1.1 列序：用户名 → 角色 → 状态 → 两步验证 → 注册时间 → 操作。【R23】v1.3 列序：用户名 → 角色 → 状态 → 邮箱 → 两步验证 → 注册时间 → 操作（「邮箱」插在「状态」之后，与脱敏列的信息密度相称）。【R24】v2.0 列序不变，「邮箱」列旁以状态词与脱敏候选地址扩充（FX-025a） |
| FX-025 | 列定义 | ① 用户名：text（TableCell 默认）② 角色：dict（Chip size="small"，AdminPage.jsx:222-224）③ 状态：dict（纯文本无颜色标记——d4 状态色表未启用，现网无 colorTag）④ 操作：action 右对齐 Stack（AdminPage.jsx:228-276）。【R20】v1.1 追加 ⑤ 两步验证：dict（Chip：`admin.totpOn` / `admin.totpOff`，取 `row.totpEnabled`）⑥ 注册时间：text（`row.createdAt` 按界面语言格式化为日期与时间，`title` 为完整时间戳；字段缺失显示「—」），位于「操作」之前。【R23】v1.3 追加 ④a 邮箱：text（`row.emailMasked` 原样显示——服务端已脱敏为 `a***@example.com` 形式，前端不做二次处理；null 显示「—」，即未绑定；完整地址不在任何响应中，DA-12），列头 `admin.email` |
| 【R24】FX-025a | 邮箱状态列 | 列头由「邮箱」扩为「邮箱状态」（词条沿用 `admin.email`，值列两行式：第一行 `emailMasked`（verified 态）或 `emailPendingMasked`（pending 态）或「—」（unbound 态），第二行状态词小字——`admin.emailStatusVerified` 已验证（success Chip）/ `admin.emailStatusPending` 待验证（default Chip + caption）/ `admin.emailStatusUnbound` 未绑定（仅状态词，无 Chip）。取数：A1 v1.3 的 `emailStatus`（EP-IDENT-12：email 子文档存在→verified、emailPending 存在→pending、否则 unbound）与 `emailPendingMasked`（`maskEmail(pending.address)`，服务端已脱敏）。**修订 R23 D99**：待验证候选地址以脱敏形式进管理面（D-01 DA-14）；完整地址仍不在任何响应中。pending 态不加「已验证」的成功配色——待验证不是错误也不是完成，用中性灰 Chip |
| FX-026 | 工具栏 | 无传统工具栏——创建入口为 Card 内**内联表单**（非 Dialog/独立页，见 §5.1），与 d4「表单类型：<5 字段 → Dialog」推断不符，逆向如实登记（AdminPage.jsx:172-207） |

### 4.2 模板台账（「全部模板」Card，AdminPage.jsx:284-382）

| # | 项 | 现网实现 |
|---|----|---------|
| FX-031 | 数据源 | GET /api/admin/configurations 全量（updatedAt 降序，api-D-01-admin.md A5；投影 AdminListItem：id/name/ownerId/ownerUsername/createdAt/updatedAt/shareEnabled/shareToken/isPublic） |
| FX-032 | 查询条件 | **无**（同 A1，全量台账） |
| FX-033 | 列序 | 模板名（列头 i18n `settings.templateCurrent`=「当前模板」）→ 所有者 → 投影链接 → 操作（AdminPage.jsx:289-294） |
| FX-034 | 列定义 | ① 模板名：text ② 所有者：text，`ownerUsername || ownerId` 兜底（AdminPage.jsx:300——ownerUsername 缺失落空串时回显 ownerId，对应 A5 规则）③ 投影链接：dict 文本（`share.enabled`/`share.disabled`）+ `isPublic` 时附加 Chip `gallery.publicChip`=「广场公开」（color="primary"，AdminPage.jsx:301-306）④ 操作：action 右对齐 |
| FX-035 | 行点击 | 无行级链接跳转——详情/编辑一律经操作列「编辑」按钮深链（AdminPage.jsx:309-317） |

### 4.3 逆向差异注记（台账展示面）

- AdminListItem 的 `createdAt`/`updatedAt` 字段已返回但**两列均未展示**；AdminUser 的 `createdAt` 同样未展示——如实现取舍（社团量级，PRD N1），非遗漏。
- D-02 S1 响应的 `source`（env/admin 来源标记）、`envDefault`、`updatedAt`、`updatedBy` 均未在「开放注册」Card 展示——开关卡只有 Switch + 动态标签（AdminPage.jsx:388-399）。来源语义现仅存于接口层（api-S-01-auth.md REG-GET）。
- e2e/registration-toggle.e2e.js:13-25 的 mock 载荷即上述完整字段结构（测试锚点）。
- 【R20】v1.1 的变化：AdminUser 的 `createdAt` 已在用户表显示（§4.1 FX-025）；注册开关的最后修改人与时间已显示（§5.2 FX-067）。AdminListItem 的两个时间列仍不展示，保持现状。

### 4.4 operList（行操作按钮集与可见性规则）

> d4 核心原则对照：本系统按钮可见性**不由后端 operList 控制**（D-01 错误体无 code、接口无 operList 字段），由前端本地规则计算；越权操作由服务端双中间件兜底（401/403）。

**用户行**（AdminPage.jsx:228-276）：

| 按钮 | 可见性 | 禁用条件（disabled 属性） | 确认弹窗 | 失败提示锚点 |
|------|--------|--------------------------|---------|-------------|
| 禁用/启用（互斥文案） | 恒显 | `row.id === user.id`（不可操作自己，AdminPage.jsx:232） | 无 | 服务端 400 `You cannot disable your own account` / `Cannot disable the last admin`（api-D-01-admin.md A3） |
| 设为管理员/设为用户（互斥文案） | 恒显 | `row.id === user.id && row.role === 'admin'`（AdminPage.jsx:243——自降级允许、仅挡「自己是最后管理员」由服务端守卫） | 无 | 400 `Cannot demote the last admin`（A3） |
| 删除（color="error"） | 恒显 | `row.id === user.id`（AdminPage.jsx:257） | ✅ `confirmDeleteUser`：title `settings.confirmTitle`，message 含用户名插值，confirmLabel `common.delete`，confirmColor error（AdminPage.jsx:259-264） | 400 `You cannot delete your own account` / `Cannot delete the last admin`（A4） |
| 【R20】重置两步验证 | 仅 `row.totpEnabled === true` 且 `row.id !== user?.id` | 无 | ✅ `admin.confirmResetTotp`：message 含用户名插值，confirmColor warning | 400（未启用、不能对自己）、404（api-D-01-admin.md v1.1 A7） |
| 【R23】重置密码（签发链接） | 恒显（仅 `row.id !== user?.id` 的行——自己的行不显示；**不因**目标禁用或未绑定邮箱而隐藏：链接由管理员转交、不依赖邮箱，重置不改变账号状态，api-D-01-admin.md v1.2 A8 规则 4） | issuing 期间全行操作禁用 | ✅ `admin.confirmResetPassword`：message 含用户名插值与「旧链接将作废」语义，confirmColor warning | 400（不能对自己——按钮已隐藏，服务端兜底）、404（用户已在他处删除）、403（非 admin，路由层兜底） |

【R20】「重置两步验证」的使用场景是对方丢失验证器且恢复码用尽。管理员自己换手机走设置页的「重新绑定」，所以自己那一行不显示这个按钮。

**模板行**（AdminPage.jsx:307-377）：

| 按钮 | 可见性 | 禁用条件 | 确认弹窗 | 失败提示锚点 |
|------|--------|---------|---------|-------------|
| 编辑 | 恒显 | 无 | 无（直接 navigate 深链） | —（深链目标页自身处理，见 §6 注记） |
| 打开 | 仅 `row.shareToken` 真值（shareEnabled 时为真实 token，否则 null——api-D-01-admin.md §3.4） | 无 | 无 | — |
| 下架（color="warning"） | 仅 `row.isPublic`（AdminPage.jsx:335） | 无 | ✅ `gallery.unpublishConfirm`：message 含模板名插值，confirmColor warning（AdminPage.jsx:340-344） | 404（未公开/不存在统一）、403 非 admin（api-S-03-gallery.md §3.4） |
| 删除（color="error"） | 恒显 | 无 | ✅ `admin.confirmDeleteTemplate`：message 含模板名插值，confirmLabel `common.delete`，confirmColor error（AdminPage.jsx:360-365） | 400 `Invalid configuration id` / 404 `Configuration not found`（A6） |

确认弹窗为全局 `useFeedback().confirm` Promise 化 Dialog（FeedbackContext.jsx:52-68 起，resolve boolean）；用户删除/模板删除 confirmColor=error、下架 confirmColor=warning（差异如实登记）。

### 4.5 空态与异常态

- 列表空：Table body 渲染零行，**无专用空态文案**（AdminPage.jsx:218-279 无 empty 分支）——逆向如实登记。
- 加载中：无骨架/进度指示，首帧为空表（R3 的加载态在本页两个台账上缺失，属于现状而非规范要求，登记为已知改进项）。
- 错误：页面级 `Alert severity="error"` 常驻顶部（AdminPage.jsx:166），refresh 任一数据源失败即短路显示（AdminPage.jsx:71-82 顺序 users → configs → registration）。
- 【R20】v1.1：新增的审计日志卡自带加载、空态、错误三态（§4.6），不沿用页面级错误条。
- 【R21】v1.2：公告管理卡同样自带三态（§4.7），不沿用页面级错误条。
- 【R23】v1.3：「重置密码」的签发结果用专用 Dialog 展示（见 §4.8），签发失败与确认失败仍走既有口径（服务端英文机器串直显）；签发成功后不触发全量 `refresh()`。

### 4.8【R23】「重置密码」签发流程与链接结果弹窗（用户表行操作，S-01-07 通道一）

流程：行按钮「重置密码」（`admin.resetPassword`）→ 全局确认框 → `issuePasswordResetLink`（D-01 A8）→ **链接结果 Dialog**。三步均为模态（确认框 resolve 前不发起请求；结果弹窗未关闭前按钮保持 issuing 禁用）。

| # | 项 | 值 |
|---|----|----|
| FX-31 | 确认框 | `useFeedback().confirm`（沿「重置两步验证」模式）：title `settings.confirmTitle`，message `admin.confirmResetPassword`（含 `{{name}}` 用户名插值；语义=生成 24 小时一次性链接、旧链接作废），confirmLabel `admin.resetPassword`，confirmColor warning |
| FX-32 | 结果弹窗 | MUI Dialog（maxWidth sm，不可点击遮罩关闭——链接只显示这一次，防误触丢失）：标题 `admin.resetLinkTitle`（「重置链接已生成」）；说明 `admin.resetLinkDesc`（含 `{{name}}` 与 24 小时/单次/再签发作废语义）；链接本体：只读输入框（等宽字体、全宽、`select` onFocus 全选）或纯文本块——实现取只读输入框（便于移动端长按选择） |
| FX-33 | 复制 | 「复制链接」按钮（contained primary，`admin.resetLinkCopy`）→ `navigator.clipboard`（沿 B07 模式：不可用时回退为选中文本，不报错）→ 按钮文案变 `admin.resetLinkCopied`（「已复制」，2 秒后还原）；notify success `admin.resetPasswordDone`（含 `{{name}}`）在弹窗关闭后显示 |
| FX-34 | 关闭 | 「完成」（`admin.resetLinkDone`）关闭弹窗；关闭后**不调用 `refresh()`**（A1 台账数据不含链接，无变化可刷新）；审计事件 `password_reset_issued` 已由服务端写入，审计日志卡下次自行加载时可见 |
| FX-35 | 安全语义 | 明文链接只在本弹窗出现一次（A8 响应即唯一载体）；弹窗期间页面其他操作禁用；关闭即从内存丢弃；不写入剪贴板历史之外的任何位置 |
| FX-36 | 与 A9 脚本的关系 | 自己那一行没有本按钮（独管理员忘记口令走服务器脚本 `reset-password.js`，api-D-01-admin.md v1.2 A9）；界面不出现任何「不能对自己签发」的提示路径 |

**新增界面词条**（`admin.resetPassword.*` 与列头，三语；命名空间归置见决策 D112）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.email` | 邮箱 | Email | Courriel |
| `admin.resetPassword` | 重置密码 | Reset password | Réinitialiser le mot de passe |
| `admin.confirmResetPassword` | 将为 {{name}} 生成一个 24 小时内有效、只能用一次的重置链接，之前签发的链接会作废。确定签发吗？ | This creates a one-time reset link for {{name}}, valid for 24 hours. Any earlier link stops working. Issue it? | Un lien de réinitialisation à usage unique valable 24 h sera créé pour {{name}} ; tout lien précédent devient invalide. Émettre ? |
| `admin.resetLinkTitle` | 重置链接已生成 | Reset link created | Lien de réinitialisation créé |
| `admin.resetLinkDesc` | 请把这个链接转交给 {{name}}。链接 24 小时内有效、只能用一次；再次签发会使它作废。 | Hand this link to {{name}}. It works for 24 hours and can be used once; issuing a new one invalidates it. | Transmettez ce lien à {{name}}. Il est valable 24 h et à usage unique ; une nouvelle émission l’invalide. |
| `admin.resetLinkCopy` | 复制链接 | Copy link | Copier le lien |
| `admin.resetLinkCopied` | 已复制 | Copied | Copié |
| `admin.resetLinkDone` | 完成 | Done | Terminer |
| `admin.resetPasswordDone` | 已为 {{name}} 签发重置链接 | Reset link issued for {{name}} | Lien de réinitialisation émis pour {{name}} |

审计事件与分组词条（`audit.event.*` 追加五行、`audit.eventGroup.*` 追加一组——在 R21 公告三事件与 announce 分组之后，顺序与 enum-pool v1.4 §3.7 一致）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.event.password_reset_issued` | 签发重置链接 | Reset link issued | Lien de réinitialisation émis |
| `audit.event.password_reset_email_requested` | 请求重置邮件 | Reset email requested | Courriel de réinitialisation demandé |
| `audit.event.password_reset_completed` | 密码重置完成 | Password reset completed | Mot de passe réinitialisé |
| `audit.event.email_bind_requested` | 发起邮箱验证 | Email verification started | Vérification du courriel demandée |
| `audit.event.email_bind_completed` | 邮箱验证完成 | Email verified | Courriel vérifié |
| `audit.eventGroup.recovery` | 找回与邮箱 | Recovery and email | Récupération et courriel |
| 【R24】`audit.event.mail_template_updated` | 修改邮件模板 | Mail template updated | Modèle de courriel modifié |
| 【R24】`audit.event.mail_template_reset` | 恢复默认邮件模板 | Mail template restored to default | Modèle de courriel rétabli par défaut |
| 【R24】`audit.eventGroup.mail` | 邮件 | Email | Courriel |
| 【R24 追加】`audit.event.mail_test_sent` | 发送测试邮件 | Test email sent | Courriel de test envoyé |

【R24 词条注】三条为邮件模板两事件与 `mail` 分组的筛选词条（EP-AUDIT-01 28→30 值、SP-12 新增 `mail` 分组，enum-pool v1.5 §3.7 与 select-pool v1.4 SP-12 已登记取值与分组）；中文名与 enum-pool §3.7 一致（修改邮件模板 / 恢复邮件模板默认——本表按既有词条风格用动宾短句「恢复默认邮件模板」，分组名三语与 SP-12 分组一致）；英法文为按既有词条风格补齐的语种，已回填 select-pool v1.5 SP-12（含分组标签三语）。

【R23-Gate2 W-1 补记】新增事件的**详情键名**词条两键（`audit.detail.*`，代码阶段新增——审计卡详情列键名走 `audit.detail.<键>`（§4.6 表格「详情」行），这两键为 `password_reset_email_requested` 与 `email_bind_*` 事件的 `detail.maskedAddress`（已是脱敏值，api-P-04-audit.md v1.2 §4.4 校验器只放行脱敏形态）与 `email_bind_*` 事件的 `detail.action`（取 EP-IDENT-11 bind/change）而配，规格表原漏配，就地补记；三语逐字取自 src/locales 现值）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.detail.maskedAddress` | 邮箱（脱敏） | Email (masked) | Courriel (masqué) |
| `audit.detail.action` | 动作 | Action | Action |

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji。

### 4.6【R20】审计日志卡（第四张卡）

数据来自 P-04 的 `GET /api/audit/logs/list`。整张卡是一个**按需加载的独立组件**（`AuditLogCard`），只有进入管理后台才下载。卡内只有查看能力：没有修改、删除、清空、导出任何控件。

**筛选区**（Stack，横向排列、窄屏换行）：

| 控件 | 组件 | 说明 |
|------|------|------|
| 事件类型 | Select（单选，缺省「全部」） | 选项见 select-pool SP-12；【R24 v2.0】下拉分组随 SP-12 现行分组列全为**八组**（认证与两步验证 auth、隐私说明 privacy、账号治理 account、设置与内容 content、站内公告 announce【R21】、找回与邮箱 recovery【R23】、邮件 mail【R24】、审计 audit），31 个选项；v1.3 时记「五组」已随三轮扩值过时——修订意见记「七组」（原五组 + recovery + mail），与 SP-12 现行分组差在【R21】的 announce 组，以 SP-12 为准列八组【Gate 1 第 3 轮 W-4：选项数 30→31 随追加需求 mail_test_sent 入组】 |
| 用户名 | TextField size="small" | 精确匹配操作者或所涉账号的用户名；为空即不筛选 |
| 开始时间、结束时间 | TextField `type="datetime-local"` size="small" | 按浏览器本地时间输入，提交时换算为 epoch 毫秒；为空即不限制该端。不为此引入日期选择器依赖 |
| 结果 | Select（全部、成功、失败） | 见 select-pool SP-13 |
| 「应用」 | Button variant="contained" size="small" | 以当前筛选重新查询，页码回到第 1 页 |
| 「清除筛选」 | Button size="small" | 清空全部筛选并重新查询 |

**表格**：

| 列 | 内容 |
|----|------|
| 时间 | `at` 按界面语言格式化为日期与时间；`title` 为完整时间戳 |
| 事件 | `audit.event.<type>`；已匿名化的行在旁加一个小标签 `admin.auditAnonymized` |
| 结果 | 成功或失败 |
| 操作者 | `actor` 存在时显示用户名（`title` 为其 id），否则「—」 |
| 所涉账号 | `subject` 存在时显示用户名，否则「—」 |
| 来源 IP | 完整 IP，等宽字体；为 `null` 时「—」 |
| 详情 | 展开按钮；展开后在行下方显示 `detail` 的键值列表。键名走词条 `audit.detail.<键>`；值是角色或启停状态时用既有文案，否则原样显示（等宽字体） |

**分页**：底部「上一页」「下一页」与 `admin.auditPageInfo`（`{{page}}`、`{{pages}}`、`{{total}}`）。`pageSize` 固定 20。第一页禁用「上一页」，最后一页禁用「下一页」。

**状态**：

| 状态 | 表现 |
|------|------|
| 首次加载 | 表格位置显示线性进度 |
| 翻页或应用筛选 | 表格半透明，按钮禁用 |
| 没有数据 | `admin.auditEmpty` |
| 请求失败 | 卡内 `Alert severity="error"` + 「重试」。参数类错误（如开始时间不早于结束时间）同样在卡内显示 `admin.auditRangeError` |
| 筛选变化 | 不自动查询，点「应用」才查询 |

**管理员提示条**：页面挂载时调用 `getTotpStatus`；返回 `available === false` 时在页面顶部（页面级错误条之下）显示一条 `Alert severity="warning"`，文案 `admin.totpUnavailableBanner`。它只提示，不阻断任何操作。接口失败时不显示提示条，也不报错。

**新增界面词条**：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.auditTitle` | 审计日志 | Audit log | Journal d’audit |
| `admin.auditDesc` | 安全与账号相关操作的记录，保留 184 天后自动删除。只能查看。 | Records of security and account actions, kept for 184 days and then deleted automatically. Read-only. | Relevés des actions de sécurité et de compte, conservés 184 jours puis supprimés automatiquement. Lecture seule. |
| `admin.auditFilterType` | 事件类型 | Event type | Type d’événement |
| `admin.auditFilterUser` | 用户名 | Username | Nom d’utilisateur |
| `admin.auditFilterFrom` | 开始时间 | From | Du |
| `admin.auditFilterTo` | 结束时间 | To | Au |
| `admin.auditFilterResult` | 结果 | Result | Résultat |
| `admin.auditApply` | 应用 | Apply | Appliquer |
| `admin.auditClear` | 清除筛选 | Clear filters | Effacer les filtres |
| `admin.auditColActor` | 操作者 | Actor | Auteur |
| `admin.auditColSubject` | 所涉账号 | Account | Compte |
| `admin.auditColIp` | 来源 IP | Source IP | Adresse IP source |
| `admin.auditDetail` | 详情 | Details | Détails |
| `admin.auditAnonymized` | 已匿名化 | Anonymized | Anonymisé |
| `admin.auditEmpty` | 没有符合条件的记录。 | No matching entries. | Aucune entrée correspondante. |
| `admin.auditRangeError` | 开始时间必须早于结束时间。 | The start must be before the end. | Le début doit précéder la fin. |
| `admin.auditPageInfo` | 第 {{page}} / {{pages}} 页，共 {{total}} 条 | Page {{page}} of {{pages}}, {{total}} entries | Page {{page}} sur {{pages}}, {{total}} entrées |
| `admin.createdAt` | 注册时间 | Registered | Inscrit le |
| `admin.totpStatus` | 两步验证 | Two-step | Deux étapes |
| `admin.totpOn` | 已开启 | On | Activée |
| `admin.totpOff` | 未开启 | Off | Désactivée |
| `admin.resetTotp` | 重置两步验证 | Reset two-step | Réinitialiser |
| `admin.confirmResetTotp` | 重置后，{{name}} 会被强制下线，再次登录时需要重新绑定验证器。确定重置吗？ | After the reset, {{name}} will be signed out and must set up an authenticator again. Reset? | Après la réinitialisation, {{name}} sera déconnecté et devra configurer une application d’authentification. Réinitialiser ? |
| `admin.totpResetDone` | 两步验证已重置 | Two-step verification reset | Vérification en deux étapes réinitialisée |
| `admin.regLastChanged` | 最后修改：{{name}}，{{time}} | Last changed by {{name}} at {{time}} | Dernière modification par {{name}} le {{time}} |
| `admin.regNeverSet` | 尚未在后台设置，当前按服务器默认：{{state}} | Not set here yet. Server default: {{state}} | Pas encore défini ici. Valeur du serveur : {{state}} |
| `admin.stateOpen` | 开放 | Open | Ouverte |
| `admin.stateClosed` | 关闭 | Closed | Fermée |
| `admin.totpUnavailableBanner` | 服务器未配置两步验证的密钥，管理员强制绑定暂未生效。请按部署说明在服务器上配置。 | Two-step verification isn’t configured on this server, so the administrator requirement isn’t active. Configure it on the server as described in the deployment guide. | La vérification en deux étapes n’est pas configurée sur ce serveur ; l’obligation pour les administrateurs n’est donc pas active. Configurez-la sur le serveur comme indiqué dans le guide de déploiement. |

事件名称（`audit.event.<type>`）与分组名称（`audit.eventGroup.<分组>`）：

| 取值 | zh-Hans | en | fr-CA |
|------|---------|----|-------|
| `registered` | 注册成功 | Account registered | Compte créé |
| `login_succeeded` | 登录成功 | Signed in | Connexion réussie |
| `login_failed` | 登录失败 | Sign-in failed | Échec de la connexion |
| `totp_succeeded` | 二次验证成功 | Two-step code accepted | Code à deux étapes accepté |
| `totp_failed` | 二次验证失败 | Two-step code rejected | Code à deux étapes refusé |
| `recovery_code_used` | 使用恢复码 | Recovery code used | Code de récupération utilisé |
| `totp_bound` | 绑定两步验证 | Two-step verification set up | Vérification en deux étapes activée |
| `totp_unbound` | 关闭两步验证 | Two-step verification turned off | Vérification en deux étapes désactivée |
| `totp_reset` | 重置两步验证 | Two-step verification reset | Vérification en deux étapes réinitialisée |
| `privacy_consented` | 同意隐私说明 | Privacy notice accepted | Avis de confidentialité accepté |
| `user_created` | 管理员开号 | Account created by administrator | Compte créé par un administrateur |
| `role_changed` | 角色变更 | Role changed | Rôle modifié |
| `status_changed` | 禁用或启用 | Account disabled or enabled | Compte désactivé ou activé |
| `password_reset` | 重置密码 | Password reset | Mot de passe réinitialisé |
| `user_deleted` | 删除用户 | Account deleted | Compte supprimé |
| `registration_setting_changed` | 注册开关变更 | Registration setting changed | Paramètre d’inscription modifié |
| `gallery_published` | 模板发布到广场 | Template published to gallery | Modèle publié sur la galerie |
| `gallery_unpublished` | 模板下架 | Template unpublished | Modèle retiré de la galerie |
| `template_deleted_by_admin` | 管理员删除模板 | Template deleted by administrator | Modèle supprimé par un administrateur |
| `audit_scrubbed` | 清理已删账号的记录 | Records of a deleted account scrubbed | Relevés d’un compte supprimé nettoyés |
| 分组 `auth` | 认证与两步验证 | Sign-in and two-step | Connexion et deux étapes |
| 分组 `privacy` | 隐私说明 | Privacy notice | Avis de confidentialité |
| 分组 `account` | 账号治理 | Account administration | Administration des comptes |
| 分组 `content` | 设置与内容 | Settings and content | Paramètres et contenu |
| 分组 `audit` | 审计 | Audit | Audit |

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji。

## 4.7【R21】公告管理卡（第五张卡，P-05-01）

数据来自 P-05 的 `GET /api/announce/announcement/detail`（ANN-DETAIL）。整张卡是一个**按需加载的独立组件**（`AnnouncementCard`，沿审计卡模式），只有进入管理后台才下载。

**当前公告展示区**（`announcement` 非 null 时）：

| 元素 | 说明 |
|------|------|
| 状态 Chip | `active` → `admin.announceStatusLive`（「生效中」，success 色）；`withdrawn` → `admin.announceStatusWithdrawn`（「已撤下」，default 色）；`active` 且 `autoOfflinePassed === true` → 追加 `admin.announceAutoOfflinePassed`（「已自动下线」，warning 色）——派生提示，不是存储状态 |
| 级别 | `admin.announceLevelNormal`（「普通」）或 `admin.announceLevelImportant`（「重要」）文本 |
| 正文预览 | 纯文本渲染（React 文本节点，HTML 不解释），保留换行（`whiteSpace: 'pre-wrap'`） |
| 链接 | `link` 非空时显示 `admin.announceLinkValue`（链接本身作文字，`href=link`、`target="_blank"` + `rel="noopener noreferrer"`） |
| 时间行 | **按段拼接**（Gate 1 W-4）：词条只存三段文案——`admin.announceTimePublished`（「发布于 {{time}}」，恒出）、`admin.announceTimeUpdated`（「修改于 {{time}}」，仅 `updatedAt !== publishedAt` 时出）、`admin.announceTimeOffline`（「自动下线 {{time}}」，仅 `offlineAt` 非空时出）；两段以上用「 · 」连接；时间均按界面语言格式化，`title` 为完整时间戳 |
| 最后操作 | `lastAction` 非 null 时显示 `admin.announceLastAction`（「最后操作：{{actor}} · {{action}} · {{time}}」，【R21-W3】用户裁定）：动作标签复用审计事件词条 `audit.event.announce_*`（本表下方，不另立词条），账号名为接口读取时解析的当前账号名——`actor` 为 null（操作账号已删除，其事件已由账号删除清洗匿名化）时显示「—」，与审计卡删除账号口径一致，时间按界面语言格式化；`lastAction` 为 null（公告从未发布，或公告审计事件已超 184 天留存期被清理）时**整行不显示**。数据由 ANN-DETAIL 读取时从审计集合推导，公告文档不存操作者（PRD §11；api-P-05-announcement.md v1.1 §4.4.4） |

**编辑表单**（展示区之下，常驻；无公告时整卡只有表单）：

| 字段 | 组件 | 约束与校验 |
|------|------|-----------|
| 正文 | TextField `multiline` rows=4，fullWidth，label `admin.announceText` | 发布必填；`trim()` 后 1–500 字符（`.length` 口径，api-P-05-announcement.md §4.4.2）；helperText 实时计数 `admin.announceCount`（`{{n}}/500`），超限时提交按钮禁用并显示 `admin.announceTextTooLong` |
| 链接 | TextField，label `admin.announceLink`（可选），占位 `https://…` | 留空 = 无链接；填写须为 http(s) 绝对 URL，客户端前置校验失败显示 `admin.announceLinkInvalid`（服务端同规则兜底，400） |
| 级别 | FormControl + Select，label `admin.announceLevel` | 普通（默认）/ 重要，取值 EP-ANN-01 |
| 自动下线 | TextField `type="datetime-local"` size="small"（沿审计卡时间输入做法，不引入日期选择器依赖）+「清除」小按钮（仅当前 `offlineAt` 非空时显示） | 留空 = 不自动下线；选择须为未来时刻，过去时刻提交前提示 `admin.announceOfflinePast`；「清除」提交显式 `offlineAt: null`（api-P-05-announcement.md §4.4.6 D81 语义） |

**动作按钮**（表单之下，busy 期间全部禁用，沿 `regBusy` 模式）。可见性按 Gate 1 W-3 用户裁定（2026-12-19「发布始终可见」）为两条规则：

- **规则一**：「发布公告」任何状态下都显示——无公告、生效中、已撤下、已自动下线都一样；发布即替换当前公告。
- **规则二**：「保存修改」「撤下」只在当前公告**正在展示**时显示（`status === 'active'` 且 `autoOfflinePassed !== true`）；已撤下、已自动下线时不显示这两个按钮。

| 按钮 | 可见性 | 行为 |
|------|--------|------|
| 发布公告（contained primary） | **恒显**（规则一） | ANN-PUBLISH（提交表单全字段；发布即替换，api-P-05-announcement.md §4.4.5）；成功 notify success `admin.announcePublished`（「公告已发布」）+ 卡内重拉 ANN-DETAIL |
| 保存修改（contained primary） | 仅当前公告正在展示（规则二：`status === 'active'` 且 `autoOfflinePassed !== true`） | ANN-UPDATE（提交表单全字段，`link`/`offlineAt` 显式 null = 清除）；成功 notify success `admin.announceUpdated`（「公告已修改」）+ 重拉 |
| 撤下（outlined warning） | 仅当前公告正在展示（规则二：同上） | 确认弹窗 `admin.announceWithdrawConfirm`（「撤下后用户将不再看到这条公告。确定撤下吗？」，warning 色）→ ANN-WITHDRAW；成功 notify success `admin.announceWithdrawn`（「公告已撤下」）+ 重拉；重复撤下服务端幂等返回 `withdrawn:false` 不写事件（§4.4.7） |

**入口裁定说明**：已自动下线的公告存储状态仍是 `active`，接口上 ANN-UPDATE 仍允许修改（api-P-05-announcement.md §4.4.6，语义不变），但界面按规则二不提供修改/撤下入口——要重新上线就用「发布公告」（发布即替换，`revision` +1，重新触达所有用户）。

**状态**（沿审计卡三态模式）：

| 状态 | 表现 |
|------|------|
| 首次加载 | 表单位置线性进度 |
| 没有公告 | 展示区显示 `admin.announceEmpty`（「当前没有公告。」），表单可直接发布 |
| 请求失败 | 卡内 `Alert severity="error"` + 「重试」（不走页面级错误条） |
| 修改已撤下公告 | 服务端 409 `Announcement withdrawn`（卡内按下方失败提示规则显示 `admin.announceErrorWithdrawn` 三语词条，不直显英文）；界面按上面两条规则在已撤下与已自动下线态都只显示「发布公告」，正常操作流不会触发 |

**失败提示规则**（gate2 W1 用户裁定，2026-12-19）：三个动作失败时，仅当**状态码与 message 同时精确匹配**下列两种竞态失败时显示三语词条，其余失败保持既有口径（服务端英文机器串直显，unwrap 约定「无译文才显示英文」）：

| 服务端返回 | 词条 | 语义 |
|------------|------|------|
| `404` + `message === 'No announcement'` | `admin.announceErrorNone` | 当前没有公告（保存修改/撤下撞上公告不存在的竞态残窗），提示刷新页面后重试 |
| `409` + `message === 'Announcement withdrawn'` | `admin.announceErrorWithdrawn` | 这条公告已被撤下（保存修改撞上公告已在他处撤下的竞态残窗），提示刷新页面后重新发布 |

映射为纯函数 `announceActionErrorKey`（`src/utils/announcement.js`，单测锁死精确匹配），`AnnouncementCard.jsx` 的动作失败与撤下失败两个分支统一走它；卡在失败后保持打开，已输入内容不丢。

**审计联动注记**：卡描述文案 `admin.announceDesc` 说明每次发布、修改、撤下都记入审计日志（事件见 §3 第三行）；审计日志卡的「事件类型」筛选随之新增 `announce` 分组（SP-12 v1.2）。

**与横幅的关系**：页面顶部同样显示全局公告横幅（见 announcement-banner PageSpec §5；本册的位置注记在文档头属性表「覆盖页面」行），横幅是 App 级单实例、挂载时拉取一次（AB-3），**在本卡发布/修改/撤下后不实时刷新**——管理员看到横幅变化需刷新页面（无推送是有意取舍，P-05 PRD §3.2）。管理卡自身的展示区在每次操作成功后即时重拉，始终是最新值。

**新增界面词条**（`admin.announce*`，三语）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.announceTitle` | 公告管理 | Announcements | Annonces |
| `admin.announceDesc` | 向所有登录用户展示一条全站公告，显示在各页面顶部。每次发布、修改、撤下都会记入审计日志。 | One notice shown at the top of every signed-in page. Publishing, editing and withdrawing are all recorded in the audit log. | Une annonce affichée en haut de chaque page connectée. La publication, la modification et le retrait sont consignés dans le journal d’audit. |
| `admin.announceEmpty` | 当前没有公告。 | No announcement right now. | Aucune annonce pour le moment. |
| `admin.announceText` | 正文 | Text | Texte |
| `admin.announceCount` | {{n}}/500 | {{n}}/500 | {{n}}/500 |
| `admin.announceTextTooLong` | 正文不能超过 500 个字符。 | The text can’t exceed 500 characters. | Le texte ne peut pas dépasser 500 caractères. |
| `admin.announceLink` | 链接（可选） | Link (optional) | Lien (facultatif) |
| `admin.announceLinkInvalid` | 请输入 http(s) 开头的完整链接。 | Enter a full link starting with http(s). | Saisissez un lien complet commençant par http(s). |
| `admin.announceLinkValue` | 查看链接 | View link | Voir le lien |
| `admin.announceLevel` | 级别 | Level | Niveau |
| `admin.announceLevelNormal` | 普通 | Normal | Normale |
| `admin.announceLevelImportant` | 重要 | Important | Importante |
| `admin.announceOfflineAt` | 自动下线时间（可选） | Auto-offline time (optional) | Heure de retrait automatique (facultatif) |
| `admin.announceOfflinePast` | 自动下线时间需要晚于现在。 | The auto-offline time must be in the future. | L’heure de retrait automatique doit être dans le futur. |
| `admin.announceOfflineClear` | 清除 | Clear | Effacer |
| `admin.announcePublish` | 发布公告 | Publish | Publier |
| `admin.announceSave` | 保存修改 | Save changes | Enregistrer |
| `admin.announceWithdraw` | 撤下 | Withdraw | Retirer |
| `admin.announceWithdrawConfirm` | 撤下后用户将不再看到这条公告。确定撤下吗？ | After withdrawal users will no longer see this notice. Withdraw it? | Une fois retirée, cette annonce ne sera plus visible. La retirer ? |
| `admin.announcePublished` | 公告已发布 | Notice published | Annonce publiée |
| `admin.announceUpdated` | 公告已修改 | Notice updated | Annonce modifiée |
| `admin.announceWithdrawn` | 公告已撤下 | Notice withdrawn | Annonce retirée |
| `admin.announceErrorNone` | 当前没有公告，请刷新页面后重试。 | There is no announcement right now. Refresh the page and try again. | Aucune annonce pour le moment. Actualisez la page et réessayez. |
| `admin.announceErrorWithdrawn` | 这条公告已经被撤下，请刷新页面后重新发布。 | This announcement has been withdrawn. Refresh the page and publish again. | Cette annonce a été retirée. Actualisez la page et publiez de nouveau. |
| `admin.announceLastAction` | 最后操作：{{actor}} · {{action}} · {{time}} | Last action: {{actor}} · {{action}} · {{time}} | Dernière action : {{actor}} · {{action}} · {{time}} |
| `admin.announceStatusLive` | 生效中 | Live | En vigueur |
| `admin.announceStatusWithdrawn` | 已撤下 | Withdrawn | Retirée |
| `admin.announceAutoOfflinePassed` | 已自动下线 | Auto-offline | Retrait auto passé |
| `admin.announceTimePublished` | 发布于 {{time}} | Published {{time}} | Publiée le {{time}} |
| `admin.announceTimeUpdated` | 修改于 {{time}} | edited {{time}} | modifiée le {{time}} |
| `admin.announceTimeOffline` | 自动下线 {{time}} | auto-offline {{time}} | retrait auto {{time}} |
| `audit.event.announce_published` | 发布公告 | Notice published | Annonce publiée |
| `audit.event.announce_updated` | 修改公告 | Notice updated | Annonce modifiée |
| `audit.event.announce_withdrawn` | 撤下公告 | Notice withdrawn | Annonce retirée |
| `audit.eventGroup.announce` | 站内公告 | Announcements | Annonces |

### 4.9【R24 v2.0】总览区域（`/admin`，只读；设计方案 §1.4 ③）

管理员进入后台的默认落点。**只读**——不产生写操作、不写审计（A10 规格见 api-D-01-admin.md v1.3 §4.4.2）；七项信息一行一行读，不做 KPI 卡阵列（设计方案 §1.6-1）。宽度口径（【2026-12-20 W-5 负责人裁定】实装保持现状不改代码）：外层内容容器 maxWidth **1200**，总览读数栏内层收窄到 **720**——原规格写 1200，实测实装与裁定均为读数栏 720（见 R24 设计说明 §1.4 ③ 线框注记）。

| # | 项 | 值 |
|---|----|----|
| FX-40a | 数据源 | GET /api/admin/overview/summary（D-01 A10 v1.3，一次聚合）。加载中显示线性进度；失败整页 Alert `common.loadFailed` + 「重试」（聚合来源失败即整体 500，不做部分降级） |
| FX-40b | 状态行（五项） | 「标签—值」行式布局（label body2 左对齐、值 body1；无卡片阵列）：① 用户——值 `{{count}} 人`，旁小字 `admin.overview.newUsers7d`（「最近 7 天新增 {{count}}」）② 注册开关——值 = 开/关（复用 `admin.registrationOn`/`admin.registrationOff`），旁小字 `admin.overview.regChangedBy`（「由 {{name}} 于 {{time}} 设置」，source=env 时显示 `admin.regNeverSet` 现有词条）③ 当前公告——值 = 公告正文截断（正文纯文本原样，超 80 字符截断加省略号）+ 级别 Chip（复用公告卡级别词条）；无生效公告显示 `admin.overview.noAnnouncement`（「暂无公告」，中性灰字）④ 邮件通道——值 `admin.mail.channelOn` 已启用（success）/ `admin.mail.channelOff` 未启用（中性灰）——**与邮件区域同一对词**（D117 同名原则）⑤ 两步验证——值 `admin.totpOn`/`admin.totpOff`（当前登录管理员本人，注明 `admin.overview.selfNote`（「当前账号」）） |
| FX-40c | 最近动态 | 下方小节标题 `admin.overview.recentAudit`（「最近动态」）；列表 = A10 `recentAudit.items` 逐行：时间（caption，界面语言格式化）+ 事件名（`audit.event.<type>` 词条）+ 操作者→所涉账号（`{{actor}} → {{subject}}`，任一为 null 显示「—」；操作者为空时只显示所涉）；行内不展开详情、不提供筛选入口（全量查阅在审计日志区域）；`total` 不显示分页——「查看全部」为文字链接跳 `/admin/audit` |
| FX-40d | 常用入口 | 区块底部一行文字链接：`admin.nav.users` / `admin.nav.templates` / `admin.nav.mail`（三个高频去处，跳对应区域；不重复画导航，D155） |
| FX-40e | 不做什么 | 不做写操作入口（治理动作在各区域执行）；不做刷新按钮（进入页面即查，操作后各区域自刷新）；不做 KPI 卡、不做图标圆底（设计方案 §1.6-1） |

**新增词条**（`admin.overview.*`，三语）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.overview.newUsers7d` | 最近 7 天新增 {{count}} | {{count}} new in the last 7 days | {{count}} nouveaux ces 7 derniers jours |
| `admin.overview.regChangedBy` | 由 {{name}} 于 {{time}} 设置 | Set by {{name}} at {{time}} | Défini par {{name}} le {{time}} |
| `admin.overview.noAnnouncement` | 暂无公告 | No announcement at the moment | Aucune annonce pour l’instant |
| `admin.overview.selfNote` | 当前账号 | Current account | Compte actuel |
| `admin.overview.recentAudit` | 最近动态 | Recent activity | Activité récente |
| `admin.overview.viewAllAudit` | 查看全部 | View all | Tout afficher |
| 【代码阶段补记】`admin.overview.userCount` | {{count}} 人 | {{count}} in total | {{count}} au total |
| 【代码阶段补记】`admin.overview.registration` | 注册开关 | Registration setting | Paramètre d’inscription |
| 【代码阶段补记】`admin.overview.currentAnnouncement` | 当前公告 | Current announcement | Annonce actuelle |
| 【代码阶段补记】`admin.overview.quickLinks` | 常用入口 | Quick links | Accès rapides |

【代码阶段补记注】FX-40b/40d 的五条状态行需要**行标签**（线框 §1.4 ③ 中的「用户 / 注册开关 / 当前公告 / 邮件通道 / 两步验证」）与「常用入口」小节名——原表只列了六键、漏配这些标签（「用户」复用 `admin.nav.users`、「两步验证」复用 `admin.totpStatus` 不另立；「注册开关」取审计既有词条「注册开关变更」的名词口径；数值行的「{{count}} 人」也需一枚带单位的键）。代码阶段就地补四键，admin.overview.* 合计随之 6→**10**（【2026-12-20 W-3 实测更正】原记 6 键、实测 10 键=设计 6 + 代码阶段补 4；本册 §9 增量行与 INDEX 已同步登记）。

### 4.10【R24 v2.0】邮件区域（`/admin/mail`，三块；设计方案 §1.4 ⑤）

区域页自上而下三块。区域顶部恒显条件横幅：`mailReady === false` 时 Alert `severity="warning"` 边线风格——正文 `admin.mail.channelOffBanner`（「邮件功能尚未启用：在服务器上配置好邮件发送服务后，这里编辑的模板会自动生效。」），**不出现环境变量名等实现细节**（D114；用户可见文案约束）；`mailReady === true` 时不渲染。

**块一：通道状态**（FX-41a；【R24 追加 D163】含测试发送表单）

| 项 | 值 |
|----|----|
| 布局 | 「邮件通道」标签 + 状态值一行：`admin.mail.channelOn` 已启用（success Chip）/ `admin.mail.channelOff` 未启用（中性灰）——与总览同一对词（D117） |
| 附加行 | 未启用时另起一行小字 `admin.mail.channelOffHint`（「要启用它，请按部署说明配置邮件发送服务。」）——指向部署文档这一动作，不展开配置键 |
| 【追加】测试发送表单 | 通道**已启用**时渲染（未启用时不渲染——测试本身依赖 SMTP 配置，启用后服务重启使 `mailReady` 刷新）：收件地址输入框（label `admin.mail.test.addressLabel`「收件地址」，type=email、autocomplete=email、提交时 trim，格式「含 @」最小预检）+ 主按钮「发送测试邮件」（`admin.mail.test.send`）+ 说明行 `admin.mail.test.hint`（「用当前邮件配置向这个地址真实发一封测试邮件。」）。**同步等 SMTP 结果**（api-P-06-mail.md v1.1 §4.4.6 MAIL-TEST——与后台投递类接口不同，这里就是要当场看到结果）：发送中按钮禁用显示 `admin.mail.test.sending`（「发送中…」）；成功 → notify success + 块内 Alert `admin.mail.test.success`（「测试邮件已发送到 {{address}}，请查收。」）；投递失败 → 块内 Alert `admin.mail.test.failed`（「测试邮件发送失败：{{reason}}」——`{{reason}}` 为服务端返回的 `describeDeliveryError` 脱敏可读原因，不含密钥/口令/地址全文）；格式不符 → 复用 `auth.emailFormatError`；429 → `admin.mail.test.tooMany`（「尝试次数过多，请 {{minutes}} 分钟后再试。」）。测试邮件为**固定内置三语文案、不走模板存储**（D160：验通道配置，模板样式由预览承担） |
| 数据 | `mailReady`（MAIL-TPL-CURRENT 响应字段，api-P-06-mail.md v1.1 §4.4.3；与 S-01 STATUS 同一判定） |

**块二：邮件模板**（FX-41b，列表态）

| 项 | 值 |
|----|----|
| 数据源 | GET /api/admin/mail-templates/current（P-06 MAIL-TPL-CURRENT）——六份一次取齐（含默认全文，编辑视图回填用） |
| 列表形态 | 六行列表（无表格线），每行：邮件类型（`admin.mail.typeReset` 重置密码 / `admin.mail.typeVerify` 验证邮箱，EP-MAIL-01）+ 语言名用**原语言名**（English / Français / 中文——与 `LanguageSwitcher.jsx:7-11` 组件内字面量同款，不引用不存在的词条键【Gate 1 第 2 轮 I-6：原引 `settings.tabLanguage` 在 src/locales 三文件中不存在】；如需词条化由代码阶段补一枚语言名词条）+ 修改状态（`admin.mail.unchanged` 未修改 / `admin.mail.edited` 已修改——状态词全站仅此一对）+ `›` 进入编辑。已修改行下加小字 `admin.mail.editedBy`（「由 {{name}} 修改于 {{time}}」，取 `updatedBy`/`updatedAt`） |
| 行点击 | 跳编辑视图：网址 `/admin/mail?edit=<encodeURIComponent(type:language)>`（如 `/admin/mail?edit=password_reset%3Azh-Hans`）；键盘可达（行焦点 + Enter） |
| 加载/错误/空态 | 列表自身三态（沿审计卡模式：线性进度 / `common.loadFailed`+重试 / 不存在空态——六键固定恒有默认值） |
| 键盘与焦点 | 行可 Tab 聚焦；进入编辑视图后焦点落在主题输入框 |

**块三：找回密码说明**（FX-41c，纯展示）

| 项 | 值 |
|----|----|
| 内容 | 小节标题 `admin.mail.recoveryTitle`（「找回密码说明」）+ 正文 `admin.mail.recoveryBody`（两条途径说明：管理员签发链接随时可用；已验证邮箱自助重置需要邮件通道启用）——固定三语词条，不走模板存储、不可编辑（P-06 PRD §3.1） |
| 用途 | 回答「这个邮件区域和我有什么关系」——管理员看到邮件区域时最常问的问题就是找回密码怎么用 |

### 4.11【R24 v2.0】邮件模板编辑视图（`/admin/mail?edit=<type>:<language>`；设计方案 §1.4 ⑥）

同一路由的编辑态（列表态↔编辑态由查询参数驱动；返回列表即移除 `?edit=`）。整个后台方案里视觉投入最重的一处（D155），但控件刻意朴素：多行文本框 + 等宽字体，无语法高亮、无行号（§1.6-3）。进入编辑视图时，区域内其余两块（通道状态、找回密码说明）照常显示，作为区域上下文（【2026-12-20 W-4 负责人裁定】保留现状不改代码——编辑者不需要跳出编辑视图就能看到通道是否启用）。

| # | 项 | 值 |
|---|----|----|
| FX-42a | 进入与返回 | 从列表行进入；页头 `admin.mail.editTitle`（「编辑 {{type}} · {{language}}」，type/language 用块二同款词条）+ 右上「返回列表」（`admin.mail.backToList`）。焦点落主题输入框；返回后焦点回对应列表行 |
| FX-42b | 主题输入框 | TextField：label `admin.mail.subjectLabel`（「主题」）；1–200 字符（trim 后 `.length`），超长实时计数提示（400 会有 `Invalid template subject`——前端预校验超限时禁用保存）；纯文本，不解释 HTML |
| FX-42c | HTML 源码编辑区 | 多行 TextField（multiline，minRows 10，等宽字体 `MONO` 口径）：label `admin.mail.htmlLabel`（「HTML 正文」）；内容为该份**生效内容**（已编辑为自定义值、未编辑为默认全文——MAIL-TPL-CURRENT 的 `subject`/`html` 字段）；上限 65,536 字符（前端预校验超限禁用保存） |
| FX-42d | 实时预览 | ≥900px 右侧 50/50 分栏、<900px 堆叠且预览在上 + 「预览/源码」切换按钮；输入停顿 500ms 后刷新：**沙箱 iframe**（`sandbox` 不带 `allow-scripts`、内容经 `srcdoc` 注入）；`{{link}}` 显示为假地址占位（条状占位样式 + 提示词 `admin.mail.placeholderPreview`（「{{link}}——邮件链接会出现在这里」），渲染为不可点击的占位块）；预览不产生任何请求（外链图片除外，属管理员自引地址）。已知边界（P-06 PRD §9）：预览是前端注入、保存后才经服务端净化——保存成功后以返回值回填编辑框，供管理员核对最终形态 |
| FX-42e | 占位符提示行 | 编辑框下方常显一行：`admin.mail.placeholderHint`（「可用占位符：{{link}}——邮件链接的位置，至少出现一次。」），`{{link}}` 以 Chip 形态呈现便于复制辨识 |
| FX-42f | 保存校验与提示 | 保存前置校验（与服务端同序）：缺 `{{link}}` → 表单内 Alert `admin.mail.missingLink`（「正文里没有 {{link}} 占位符——邮件发出去时，一次性链接会无处可放。请在正文里至少写一次 {{link}}。」）；正文/主题超限 → 对应 helperText 变红 + 保存禁用；**提交后**服务端 400（净化移除了内容等前端未预判情形）→ 表单内 Alert 直显服务端 message 并保留输入。保存成功（MAIL-TPL-SAVE 200）→ 以响应值回填编辑框 + notify `admin.mail.saved`（「已保存。下次发信时生效。」）+ 列表态「已修改」标记刷新 |
| FX-42g | 不安全内容被移除 | 服务端净化会在保存结果中移除白名单外的内容（如 `<script>` 段连内容丢弃、`javascript:` 链接被剥）。前端不做本地净化预判；保存成功后若返回的 `html` 与提交值不一致，编辑框上方显示非阻断提示 `admin.mail.sanitized`（「部分不安全内容已被移除（例如脚本标签）。预览与保存结果即最终邮件形态。」）——一致性判断为前端纯函数（提交值 vs 返回值字符串比较） |
| FX-42h | 恢复默认 | 「恢复默认」文字按钮（confirmColor warning 确认框 `admin.mail.resetConfirm`：「将放弃这份的自定义内容，恢复为系统默认文案。确定吗？」）→ MAIL-TPL-RESET → 编辑框回填默认全文（响应值）+ notify `admin.mail.resetDone`（「已恢复默认。」）；幂等重放（本就未修改）同样成功且列表标记不变 |
| FX-42i | 未保存改动拦截 | 编辑框值 ≠ 进入时值（或 ≠ 上次保存值）即视为有未保存改动：点「返回列表」或切换导航 → 应用内确认框 `admin.mail.unsavedTitle`/`admin.mail.unsavedBody`（「这份模板有未保存的改动。」/「离开将丢失这些改动。离开并丢弃 / 留在本页」两钮，丢弃为 destructive 色）；刷新/关标签由浏览器 `beforeunload` 兜底（三语不可控，属浏览器原生，已由应用内拦截前置）。「保存」成功后改动视为已保存 |
| FX-42j | 通道未启用时的编辑 | 横幅恒显（块一），编辑/保存/恢复默认**照常可用**——先编辑后启用是支持场景（D114）；保存成功提示照常出现 |
| FX-42k | 错误兜底 | 三端点失败统一表单内/块内 Alert（服务端英文机器串直显，沿 admin 路由口径）；401/403 由全局拦截与守卫处理；500（含审计失败）提示 `common.loadFailed` 语义的重试（请求未成功，输入值保留） |

**新增词条**（`admin.nav.*` 与 `admin.mail.*`，三语）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.nav.overview` | 总览 | Overview | Aperçu |
| `admin.nav.users` | 用户 | Users | Utilisateurs |
| `admin.nav.templates` | 赛制模板 | Templates | Modèles |
| `admin.nav.announcements` | 公告 | Announcements | Annonces |
| `admin.nav.mail` | 邮件 | Email | Courriel |
| `admin.nav.audit` | 审计日志 | Audit log | Journal d’audit |
| `admin.nav.settings` | 站点设置 | Site settings | Paramètres du site |
| `admin.nav.openMenu` | 打开导航菜单 | Open navigation menu | Ouvrir le menu de navigation |
| `admin.mail.channelOn` | 已启用 | Enabled | Activé |
| `admin.mail.channelOff` | 未启用 | Not enabled | Non activé |
| 【代码阶段补记】`admin.mail.channel` | 邮件通道 | Email channel | Canal courriel |
| `admin.mail.channelOffBanner` | 邮件功能尚未启用：在服务器上配置好邮件发送服务后，这里编辑的模板会自动生效。 | Email is not enabled yet: once the mail service is configured on the server, templates edited here take effect automatically. | Le courriel n’est pas encore activé : une fois le service configuré sur le serveur, les modèles modifiés ici s’appliqueront automatiquement. |
| `admin.mail.channelOffHint` | 要启用它，请按部署说明配置邮件发送服务。 | To enable it, follow the deployment guide to set up the mail service. | Pour l’activer, configurez le service de courriel en suivant le guide de déploiement. |
| `admin.mail.typeReset` | 重置密码邮件 | Password reset email | Courriel de réinitialisation |
| `admin.mail.typeVerify` | 验证邮箱邮件 | Email verification message | Courriel de vérification |
| `admin.mail.unchanged` | 未修改 | Unmodified | Non modifié |
| `admin.mail.edited` | 已修改 | Modified | Modifié |
| `admin.mail.editedBy` | 由 {{name}} 修改于 {{time}} | Modified by {{name}} at {{time}} | Modifié par {{name}} le {{time}} |
| `admin.mail.recoveryTitle` | 找回密码说明 | About password recovery | À propos de la récupération du mot de passe |
| `admin.mail.recoveryBody` | 忘记密码有两条途径：管理员在用户页签发一次性重置链接，随时可用；账号绑定了已验证邮箱后，也可以在登录页自助请求重置邮件——这一条需要邮件通道已启用。 | Password recovery has two paths: an administrator can issue a one-time reset link from the Users page, available anytime; once an account has a verified email, it can also self-request a reset email from the sign-in page — that path needs email enabled. | La récupération a deux voies : un administrateur peut émettre un lien de réinitialisation à usage unique depuis la page Utilisateurs, disponible à tout moment ; une fois un courriel vérifié associé au compte, il est aussi possible de demander un courriel de réinitialisation depuis la page de connexion — cette voie nécessite l’activation du courriel. |
| `admin.mail.editTitle` | 编辑 {{type}} · {{language}} | Edit {{type}} · {{language}} | Modifier {{type}} · {{language}} |
| `admin.mail.backToList` | 返回列表 | Back to list | Retour à la liste |
| `admin.mail.subjectLabel` | 主题 | Subject | Objet |
| `admin.mail.htmlLabel` | HTML 正文 | HTML body | Corps HTML |
| `admin.mail.placeholderHint` | 可用占位符：{{link}} —— 邮件链接的位置，至少出现一次。 | Available placeholder: {{link}} — where the email link goes, at least once. | Paramètre disponible : {{link}} — emplacement du lien du courriel, au moins une fois. |
| `admin.mail.placeholderPreview` | {{link}}——邮件链接会出现在这里 | {{link}} — the email link appears here | {{link}} — le lien du courriel apparaîtra ici |
| `admin.mail.missingLink` | 正文里没有 {{link}} 占位符——邮件发出去时，一次性链接会无处可放。请在正文里至少写一次 {{link}}。 | The body has no {{link}} placeholder — a sent email would have nowhere to put its one-time link. Write {{link}} in the body at least once. | Le corps ne contient pas de paramètre {{link}} — le lien à usage unique n’aurait pas d’emplacement. Écrivez {{link}} au moins une fois dans le corps. |
| `admin.mail.sanitized` | 部分不安全内容已被移除（例如脚本标签）。预览与保存结果即最终邮件形态。 | Some unsafe content was removed (e.g. script tags). The preview and saved result are the final email. | Contenu dangereux supprimé (balises de script, par exemple). L’aperçu et le résultat enregistré constituent le courriel final. |
| `admin.mail.saved` | 已保存。下次发信时生效。 | Saved. Applies to the next email sent. | Enregistré. S’appliquera au prochain courriel envoyé. |
| 【2026-12-20 W-3 补登】`admin.mail.save` | 保存 | Save | Enregistrer |
| 【2026-12-20 W-3 补登】`admin.mail.reset` | 恢复默认 | Restore default | Rétablir par défaut |
| 【2026-12-20 W-3 补登】`admin.mail.previewTab` | 预览 | Preview | Aperçu |
| 【2026-12-20 W-3 补登】`admin.mail.sourceTab` | 源码 | Source | Source |
| `admin.mail.resetConfirm` | 将放弃这份的自定义内容，恢复为系统默认文案。确定吗？ | This discards the custom content for this template and restores the default copy. Continue? | Ceci abandonne le contenu personnalisé et restaure le texte par défaut. Continuer ? |
| `admin.mail.resetDone` | 已恢复默认。 | Restored to default. | Rétabli par défaut. |
| `admin.mail.unsavedTitle` | 有未保存的改动 | Unsaved changes | Modifications non enregistrées |
| `admin.mail.unsavedBody` | 这份模板有未保存的改动，离开将丢失这些改动。 | This template has unsaved changes; leaving will discard them. | Ce modèle comporte des modifications non enregistrées ; quitter les perdra. |
| `admin.mail.unsavedLeave` | 离开并丢弃 | Leave and discard | Quitter et abandonner |
| `admin.mail.unsavedStay` | 留在本页 | Stay on this page | Rester sur la page |
| 【追加】`admin.mail.test.addressLabel` | 收件地址 | Recipient address | Adresse du destinataire |
| 【追加】`admin.mail.test.send` | 发送测试邮件 | Send test email | Envoyer un courriel de test |
| 【追加】`admin.mail.test.sending` | 发送中… | Sending… | Envoi… |
| 【追加】`admin.mail.test.success` | 测试邮件已发送到 {{address}}，请查收。 | Test email sent to {{address}} — check the inbox. | Courriel de test envoyé à {{address}} — vérifiez la boîte de réception. |
| 【追加】`admin.mail.test.failed` | 测试邮件发送失败：{{reason}} | Test email failed: {{reason}} | Échec du courriel de test : {{reason}} |
| 【追加】`admin.mail.test.tooMany` | 尝试次数过多，请 {{minutes}} 分钟后再试。 | Too many attempts — try again in {{minutes}} minutes. | Trop de tentatives — réessayez dans {{minutes}} minutes. |
| 【追加】`admin.mail.test.hint` | 用当前邮件配置向这个地址真实发一封测试邮件。 | Sends a real test email to this address using the current mail configuration. | Envoie un vrai courriel de test à cette adresse avec la configuration actuelle. |

【代码阶段补记注】块一的状态行需要行标签「邮件通道」（线框 §1.4 ⑤ 原文；总览第四行与邮件区域用同一个词——D117 同名原则），原表漏配，代码阶段补 `admin.mail.channel` 一键（计入 R24 D159 的 76 键合计）。测试发送表单的格式预检复用 `auth.emailFormatError`（login PageSpec v1.3 §5.8 已登记的 `auth.email*` 五键之一，代码阶段随测试表单先落地这一键，其余四键随注册页邮箱栏在下一次实现落地）。

## 5. 表单页（FX-052~112）

### 5.1 创建用户内联表单（用户 Card 顶部 → v2.0「用户」区域，AdminPage.jsx:172-207）

| # | 项 | 值 |
|---|----|----|
| FX-052 | 表单类型 | 内联 form（Stack component="form"，响应式 direction xs:column / md:row）——**非 Dialog、非独立页**（4 字段<5，d4 推断为 Dialog，现网为内联，逆向如实登记） |
| FX-053 | 字段清单 | ① username：TextField size="small" required，label `auth.username`（AdminPage.jsx:179-185）② password：TextField type="password" required，label `auth.password`（AdminPage.jsx:186-193）③ role：FormControl+Select minWidth 140，label `admin.role`，选项 user（`admin.roleUser`）/admin（`admin.roleAdmin`），默认 `user`（AdminPage.jsx:63,194-205）④ 提交按钮：Button type="submit" variant="contained"，文案 `admin.createUser`（AdminPage.jsx:206） |
| FX-054 | 客户端校验 | 仅 required（浏览器原生）；username 仅 trim（AdminPage.jsx:100）。格式规则 `^[a-z0-9_]{3,32}$`、密码 8–200 字符**依赖服务端校验**（api-D-01-admin.md A2 校验序 1-2），错误消息直显 |
| FX-055 | 提交行为 | handleCreate：POST A2 → 成功清空 username/password 并重置 role='user'（AdminPage.jsx:108-110）+ refresh；失败 setError 保持表单值 |
| FX-056 | 提交中状态 | **无 submitting 禁用**（与登录页对照差异，逆向如实登记）——重复提交现状依赖服务端幂等（409 `Username already taken`） |
| FX-057 | 业务语义 | admin 开账号绕过注册开关（A2 规则 5），表单无任何开关提示文案——如实现 |

### 5.2 开放注册开关（Card 3，AdminPage.jsx:384-401）

| # | 项 | 值 |
|---|----|----|
| FX-062 | 控件形态 | FormControlLabel + MUI Switch（单字段设置控件，非表单） |
| FX-063 | 受控时序 | **受控开关，PUT 成功才位移**：checked=Boolean(registration?.registrationOpen)；onChange 调 handleRegistrationToggle → PUT S2 → 成功 setRegistration(result.data)，失败 setError 且开关弹回存储态（AdminPage.jsx:114-125，源码注释 114-115 明示该语义；e2e/registration-toggle.e2e.js:64-69 断言 PUT body `{registrationOpen:true}` 且 UI 跟随响应） |
| FX-064 | 禁用条件 | `regBusy || !registration`（请求期间与数据未载入时禁用，AdminPage.jsx:392） |
| FX-065 | 标签文案 | `admin.registrationOn`「注册已开放」/ `admin.registrationOff`「注册已关闭」随值切换（AdminPage.jsx:396-398）；Card 副标题 `admin.registrationDesc`「允许访客在登录页自行注册账号（首个管理员账号不受影响）」（AdminPage.jsx:386） |
| FX-066 | 幂等性 | PUT 幂等（api-D-02-settings.md S2）；重复翻转同值无副作用 |
| 【R20】FX-067 | 最后修改信息 | Switch 下方一行说明文字。`source === 'admin'` 且 `updatedAt` 非空时显示 `admin.regLastChanged`（`{{name}}` 取 `updatedBy`，缺失时显示「—」；`{{time}}` 按界面语言格式化）；`source === 'env'` 时显示 `admin.regNeverSet`（`{{state}}` 按 `registrationOpen` 取 `admin.stateOpen` 或 `admin.stateClosed`，词条见 §4.6） |

### 5.3 不适用项

无独立表单页/多步表单（d4 §3.5 分步表单不适用：本域无 >20 字段单据、无 generate-id/位标记诉求）；无附件上传；无 modalSelect。

## 6. 详情页（FX-113~121）

**不适用**——本页无详情路由/详情 Card（d4 §3.3 推断规则不适用）。用户与模板详情以两种替代形态存在，如实登记：

| 替代形态 | 说明 |
|---------|------|
| 模板代管编辑深链 | 「编辑」→ `/settings?ownerId=<id>&name=<name>`（AdminPage.jsx:311-314）。目标页 DebateSetting 以 `normalizeOwnerScope` 归一：admin 携**自己 id** 的深链等同普通访问（无横幅、保留模板记忆）；**他人 ownerId** 保留代管作用域并显示 warning 横幅 `admin.editingOtherUser`「你正在编辑其他用户的模板。」（DebateSetting.jsx:96-102,732-736；src/utils/settingsScope.js:11-19） |
| 大屏只读外跳 | 「打开」→ 新窗口 `/display/<shareToken>`（AdminPage.jsx:322-329），归 C-02 大屏观众视角，不在本文档展开 |

深链行为回归锚点：e2e/admin-deeplink.e2e.js:72-82（本人模板无横幅 + `?name=` 预选优先于最近使用记忆；他人 ownerId 横幅保留）。

## 7. 路由定义（FX-122~125）

| # | 项 | 值 |
|---|----|----|
| FX-122 | 路由声明 | 【R24 v2.0】后台路由组七条，均 `ProtectedRoute adminOnly` + `React.lazy`：`/admin`（总览）、`/admin/users`、`/admin/templates`、`/admin/announcements`、`/admin/mail`、`/admin/audit`、`/admin/settings`（规划：src/App.jsx 后台路由组）。`/admin` 由总览区域原地承接、不重定向（D151）；v1.x 的单路由五卡形态废止。邮件区域编辑态由查询参数 `?edit=<type>:<language>` 驱动，无独立路径 |
| FX-123 | 访问守卫（两层） | ① 组件层：未登录 → `<Navigate to="/login?next=<当前后台网址>">`；已登录非 admin → `<Navigate to="/">`（ProtectedRoute.jsx:13-20，loading 期返回 null）② HTTP 层：axios 401 拦截器 `/login?next=<当前路径>` 重定向（后台七网址均非公共路径，apiClient.js:8-10,21-30） |
| FX-124 | 入口 | ① 计时页用户菜单（仅 admin 可见，TimerControlPage.jsx:474-479）② 设置页 AppBar「管理」按钮（DebateSetting.jsx:693）③ URL 直达（任一区域网址） |
| FX-125 | 出口 | 左导航底部「返回计时台」→ `/`（v2.0，从 AppBar 返回箭头位迁入，FX-18c）；「退出」→ logout 成功后 navigate `/login`（AdminPage.jsx:156-158 既有） |

## 8. 全局一致性（FX-126~137）

### 8.0 交互确认记录（d4 Step 4 七项，逆向归档以代码核对替代用户确认）

| 确认项 | 结论（代码事实） |
|--------|----------------|
| 1 模块元信息 | §1；页面类型 config、业务类型台账治理（FX-003/004） |
| 2 查询条件 | 两台账均无查询条件（FX-022/032） |
| 3 表格列 | v1.0：§4.1/§4.2 列序与列定义；createdAt/updatedAt 不展示（§4.3）。【R20】v1.1：用户表增加「两步验证」「注册时间」两列；新增审计日志表（§4.6）。【R21】v1.2：新增公告管理卡展示区与表单（§4.7），无表格 |
| 4 operList | §4.4；可见性为前端本地规则而非后端 operList（本节头注记）。【R20】v1.1：用户行增加「重置两步验证」。【R21】v1.2：公告卡按钮可见性两条规则——「发布公告」恒显、「保存修改/撤下」仅在公告正在展示时（`active` 且未过自动下线）；Gate 1 W-3 用户裁定（2026-12-19），同为前端本地规则。【R23】v1.3：用户行增加「重置密码」（恒显于他人行，不随邮箱/禁用状态隐藏；成功后走专用链接结果弹窗 §4.8，不触发全量 refresh） |
| 5 表单分组 | 内联创建表单（非 Dialog）+ 独立开关卡（§5.1/5.2）；【R21】v1.2：公告编辑表单随管理卡（§4.7，四字段+动作钮，非 Dialog——与审计卡同属卡内表单形态） |
| 6 详情 Card | 不适用，以深链代管编辑替代（§6） |
| 7 页面类型覆盖 | 无 hybrid/code 覆盖（FX-004）。【R24】v2.0：页面类型仍是 config（左导航 + 区域页）；区域归属表见 §4.0；邮件区域含列表/编辑两态由查询参数驱动（FX-004 注） |

### 8.1~8.12 一致性项

| # | 项 | 现网实现 |
|---|----|---------|
| FX-126 | i18n | 全文案走 `useTranslation`（AdminPage.jsx:51），三语词条组见 §3；无硬编码 JSX 文案 |
| FX-127 | 错误反馈 | 页面级 Alert 常驻 + 服务端英文消息直显（§4.5）；confirm/notify 走全局 FeedbackContext |
| FX-128 | 加载反馈 | 开关卡 regBusy 禁用（FX-064）；两台账无加载指示（§4.5 已登记为现状缺口）。【R20】v1.1：审计日志卡有加载、空态、错误三态（§4.6）。【R21】v1.2：公告管理卡同有三态，动作按钮 busy 禁用（§4.7） |
| FX-129 | 暗色模式 | AppBar color 随 darkMode 切换（darkMode 时 paper 底+primary 文字，AdminPage.jsx:129-139）；toggleDarkMode 全局（useColorMode） |
| FX-130 | 语言切换 | AppBar 内 LanguageSwitcher（AdminPage.jsx:150，三语 EP-I18N-01） |
| FX-131 | 会话与安全 | 退出即销毁会话并跳登录页；被治理用户的会话失效由服务端保证（A3/A4 destroyUserSessions，api-D-01-admin.md DA-2）——前端无本地角色缓存残留问题（AuthContext 每次挂载 /me 重取，AuthContext.jsx:55-67）。【R20】v1.1：管理员自己的会话若仍有待办步骤，进入 `/admin` 会被重定向到引导页（S-01-account PageSpec FX-126），服务端对未放行的接口同样返回 403（api-S-01-auth.md v1.1 §3.5） |
| FX-132 | 无障碍 | 返回箭头/暗色切换带 Tooltip 与 aria-label（AdminPage.jsx:142-146,151-155）；注册开关 e2e 断言 role="switch"（registration-toggle.e2e.js:59-60） |
| FX-133 | 响应式 | 创建表单 xs 纵排 / md 横排（AdminPage.jsx:175-176）；Container maxWidth lg |
| FX-134 | 离线 | OfflineBanner 全局挂载（App.jsx:23，P-03）；管理操作离线时经 toServiceError 报网络错误消息 |
| FX-135 | 跳转安全 | 打开大屏 `window.open(..., 'noopener,noreferrer')` + `opened.opener = null` 双保险（AdminPage.jsx:322-329） |
| FX-136 | XSS/注入面 | 模板名/用户名仅作 React 文本节点渲染（无 dangerouslySetInnerHTML）与 encodeURIComponent 拼接（AdminPage.jsx:312-313） |
| FX-137 | 与 API 文档一致性 | v1.0：§2 十三项 Action 与 api-D-01-admin.md A1~A6、api-D-02-settings.md S1/S2、api-S-03-gallery.md GAL-UNPUBLISH、api-S-01-auth.md LOGOUT 一一对应，无未归档接口调用（adminService.js 全量 8 函数 + GalleryService.unpublish 均已对读）。【R20】v1.1：另增三项 Action，对应 api-S-01-auth.md v1.1 TOTP-STATUS、api-D-01-admin.md v1.1 A7、api-P-04-audit.md AUDIT-LIST。【R21】v1.2：另增四项 Action，对应 api-P-05-announcement.md v1.0 ANN-DETAIL / ANN-PUBLISH / ANN-UPDATE / ANN-WITHDRAW |

### 8.13 已知现状缺口（逆向归档如实登记，非设计新增）

| # | 缺口 | 影响 | 【R20】v1.1 状态 | 【R23】v1.3 状态 |
|---|------|------|-----------------|-----------------|
| G1 | 用户行无「重置密码」入口 | A3 的 `password` 字段（api-D-01-admin.md A3 规则 5）无 UI 消费面——接口能力闲置，改密仅能经注册开关外的通道（现状无自助改密，api-S-01-auth.md §1.2 不做项） | 未处理（不在本轮范围） | **部分关闭**：新增「重置密码」行操作（签发一次性重置链接，§4.8，把设置新口令的一步交回账号持有人）；A3 的直接改密 `password` 字段仍无 UI——按 D101 并存决策，界面只提供链接签发，直接改密通道保留在接口层备用 |
| G2 | 台账无 createdAt/updatedAt 列 | 排序依据不可见（FX-033 注记） | 部分关闭：用户表已显示注册时间；模板台账的两个时间列仍不显示 | —（R23 未涉及） |
| G3 | 注册开关无来源/审计展示 | S1 返回的 source/updatedAt/updatedBy 未呈现（§4.3 注记） | 关闭：显示最后修改人与时间，以及「尚未在后台设置」的说明（FX-067）；每次变更另入审计日志 | —（R23 未涉及） |
| G4 | 台账无加载态与空态文案 | §4.5 | 部分关闭：审计日志卡有三态；用户与模板台账仍无 | —（R23 未涉及） |

## 9. 文档版本与变更记录（FX-138~141）

**版本号规则**：`vMAJOR.MINOR`；页面结构/Action 集不兼容变更升 MAJOR。
**变更类型词汇**：`initial` / `structural` / `action_added|changed|removed` / `field_added|changed|removed` / `copy_changed` / `route_changed`。

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v2.1 | 2026-12-20 | field_added / copy_changed | 【Gate2 走查 W-3~W-6 回写，负责人裁定四条，就地修订】①词条表补登代码阶段实现的 4 键：`admin.mail.save`（保存/Save/Enregistrer）、`admin.mail.reset`（恢复默认/Restore default/Rétablir par défaut）、`admin.mail.previewTab`（预览/Preview/Aperçu）、`admin.mail.sourceTab`（源码/Source/Source）——FX-42f 保存按钮、FX-42h 恢复默认按钮、FX-42d <900px「预览/源码」切换（MailArea.jsx 使用，三语逐字取自 src/locales 现值）；admin.mail.* 合计随之**原记 33、实测 38**（26 列表态+编辑态 + 测试发送 7 + 代码阶段补记 channel 1 + 本次补登 4），admin.overview.* **原记 6、实测 10**（设计 6 + 代码阶段补 4，§4.9 补记注同步）；②§4.11 补一句：进入编辑视图时区域内其余两块（通道状态、找回密码说明）照常显示，作为区域上下文（W-4 裁定保留现状）；③§4.9 补宽度口径：外层内容容器 1200、总览读数栏内层 720（W-5 裁定保持 720 不改回 1200）；④§4.0 FX-18f 补窄屏顶栏形态：后台 AppBar 保持单行、设置页顶栏折两行系有意保留（W-6 裁定，设置页一侧见 S-01-account §5.0）。接口契约零变更 |
| v2.0 | 2026-12-19 | structural / action_added / field_added / copy_changed | 【R24】后台分区重构（待代码阶段实现；设计方案 R24-分区与邮件设计说明.md §1，决策 D150~D155）：①单页五卡拆为七区域七网址（`/admin` 总览、users、templates、announcements、mail、audit、settings）——卡片内容原样搬迁、功能不变，区域归属表见 §4.0，各区域只拉自己要的数据；②新增 §4.0 骨架节（左导航 220px ≥900px 常驻/<900px 抽屉 + 汉堡、选中态 3px 短条、导航七项三语 `admin.nav.*`、键盘与焦点规则 FX-18e、旧链接 `/admin` 原地变总览）；③新增 §4.9 总览区域（A10 只读聚合：五状态行 + 最近动态 + 常用入口；不做 KPI 卡阵列——设计方案自查 §1.6-1；词条 admin.overview.* 6 键）；④新增 §4.10 邮件区域三块（通道状态/邮件模板六行列表/找回密码说明；通道未启用横幅不挡操作；词条 admin.mail.* 列表态部分）；⑤新增 §4.11 邮件模板编辑视图（`?edit=<type>:<language>` 查询参数驱动；主题/源码/沙箱预览/占位符提示/缺 {{link}} 与净化移除提示/保存/恢复默认/未保存拦截/未启用可编辑——FX-42a~42k；词条 admin.mail.* 编辑态部分）；⑥用户表「邮箱」列扩为「邮箱状态」（FX-025a：emailStatus 三态 + emailPendingMasked 脱敏候选——修订 R23 D99）；⑦§7 路由表改七条（`/admin` 原地变总览）；⑧`refresh()` 按区域拆分（各区域只拉自己要的数据）。新增三语词条：admin.nav.* 8 键、admin.overview.* 6 键、admin.mail.* **33 键**（列表态 11 + 编辑态 15 + 【追加】测试发送 7 = addressLabel/send/sending/success/failed/tooMany/hint——Gate 1 W-2 按实测更正原记 24、W-5 补 hint 原记 6）、审计词条 **4 键**（【R24】mail_template_updated/mail_template_reset/eventGroup.mail——§4.8 审计词条表追加；【R24 追加】mail_test_sent 发送测试邮件——Gate 1 第 3 轮 W-4 补行，三语与 enum-pool v1.6 §3.7 一致；§4.6 筛选 31 个选项随 SP-12 v1.6） |
| v2.0 | 2026-12-20 | action_added / field_added / copy_changed | 【R24 追加需求 D160~D163】邮件区域「发送测试邮件」（就地修订，负责人追加覆盖原「不做」默认；追加需求说明 R24-追加-发送测试邮件.md v1.0）：①「不做发送测试邮件」旧默认的改写落点为 P-06 API §1.2 与 P-06 PRD §3.2 及 AA/FL——本册无独立边界节（原记「§1.2 边界」系笔误，Gate 1 第 3 轮 I-8 纠正），本册以 §4.10 表单行落实；②§2 新增 Action sendTestMail（POST /api/admin/mail/test，P-06 MAIL-TEST v1.1——同步等 SMTP 结果、per-账号 5/h 限流、投递失败 200 `sent:false`+`reason` 脱敏可读原因、审计 `mail_test_sent` 由服务端写入）；③§4.10 块一增测试发送表单（收件地址输入框+按钮+发送中/成功/失败三态；未启用时不渲染表单）；④新增词条 admin.mail.test.* **7 键**（addressLabel/send/sending/success/failed/tooMany/hint——Gate 1 第 3 轮 W-5 补 hint 原记 6）+ §4.8 审计词条表补 `audit.event.mail_test_sent` 三语行（W-4）+ 复用 `auth.emailFormatError`——本册三语词条合计 **51 键**（admin.mail 33=列表 11+编辑 15+测试发送 7、审计词条 4，Gate 1 第 3 轮 W-4/W-5 按实测更正，与 R24 D159/INDEX 一致）。16 个既有 Action 与既有三端点契约零变更 |
| v1.4 | 2026-12-19 | copy_changed | Gate 2 复查修订（W-1，就地，版本号不变）：§4.8 补登记代码阶段新增的两条审计详情键名词条 `audit.detail.maskedAddress`（邮箱（脱敏）/Email (masked)/Courriel (masqué)）与 `audit.detail.action`（动作/Action/Action）——新增事件的详情列键名（api-P-04-audit.md v1.2 §4.4 校验器），此前只在 S-01-account.md:339 注记。接口契约零变更 |
| v1.4 | 2026-12-19 | field_added / copy_changed | Gate 2 W3 用户裁定修订（2026-12-19 裁定，范围变更，已随代码实现）：§4.7 展示区新增「最后操作」行——ANN-DETAIL（api-P-05-announcement.md v1.1 §4.4.4）响应新增 `lastAction`（action/actor/at，读取时从最近一条公告审计事件推导，公告文档不存操作者；`actor` null = 操作账号已删除显示「—」，无事件整行不显示）；新增词条 `admin.announceLastAction`（动作标签复用 `audit.event.announce_*` 三键，不另立词条），`admin.announce*` 30 → 31。其余接口契约零变更 |
| v1.3 | 2026-12-19 | action_added / field_added / copy_changed | 【R23】增量设计：用户表新增「邮箱」列（`emailMasked` 原样显示，null 为「—」——服务端已脱敏，前端不二次处理；完整地址不在任何响应中）；用户行新增「重置密码」（恒显于他人行，不因禁用/未绑定邮箱隐藏）→ 确认框（24 小时一次性、旧链接作废语义）→ D-01 A8 签发 → 链接结果 Dialog（说明+只读链接+复制+完成；明文链接只出现一次；成功后不触发全量 refresh）；新增 §4.8 签发流程节；审计日志卡事件类型筛选随 EP-AUDIT-01 扩至 28 值新增 `recovery` 分组（五选项）；已知缺口 G1 更新为部分关闭（直接改密 `password` 字段仍无 UI，按 D101 并存决策界面只提供链接签发）；新增三语词条（admin.resetPassword.* 9 键、audit.event 五新值、audit.eventGroup.recovery） |
| v1.2 | 2026-12-19 | copy_changed | Gate 2 W1 用户裁定修订（2026-12-19 裁定，交付前修复轮）：§4.7 新增失败提示规则——仅 404 `No announcement` → `admin.announceErrorNone`、409 `Announcement withdrawn` → `admin.announceErrorWithdrawn` 两种竞态失败显示三语词条（状态码 + message 精确匹配，`announceActionErrorKey` 纯函数 + 单测 + 端到端 1 例），其余失败保持服务端英文直显口径；词条表新增 2 键（`admin.announce*` 28 → 30）；状态表「修改已撤下公告」行同步。接口语义零变更 |
| v1.2 | 2026-12-19 | copy_changed | Gate 1 复查修订（I-4，2026-12-19 裁定，就地修订）：§4.7「与横幅的关系」的引用由「位置注记在 §4.7 头部」改为「本册的位置注记在文档头属性表『覆盖页面』行」（该注记实际在文档头）。内容零变更 |
| v1.2 | 2026-12-19 | copy_changed | Gate 1 用户确认修订（W-3/W-4，2026-12-19 裁定，v1.2 尚未实现就地修订）：§4.7 按钮可见性改为两条规则——「发布公告」恒显（发布即替换）、「保存修改/撤下」仅在公告正在展示时（`active` 且 `autoOfflinePassed !== true`）；已自动下线态接口仍可修改但界面不提供入口，重新上线用发布；状态表「修改已撤下公告」行同步；时间行词条由固定三段句 `admin.announceTimes` 改为按段拼接的三键 `announceTimePublished/Updated/Offline`（省略段不出、多段以「 · 」连接）；§8.0 与自检记录同步。接口语义零变更 |
| v1.2 | 2026-12-19 | action_added / field_added / structural / copy_changed | R21 增量设计：新增第五卡「公告管理」（按需加载；当前公告状态展示、正文/链接/级别/自动下线四字段表单、发布/保存修改/撤下三动作；撤下带确认；卡内三态；审计联动注记；横幅不实时刷新注记）；审计日志卡事件类型筛选随 EP-AUDIT-01 扩值新增 `announce` 分组；页面顶部登记全局公告横幅挂载点（规格在 announcement-banner PageSpec）；新增三语词条（admin.announce*、audit.event.announce_*、audit.eventGroup.announce） |
| v1.1 | 2026-11-24 | action_added / field_added / structural | R20 增量设计：新增第四卡「审计日志」（按需加载；事件类型、用户名、时间范围、结果四个筛选；分页；详情展开；只读）；用户表增加「两步验证」「注册时间」两列与「重置两步验证」行操作；注册开关卡显示最后修改人与时间；服务器未配置两步验证密钥时显示提示条；新增三语词条 |
| v1.0 | 2026-11-11 | initial | 逆向归档首次生成：管理后台页三卡（用户台账/模板台账/注册开关）13 Action 对 9 接口（D-01×6、D-02×2、S-03 复用×1）+ 深链代管编辑与 LOGOUT；operList 前端本地规则、受控开关时序、已知缺口 G1~G4 依现有实现成文 |

### 输出自检记录（d4 输出校验：机械自检表 + FX 逐条核查）

| # | 项 | 结果 |
|---|----|------|
| M1 | 九章节结构完整（🔒 1/2/3/7/8/9 章全存在；4/5 章实设；6 章裁剪标注） | ✅ v1.1 新增 4.6 节；v1.2 新增 4.7 节；v1.3 新增 4.8 节；v2.0 新增 4.0/4.9/4.10/4.11 节，其余章节编号未变 |
| M2 | 每个 Action 有接口编码对应且 API 编码在对应 API 文档中存在 | ✅ v1.0 十三项 Action 对读 A1~A6/S1/S2/GAL-UNPUBLISH/LOGOUT；【R20】新增三项对读 TOTP-STATUS、A7、AUDIT-LIST；【R21】新增四项对读 api-P-05-announcement.md v1.0 的 ANN-DETAIL/ANN-PUBLISH/ANN-UPDATE/ANN-WITHDRAW；【R23】issuePasswordResetLink 对读 api-D-01-admin.md v1.2 A8；【R24】总览对读 api-D-01-admin.md v1.3 A10、邮件区域三 Action 对读 api-P-06-mail.md v1.1 MAIL-TPL-CURRENT/SAVE/RESET，【R24 追加】sendTestMail 对读同册 v1.1 MAIL-TEST（邮件区域共四 Action） |
| M3 | 字典 Key 均在 enum-pool.md 有定义 | ✅ EP-IDENT-01/02/03、EP-CONFIG-07；【R20】EP-AUDIT-01/02、EP-IDENT-06；【R21】EP-ANN-01/02（enum-pool.md §3.8）、EP-AUDIT-01 扩值（§3.7）；【R23】EP-AUDIT-01 扩至 28 值、EP-IDENT-10（enum-pool.md v1.4）；【R24】EP-IDENT-12（v1.5 §3.1）、EP-MAIL-01（v1.5 §3.9）、EP-AUDIT-01 扩至 30 值、【R24 追加】再扩至 **31** 值（mail_test_sent，v1.6 §3.7） |
| M4 | 占位符残留 | ✅ 无（`{{…}}` 是 i18n 插值占位） |
| M5 | 变更记录含本次更新行 | ✅ §9 v1.3 行；v1.4 行（【R21-W3】）；v2.0 行（【R24】） |
| FX 抽核 | FX-023/FX-034/FX-055/FX-063/FX-123 逐条对照 AdminPage.jsx/ProtectedRoute.jsx 行号（v1.0）；【R20】FX-025、FX-067、§4.4 重置按钮、§4.6 逐条对照 api-D-01-admin.md v1.1、api-D-02-settings.md v1.1、api-P-04-audit.md；【R21】§4.7 校验规则逐条对照 api-P-05-announcement.md §4.4.2（500 字符、http(s)、级别、未来时刻）与 PRD §5.5 一致；【R21-G1 修订】§4.7 按钮可见性两条规则（W-3 用户裁定「发布始终可见」）与时间行按段拼接（W-4）经用户裁定复核，接口语义不变（ANN-UPDATE 对已撤下仍 409）；【R23】§4.8 与 api-D-01-admin.md v1.2 A8 逐条对读（body `{userId}`、400/404 分支、`resetLink`/`expiresIn` 响应、签发不销毁会话不触发 refresh）、邮箱列与 A1 的 `emailMasked`/`email` 子文档语义（S-01 API v1.2 §4.1）一致、审计五新词条与 enum-pool v1.4 §3.7 追加顺序一致 | ✅ 引用行号均经归档会话 Read 核实；【R21】【R23】校验口径经与 API 文档对读核实 |
