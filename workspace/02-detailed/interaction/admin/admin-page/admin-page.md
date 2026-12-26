# PageSpec — 管理后台页（管理员视角）

| 属性 | 值 |
|------|-----|
| 文档性质 | v1.0 部分为逆向归档：如实反映现有实现（组件、文案、交互均为现网事实）。v1.1 增量以【R20】标注，v1.2 增量以【R21】标注，v1.3 增量以【R23】标注，v1.4 增量以【R21-W3】标注（Gate 2 W3 用户裁定，已随代码实现）；v2.0 增量以【R24】标注（后台分区重构，已随 R24 上线——2026-12-20，PR #95）；v3.0 增量以【R25】标注（后台卡片首页与区域页、发信服务配置表单——已发布（2026-12-21，PR #96））；v4.0 增量以【R26】标注（站点设置区域的品牌定制块——已发布（2026-12-22，PR #97））；v4.1 增量以【R27】标注（通行密钥带来的后台随动——已发布（2026-12-26，PR #98）） |
| 版本 | v4.1 |
| 状态 | 稳定（v1.0）+ 已发布（v1.1【R20】2026-11-24 PR #91；v1.2【R21】、v1.4【R21-W3】2026-12-19 PR #93；v1.3【R23】2026-12-19 PR #94，邮件通道待启用；v2.0【R24】2026-12-20 PR #95；v3.0【R25】已发布（2026-12-21，PR #96））+ v4.0【R26】已发布（2026-12-22，PR #97）；v4.1【R27】已发布（2026-12-26，PR #98）（2026-12-25） |
| 最后更新 | 2026-12-26 |
| 用户类型 | 管理员（唯一可见/可操作角色；页面级双守卫，见 §7） |
| 覆盖页面 | 【R25 v3.0】后台两级：`/admin` 是卡片首页「所有设置」，六个区域页各自独立网址——`/admin/users` 用户、`/admin/templates` 赛制模板、`/admin/announcements` 公告、`/admin/mail` 邮件（含模板编辑视图；【R25】第一块改为发信服务配置表单）、`/admin/audit` 审计日志、`/admin/settings` 站点设置；外壳、卡片首页与区域页骨架见 §4.0（R24 的左侧导航七区域由 v3.0 取代，区域内容原样保留）；页面顶部另有全局公告横幅，规格在 announcement-banner PageSpec（七个网址的白名单以 announcement-banner 册为准）；【R23】用户表「邮箱」列与「重置密码」行操作、签发后的链接弹窗（§4.8）；【R24】用户表「邮箱状态」（§4.1） |
| 上游依据 | FL v1.8 §2.3（后台左侧导航七区域与「后台总览」「邮件」两新菜单）；AA v1.6 §2.3.1（D-01 后台分区与只读总览）/ §2.4.6（P-06-01 邮件模板管理）；【R24】设计方案 R24-分区与邮件设计说明.md §1（视觉基线 D150、导航与路由模型 D151）、用户裁定 D116/D117、设计决策 D148/D149（A10/A1 增量）；api-D-01-admin.md v1.3（A1 含 `emailStatus`/`emailPendingMasked`、A10 总览聚合）、api-D-02-settings.md v1.2、api-S-03-gallery.md v1.1（GAL-UNPUBLISH）、api-S-01-auth.md v1.3（LOGOUT、TOTP-STATUS）、api-P-04-audit.md v1.4（AUDIT-LIST，EP-AUDIT-01 31 值）、api-P-05-announcement.md v1.1（ANN-DETAIL 含 `lastAction`、ANN-PUBLISH、ANN-UPDATE、ANN-WITHDRAW）、api-P-06-mail.md v1.1（MAIL-TPL-CURRENT/SAVE/RESET、MAIL-TEST【R24 追加】）；【R25】FL v1.9（管理员「所有设置」与「邮件」两行）、AA v1.7 §2.3.1（D-01 卡片首页 + 区域页）、设计方案 [R25-后台重设计与发信服务设计说明.md](../../../prd/R25-后台重设计与发信服务设计说明.md) §1（决策 D206~D219）、D-01 PRD v1.4 FR-10 修订注 / FR-11 / FR-12、P-06 PRD v1.2 §5.9；api-D-01-admin.md v1.4（A10 的 `mail` 状态对象与 `templateCount` / `publicTemplateCount`）、api-P-06-mail.md v1.2（MAIL-SET-CURRENT/SAVE/CLEAR、MAIL-TPL-CURRENT 的 `mail` 取代 `mailReady`、§4.4.12）、api-P-04-audit.md v1.5（EP-AUDIT-01 33 值、五个校验器）、select-pool v1.8（SP-14 标签定稿）；【R26】FL v1.10 §2.3.3.4「站点品牌」行、AA v1.8 §2.4.8（P-08-01，D224）与 §2.4.7（D227）、设计方案 [R26-站点品牌与部署形态定制设计说明.md](../../../prd/R26-站点品牌与部署形态定制设计说明.md) §1（决策 D256~D263）、P-08 PRD v1.0 §5、api-P-08-branding.md v1.0（BRANDING-CURRENT/SAVE/CLEAR）、api-P-04-audit.md v1.6（EP-AUDIT-01 35 值）、enum-pool v1.8 §3.10（EP-BRAND-01/02）、select-pool v1.9（SP-12 brand 分组）；【R27】D-01 PRD v1.5 FR-2 / FR-6 / FR-12、api-D-01-admin.md v1.5（A1 的 `passkeyCount`、A7 前置条件放宽并改调 `resetTwoFactor`、A10 的 `selfTotp.passkeyCount`）、api-P-04-audit.md v1.7（通行密钥五事件与 detail 新键，EP-AUDIT-01 40 值）、select-pool v2.0（SP-12 40 选项）、设计方案 [R27-通行密钥登录设计说明.md](../../../prd/R27-通行密钥登录设计说明.md) §1.3 ⑤（决策 D328） |
| 实现锚点 | src/AdminPage.jsx（v2.0 改造为后台骨架 + 七区域）、src/services/adminService.js、src/services/GalleryService.js:76-92、src/components/ProtectedRoute.jsx、src/context/FeedbackContext.jsx、src/App.jsx（后台路由组）；【R20】`src/components/admin/AuditLogCard.jsx`、`src/services/auditService.js`；【R21】`src/components/admin/AnnouncementCard.jsx`、`src/services/announcementService.js`；【R23】`adminService.issuePasswordResetLink`；【R24】规划落点 后台导航骨架组件（永久 Drawer + temporary Drawer）、总览区域组件、邮件区域与模板编辑视图组件（新建，`src/components/admin/` 下）、`src/services/mailTemplateService.js`（新增，MAIL-TPL-* 三接口）；【R25】规划落点 后台外壳组件改写（AppBar 首位返回箭头、移除 Drawer 与导航、嵌套主题）、卡片首页组件（取代总览区域组件）、区域页头组件（返回链接 + h1）、发信服务配置卡片组件、`src/services/mailSettingsService.js`（新增，MAIL-SET-* 三接口）、`src/utils/mailSettings.js`（新增，预校验与三态判定）、`e2e/admin-home.e2e.js` 与 `e2e/mail-settings.e2e.js`（新增，见 §8.14） |
| 交互确认方式 | d4 分册 Step 4 七项确认在本流水线运行中无交互用户，v1.0 以「逐项对代码核对」替代；v1.1 的【R20】增量依据用户裁定 D44、D45 与 R20 §11.1 的 Q6；v1.2 的【R21】增量依据用户裁定 D66/D67 与默认项 D71 及设计决策 D78~D82；v1.3 的【R23】增量依据用户裁定 D83/D87 与决策 D90/D99、D108~D111；v2.0 的【R24】增量依据用户裁定 D114/D116/D117（模板后台、后台七区域各自网址、frontend-design 方法）与设计决策 D148~D155、设计方案 §1 自查（D155），确认记录见 §8.0；v3.0 的【R25】增量依据用户裁定 D164~D169（AA v1.7 更新记录）与设计决策 D206~D219（设计方案 §1.7）、设计方案 §1.6 自查，确认记录见 §8.0；v4.0 的【R26】增量依据负责人裁定（2026-12-21，入口三轮选择题，以条目内容引用——AA v1.8 更新记录）与设计决策 D224~D229、D256~D263（设计方案 R26 §1），确认以设计方案的自查与本册 §9 v4.0 行的逐条对读替代；v4.1 的【R27】增量依据负责人裁定 D269~D273（2026-12-25，入口三轮选择题——AA v1.9 更新记录）与设计决策 D317~D329（设计方案 R27 §1.6、§1.5 自查），本册核查记录见 §9 输出自检记录的【R27】v4.1 核查行 |

> 组件命名说明：本栈（react-vite-web）无 d4 分册中的 ScmListPage/ScmCardPage 组件映射（📎 该映射为 vue3-engine 参考实现），页面按本栈规约为 MUI 函数组件 + hooks（profiles/react-vite-web/skills/frontend-specs/SKILL.md「组件与状态」）。下文组件均以实际 MUI 组件名如实登记。

## 1. 模块元信息（FX-001~005）

| # | 项 | 值 |
|---|----|----|
| FX-001 | 模块编码/名称 | 页面归属多模块（FL 菜单组「用户治理 / 配置治理」= D-01、「注册准入开关」= S-01-03、「广场下架」= S-03-04；【R20】「两步验证重置」= S-01-04、「审计日志」= P-04；【R21】「公告管理」= P-05-01），按页面归档为 `admin/admin-page`（input：FL §2.3；本页无独立模块编码，编码以 AA 为准挂在各域） |
| FX-002 | 所属 App / 技术栈 | debate-timer SPA（React 19 + Vite + MUI）。【R24 v2.0】后台路由组七条：`/admin`（总览）、`/admin/users`、`/admin/templates`、`/admin/announcements`、`/admin/mail`、`/admin/audit`、`/admin/settings`，均 `ProtectedRoute adminOnly` + `React.lazy`（规划：src/App.jsx 后台路由组；v1.x 的单条 `/admin` 由总览区域原地承接，不重定向——D151）。【R25 v3.0】七条路由不变（src/App.jsx:107-122），`/admin` 的含义由「总览」改为「卡片首页」，仍是原地承接、不重定向（D206） |
| FX-003 | 业务类型 | master_data / 台账治理（承 api-D-01-admin.md「功能类型：台账+主数据治理」，无状态机单据、无审批流）；【R21】公告管理卡为主数据类单实体管理；【R24】邮件区域为主数据类单实例六键管理（承 api-P-06-mail.md「功能类型：主数据类」）；【R25】发信服务配置为主数据类单实例八键管理（同册 v1.2 §1.2），卡片首页为只读聚合 |
| FX-004 | 页面类型 | 【R24 v2.0】config（后台骨架 = 左侧永久导航 + 各区域独立页；每区域页内为卡片/表格纵向堆叠，邮件区域含列表态与编辑态两态视图由查询参数 `?edit=<type>:<language>` 驱动。非 hybrid：无左树右表、无拖拽/画布/实时试算；v1.x 的「五卡单页」形态由本版废止，卡片内容按 §4.0 区域归属表搬迁）。【R25 v3.0】仍是 config：后台两级 = 卡片首页（只读聚合 + 六个入口）+ 六个区域页（内容不变）；不再有左侧导航；邮件区域新增一张内嵌表单（发信服务配置，§5.4），列表态 / 编辑态仍由 `?edit=` 驱动 |
| FX-005 | 布局骨架 | 【R25 v3.0】七个网址共用一个外壳：吸顶 AppBar（首位「返回计时台」的返回箭头、「管理后台」标题、语言 / 明暗 / 退出）+ 内容区（maxWidth 1200 居中）。`/admin`：h5 标题「所有设置」+ 右侧账号行 + 六张卡片的网格（<900 单列、900~1199 两列、≥1200 三列）+「最近动态」；区域页：「‹ 所有设置」返回链接 + 区域标题（h1）+ 内容（§4.0 FX-18h~18r）。R24 v2.0 的左侧导航 220px 与手机抽屉、v1.x 的「AppBar + Container lg + Stack 五卡」骨架均由本版取代 |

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
| 【R25】getMailSettings | 进入邮件区域（表单与状态块共用的读取）、「重试」 | GET /api/admin/mail-settings/current（P-06 MAIL-SET-CURRENT） | mailSettingsService.getCurrent（规划新增） | 邮件区域块一与块二（§5.4 / §4.10）；只读、不写审计 |
| 【R25】saveMailSettings | 发信服务表单「保存」按钮 | POST /api/admin/mail-settings/save（P-06 MAIL-SET-SAVE，body 封闭八键，`port` 为数字） | mailSettingsService.save（规划新增） | 邮件区域块一（§5.4 FX-076~078）；成功后用响应的读取视图回填块一与块二；400 按 `field` 落到对应字段；审计由服务端写入（`mail_settings_updated`，内容没变且密码留空时不写） |
| 【R25】clearMailSettings | 发信服务表单「清除配置」按钮 → 确认弹窗 | POST /api/admin/mail-settings/clear（P-06 MAIL-SET-CLEAR，无请求体） | mailSettingsService.clear（规划新增） | 邮件区域块一（§5.4 FX-079）；成功后用响应回填并提示；审计由服务端写入（`mail_settings_cleared`，无后台记录时幂等不写） |
| 【R26】getSiteBranding | 站点设置区域挂载、保存 / 恢复成功后回填（表单与来源行共用的读取）、「重试」 | GET /api/admin/site-branding/current（P-08 BRANDING-CURRENT） | brandingService.getCurrent（规划新增） | 站点设置区域（§5.5） |
| 【R26】saveSiteBranding | 站点品牌表单「保存」按钮 | POST /api/admin/site-branding/save（P-08 BRANDING-SAVE，body 封闭六键，`logo` 为 base64 或省略、`logoRemove` 布尔） | brandingService.save（规划新增） | 站点设置区域（§5.5；涉及词条 `admin.siteBranding.*` 43 键） |
| 【R26】clearSiteBranding | 站点品牌表单「恢复默认」按钮 → 确认弹窗 | POST /api/admin/site-branding/clear（P-08 BRANDING-CLEAR，无请求体） | brandingService.clear（规划新增） | 站点设置区域（§5.5） |

Action 后置统一行为：成功 → `refresh()` 全量重载数据源（AdminPage.jsx:236,249,270,350,371）；失败 → `setError(message)` 页面级错误条（AdminPage.jsx:235,248,269,349,370）。【R26】本册 Action 共 **28 项**（v1.0 13、R20 3、R21 4、R23 1、【R24 追加】1、R25 3、【R26】3）。错误消息为服务端英文机器串直显（api-D-01-admin.md §3.4；toServiceError 包装带前缀，apiClient.js:32-40）。【R20】`listAuditLogs` 不走页面级错误条，错误在卡内显示；【R20】`resetTotp` 成功后走 `refresh()`。【R21】公告管理卡四个 Action 同审计卡模式：不走页面级错误条、错误在卡内显示，成功后卡内自拉 `getAnnouncement` 刷新（不触发全量 `refresh()`——公告与其他台账数据无关），并以 notify success 反馈（§4.7）。【R25】发信服务表单的三个 Action 不走页面级错误条：读取失败在卡片内重试；保存被拒按 `field` 落到对应字段或卡片内提示条（§5.4 FX-078）；成功不触发任何 `refresh()`——块一与块二直接用保存 / 清除响应里的读取视图更新（D211）。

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
| 【R24】P-06 MAIL-TPL-CURRENT/SAVE/RESET（【追加】MAIL-TEST） | api-P-06-mail.md v1.1 §4.4 | 邮件区域三块的数据源（§4.10/§4.11；【追加】测试发送表单亦在 §4.10）；`mailReady`/`edited`/`defaultHtml` 等字段的消费。【R25】`mailReady` 字段自 P-06 API v1.2 起移除，改附 `mail` 状态对象；本册自 v3.0 起不再消费该响应里的 `mail`（邮件区域的状态块改读 MAIL-SET-CURRENT，见下一行与 D211） |
| 【R25】P-06 MAIL-SET-CURRENT / SAVE / CLEAR 的读取视图 | api-P-06-mail.md v1.2 §4.4.9~§4.4.11、§4.4.12 | 邮件区域块一（表单预填）与块二（状态块）共用：`configured`（第一级）、`source`、`userVisible`（第二级镜像）、`missing`、`hasPassword`、`settings` 的七个非保密字段、`updatedAt` / `updatedBy`；密码与封套永不出现在响应里（§4.10 / §5.4） |
| 【R25】EP-IDENT-04 配置来源（`admin` / `env`） | enum-pool.md v1.7 §3.1（复用登记）；api-D-01-admin.md v1.4 §3.4 | 首页邮件卡的「使用后台保存的配置 / 使用服务器默认配置」（FX-40c）；邮件区域状态块的来源短语（§4.10 块二）；表单三态头行的判定（FX-073） |
| 【R25】EP-MAIL-02 加密方式（`starttls` / `ssl`，SP-14） | enum-pool.md v1.7 §3.9；select-pool.md v1.8 SP-14 | 发信服务表单「加密方式」下拉的两个选项（选项即 wire 值，§5.4 FX-072）；审计详情里 `security` 的取值显示 |
| 【R25】EP-MAIL-03 未配置原因类别（`host` / `from` / `link_base` / `password`） | enum-pool.md v1.7 §3.9；api-P-06-mail.md v1.2 §4.4.9 | 首页邮件卡与邮件区域状态块「还缺……」一行的映射（`host` → 服务器地址、`from` → 发件人、`link_base` → 站点地址；`password` 单独成句，FX-40c / §4.10 块二） |
| 【R25】EP-AUDIT-01 扩至 33 值 | enum-pool.md v1.7 §3.7；select-pool.md v1.8 SP-12（`mail` 分组 +2） | 审计日志卡「事件类型」下拉 33 个选项、八组不变（§4.6；【R26】已扩至 35 值 / 九组含 brand 分组——见 §4.6 回写）；首页「最近动态」里 `mail_settings_updated` / `mail_settings_cleared` 的事件名词条 |
| i18n 词条组 | src/locales/{zh-Hans,en,fr-CA}.json | `admin.*`（title/subtitle/usersTitle/usersDesc/templatesTitle/templatesDesc/role/roleUser/roleAdmin/status/active/disabled/actions/createUser/enable/disable/makeAdmin/makeUser/delete/owner/editTemplate/confirmDeleteUser/confirmDeleteTemplate/editingOtherUser/registrationTitle/registrationDesc/registrationOn/registrationOff）、`share.status/enabled/disabled/openDisplay`、`gallery.unpublish/unpublishConfirm/publicChip`、`settings.confirmTitle/templateCurrent/backToTimer`、`common.delete`、`auth.username/password/logout`、`timer.darkDark/darkLight`（zh-Hans 值经本文档会话逐一核读）。【R25】新增 `admin.home.*`（18 键）、`admin.mail.settings.*`（45 键）、`admin.mail` 的状态与测试 8 键、`audit.event.mail_settings_*` 两键与五个 `audit.detail.*` 键——共 78 键，逐条见 §4.9 / §4.10 / §5.4 词条表；停用 9 键（§9 v3.0 行） |

下拉数据源获取（d4 §3.6 对照）：本页无字典批量接口、无 modalSelect——角色下拉为静态两值 MenuItems，其余展示字段均为列表接口直接投影。

## 4. 列表页（FX-021~051）

【R24 v2.0】本章原为单页五卡布局；v2.0 起后台拆为七个区域页，卡片内容**原样搬迁、功能不变**——下文 §4.1~§4.8 的卡片规格全部继续有效，只换了挂载位置（见 §4.0 区域归属表）；§4.9（总览）、§4.10（邮件区域）、§4.11（邮件模板编辑视图）为 v2.0 新增区域规格。两个台账区块仍是 `Table size="small"`。【R25 v3.0】外壳再变、内容不动：§4.0 改写为卡片首页与区域页骨架（R24 的导航条目停用）；§4.9 改写为卡片首页（原「总览」并入）；§4.10 的块一改为发信服务配置表单（表单规格在 §5.4）、块二的状态改读发信服务配置；§4.1~§4.8 与 §4.11 的内容规格继续有效。

### 4.0 后台骨架：外壳、卡片首页与区域页（【R25 v3.0】；设计方案 R25 §1.4 ①~⑤，决策 D206~D210、D214）

【R25 v3.0】后台从「左侧导航 + 七个区域」改为「卡片首页 + 六个区域页」两级（用户裁定 D164）。R24 v2.0 的 FX-18a~18e——导航项、选中态、常驻 Drawer、手机抽屉与汉堡按钮——自本版起**停用**（代码落点：`AdminLayout.jsx:94-222` 的导航 Drawer 与 `navItems.js` 的七项清单随之改写）；各区域里的内容**原样保留**，只换了外壳与摆放。R24 设计方案 §1.4 ①② 的线框自此作废，以本节与设计方案 R25 §1.4 为准。

| # | 项 | 规格 |
|---|----|----|
| FX-18h | 外壳（七个网址相同） | AppBar 吸顶：首位是「返回计时台」的图标按钮（`ArrowBack`，`aria-label` 复用 `settings.backToTimer`「返回计时台 / Back to timer / Retour au chronomètre」；点击先过未保存拦截再去 `/`——从 R24 导航底部迁回 AppBar 首位，与设置页 AppBar 同一做法，`SettingsPage.jsx:153-160`）；标题固定为 `admin.title`（「管理后台」），不再随区域变化、也不再是页面的 h1；语言 / 明暗 / 退出留在原位（`AdminLayout.jsx:256-273`）。内容容器 maxWidth 1200 居中（`:277-279` 的口径不变）。手机宽度下 AppBar 保持单行（R24 FX-18f 的 W-6 裁定继续有效） |
| FX-18i | 卡片网格与顺序 | `/admin` 标题下是六张卡的网格，顺序固定：用户、赛制模板、公告、邮件、审计日志、站点设置（D-01 PRD v1.4 FR-12）。列数 `gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', lg: '1fr 1fr 1fr' }`——<900 单列、900~1199 两列、≥1200 三列；同一行等高（`alignItems: stretch`），最小高度 116px，间距 16。读的顺序就是 Tab 的顺序 |
| FX-18j | 卡片解剖 | 每张卡 = 图标（24px、`primary.main`、`aria-hidden`；六张依次是 `PeopleOutlined` / `FormatListNumberedOutlined` / `CampaignOutlined` / `MailOutlined` / `ReceiptLongOutlined` / `TuneOutlined`，均在已装的 `@mui/icons-material` 9.2.0 里）+ 区域名（subtitle1、字重 500；词条沿用 `admin.nav.users` 等六个键——键名带 nav 是 R24 留下的，不迁移）+ 状态行（body1，`text.primary`）+ 补充行（body2，`text.secondary`）+ 标题行右端一枚箭头（`ChevronRightOutlined`，`aria-hidden`）。状态小图标只有邮件卡有（FX-18r） |
| FX-18k | 卡片摘要取数 | 六张卡的全部文字来自 A10 一次聚合（api-D-01-admin.md v1.4 §4.4.2），逐卡对应见 §4.9 表 FX-40b；不另发请求 |
| FX-18l | 整卡链接与进入提示 | 整卡是一枚链接：MUI `CardActionArea` 渲染为路由链接（`component={RouterLink}`），可访问名称 = 卡内文字（区域名 + 状态行 + 补充行）。进入提示只有箭头与状态变化：悬停时 `CardActionArea` 默认高亮（`action.hover` 底色）且描边换成 `primary.main`；键盘聚焦时整卡 2px `primary.main` 外框、外偏移 2px（经 `focusVisibleClassName` 加在卡片上；`CardActionArea` 默认的 12% 高亮照旧）。不另加「进入 →」文字按钮 |
| FX-18m | 账号行 | 首页标题右侧（<900 折到标题下方、左对齐）两行：账号名（subtitle2、字重 500，取 `useAuth().user.username`——`AuthContext.jsx:26`）+「两步验证已开启 / 未开启」（caption，取 `selfTotp.enabled`，`admin.home.selfTotpOn` / `selfTotpOff`）。整行是一枚链接去 `/settings/account`（设置页「账号与安全」栏，既有网址），读屏名称 `admin.home.selfLinkAria`；离开后台前过未保存拦截 |
| FX-18n | 区域页头与返回 | 六个区域页的内容区自上而下：① 「‹ 所有设置」文字链接——`ArrowBack` 小号（`aria-hidden`）+ `admin.home.title`，`aria-label` = `admin.home.backAria`（「返回所有设置」），点击先过未保存拦截再去 `/admin`；它是内容区的第一个可聚焦元素；② 区域标题：`AreaHead` 的 h6 改渲染为 h1（词条与字重不变），副文本只有用户 / 赛制模板 / 站点设置三页有（沿用 `admin.usersDesc` / `admin.templatesDesc` / `admin.registrationDesc`）；③ 区域内容（各卡外壳换成 FX-18p 的样式，内容不动）。「当前在哪个区域」只由这一行 h1 说明 |
| FX-18o | 键盘与焦点 | 首页 Tab 顺序：AppBar 三项 → 账号行 → 六张卡（先后 = 显示顺序）→「查看全部」；卡片上 Enter 与空格都可进入（`CardActionArea` 的按钮语义）。点卡片进入区域页后，焦点落在区域标题（h1 设 `tabIndex=-1` 后程序聚焦）；点「所有设置」回到首页后，焦点落在刚离开的那张卡（数据到齐后聚焦；加载失败则落在「重试」按钮）。直接输入网址或带 `?edit=` 进入时不做焦点处理（FX-42a 的焦点规则不变）；浏览器的前进 / 后退不做焦点处理 |
| FX-18p | 视觉范围（后台内嵌套主题） | `AdminLayout` 内用嵌套 `ThemeProvider`：`shape.borderRadius` 8、`MuiCard` 无阴影 + 1px `divider` 描边；调色板沿用外层主题（明暗都随之）。`theme.js` 不改，后台以外的页面不受影响（用户裁定 D165、设计决策 D209） |
| FX-18q | 加载、失败与旧链接 | 首页：A10 加载中标题下一条线性进度；失败整页 `common.loadFailed` + 「重试」（聚合任一来源失败即整体 500，不做部分降级）。`/admin` 原地变首页、不重定向（D206）：收藏或外链到 `/admin` 的人看到的是卡片首页 |
| FX-18r | 状态色与小字 | 状态色只用于图标、提示条与破坏性按钮，不给小字上色（浅色模式下 `warning.main` 在白底上 3.11:1——设计方案 §1.2）。邮件卡的状态小图标：`configured` 为 true → `success` 色 `CheckCircleOutlineOutlined`；否则 → `warning` 色 `ErrorOutlineOutlined`；放在标题行右端、箭头之前 |

**沿用与停用的 R24 条目**（历史登记，编号不变）：

| # | 项 | 规格 |
|---|----|----|
| FX-18a |【R25 停用】导航项清单（三语） | 七项，顺序固定——`admin.nav.overview` 总览（/admin）、`admin.nav.users` 用户（/admin/users）、`admin.nav.templates` 赛制模板（/admin/templates）、`admin.nav.announcements` 公告（/admin/announcements）、`admin.nav.mail` 邮件（/admin/mail）、`admin.nav.audit` 审计日志（/admin/audit）、`admin.nav.settings` 站点设置（/admin/settings）。纯文字（无图标）、无分组无眉标（D151/设计方案 §1.6-2） |
| FX-18b |【R25 停用】选中态 | 当前网址对应的导航项：文字全亮 + 左侧 3px 圆角短条（浅色 `#90caf9`、暗色 primary）；悬停为 8% 白色叠加；不使用阴影与圆角卡片块（D151） |
| FX-18c |【R25 停用】常驻形态（≥900px） | MUI 永久 Drawer，宽 220px，浅色模式实心 primary `#1e3a5f`（文字反白）、暗色 `#1a2332`；「返回计时台」文字按钮固定在导航**底部**（从 v1.x AppBar 返回箭头位迁入，D151）；AppBar 保留语言/暗色/退出（标题位由当前区域名取代，AppBar 本身并入内容区顶部） |
| FX-18d |【R25 停用】抽屉形态（<900px） | MUI temporary Drawer + 蒙层；AppBar 左端汉堡 IconButton（`aria-label` 三语 `admin.nav.openMenu`）；选择导航项后自动收起并聚焦内容区标题；Esc 与点蒙层关闭（关闭后焦点回汉堡按钮） |
| FX-18e |【R25 停用】键盘操作（由 FX-18o 取代） | 导航项为 `role="navigation"` 列表内可聚焦链接（Tab 顺序=显示顺序，Enter 触发跳转）；当前项带 `aria-current="page"`；抽屉打开时焦点进入第一个导航项、Tab 循环圈定在抽屉内（MUI Modal 焦点陷阱默认行为）、关闭后焦点回落汉堡按钮；全程无鼠标依赖 |
| FX-18f | 旧链接兼容（【R25】继续有效） | `/admin` 由总览区域原地承接（不重定向）；v1.x 收藏或外链到 `/admin` 的人看到的是总览（内容变化的说明见区域归属表注记）。【R25 v3.0】`/admin` 改由卡片首页原地承接，看到的是「所有设置」（D206）。窄屏顶栏形态（【2026-12-20 W-6 负责人裁定】保留现状不改代码）：后台 AppBar 在 375 等窄屏下保持**单行**，与设置页顶栏的折两行（语言选择器掉到第二行，见 S-01-account §5.0 FX-15 注记）形态不同系有意保留——后台 AppBar 右侧控件少（语言/暗色/退出），放得下一行 |
| FX-18g | 公告横幅 | 登录后全局横幅（announcement-banner PageSpec）在七个网址上照常显示于 AppBar 之上——其路径白名单需把 `^/admin$` 扩为七个后台网址（横幅册增量，本册只登记依赖） |

**区域归属表**（v1.x 卡片 → v2.0 区域页 →【R25】卡片首页的六张卡；区域内容规格不变）：

| v2.0 区域 | 网址 | 承接的 v1.x 内容 | 规格所在节 |
|-----------|------|------------------|-----------|
| 【R25】首页「所有设置」（取代 v2.0 的总览） | `/admin` | 取代 v2.0 的总览区域：原总览的五行并入各卡、「最近动态」留在网格下方（D172） | §4.9 |
| 用户 | `/admin/users` | 用户卡（创建表单 §5.1 + 用户台账 §4.1 + 重置密码流程 §4.8） | §4.1/§4.8/§5.1 |
| 赛制模板 | `/admin/templates` | 模板台账卡（§4.2）+ 广场下架行操作 | §4.2 |
| 公告 | `/admin/announcements` | 公告管理卡（§4.7） | §4.7 |
| 邮件 | `/admin/mail` | （v2.0 新增区域：通道状态、邮件模板、找回密码说明三块；【R25】四块：发信服务配置表单、发信服务状态、邮件模板、找回密码说明） | §4.10/§4.11/§5.4 |
| 审计日志 | `/admin/audit` | 审计日志卡（§4.6；筛选值域随 EP-AUDIT-01 **31** 值【R24 追加】→ **33** 值【R25】→ **35** 值【R26，brand 分组】→ **40** 值【R27，`auth` 分组 +5 通行密钥事件；实现回写 2026-12-26】） | §4.6 |
| 站点设置 | `/admin/settings` | 注册开关卡（§5.2） | §5.2 |

注记：`refresh()` 全量重载（§2 Action 后置行为）按区域拆分——用户区域拉 A1、赛制模板区域拉 A5、站点设置区域拉 D-02 S1，各区域**只拉自己要的数据**（后台与设置页分区裁定的同一原则；A10 总览自聚合）。各卡自管三态（审计卡/公告卡/邮件区域）不受影响。【R25】入口从左侧导航变为首页卡片，这条原则不变：首页只请求 A10，六个区域各拉各的；区域之间不再有常驻导航，回首页走区域页顶部的返回链接（FX-18n）。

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

> 【D330 注】链接被使用并完成重置后，该账号的全部通行密钥一并清空（口令验证器绑定不动、全部会话失效；S-01 API v1.5 PASSWORD-RESET-COMPLETE，D330 修订 D286）；本页不新增提示文案。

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
| 事件类型 | Select（单选，缺省「全部」） | 选项见 select-pool SP-12；下拉分组随 SP-12 现行分组列全为**九组**（认证与两步验证 auth、隐私说明 privacy、账号治理 account、设置与内容 content、站内公告 announce【R21】、找回与邮箱 recovery【R23】、邮件 mail【R24】、站点品牌 brand【R26】、审计 audit），**40** 个选项。历史扩值链：v1.3 时记「五组」，随三轮扩值修订为「七组」（原五组 + recovery + mail）【Gate 1 第 3 轮 W-4：选项数 30→31 随追加需求 mail_test_sent 入组】→【R24 v2.0】以 SP-12 为准列八组 31 选项 →【R25】`mail` 分组增 `mail_settings_updated` / `mail_settings_cleared` 两事件，选项 31→33、八组不变（select-pool v1.8 SP-12；`src/utils/auditView.js:42` 的 `mail` 分组随之扩两值）→【R26】新增 `brand` 分组（`site_branding_updated` / `site_branding_cleared` 两事件，位于 mail 与 audit 之间），选项 33→**35**、八组→**九组**（select-pool v1.9 SP-12；`src/utils/auditView.js:48` 的 `brand` 分组、`auditView.test.js:15-31` 断言 35 与组序）【2026-12-22 Gate 2 W-2：本行原记「八组/33」系 R25 口径，随 R26 实现就地回写】→【R27】`auth` 分组增五个通行密钥事件（`passkey_login_succeeded` / `passkey_login_failed` / `passkey_added` / `passkey_removed` / `passkey_renamed`），选项 35→**40**、九组不变（select-pool v2.0 SP-12；`src/utils/auditView.js:17-49` 的 `auth` 分组 14 项、共 40 值 / 9 组，`auditView.test.js:16` 断言 40 与组序；P-04 API v1.7 EP-AUDIT-01 扩至 40）【R27 实现回写（2026-12-26）：本行原记「九组/35」系 R26 口径，随 R27 实现就地补登，与同册 §4.12 FX-43e 一致】 |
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
| 详情 | 展开按钮；展开后在行下方显示 `detail` 的键值列表。键名走词条 `audit.detail.<键>`；值是角色或启停状态时用既有文案，否则原样显示（等宽字体）。【R25】发信服务配置两事件的五个键：`host` / `port` / `fromMasked` 原样等宽显示（`fromMasked` 已是脱敏形式）；`security` 显示 SP-14 的选项标签，不原样显示 `starttls` / `ssl`（`detailValueKind` 增一种 `security` 取值类型，`src/utils/auditView.js:113`）；`hasPassword` 是布尔，沿既有「是 / 否」（`common.yes` / `common.no`，`AuditLogCard.jsx:53-54`）；五个键名词条见 §4.10 词条表 |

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

### 4.9【R25 v3.0】卡片首页（`/admin`；设计方案 R25 §1.4 ②③④，决策 D207 / D208）

管理员进入后台的默认落点，页面标题「所有设置」（FL v1.9 管理员章的菜单名；三语由本节词条表定）。**只读**——不产生写操作、不写审计（A10，api-D-01-admin.md v1.4 §4.4.2）。六张卡是六个去处，每张卡用两行说「现在怎么样」；不做 KPI 大数字、图标圆底与涨跌箭头（设计方案 §1.6 自查 1~3）。R24 v2.0 的总览区域（五行「标签—值」+ 最近动态 + 常用入口，FX-40a~40e 的 v2.0 原文）自 v3.0 起并入卡片与账号行，处置见本节末表。

| # | 项 | 值 |
|---|----|----|
| FX-40a | 数据源与状态 | GET /api/admin/overview/summary（D-01 A10 v1.4，一次聚合）。加载中：标题下一条线性进度；失败：`common.loadFailed` + 「重试」（`common.retry`）——聚合任一来源失败即整体 500，不做部分降级、不显示半页；成功后一次渲染账号行、六张卡与「最近动态」 |
| FX-40b | 六张卡的文字 | 逐卡对应见下表；状态行 body1 `text.primary`、补充行 body2 `text.secondary`；卡的先后 = 读的顺序 = Tab 的顺序 |
| FX-40c | 邮件卡的状态行 | 四选一，按 A10 的 `mail`：`configured` 且 `source = admin` → `admin.home.mailOnAdmin`；`configured` 且 `source = env` → `admin.home.mailOnEnv`；未配置且 `missing` 含 `password` → `admin.home.mailOffPassword`；其余未配置 → `admin.home.mailOff`，`missing` 非空时紧接 `admin.home.mailMissing`（`{{missing}}` 把 `missing` 依次映射为词条：`host` → `admin.mail.settings.missingHost`、`from` → `missingFrom`、`link_base` → `missingLinkBase`，`password` 不进列表；中文用「、」连接，英法用「, 」连接） |
| FX-40d | 账号行 | FX-18m（标题右侧，链接去设置页「账号与安全」栏） |
| FX-40e | 最近动态 | 网格下方一块，无卡片外壳，阅读宽度 720（R24 W-5 裁定的宽度口径沿用）。标题行：左「最近动态」（`admin.overview.recentAudit`，subtitle2 字重 500），右「查看全部」（`admin.overview.viewAllAudit`，链接去 `/admin/audit`）。行 = `recentAudit.items` 逐条：时间（caption，`formatDateTime(at, lng)`，`title` 为完整时间）+ 事件名（`audit.event.<type>`）+ 操作者 → 所涉账号（`overviewParticipants(item)`，任一为空显示「—」）；不展开详情、不显示分页（累计条数在审计日志卡）。`items` 为空时一行 `admin.home.recentEmpty` |
| FX-40f | 不做什么 | 不做写操作入口（治理动作在各区域页）；不做刷新按钮；不做搜索框与「常用入口」（卡片就是入口）；不给摘要上状态色（只有邮件卡有一枚状态小图标，FX-18r） |

**六张卡的文字**（FX-40b；数据全部来自 A10，字段名见 api-D-01-admin.md v1.4 §4.4.2）：

| 顺序与卡 | 图标（`aria-hidden`） | 状态行（body1） | 补充行（body2） | 状态小图标 |
|---------|----------------------|----------------|----------------|-----------|
| ① 用户 | `PeopleOutlined` | `admin.overview.userCount`（「{{count}} 人」，`userCount`） | `admin.overview.newUsers7d`（「最近 7 天新增 {{count}}」，`newUsers7d`；为 0 或缺失时不显示） | — |
| ② 赛制模板 | `FormatListNumberedOutlined` | `admin.home.templateCount`（「{{count}} 份赛制模板」，`templateCount`；`count` 为 1 时走 `_one` 键） | `admin.home.publicTemplateCount`（「{{count}} 份公开在模板广场」，`publicTemplateCount`；为 0 照常显示） | — |
| ③ 公告 | `CampaignOutlined` | `announcement` 非 null：正文纯文本截断到 80 字符加省略号（`truncateOverviewAnnouncement`）；为 null：`admin.overview.noAnnouncement`（「暂无公告」） | 非 null 时：`admin.announceTimePublished`（「发布于 {{time}}」，`publishedAt`）+ 级别小标签 `admin.announceLevelImportant` / `admin.announceLevelNormal`（Chip size small）；为 null 时不显示 | — |
| ④ 邮件 | `MailOutlined` | FX-40c 四选一 | `admin.mail.userVisible` 或 `admin.mail.userNotVisible`，按 `mail.userVisible`——本轮恒为后者 | 已启用：`success` 对勾；未启用：`warning` 感叹号 |
| ⑤ 审计日志 | `ReceiptLongOutlined` | `admin.home.auditTotal`（「共 {{count}} 条记录」，`recentAudit.total`；为 0 照常显示） | `admin.home.auditLatest`（「最近一条：{{time}}」，`recentAudit.items[0].at`；`items` 为空时不显示） | — |
| ⑥ 站点设置 | `TuneOutlined` | `admin.registrationOn`（「注册已开放」）/ `admin.registrationOff`（「注册已关闭」），按 `registration.registrationOpen` | `registration.source = admin` 且 `updatedAt` 非空：`admin.overview.regChangedBy`（「由 {{name}} 于 {{time}} 设置」）；`source = env`：`admin.regNeverSet`（`{{state}}` 取 `admin.stateOpen` / `admin.stateClosed`）；都没有时不显示 | — |

**v2.0 总览的处置**（D172 的落实）：

| v2.0 总览里的内容 | v3.0 的去向 |
|------------------|------------|
| 页面标题「总览」（`admin.nav.overview`） | 页面标题改为「所有设置」（`admin.home.title`）；`admin.nav.overview` 停用 |
| 状态行 ① 用户 | 用户卡（状态行 + 补充行，词条沿用） |
| 状态行 ② 注册开关（行标签 `admin.overview.registration`） | 站点设置卡；行标签停用 |
| 状态行 ③ 当前公告（行标签 `admin.overview.currentAnnouncement`） | 公告卡；行标签停用 |
| 状态行 ④ 邮件通道（「已启用 / 未启用」） | 邮件卡——拆成两项事实两行（FX-40c 与 `admin.mail.userNotVisible`） |
| 状态行 ⑤ 两步验证（行标签 `admin.totpStatus` + `admin.overview.selfNote`） | 标题右侧账号行（FX-18m）；`admin.overview.selfNote` 停用，`admin.totpStatus` 仍被用户表列头使用 |
| 最近动态 | 网格下方，行格式不变；「查看全部」从列表下方移到标题行右侧 |
| 常用入口（`admin.overview.quickLinks`） | 取消——卡片就是入口；词条停用 |

**首页词条**（`admin.home.*`，三语，18 键；计数键沿用项目既有的 `_one` 写法——`count` 为 1 时取 `_one` 键，其余取原键，见 `src/i18n.security.test.js:101-117`）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.home.title` | 所有设置 | All settings | Tous les paramètres |
| `admin.home.backAria` | 返回所有设置 | Back to all settings | Retour à tous les paramètres |
| `admin.home.templateCount` | {{count}} 份赛制模板 | {{count}} templates | {{count}} modèles |
| `admin.home.templateCount_one` | {{count}} 份赛制模板 | {{count}} template | {{count}} modèle |
| `admin.home.publicTemplateCount` | {{count}} 份公开在模板广场 | {{count}} of them public in the gallery | dont {{count}} publiés dans la galerie |
| `admin.home.publicTemplateCount_one` | {{count}} 份公开在模板广场 | {{count}} of them public in the gallery | dont {{count}} publié dans la galerie |
| `admin.home.auditTotal` | 共 {{count}} 条记录 | {{count}} entries | {{count}} entrées |
| `admin.home.auditTotal_one` | 共 {{count}} 条记录 | {{count}} entry | {{count}} entrée |
| `admin.home.auditLatest` | 最近一条：{{time}} | Latest: {{time}} | Dernière : {{time}} |
| `admin.home.recentEmpty` | 还没有任何记录。 | No entries yet. | Aucune entrée pour l’instant. |
| `admin.home.selfTotpOn` | 两步验证已开启 | Two-step verification on | Vérification en deux étapes activée |
| `admin.home.selfTotpOff` | 两步验证未开启 | Two-step verification off | Vérification en deux étapes désactivée |
| `admin.home.selfLinkAria` | {{name}} 的账号与安全 | Account and security for {{name}} | Compte et sécurité de {{name}} |
| `admin.home.mailOnAdmin` | 发信服务已启用，使用后台保存的配置 | Mail service on, using the settings saved here | Service de courriel actif, selon les paramètres enregistrés ici |
| `admin.home.mailOnEnv` | 发信服务已启用，使用服务器默认配置 | Mail service on, using the server’s default settings | Service de courriel actif, selon les paramètres par défaut du serveur |
| `admin.home.mailOff` | 发信服务未启用 | Mail service off | Service de courriel désactivé |
| `admin.home.mailMissing` | ，还缺{{missing}} | , still missing {{missing}} | ; il manque : {{missing}} |
| `admin.home.mailOffPassword` | 发信服务未启用，保存的密码无法再用 | Mail service off: the saved password can no longer be used | Service de courriel désactivé : le mot de passe enregistré n’est plus utilisable |

首页**沿用**的既有词条（不新增）：`admin.nav.users` / `templates` / `announcements` / `mail` / `audit` / `settings`（卡片标题；键名里的 nav 是 R24 留下的，不迁移）、`admin.overview.userCount` / `newUsers7d` / `regChangedBy` / `noAnnouncement` / `recentAudit` / `viewAllAudit`、`admin.registrationOn` / `registrationOff`、`admin.regNeverSet`、`admin.stateOpen` / `stateClosed`、`admin.announceTimePublished`、`admin.announceLevelNormal` / `announceLevelImportant`、`admin.title`（AppBar 标题）、`settings.backToTimer`（返回计时台）、`common.loadFailed` / `retry`。首页的 R24 词条**停用**四键：`admin.overview.registration`、`admin.overview.currentAnnouncement`、`admin.overview.selfNote`、`admin.overview.quickLinks`。

### 4.10【R24 v2.0】【R25 v3.0 修订】邮件区域（`/admin/mail`，四块；设计方案 R25 §1.4 ⑥~⑬，决策 D211~D214）

【R25 v3.0】区域自上而下四块：①发信服务配置表单（新增，规格在 §5.4）②发信服务状态（R24 的「通道状态」——判据与数据来源都改了）③邮件模板 ④找回密码说明。R24 的两段「部署说明」文案——顶部横幅 `admin.mail.channelOffBanner`（「邮件功能尚未启用：在服务器上配置好……」）与 `admin.mail.channelOffHint`（「要启用它，请按部署说明配置邮件发送服务。」）——自 v3.0 起**停用**（用户裁定 D166：发信服务改在网页里配置，提示不再指向部署说明）。数据来源：①②共用 MAIL-SET-CURRENT 的读取视图，保存 / 清除的响应直接回填同一条结果（D211）；③仍读 MAIL-TPL-CURRENT。进入编辑视图（`?edit=`）时其余三块照常显示（R24 W-4 裁定继续有效）。

**块一：发信服务配置表单**（【R25】新增）——字段、三态、保存与清除的完整规格在 §5.4（FX-070~FX-084）。

**块二：发信服务状态**（FX-41a【R25 修订】；【R24 追加 D163】测试发送表单）

| 项 | 值 |
|----|----|
| 状态行 | 标签「发信服务」（`admin.mail.settings.title`）+ 状态 Chip：`configured` 为 true → `admin.mail.channelOn`「已启用」（success 色）；否则 `admin.mail.channelOff`「未启用」（中性灰）——与首页邮件卡同一对词。Chip 之后是来源短语：`source = admin` → `admin.mail.sourceAdminShort`（「使用后台保存的配置」）、`source = env` → `admin.mail.sourceEnvShort`（「使用服务器默认配置」）。R24 的行标签「邮件通道」（`admin.mail.channel`）停用 |
| 第二行 | 两项事实的第二件：`userVisible` 为 true → `admin.mail.userVisible`；为 false → `admin.mail.userNotVisible`（本轮恒为后者——D173 / D167）。只陈述事实，没有任何可点的开关（P-06 PRD v1.2 §5.9.5：它随新版隐私说明发布，界面无手动入口） |
| 未启用时的说明 | `missing` 含 `password` → `admin.mail.offPassword`（「保存的密码无法再用。请在上方重新输入密码并保存。」）；否则 `admin.mail.offNext`（「邮件发不出去。在上方保存发信服务配置后即可启用。」），`missing` 非空时另起一行 `admin.mail.offMissing`（`{{missing}}` 的映射同 §4.9 FX-40c）。两行都指向上方的表单，不出现配置项名称，也不出现部署说明 |
| 测试发送表单 | 发信服务**已启用**时渲染（未启用时不渲染——测试本身依赖发信服务）：收件地址输入框（label `admin.mail.test.addressLabel`「收件地址」、type=email、autocomplete=email、提交时 trim，格式「含 @」最小预检，不过显示 `auth.emailFormatError`）+ 主按钮「发送测试邮件」（`admin.mail.test.send`）+ 说明行 `admin.mail.test.hint`（「用当前邮件配置向这个地址真实发一封测试邮件。」）。**同步等 SMTP 结果**（api-P-06-mail.md §4.4.6 MAIL-TEST）：发送中按钮禁用并显示 `admin.mail.test.sending`（「发送中…」）；成功 → notify success + 块内 Alert `admin.mail.test.success`（「测试邮件已发送到 {{address}}，请查收。」）；投递失败（200 `sent:false`）→ 块内 Alert `admin.mail.test.failed`（「测试邮件发送失败：{{reason}}」——`{{reason}}` 是服务端脱敏后的可读原因）；429 → `admin.mail.test.tooMany`（「尝试次数过多，请 {{minutes}} 分钟后再试。」，`{{minutes}}` 由 `retryAfterSec` 向上取整到分钟、缺省 15——`MailArea.jsx:194-196` 的算法不变）；【R25】503（发信服务未配置——例如配置刚被另一位管理员清除）→ 块内 Alert `admin.mail.test.notConfigured`，状态块随即重读。测试邮件是固定内置三语文案、不走模板存储（D160） |
| 数据 | MAIL-SET-CURRENT 读取视图的 `configured` / `source` / `userVisible` / `missing`（api-P-06-mail.md v1.2 §4.4.9）。R24 读登录态 STATUS `mailReady` 的做法（`MailArea.jsx:52-54`）自 v3.0 起停用；MAIL-TPL-CURRENT 响应里的 `mail` 状态对象本页也不读（D211） |
| 加载与失败 | 与块一一起加载（同一个请求）：读取中两块各显示线性进度；读取失败 → 块一显示 `common.loadFailed` + 「重试」、块二不渲染（读不到就不猜）；模板块的加载与编辑不受影响（P-06 PRD v1.2 §5.9.8「读取配置失败」） |

**块三：邮件模板**（FX-41b，列表态；【R25】块号顺延，内容不变）

| 项 | 值 |
|----|----|
| 数据源 | GET /api/admin/mail-templates/current（P-06 MAIL-TPL-CURRENT）——六份一次取齐（含默认全文，编辑视图回填用） |
| 列表形态 | 六行列表（无表格线），每行：邮件类型（`admin.mail.typeReset` 重置密码 / `admin.mail.typeVerify` 验证邮箱，EP-MAIL-01）+ 语言名用**原语言名**（English / Français / 中文——与 `LanguageSwitcher.jsx:7-11` 组件内字面量同款，不引用不存在的词条键【Gate 1 第 2 轮 I-6：原引 `settings.tabLanguage` 在 src/locales 三文件中不存在】；如需词条化由代码阶段补一枚语言名词条）+ 修改状态（`admin.mail.unchanged` 未修改 / `admin.mail.edited` 已修改——状态词全站仅此一对）+ `›` 进入编辑。已修改行下加小字 `admin.mail.editedBy`（「由 {{name}} 修改于 {{time}}」，取 `updatedBy`/`updatedAt`） |
| 行点击 | 跳编辑视图：网址 `/admin/mail?edit=<encodeURIComponent(type:language)>`（如 `/admin/mail?edit=password_reset%3Azh-Hans`）；键盘可达（行焦点 + Enter） |
| 加载/错误/空态 | 列表自身三态（沿审计卡模式：线性进度 / `common.loadFailed`+重试 / 不存在空态——六键固定恒有默认值） |
| 键盘与焦点 | 行可 Tab 聚焦；进入编辑视图后焦点落在主题输入框 |

**块四：找回密码说明**（FX-41c，纯展示；【R25】块号顺延，内容不变）

| 项 | 值 |
|----|----|
| 内容 | 小节标题 `admin.mail.recoveryTitle`（「找回密码说明」）+ 正文 `admin.mail.recoveryBody`（两条途径说明：管理员签发链接随时可用；已验证邮箱自助重置需要邮件通道启用）——固定三语词条，不走模板存储、不可编辑（P-06 PRD §3.1） |
| 用途 | 回答「这个邮件区域和我有什么关系」——管理员看到邮件区域时最常问的问题就是找回密码怎么用 |

### 4.11【R24 v2.0】邮件模板编辑视图（`/admin/mail?edit=<type>:<language>`；设计方案 §1.4 ⑥；【R25】内容不变，只有离开方式随骨架改了）

同一路由的编辑态（列表态↔编辑态由查询参数驱动；返回列表即移除 `?edit=`）。整个后台方案里视觉投入最重的一处（D155），但控件刻意朴素：多行文本框 + 等宽字体，无语法高亮、无行号（§1.6-3）。进入编辑视图时，区域内其余三块（发信服务配置、发信服务状态、找回密码说明——【R25】块号更新）照常显示，作为区域上下文（【2026-12-20 W-4 负责人裁定】保留现状不改代码——编辑者不需要跳出编辑视图就能看到发信服务是否已启用）。

| # | 项 | 值 |
|---|----|----|
| FX-42a | 进入与返回 | 从列表行进入；页头 `admin.mail.editTitle`（「编辑 {{type}} · {{language}}」，type/language 用块三同款词条——【R25】块号更新）+ 右上「返回列表」（`admin.mail.backToList`）。焦点落主题输入框；返回后焦点回对应列表行 |
| FX-42b | 主题输入框 | TextField：label `admin.mail.subjectLabel`（「主题」）；1–200 字符（trim 后 `.length`），超长实时计数提示（400 会有 `Invalid template subject`——前端预校验超限时禁用保存）；纯文本，不解释 HTML |
| FX-42c | HTML 源码编辑区 | 多行 TextField（multiline，minRows 10，等宽字体 `MONO` 口径）：label `admin.mail.htmlLabel`（「HTML 正文」）；内容为该份**生效内容**（已编辑为自定义值、未编辑为默认全文——MAIL-TPL-CURRENT 的 `subject`/`html` 字段）；上限 65,536 字符（前端预校验超限禁用保存） |
| FX-42d | 实时预览 | ≥900px 右侧 50/50 分栏、<900px 堆叠且预览在上 + 「预览/源码」切换按钮；输入停顿 500ms 后刷新：**沙箱 iframe**（`sandbox` 不带 `allow-scripts`、内容经 `srcdoc` 注入）；`{{link}}` 显示为假地址占位（条状占位样式 + 提示词 `admin.mail.placeholderPreview`（「{{link}}——邮件链接会出现在这里」），渲染为不可点击的占位块）；预览不产生任何请求（外链图片除外，属管理员自引地址）。已知边界（P-06 PRD §9）：预览是前端注入、保存后才经服务端净化——保存成功后以返回值回填编辑框，供管理员核对最终形态 |
| FX-42e | 占位符提示行 | 编辑框下方常显一行：`admin.mail.placeholderHint`（「可用占位符：{{link}}——邮件链接的位置，至少出现一次。」），`{{link}}` 以 Chip 形态呈现便于复制辨识 |
| FX-42f | 保存校验与提示 | 保存前置校验（与服务端同序）：缺 `{{link}}` → 表单内 Alert `admin.mail.missingLink`（「正文里没有 {{link}} 占位符——邮件发出去时，一次性链接会无处可放。请在正文里至少写一次 {{link}}。」）；正文/主题超限 → 对应 helperText 变红 + 保存禁用；**提交后**服务端 400（净化移除了内容等前端未预判情形）→ 表单内 Alert 直显服务端 message 并保留输入。保存成功（MAIL-TPL-SAVE 200）→ 以响应值回填编辑框 + notify `admin.mail.saved`（「已保存。下次发信时生效。」）+ 列表态「已修改」标记刷新 |
| FX-42g | 不安全内容被移除 | 服务端净化会在保存结果中移除白名单外的内容（如 `<script>` 段连内容丢弃、`javascript:` 链接被剥）。前端不做本地净化预判；保存成功后若返回的 `html` 与提交值不一致，编辑框上方显示非阻断提示 `admin.mail.sanitized`（「部分不安全内容已被移除（例如脚本标签）。预览与保存结果即最终邮件形态。」）——一致性判断为前端纯函数（提交值 vs 返回值字符串比较） |
| FX-42h | 恢复默认 | 「恢复默认」文字按钮（confirmColor warning 确认框 `admin.mail.resetConfirm`：「将放弃这份的自定义内容，恢复为系统默认文案。确定吗？」）→ MAIL-TPL-RESET → 编辑框回填默认全文（响应值）+ notify `admin.mail.resetDone`（「已恢复默认。」）；幂等重放（本就未修改）同样成功且列表标记不变 |
| FX-42i | 未保存改动拦截 | 编辑框值 ≠ 进入时值（或 ≠ 上次保存值）即视为有未保存改动：点「返回列表」，或经区域级合并守卫离开——「‹ 所有设置」返回链接、返回计时台、退出（【R25】取代 R24 的「切换导航」，守卫的合并方式见 §5.4 FX-081）→ 应用内确认框 `admin.mail.unsavedTitle`/`admin.mail.unsavedBody`（「这份模板有未保存的改动。」/「离开将丢失这些改动。离开并丢弃 / 留在本页」两钮，丢弃为 destructive 色）；刷新/关标签由浏览器 `beforeunload` 兜底（三语不可控，属浏览器原生，已由应用内拦截前置）。「保存」成功后改动视为已保存 |
| FX-42j | 发信服务未启用时的编辑 | 状态块（块二）照常显示【R25】取代 R24 的「横幅恒显（块一）」，编辑/保存/恢复默认**照常可用**——先编辑后启用是支持场景（D114）；保存成功提示照常出现 |
| FX-42k | 错误兜底 | 三端点失败统一表单内/块内 Alert（服务端英文机器串直显，沿 admin 路由口径）；401/403 由全局拦截与守卫处理；500（含审计失败）提示 `common.loadFailed` 语义的重试（请求未成功，输入值保留） |

**R24 词条**（`admin.nav.*` 与 `admin.mail.*`，三语；【R25】其中五键停用，见各行标注——停用的键在代码阶段从三个语言文件一并删除）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| 【R25 停用】`admin.nav.overview` | 总览 | Overview | Aperçu |
| `admin.nav.users` | 用户 | Users | Utilisateurs |
| `admin.nav.templates` | 赛制模板 | Templates | Modèles |
| `admin.nav.announcements` | 公告 | Announcements | Annonces |
| `admin.nav.mail` | 邮件 | Email | Courriel |
| `admin.nav.audit` | 审计日志 | Audit log | Journal d’audit |
| `admin.nav.settings` | 站点设置 | Site settings | Paramètres du site |
| 【R25 停用】`admin.nav.openMenu` | 打开导航菜单 | Open navigation menu | Ouvrir le menu de navigation |
| `admin.mail.channelOn` | 已启用 | Enabled | Activé |
| `admin.mail.channelOff` | 未启用 | Not enabled | Non activé |
| 【代码阶段补记】【R25 停用】`admin.mail.channel` | 邮件通道 | Email channel | Canal courriel |
| 【R25 停用】`admin.mail.channelOffBanner` | 邮件功能尚未启用：在服务器上配置好邮件发送服务后，这里编辑的模板会自动生效。 | Email is not enabled yet: once the mail service is configured on the server, templates edited here take effect automatically. | Le courriel n’est pas encore activé : une fois le service configuré sur le serveur, les modèles modifiés ici s’appliqueront automatiquement. |
| 【R25 停用】`admin.mail.channelOffHint` | 要启用它，请按部署说明配置邮件发送服务。 | To enable it, follow the deployment guide to set up the mail service. | Pour l’activer, configurez le service de courriel en suivant le guide de déploiement. |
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

**【R25 v3.0 新增词条：邮件区域的状态与测试】（`admin.mail.*`，三语，8 键）**：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.mail.sourceAdminShort` | 使用后台保存的配置 | Using the settings saved here | Selon les paramètres enregistrés ici |
| `admin.mail.sourceEnvShort` | 使用服务器默认配置 | Using the server’s default settings | Selon les paramètres par défaut du serveur |
| `admin.mail.userVisible` | 邮件功能已对用户开放：注册与找回密码时的邮箱入口对用户可见。 | Email features are available to users: they can see the email fields in sign-up and password recovery. | Les fonctions de courriel sont proposées aux utilisateurs : les champs de courriel à l’inscription et pour la récupération sont visibles. |
| `admin.mail.userNotVisible` | 邮件功能暂未对用户开放：注册、找回密码时的邮箱入口对用户仍然隐藏，等隐私说明更新后一起开放。 | Email features aren’t available to users yet: the email fields in sign-up and password recovery stay hidden until the privacy notice is updated. | Les fonctions de courriel ne sont pas encore proposées aux utilisateurs : les champs de courriel à l’inscription et pour la récupération restent masqués jusqu’à la mise à jour de l’avis de confidentialité. |
| `admin.mail.offNext` | 邮件发不出去。在上方保存发信服务配置后即可启用。 | No email can go out. Save the mail service settings above to turn it on. | Aucun courriel ne peut partir. Enregistrez les paramètres du service de courriel ci-dessus pour l’activer. |
| `admin.mail.offMissing` | 还缺：{{missing}} | Still missing: {{missing}} | Il manque : {{missing}} |
| `admin.mail.offPassword` | 保存的密码无法再用。请在上方重新输入密码并保存。 | The saved password can no longer be used. Enter it again above and save. | Le mot de passe enregistré n’est plus utilisable. Saisissez-le à nouveau ci-dessus et enregistrez. |
| `admin.mail.test.notConfigured` | 发信服务还没有配置，先保存上面的配置再发送。 | The mail service isn’t set up yet. Save the settings above first. | Le service de courriel n’est pas configuré. Enregistrez d’abord les paramètres ci-dessus. |

**【R25 v3.0 新增词条：审计】（7 键；两条事件名与 select-pool v1.7 SP-12 的 R25 回填逐字一致，五个键名供审计日志卡的详情列使用）**：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.event.mail_settings_updated` | 保存发信服务配置 | Mail service settings saved | Paramètres du service de courriel enregistrés |
| `audit.event.mail_settings_cleared` | 清除发信服务配置 | Mail service settings cleared | Paramètres du service de courriel effacés |
| `audit.detail.host` | SMTP 服务器 | SMTP server | Serveur SMTP |
| `audit.detail.port` | 端口 | Port | Port |
| `audit.detail.security` | 加密方式 | Encryption | Chiffrement |
| `audit.detail.fromMasked` | 发件人（脱敏） | Sender (masked) | Expéditeur (masqué) |
| `audit.detail.hasPassword` | 是否设置密码 | Password set | Mot de passe défini |

【R25 词条注】① 两条事件都只有「成功」一种结果（保存被拒不写事件、清除无记录不写事件），所以在审计日志卡的「结果」筛选里它们只会出现在「成功」档（SP-13）；② `audit.detail.security` 的取值不显示 wire 值，显示 SP-14 的选项标签（`admin.mail.settings.securityStarttls` / `securitySsl`，§5.4）；`audit.detail.hasPassword` 的取值是布尔，沿既有 `common.yes` / `common.no`；③ 本册停用的九键：`admin.nav.overview`、`admin.nav.openMenu`、`admin.mail.channel`、`admin.mail.channelOffBanner`、`admin.mail.channelOffHint`（上方 R24 词条表）与 `admin.overview.registration`、`admin.overview.currentAnnouncement`、`admin.overview.selfNote`、`admin.overview.quickLinks`（§4.9 末尾）；汇总见 §9 的 v3.0 行。

文案遵循 frontend-rules R6：直白说清结果与下一步，不用感叹号，不堆砌 emoji；用户可见文字里不出现接口、字段、环境变量这类实现细节的词（「SMTP」「服务器默认配置」是管理员配置发信服务时本来就要用的说法）。

### 4.12【R27 v4.1】通行密钥带来的后台随动（设计方案 R27 §1.3 ⑤；决策 D328；已发布（2026-12-26，PR #98））

后台不查看、也不管理他人的通行密钥（负责人裁定「不做」——D-01 PRD v1.5 §1.2：用户清单只给有无与数量，不返回名称、凭据标识与公钥）。本轮只有三处只读事实随动，外加审计词条定稿。接口依据：api-D-01-admin.md v1.5（A1 增 `passkeyCount`、A7 前置条件放宽、A10 的 `selfTotp` 增 `passkeyCount`）；审计依据：api-P-04-audit.md v1.7 §4.4.4~§4.4.6。

行号接 §4.11 的 FX-42a~42k 之后，用 FX-43a~43g（七行分属用户表、首页、审计与站点设置四处，所以不挂在某一张卡的原行号下）。

| # | 项 | 值 |
|---|----|----|
| FX-43a | 用户表「两步验证」列由两态变四态 | Chip 文字改由 `row.totpEnabled` 与 `row.passkeyCount` 共同决定（表格与堆叠卡两处同步，`src/components/admin/UsersArea.jsx:343-344`、`:386-387`）：`totpEnabled === true && passkeyCount > 0` → `admin.totpBoth`（success 色，现状色）；`totpEnabled === true` 且没有通行密钥 → `admin.totpOn`（「已开启 / On / Activée」，文字不变）；`totpEnabled !== true && passkeyCount > 0` → `admin.passkeyOnly`（default 色）；两者都没有 → `admin.totpOff`（「未开启 / Off / Désactivée」，文字不变）。`passkeyCount` 缺失（旧服务器）按 0 处理。列头 `admin.totpStatus` 不变 |
| FX-43b | 「重置两步验证」按钮的可见性 | 由「`row.totpEnabled === true` 且不是自己的行」（`src/components/admin/UsersArea.jsx:140`）改为「口令验证器已开启，或 `passkeyCount > 0`」且不是自己的行（api-D-01-admin.md v1.5 A7 的前置条件）。自己那一行照旧不显示——管理员自己换设备走设置页 |
| FX-43c | 重置的确认文案 | `admin.confirmResetTotp` 的三种文字改写（键名不变）：对方会被强制下线、**已添加的通行密钥也会一并清除**、再次登录时需要重新设置两步验证。管理员账号被重置后下次登录进强制绑定页，两条路任选其一（S-01-account PageSpec §4.3a）。成功提示 `admin.totpResetDone` 不变 |
| FX-43d | 首页账号行的第三种状态 | `summary.selfTotp` 由 `{ enabled }` 扩为 `{ enabled, passkeyCount }`：`enabled === true` → `admin.home.selfTotpOn` 不变；`enabled !== true && passkeyCount > 0` → `admin.home.selfTotpPasskey`；两者都没有 → `admin.home.selfTotpOff` 不变（`src/components/admin/AdminHome.jsx:129`、`:196`）。整行仍是去 `/settings/account` 的链接（FX-18m）；`passkeyCount` 缺失按 0 |
| FX-43e | 审计筛选与事件名 | 事件类型下拉仍九组，选项 **35 → 40**：`auth` 分组增 `passkey_login_succeeded`、`passkey_login_failed`、`passkey_added`、`passkey_removed`、`passkey_renamed`，顺序同 enum-pool v1.9 §3.7（`src/utils/auditView.js:16-51` 的分组表同步）。五个事件名词条 `audit.event.passkey_*` 在此定稿——select-pool v2.0 SP-12 登记的设计稿即此文案。结果筛选不变（`passkey_login_failed` 进失败档，SP-13） |
| FX-43f | 审计详情的新键与新取值 | 详情展开按键名取词条 `audit.detail.<键>`（`src/components/admin/AuditLogCard.jsx:229`），取值怎么显示由 `detailValueKind(type, key, raw)` 决定（`src/utils/auditView.js:124-142`）。本轮增三处：① `login_succeeded` 多出 `method`（键名词条 `audit.detail.method` 已有）；取值 `password` / `passkey` 不原样显示，经新增的取值类型映射到 `audit.detailValue.method.*`；R27 之前写入的存量事件没有这个键，照常不显示。② 通行密钥登录成功行多出 `path`：键名 `audit.detail.path`，取值映射 `audit.detailValue.path.passwordless` / `.second_factor`。③ `passkey_added` / `passkey_removed` 的 `remaining` 是「剩余通行密钥数」，与恢复码事件里的 `remaining`（词条「剩余恢复码」）同名不同义——这两个事件下改用 `audit.detail.remainingPasskeys`（按键名之前先看事件类型）；`passkey_renamed` 的 `nameLength` 用 `audit.detail.nameLength`，数值原样显示。`passkey_login_failed` 的 `reason` 两个新取值（`verification_failed` / `counter_regression`）复用「我的登录记录」同一组词条 `audit.loginReason.*`（S-01-account PageSpec §5.6） |
| FX-43g | 站点对外地址字段的说明 | §5.5 站点品牌表单里「站点对外地址」的说明文字增一句 `admin.siteBranding.publicUrlPasskeyNote`：更换域名后，用户已添加的通行密钥会失效、需要重新添加（S-01 PRD v1.6 §5.15「换域名后的既有凭据」）。只加说明，保存校验不收紧（api-P-08-branding.md v1.1 DA-23） |

**词条**（新增 16 键；改写 1 键）。本轮不新增 Action（本册仍 28 项）。

用户表与首页：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.totpBoth` | 验证器 + 通行密钥 | Authenticator + passkey | Application + clé d’accès |
| `admin.passkeyOnly` | 仅通行密钥 | Passkey only | Clé d’accès uniquement |
| `admin.home.selfTotpPasskey` | 仅通行密钥（{{count}} 个），验证器应用未开启 | Passkeys only ({{count}}); authenticator off | Clés d’accès uniquement ({{count}}) ; application d’authentification désactivée |
| `admin.siteBranding.publicUrlPasskeyNote` | 更换域名后，用户已添加的通行密钥会失效，需要重新添加。 | If the site address changes, passkeys people have added stop working and must be added again. | Si l’adresse du site change, les clés d’accès déjà ajoutées cesseront de fonctionner et devront être ajoutées à nouveau. |

改写（键名不变）：`admin.confirmResetTotp`——重置后，{{name}} 会被强制下线，已添加的通行密钥也会一并清除；再次登录时需要重新设置两步验证。确定重置吗？ / After the reset, {{name}} will be signed out and their passkeys will be removed too. They must set up two-step verification again at their next sign-in. Reset? / Après la réinitialisation, {{name}} sera déconnecté et ses clés d’accès seront également supprimées. Il devra configurer à nouveau la vérification en deux étapes à sa prochaine connexion. Réinitialiser ?

审计事件名（`audit.event.*`，五键——SP-12 定稿）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.event.passkey_login_succeeded` | 通行密钥登录成功 | Passkey sign-in succeeded | Connexion par clé d’accès réussie |
| `audit.event.passkey_login_failed` | 通行密钥登录失败 | Passkey sign-in failed | Échec de la connexion par clé d’accès |
| `audit.event.passkey_added` | 添加通行密钥 | Passkey added | Clé d’accès ajoutée |
| `audit.event.passkey_removed` | 删除通行密钥 | Passkey removed | Clé d’accès supprimée |
| `audit.event.passkey_renamed` | 修改通行密钥名称 | Passkey renamed | Clé d’accès renommée |

审计详情的键名与取值（七键；取值类型的词条键名以代码阶段 `detailValueKind` 的既有命名为准，语义不变）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `audit.detail.path` | 登录路径 | Sign-in path | Voie de connexion |
| `audit.detail.nameLength` | 名称长度 | Name length | Longueur du nom |
| `audit.detail.remainingPasskeys` | 剩余通行密钥 | Passkeys left | Clés d’accès restantes |
| `audit.detailValue.method.password` | 密码 | Password | Mot de passe |
| `audit.detailValue.method.passkey` | 通行密钥 | Passkey | Clé d’accès |
| `audit.detailValue.path.passwordless` | 免密登录 | Passwordless | Sans mot de passe |
| `audit.detailValue.path.second_factor` | 两步验证的第二步 | Second step | Deuxième étape |

【R27 词条合计】新增 **16 键**（用户表与首页 3 + 对外地址说明 1 + 事件名 5 + 详情键名与取值 7），改写 1 键（`admin.confirmResetTotp`）。按 src/locales 命名空间实测（en.json）：`audit.event.*` 35 → 40，与 EP-AUDIT-01 的 40 值一致；`admin.*` 现网 265 键 → 269 键。法文沿既有写法用弯引号（U+2019）。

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

> 【R26 v4.0】站点设置区域自本轮起为两张卡：注册开关卡（本节，行为与断言不变——开关型即时保存）+ 站点品牌卡（§5.5，整份保存表单）；两卡互不依赖（品牌表的未保存守卫不含注册开关，FX-098）。

| # | 项 | 值 |
|---|----|----|
| FX-062 | 控件形态 | FormControlLabel + MUI Switch（单字段设置控件，非表单） |
| FX-063 | 受控时序 | **受控开关，PUT 成功才位移**：checked=Boolean(registration?.registrationOpen)；onChange 调 handleRegistrationToggle → PUT S2 → 成功 setRegistration(result.data)，失败 setError 且开关弹回存储态（AdminPage.jsx:114-125，源码注释 114-115 明示该语义；e2e/registration-toggle.e2e.js:64-69 断言 PUT body `{registrationOpen:true}` 且 UI 跟随响应） |
| FX-064 | 禁用条件 | `regBusy || !registration`（请求期间与数据未载入时禁用，AdminPage.jsx:392） |
| FX-065 | 标签文案 | `admin.registrationOn`「注册已开放」/ `admin.registrationOff`「注册已关闭」随值切换（AdminPage.jsx:396-398）；Card 副标题 `admin.registrationDesc`「允许访客在登录页自行注册账号（首个管理员账号不受影响）」（AdminPage.jsx:386） |
| FX-066 | 幂等性 | PUT 幂等（api-D-02-settings.md S2）；重复翻转同值无副作用 |
| 【R20】FX-067 | 最后修改信息 | Switch 下方一行说明文字。`source === 'admin'` 且 `updatedAt` 非空时显示 `admin.regLastChanged`（`{{name}}` 取 `updatedBy`，缺失时显示「—」；`{{time}}` 按界面语言格式化）；`source === 'env'` 时显示 `admin.regNeverSet`（`{{state}}` 按 `registrationOpen` 取 `admin.stateOpen` 或 `admin.stateClosed`，词条见 §4.6） |

### 5.3 不适用项

无独立表单页/多步表单（d4 §3.5 分步表单不适用：本域无 >20 字段单据、无 generate-id/位标记诉求）；无附件上传组件（【R26】站点品牌卡的 Logo 为行内文件选择 + 客户端转 base64，见 §5.5 FX-088——不是表单附件组件，提交体仍是 JSON）；无 modalSelect。

### 5.4【R25 v3.0】发信服务配置表单（邮件区域第一块；设计方案 R25 §1.4 ⑦~⑬，决策 D212 / D213）

一张卡片里的一张表单（非 Dialog、非独立页——八个字段里五个必填，是邮件区域的主要任务）。读取走 MAIL-SET-CURRENT、保存走 MAIL-SET-SAVE、清除走 MAIL-SET-CLEAR（api-P-06-mail.md v1.2 §4.4.9~§4.4.11）；三个接口都要管理员身份，前端不另做权限判断（FX-123 的两层守卫不变）。

| # | 项 | 值 |
|---|----|----|
| FX-070 | 表单类型与布局 | 卡片内 `form`。≥600px 两列、<600px 单列：SMTP 服务器（占三分之二）+ 端口（三分之一）一行，加密方式 + 账号一行，密码通栏，发件人名称 + 发件人邮箱一行，站点地址通栏。字段的先后 = 服务端校验的先后（api-P-06-mail.md v1.2 §4.4.10 第 2~9 步）。输入框用 MUI 默认尺寸 |
| FX-071 | 卡片头 | 标题 `admin.mail.settings.title`（「发信服务」，subtitle1 字重 500）+ 一句说明 `admin.mail.settings.desc` + 来源行（FX-073） |
| FX-072 | 字段清单 | 见下方「字段表」。提交体是封闭八键；`port` 必须是数字（字符串 `"587"` 服务端不收）；除密码外各格提交前去掉首尾空白（密码不去，FX-074） |
| FX-073 | 三态头行（设计方案 §1.4 ⑦⑧⑨） | 按 `source` 与 `configured` 判定。① **未配置**：`source = env`、`configured = false`，且服务器地址、发件人邮箱、站点地址三格预填后都为空 → `admin.mail.settings.sourceEmpty`；服务器默认配置只填了一部分时仍是这一态，头行换 `sourceEnvPartial`，已有的值照样预填。② **已配置（后台）**：`source = admin` → `admin.mail.settings.sourceAdmin`（`{{name}}` = `updatedBy`、`{{time}}` = `updatedAt` 按界面语言格式化；`updatedBy` 为空显示「—」）；后台配置的密码解不开时仍是这一态，头行不变，由块二说明（§4.10）。③ **来自服务器默认配置**：`source = env`、`configured = true` → `admin.mail.settings.sourceEnv` |
| FX-074 | 密码字段（设计方案 §1.4 ⑫） | TextField `type="password"`、`autoComplete="new-password"`（不让浏览器把管理员自己的登录密码填进来），加载后恒为空；下方写「已设置」或「未设置」（按 `hasPassword` 取 `admin.mail.settings.passwordSet` / `passwordUnset`），不显示任何密码内容，也不提供「显示密码」；**留空 = 不改密码**，仅当服务器地址与账号都没改时成立（FX-075 交叉规则）；不去首尾空白，填什么存什么；最多 1024 个字符；保存成功后清空并回到「已设置」；「清除配置」把保存的密码一并删掉 |
| FX-075 | 客户端预校验 | 点「保存」时按字段先后逐项检查（规则见下方「校验与出错文案」，与服务端同序）：不过的项各自在字段下给出红字（一次显示全部），焦点移到第一个出错的字段，不发请求。服务端仍会校验一遍——返回 400 且带 `field` 时，把**同一套**文案放到对应字段下；没有 `field` 的 400 走 FX-078。预校验的纯函数放 `src/utils/mailSettings.js`，用单测锁定规则 |
| FX-076 | 「保存」按钮 | 文案沿用 `admin.mail.save`（「保存 / Save / Enregistrer」）。可用条件：读取成功、不在保存中，并且（有未保存改动 **或** 当前来源不是后台配置——后一种情况下原样保存一次，就是把服务器默认配置搬进后台，是有意义的动作）。保存中按钮禁用 |
| FX-077 | 保存成功 | MAIL-SET-SAVE 200 → 用响应里的读取视图替换当前结果：块一按新值重填、块二同步更新（状态行随即变「已启用」，测试发送表单出现），未保存标记清除；按钮上方一条 `Alert severity="success"`：`admin.mail.settings.saved`（「已保存，立即生效。可以发送一封测试邮件确认能连上。」），下一次改动表单或离开页面时收起。不另弹提示（一次反馈只给一处）。保存不自动发送测试邮件——测试是保存之后的独立动作，结果在块二自己的位置反馈（§4.10） |
| FX-078 | 保存被拒 | ① 400 带 `field` → 对应字段红字（与预校验同一套文案）+ 焦点移过去，其余输入原样保留；② 400 不带 `field`（这台服务器上还不能保存密码）→ 按钮上方 `Alert severity="error"`：`admin.mail.settings.errorNoKey`，输入保留；③ 其余失败（网络、500）→ 按钮上方 `Alert severity="error"`：`common.actionFailed`（「操作失败，请重试。」）；401 / 403 由全局拦截与守卫处理。任何一种被拒不改块二的状态，也不写审计（服务端保证） |
| FX-079 | 「清除配置」 | 只在②已配置（后台）出现（`source = admin`）；`color="error"` 的文字按钮，文案 `admin.mail.settings.clearLabel`（「清除配置」）。点击 → 全局确认框（title `settings.confirmTitle`「请确认」，message `admin.mail.settings.clearConfirm`，确认钮 `clearLabel`、error 色）；表单有未保存改动时先确认丢弃改动（FX-081 的确认框），再出清除确认。确认后调 MAIL-SET-CLEAR → 用响应回填（回到①或③）、未保存标记清除 → notify success `admin.mail.settings.cleared`（「已清除发信服务配置。」）。服务端对「本来就没有后台记录」幂等返回 200，前端照常回填、不提示异常 |
| FX-080 | 加载与失败 | 读取中卡片内线性进度（表单不渲染）；读取失败卡片内 `Alert severity="error"` `common.loadFailed` + 「重试」（`common.retry`）；邮件模板块与找回密码说明不受影响（P-06 PRD v1.2 §5.9.8） |
| FX-081 | 未保存改动 | 任一字段的当前值 ≠ 加载（或上次保存 / 清除）时的值，或密码框非空，即为「有未保存改动」；表单内容不写入 localStorage。离开前先问：`MailArea` 向 `unsavedGuard` 登记一个**区域级合并守卫**，依次检查发信服务表单与模板编辑器（两者同时有改动时先后各问一次，各说各的对象）；它覆盖区域页的「‹ 所有设置」返回链接、AppBar 的返回计时台与退出（R24 只覆盖导航项、返回计时台、退出——`unsavedGuard.jsx:3-9`）。确认框：title `admin.mail.unsavedTitle`、message `admin.mail.settings.unsavedBody`，按钮 `admin.mail.unsavedLeave` / `admin.mail.unsavedStay`；刷新 / 关标签由浏览器 `beforeunload` 兜底。列表态 ↔ 编辑态的切换不离开页面，表单内容不丢，不问 |
| FX-082 | 焦点 | 预校验或字段级 400 → 焦点移到第一个出错字段；整份被拒 → 焦点移到提示条；保存成功 → 焦点留在「保存」按钮上 |
| FX-083 | 审计 | 全部由服务端写：`mail_settings_updated`（保存成功且内容确有变化）、`mail_settings_cleared`（清除成功且此前有后台记录）；前端不写审计。审计日志卡的筛选与详情呈现见 §4.6 |
| FX-084 | 安全红线 | 密码只经过表单与请求体两站：不进日志、不进 localStorage、不出现在任何界面文字里（P-06 PRD v1.2 §5.9.2 / §5.9.9）；界面文案不出现接口、字段、环境变量这类词 |

**字段表**（FX-072；「等宽」指输入文字用 `MONO` 常量、0.85rem，与 HTML 源码编辑框同一口径，`MailArea.jsx:38` 与 `:541`）：

| 字段（提交键） | 控件 | 必填 | 预填（读取视图 `settings`） | 标签 | 说明文字（helperText） |
|---------------|------|------|--------------------------|------|------------------------|
| SMTP 服务器（`host`） | TextField，等宽 | 是 | `settings.host`（空串 = 没填） | `admin.mail.settings.hostLabel` | `admin.mail.settings.hostHelper`；placeholder `admin.mail.settings.hostPlaceholder` |
| 端口（`port`） | TextField，`inputMode="numeric"`，等宽 | 是 | `settings.port`（恒有值；服务器默认配置缺省 587） | `admin.mail.settings.portLabel` | — |
| 加密方式（`security`） | FormControl + Select（单选；两个选项即 SP-14，选项值就是提交值） | 是 | `settings.security`（服务器默认配置按端口推导：465 → `ssl`，其余 → `starttls`） | `admin.mail.settings.securityLabel` | `admin.mail.settings.securityHelper` |
| 账号（`user`） | TextField，等宽 | 否 | `settings.user`（空串 = 无账号） | `admin.mail.settings.userLabel` | `admin.mail.settings.userHelper` |
| 密码（`password`） | TextField `type="password"`，`autoComplete="new-password"` | 否 | 恒空 | `admin.mail.settings.passwordLabel` | `hasPassword` 为 true → `admin.mail.settings.passwordSet`；否则 `passwordUnset` |
| 发件人名称（`fromName`） | TextField | 否 | `settings.fromName`（服务器默认配置的发件人带显示名时由服务端拆好） | `admin.mail.settings.fromNameLabel` | `admin.mail.settings.fromNameHelper` |
| 发件人邮箱（`fromAddress`） | TextField，等宽 | 是 | `settings.fromAddress`（拆不出地址时为空，待补） | `admin.mail.settings.fromAddressLabel` | `admin.mail.settings.fromAddressHelper` |
| 站点地址（`linkBase`） | TextField，等宽 | 是 | `settings.linkBase`（合法来源、无结尾斜杠；缺失时为空） | `admin.mail.settings.linkBaseLabel` | `admin.mail.settings.linkBaseHelper`；placeholder `admin.mail.settings.linkBasePlaceholder` |

**校验与出错文案**（FX-075 / FX-078；客户端预校验与服务端 400 按 `field` 共用同一套词条——第二列是服务端的 `message` 与 `field`，见 api-P-06-mail.md v1.2 §4.4.10；词条的三语见下方「校验文案」表）：

| 字段 | 服务端 400（`message`；`field`） | 预校验规则 | 词条 |
|------|-------------------------------|-----------|------|
| SMTP 服务器 | `Invalid SMTP host`；`host` | 去首尾空白并转小写后：非空；1–253 字符；点分主机名或 IPv4（各段 1–63 字符、以字母数字起止），或方括号里的 IPv6 字面量——不含协议、路径、空白、`@`、`/`，端口不写在这里 | 空 → `admin.mail.settings.errHostRequired`；形态不对 → `errHost` |
| 端口 | `Port must be an integer between 1 and 65535`；`port` | 去首尾空白后是 1–65535 的整数（提交 `Number()` 的结果） | `admin.mail.settings.errPort` |
| 加密方式 | `Unknown encryption method`；`security` | 取值在 SP-14 的两个选项之内 | `admin.mail.settings.errSecurity` |
| 账号 | `Invalid account name`；`user` | 去首尾空白后 ≤254 字符、不含控制字符 | `admin.mail.settings.errUser` |
| 密码（长度） | `Password is too long`；`password` | ≤1024 字符（不去空白） | `admin.mail.settings.errPasswordLength` |
| 密码（交叉规则） | `Password is required because the server or the account changed`；`password` | 密码留空、`hasPassword` 为 true，且服务器地址或账号与读取视图里的值不同 → 不发请求 | `admin.mail.settings.errPasswordRequired` |
| 发件人名称 | `Invalid sender name`；`fromName` | 去首尾空白后 ≤200 字符；不含换行与 `<` `>` `,` `;` `"` `'` | `admin.mail.settings.errFromName` |
| 发件人邮箱 | `Invalid sender address`；`fromAddress` | 去首尾空白并转小写后恰一个 `@`、域名含点、≤254 字符 | `admin.mail.settings.errFromAddress` |
| 站点地址 | `Invalid site address`；`linkBase` | 去首尾空白后能解析为地址、`http` 或 `https`、主机非空、除结尾斜杠外无路径、无查询串与片段、不带登录信息（`用户:密码@` 的写法） | `admin.mail.settings.errLinkBase` |
| （整份，无字段） | `Passwords cannot be saved on this server yet`；无 `field` | 不预判——这是服务器的状态，前端不知道 | `admin.mail.settings.errorNoKey` |

**新增词条：卡片头与三态**（`admin.mail.settings.*`，三语，6 键）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.mail.settings.title` | 发信服务 | Mail service | Service de courriel |
| `admin.mail.settings.desc` | 系统邮件（找回密码、验证邮箱）从这里发出，保存后立即生效。 | System email (password reset, email verification) is sent through this service. Saving takes effect immediately. | Les courriels système (réinitialisation du mot de passe, vérification du courriel) partent par ce service. L’enregistrement prend effet immédiatement. |
| `admin.mail.settings.sourceAdmin` | 当前使用后台保存的配置，由 {{name}} 于 {{time}} 保存。 | Now using the settings saved here by {{name}} at {{time}}. | Les paramètres enregistrés ici par {{name}} le {{time}} sont utilisés. |
| `admin.mail.settings.sourceEnv` | 当前使用服务器默认配置。在这里保存一份就会改用它。 | Now using the server’s default settings. Saving here replaces them. | Les paramètres par défaut du serveur sont utilisés. Enregistrer ici les remplace. |
| `admin.mail.settings.sourceEmpty` | 还没有配置发信服务，邮件发不出去。填好下面各项并保存即可启用。 | The mail service isn’t set up yet, so no email can go out. Fill this in and save to turn it on. | Le service de courriel n’est pas configuré : aucun courriel ne peut partir. Remplissez ce formulaire et enregistrez pour l’activer. |
| `admin.mail.settings.sourceEnvPartial` | 服务器默认配置不完整，邮件发不出去。补全下面各项并保存即可启用。 | The server’s default settings are incomplete, so no email can go out. Complete this form and save to turn it on. | Les paramètres par défaut du serveur sont incomplets : aucun courriel ne peut partir. Complétez ce formulaire et enregistrez pour l’activer. |

**新增词条：字段标签与说明**（`admin.mail.settings.*`，三语，20 键）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.mail.settings.hostLabel` | SMTP 服务器 | SMTP server | Serveur SMTP |
| `admin.mail.settings.hostHelper` | 只要服务器地址，不带 https:// 和端口。 | The server address only, without https:// or a port. | Uniquement l’adresse du serveur, sans https:// ni port. |
| `admin.mail.settings.hostPlaceholder` | smtp.example.com | smtp.example.com | smtp.example.com |
| `admin.mail.settings.portLabel` | 端口 | Port | Port |
| `admin.mail.settings.securityLabel` | 加密方式 | Encryption | Chiffrement |
| `admin.mail.settings.securityHelper` | 不确定时，照邮件服务商给的说明选。 | Not sure? Choose what your email provider’s instructions say. | Dans le doute, suivez les indications de votre fournisseur de courriel. |
| `admin.mail.settings.securityStarttls` | STARTTLS（连上后加密，通常用 587 端口） | STARTTLS (encrypts after connecting, usually port 587) | STARTTLS (chiffrement après connexion, généralement le port 587) |
| `admin.mail.settings.securitySsl` | SSL/TLS（一开始就加密，通常用 465 端口） | SSL/TLS (encrypted from the start, usually port 465) | SSL/TLS (chiffré dès la connexion, généralement le port 465) |
| `admin.mail.settings.userLabel` | 账号 | Account | Compte |
| `admin.mail.settings.userHelper` | 发信服务需要登录时才填。 | Only if the mail service requires signing in. | Uniquement si le service de courriel exige une connexion. |
| `admin.mail.settings.passwordLabel` | 密码 | Password | Mot de passe |
| `admin.mail.settings.passwordSet` | 已设置。留空表示不修改，输入新密码会替换它。 | Set. Leave it blank to keep it; type a new one to replace it. | Défini. Laissez vide pour le conserver ; saisissez-en un nouveau pour le remplacer. |
| `admin.mail.settings.passwordUnset` | 未设置。不需要登录的发信服务可以留空。 | Not set. Leave it blank if the mail service needs no sign-in. | Non défini. Laissez vide si le service de courriel n’exige pas de connexion. |
| `admin.mail.settings.fromNameLabel` | 发件人名称 | Sender name | Nom de l’expéditeur |
| `admin.mail.settings.fromNameHelper` | 收件人看到的名字，可以留空。 | The name recipients see. Optional. | Le nom vu par les destinataires. Facultatif. |
| `admin.mail.settings.fromAddressLabel` | 发件人邮箱 | Sender address | Adresse de l’expéditeur |
| `admin.mail.settings.fromAddressHelper` | 收件人看到的发件地址。 | The address recipients see as the sender. | L’adresse que les destinataires voient comme expéditeur. |
| `admin.mail.settings.linkBaseLabel` | 站点地址 | Site address | Adresse du site |
| `admin.mail.settings.linkBaseHelper` | 邮件里的链接以它开头，例如 https://example.com。只填到域名，结尾不要带路径。 | Links in emails start with it, e.g. https://example.com. The domain only, with no path after it. | Les liens des courriels commencent par elle, p. ex. https://example.com. Uniquement le domaine, sans chemin après. |
| `admin.mail.settings.linkBasePlaceholder` | https://example.com | https://example.com | https://example.com |

**新增词条：校验文案**（`admin.mail.settings.*`，三语，10 键；客户端预校验与服务端 400 按 `field` 共用）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.mail.settings.errHostRequired` | 请填写 SMTP 服务器地址。 | Enter the SMTP server address. | Saisissez l’adresse du serveur SMTP. |
| `admin.mail.settings.errHost` | SMTP 服务器只要地址，例如 smtp.example.com：不带 https://、路径或端口，各段不能用连字符开头或结尾，总长不超过 253 个字符。 | The SMTP server is an address like smtp.example.com: no https://, path or port, no part starting or ending with a hyphen, 253 characters at most. | Le serveur SMTP est une adresse comme smtp.example.com : sans https://, chemin ni port, aucun segment ne commence ni ne finit par un tiret, 253 caractères au plus. |
| `admin.mail.settings.errPort` | 端口是 1 到 65535 之间的整数。 | The port is a whole number from 1 to 65535. | Le port est un nombre entier entre 1 et 65535. |
| `admin.mail.settings.errSecurity` | 请选择加密方式。 | Choose an encryption method. | Choisissez un mode de chiffrement. |
| `admin.mail.settings.errUser` | 账号最多 254 个字符，不能含换行等控制字符。 | The account can be 254 characters at most and can’t contain control characters such as line breaks. | Le compte peut faire 254 caractères au plus et ne doit contenir aucun caractère de contrôle (retour à la ligne, par exemple). |
| `admin.mail.settings.errPasswordLength` | 密码太长了，最多 1024 个字符。 | The password is too long: 1024 characters at most. | Mot de passe trop long : 1024 caractères au plus. |
| `admin.mail.settings.errPasswordRequired` | 服务器或账号变了，请重新输入密码。 | The server or the account changed. Enter the password again. | Le serveur ou le compte a changé. Saisissez à nouveau le mot de passe. |
| `admin.mail.settings.errFromName` | 发件人名称最多 200 个字符，不能含换行或 `<` `>` `,` `;` `"` `'` 这些字符。 | The sender name can be 200 characters at most and can’t contain line breaks or the characters `<` `>` `,` `;` `"` `'`. | Le nom de l’expéditeur peut faire 200 caractères au plus et ne doit contenir ni retour à la ligne ni les caractères `<` `>` `,` `;` `"` `'`. |
| `admin.mail.settings.errFromAddress` | 请填写正确的发件人邮箱。 | Enter a valid sender address. | Saisissez une adresse d’expéditeur valide. |
| `admin.mail.settings.errLinkBase` | 请填写完整的站点地址，如 https://example.com：以 http:// 或 https:// 开头，只填到域名，结尾不要带路径。 | Enter the full site address, e.g. https://example.com: starting with http:// or https://, the domain only, no path after it. | Saisissez l’adresse complète du site, p. ex. https://example.com : commençant par http:// ou https://, uniquement le domaine, sans chemin après. |

**新增词条：保存、清除与未保存改动**（`admin.mail.settings.*`，三语，6 键；保存按钮文案沿用 `admin.mail.save`，通用失败沿用 `common.actionFailed`）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.mail.settings.saved` | 已保存，立即生效。可以发送一封测试邮件确认能连上。 | Saved. It takes effect immediately. Send a test email to confirm the connection works. | Enregistré. La modification est immédiate. Envoyez un courriel de test pour confirmer que la connexion fonctionne. |
| `admin.mail.settings.errorNoKey` | 这台服务器还没有完成保存密码的准备，暂时不能保存带密码的配置。可以把密码留空先保存，或在服务器上完成配置后再试。 | This server isn’t ready to store passwords yet, so settings with a password can’t be saved. Save with the password blank for now, or finish the server setup and try again. | Ce serveur ne peut pas encore conserver de mots de passe : des paramètres avec mot de passe ne peuvent pas être enregistrés. Enregistrez sans mot de passe pour l’instant, ou terminez la configuration du serveur et réessayez. |
| `admin.mail.settings.clearLabel` | 清除配置 | Clear settings | Effacer les paramètres |
| `admin.mail.settings.clearConfirm` | 将删除在这里保存的发信服务配置（包括保存的密码），改用服务器的默认配置；服务器没有默认配置时，邮件会发不出去，直到重新保存。邮件模板不受影响。确定清除吗？ | This deletes the mail service settings saved here, including the saved password, and goes back to the server’s default settings. If the server has none, no email can go out until you save again. Email templates are not affected. Clear? | Les paramètres du service de courriel enregistrés ici seront supprimés, y compris le mot de passe enregistré, et les paramètres par défaut du serveur seront utilisés. Si le serveur n’en a pas, aucun courriel ne pourra partir jusqu’au prochain enregistrement. Les modèles de courriel ne sont pas concernés. Effacer ? |
| `admin.mail.settings.cleared` | 已清除发信服务配置。 | Mail service settings cleared. | Paramètres du service de courriel effacés. |
| `admin.mail.settings.unsavedBody` | 发信服务的配置有未保存的改动，离开将丢失这些改动。 | The mail service settings have unsaved changes; leaving will discard them. | Les paramètres du service de courriel comportent des modifications non enregistrées ; quitter les perdra. |

**新增词条：未配置时缺什么**（`admin.mail.settings.*`，三语，3 键；首页邮件卡与邮件区域状态块共用——EP-MAIL-03 的三个类别名，`password` 类别不进列表、单独成句）：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.mail.settings.missingHost` | 服务器地址 | server address | l’adresse du serveur |
| `admin.mail.settings.missingFrom` | 发件人 | sender | l’expéditeur |
| `admin.mail.settings.missingLinkBase` | 站点地址 | site address | l’adresse du site |

【R25 词条合计】发信服务表单 45 键（卡片头与三态 6 + 字段标签与说明 20 + 校验文案 10 + 保存 / 清除 / 未保存 6 + 缺项名称 3）。

### 5.5【R26 v4.0】站点品牌表单（站点设置区域第二卡；设计方案 R26 §1.4 ①、§1.1/§1.2，决策 D256~D263）

一张卡里的一张表单、一个「保存」按钮（非 Dialog、非独立页；与后端整份保存语义一致——api-P-08-branding.md v1.0 §4.4.3 封闭六键）。注册开关卡（§5.2）保持独立、不受影响：它是开关型即时保存（FX-063），与品牌表单的整份保存是两种语义，不合并。读取走 BRANDING-CURRENT、保存走 BRANDING-SAVE、恢复默认走 BRANDING-CLEAR（三端点都要管理员身份，前端不另做权限判断）。

| # | 项 | 值 |
|---|----|----|
| FX-085 | 表单类型与布局 | 卡片内 `form`，五行一题通栏（不做双列——主色与预览需要整行宽度，见设计方案 §1.6 ⑦）：站点名称 → Logo（预览 + 两按钮）→ 品牌主色（输入 + 8 枚预置色票）→ 双色预览卡（通栏）→ 站点对外地址 → 官网形态字段组（分隔线 + 单选组）→ 「保存」按钮右下。输入框用 MUI 默认尺寸；色值输入与地址框用等宽（`MONO` 常量，沿 §5.4 口径） |
| FX-086 | 卡片头与来源行（D247） | 标题 `admin.siteBranding.title`（subtitle1 字重 500）+ 一句说明 `admin.siteBranding.desc` + 来源行按 `source` 三态：① `admin` → `sourceAdmin`（`{{name}}` = `updatedBy`、`{{time}}` = `updatedAt` 按界面语言格式化，缺失显示「—」——沿 FX-073 同构）；② `env` → `sourceEnv`；③ `default` → `sourceDefault`。三值即 EP-BRAND-01（enum-pool v1.8 §3.10）；「未配置」不是来源、是第三态本身（与 MAIL-SET 的两值 + `configured` 结构不同，D247） |
| FX-087 | 字段清单与提交体 | 提交体封闭六键：`siteName`（字符串，trim 后提交）、`logo`（base64 字符串或省略）、`logoRemove`（布尔，省略 = 不动）、`primaryColor`（提交小写规范化后）、`publicBaseUrl`（trim 后提交，去结尾斜杠在服务端）、`siteMode`（EP-BRAND-02 取值）。`logo` 与 `logoRemove` 由前端状态机保证互斥（FX-088），不会同时提交 |
| FX-088 | Logo 控件（D233/D244） | 隐藏 `<input type="file" accept="image/png">` + 「上传图片…」按钮触发；选择文件后前端 FileReader 读为 base64（`logoUploading` 态：按钮禁用 + 文案切换），随即三项客户端检查（**不发请求**）：PNG 魔数 → `logoNotPng`；原始字节 > 512 KB → `logoTooLarge`；IHDR 宽或高 > 2048 → `logoTooBig`（读文件头前 33 字节，与服务端同一函数语义）；任一不过 → 预览旁红字、文件弃用、维持原 Logo 状态。三项全过 → 进入「待替换」态（预览即时换新图、`logoRemove` 标记清除——选新文件即表达替换意图，两键互斥由状态机保证、不出现「同时提交」错误）；「移除图片」按钮只在有 Logo 时出现（来源 admin 记录或待替换态），点击置 `logoRemove: true`、预览清空为内置标记、待替换态取消。96px 正方形预览 `object-fit: contain`（非方形图留白一眼可见——设计方案 §1.6 ②）。「已设置 / 未设置」状态词（`logoStateSet` / `logoStateUnset`）随 `hasLogo` 显示在按钮行。加载后的预览以 `logoUrl` 取图（BRANDING-CURRENT 返回的 API 根相对路径，前端以 API 基址拼接并附 `?v=<logoUpdatedAt>`，FX-049 同款缓存戳口径）；Logo 图片数据不在任何响应里（api-P-08-branding.md DA-6） |
| FX-089 | 主色控件（D256/D261） | TextField（等宽）+ 其下 8 枚预置色票按钮（`#1E3A5F` `#0F2744` `#90CAF9` `#4A6FA5` `#7B1FA2` `#2E7D32` `#C62828` `#B26A00`，见设计方案 §1.6 ①）——点色票即回填输入框；输入 `#RRGGBB`（大小写均可）即时规范化小写显示。不做取色器 / 调色盘（不做可视化主题编辑器的既定，负责人裁定） |
| FX-090 | 双色小样卡（D257/D258） | 主色行下方通栏两张小样（浅色 `previewLight` / 深色 `previewDark` 各一条），用**运行时主题的真实令牌**渲染三件套：主色底按钮（叠 contrastText 的「保存」字样）、主色文字链接段（叠各自 background）、2px 主色描边焦点环样段。输入变化即时重算（`createAppTheme(mode, primary)` 纯函数，React 状态驱动无刷新）。三件套即 FX 口径三条检查的可视化（设计方案 §1.2）；不达标项在小样下黄字警告：深色对比不足 → `colorWarnDark`、文字对比不足 → `colorWarnText`（即时出现、保存仍放行——D235「警告不阻止」） |
| FX-091 | 官网形态字段组（D237/D250） | 分隔线 + 组标题 `modeTitle` + 说明 `modeDesc` + RadioGroup 两项（`modeSite` 官网 / `modeApp` 应用，值即提交键 `siteMode`）。**能力判定**：读取视图的 `siteModeAvailable`（服务端以 `STATIC_DIR` 探测，`server/index.js:36`）为 `false` 时两项 RadioGroup 禁用、下方常驻一句 `modeDisabled`（「这种部署方式下，站点根路径不由本服务决定，此开关不可用。」——不收进 tooltip，设计方案 §1.6 ③）；此时该字段仍随表单提交但只允许等于当前生效值（客户端预校验拦截：与生效值不同 → `errModeDisabled`，不发请求——服务端 BRANDING-SAVE 仍会拒绝一次作为防线，`field:'siteMode'`）。`true` 时两项可点、切换即时反映在双色预览卡旁的提示位（暂无视觉差异——形态的作用面在服务端根路径，界面内不预演） |
| FX-092 | 客户端预校验（D245） | 点「保存」按服务端同序逐项检查（api-P-08-branding.md §4.4.3）：`siteName`（trim 非空 ≤100、无控制字符换行）→ `primaryColor`（`#RRGGBB`）→ `publicBaseUrl`（合法来源口径 `isValidPublicOrigin` 同语义）→ `siteMode`（封闭值 + 静态托管约束）→ Logo 待替换态的字节与边长复核。不过的项各自红字（一次显示全部）、焦点移到第一个出错字段、不发请求。预校验纯函数放 `src/utils/siteBranding.js`（单测锁定），与服务端共用同一规则文案 |
| FX-093 | 「保存」按钮 | 文案 `admin.siteBranding.save`。可用条件：读取成功、不在保存中，且（有未保存改动 **或** 当前来源不是 `admin`——原样保存一次把服务器默认配置搬进后台是有意义的动作，沿 FX-076 同构）。保存中禁用 |
| FX-094 | 保存成功 | BRANDING-SAVE 200 → 用响应读取视图替换当前结果：各字段重填、Logo 状态与预览刷新（`logoUpdatedAt` 变化使缓存戳失效）、来源行与 siteMode 可用性同步、未保存标记清除；按钮上方 `Alert severity="success"`：`saved`（「已保存，立即生效。」），下次改动或离开收起。全局品牌上下文随即刷新一次（App 根的 `resolveSiteBranding` 前端缓存失效重取——登录壳渐变、AppBar、标签页标题 / favicon / theme-color 即时跟随，见 site-branding PageSpec v1.0 §2 SB02） |
| FX-095 | 保存被拒 | ① 400 带 `field` → 对应字段红字（与预校验同一套文案）+ 焦点移过去，输入保留；② 其余失败（网络、500、413）→ 按钮上方 `Alert severity="error"` `common.actionFailed`；401 / 403 全局拦截。被拒不改来源行与预览卡（服务端保证未写库未写审计） |
| FX-096 | 「恢复默认」 | 只在 `source === 'admin'` 出现；`color="error"` 文字按钮 `clearLabel`。点击 → 全局确认框（title `settings.confirmTitle`、message `clearConfirm`、确认钮 `clearLabel` error 色）；表单有未保存改动时先确认丢弃（FX-098），再出恢复确认。确认后调 BRANDING-CLEAR → 用响应回填（回到 `env` 或 `default`）、未保存标记清除 → notify success `cleared`。服务端幂等（无记录 200）照常回填不提示异常（api-P-08-branding.md DA-10） |
| FX-097 | 加载与失败 | 读取中卡片内线性进度（表单不渲染）；读取失败 `Alert severity="error"` `common.loadFailed` + 「重试」（`common.retry`）；注册开关卡不受影响 |
| FX-098 | 未保存守卫 | 任一字段当前值 ≠ 加载（或上次保存 / 恢复）时的值，或 Logo 处于待替换 / 待移除态，即「有未保存改动」；不写 localStorage。`SettingsArea` 向 `unsavedGuard` 登记区域级守卫（覆盖「‹ 所有设置」返回、AppBar 返回计时台与退出）；确认框 title 复用 `admin.mail.unsavedTitle`（通用「未保存的更改」）、message `unsavedBody`，按钮复用 `admin.mail.unsavedLeave` / `admin.mail.unsavedStay`；刷新 / 关标签由浏览器 `beforeunload` 兜底。注册开关（即时保存）不进守卫 |
| FX-099 | 焦点 | 预校验或字段级 400 → 焦点移到第一个出错字段；整份被拒 → 焦点移到提示条；保存成功 → 焦点留在「保存」按钮（沿 FX-082 口径） |
| FX-100 | 审计与安全红线 | 审计全部由服务端写：`site_branding_updated`（内容确有变化）、`site_branding_cleared`（此前有后台记录）——前端不写审计（P-04 API v1.6）。Logo 图片数据只经过文件读取与请求体两站：不进日志、不进 localStorage、不进任何界面文字；来源行与公开面不出现接口、字段、环境变量这类词（api-P-08-branding.md DA-17/DA-19：公开出口不含来源与更新人，本表单也不展示公开出口不可见的字段） |

**字段表**（FX-087；「等宽」指 `MONO` 常量，与 §5.4 同一口径）：

| 字段（提交键） | 控件 | 必填 | 预填（读取视图） | 标签 | 说明文字（helperText） |
|---------------|------|------|-----------------|------|------------------------|
| 站点名称（`siteName`） | TextField | 是 | `settings.siteName`；来源 `default` 时为空待填 | `admin.siteBranding.nameLabel` | `admin.siteBranding.nameHelper` |
| Logo（`logo` + `logoRemove`） | 隐藏 file input + Button ×2 + 96px 预览 | 否 | `hasLogo` / `logo` 元数据 / `logoUrl` 预览 | `admin.siteBranding.logoLabel` | `admin.siteBranding.logoHelper`；状态词 `logoStateSet` / `logoStateUnset` |
| 品牌主色（`primaryColor`） | TextField 等宽 + 8 枚色票 | 是 | `settings.primaryColor`；`default` 时空待填 | `admin.siteBranding.colorLabel` | `admin.siteBranding.colorHelper` |
| 站点对外地址（`publicBaseUrl`） | TextField 等宽 | 是 | `settings.publicBaseUrl`；缺失时空待填 | `admin.siteBranding.publicUrlLabel` | `admin.siteBranding.publicUrlHelper`；placeholder `admin.siteBranding.publicUrlPlaceholder` |
| 官网形态（`siteMode`） | RadioGroup（两项即 EP-BRAND-02，选项值就是提交值） | 是 | `siteMode`（恒有生效值，默认 `site`）+ `siteModeAvailable` 能力位 | `admin.siteBranding.modeTitle` | `admin.siteBranding.modeDesc`；禁用时 `modeDisabled` |

**校验与出错文案**（FX-092 / FX-095；第二列是服务端 `message` 与 `field`，见 api-P-08-branding.md §3.4；三语见下方词条表）：

| 字段 | 服务端 400（`message`；`field`） | 预校验规则 | 词条 |
|------|-------------------------------|-----------|------|
| 站点名称 | `Invalid site name`；`siteName` | trim 非空、≤100 字符、不含控制字符与换行 | 空 / 超长 / 含禁字符 → `admin.siteBranding.errName` |
| 品牌主色 | `Invalid brand color`；`primaryColor` | 去首尾空白后匹配 `^#[0-9A-Fa-f]{6}$`（提交前转小写） | `admin.siteBranding.errColor` |
| 站点对外地址 | `Invalid site address`；`publicBaseUrl` | 去首尾空白、去结尾斜杠后能解析为 http/https 来源、主机非空、无路径与查询串、不带登录信息（与保存校验同一函数语义，api-P-08-branding.md DA-21） | `admin.siteBranding.errUrl` |
| 官网形态 | `Unknown site mode`；`siteMode` | 取值在 EP-BRAND-02 两值之内 | `admin.siteBranding.errMode` |
| 官网形态（禁用态变更） | `Site mode cannot be changed on this deployment`；`siteMode` | `siteModeAvailable===false` 时提交值必须等于当前生效值，否则预校验拦截不发请求 | `admin.siteBranding.errModeDisabled` |
| Logo（仅客户端，不进服务端） | （过不了客户端检查就不发请求） | PNG 魔数；原始字节 ≤512 KB；IHDR 边长 ≤2048；读取异常 | `logoNotPng` / `logoTooLarge` / `logoTooBig` / `logoReadFailed` |

**新增词条：`admin.siteBranding.*`（三语，43 键；最终文案以实现为准，本表为规格基准）**：

| 键 | zh-Hans | en | fr-CA |
|----|---------|----|-------|
| `admin.siteBranding.title` | 站点品牌 | Site branding | Marque du site |
| `admin.siteBranding.desc` | 这份标识会出现在登录页、浏览器标签页、投影大屏和邮件落款。 | This identity appears on the sign-in page, the browser tab, the projector screen and email signatures. | Cette identité apparaît sur la page de connexion, dans l’onglet du navigateur, sur l’écran de projection et dans les signatures des courriels. |
| `admin.siteBranding.sourceAdmin` | 现在使用此处保存的设置，由 {{name}} 于 {{time}} 修改。 | Now using the settings saved here, changed by {{name}} at {{time}}. | Utilise présentement les réglages enregistrés ici, modifiés par {{name}} le {{time}}. |
| `admin.siteBranding.sourceEnv` | 现在使用服务器默认配置。在此保存一份即可覆盖。 | Now using the server’s default settings. Saving here replaces them. | Utilise présentement les réglages par défaut du serveur. Enregistrer ici les remplace. |
| `admin.siteBranding.sourceDefault` | 尚未设置过，正在使用站点默认的外观与名称。 | Nothing set yet — the site’s default look and name are in use. | Rien n’a encore été défini — l’apparence et le nom par défaut du site sont utilisés. |
| `admin.siteBranding.nameLabel` | 站点名称 | Site name | Nom du site |
| `admin.siteBranding.nameHelper` | 显示在登录页、浏览器标签页和邮件落款；不超过 100 个字。 | Shown on the sign-in page, the browser tab and email signatures; up to 100 characters. | Affiché sur la page de connexion, dans l’onglet du navigateur et les signatures des courriels; jusqu’à 100 caractères. |
| `admin.siteBranding.logoLabel` | Logo 图片 | Logo image | Image du logo |
| `admin.siteBranding.logoHelper` | 未设置时使用内置标记。PNG、不超过 512 KB、边长不超过 2048 像素，建议正方形。 | A built-in mark is used when unset. PNG, up to 512 KB, edges up to 2048 px; square recommended. | Une marque intégrée est utilisée sinon. PNG, 512 Ko max, côtés de 2048 px max; carré recommandé. |
| `admin.siteBranding.logoUpload` | 上传图片… | Upload image… | Téléverser une image… |
| `admin.siteBranding.logoRemove` | 移除图片 | Remove image | Retirer l’image |
| `admin.siteBranding.logoUploading` | 正在读取图片… | Reading image… | Lecture de l’image… |
| `admin.siteBranding.logoNotPng` | 只支持 PNG 图片。 | Only PNG images are supported. | Seules les images PNG sont acceptées. |
| `admin.siteBranding.logoTooLarge` | 图片超过 512 KB，请压缩后再上传。 | The image exceeds 512 KB — compress it and try again. | L’image dépasse 512 Ko — compressez-la et réessayez. |
| `admin.siteBranding.logoTooBig` | 边长超过 2048 像素，请缩小后再上传。 | An edge exceeds 2048 px — shrink it and try again. | Un côté dépasse 2048 px — réduisez-le et réessayez. |
| `admin.siteBranding.logoReadFailed` | 图片读取失败，请重试。 | Couldn’t read the image — try again. | Lecture de l’image impossible — réessayez. |
| `admin.siteBranding.logoStateSet` | 已设置 | Set | Défini |
| `admin.siteBranding.logoStateUnset` | 未设置 | Not set | Non défini |
| `admin.siteBranding.colorLabel` | 品牌主色 | Brand colour | Couleur de marque |
| `admin.siteBranding.colorHelper` | 用于按钮、链接与强调色；浅色与深色主题都会使用它。 | Used for buttons, links and accents; both light and dark themes use it. | Utilisée pour les boutons, les liens et les accents; les thèmes clair et sombre l’utilisent. |
| `admin.siteBranding.colorWarnDark` | 该颜色在深色主题下与背景的对比偏低，可读性会受影响。 | Low contrast against the dark theme background — readability suffers. | Contraste faible sur le fond du thème sombre — la lisibilité en souffre. |
| `admin.siteBranding.colorWarnText` | 该颜色作为文字与背景的对比偏低，可读性会受影响。 | Low contrast as text against the background — readability suffers. | Contraste faible comme texte sur le fond — la lisibilité en souffre. |
| `admin.siteBranding.previewLight` | 浅色预览 | Light preview | Aperçu clair |
| `admin.siteBranding.previewDark` | 深色预览 | Dark preview | Aperçu sombre |
| `admin.siteBranding.publicUrlLabel` | 站点对外地址 | Public site address | Adresse publique du site |
| `admin.siteBranding.publicUrlHelper` | 完整地址、结尾不带路径；找回邮件里的链接会用到它。 | Full address without a trailing path; recovery-email links use it. | Adresse complète sans chemin final; les liens des courriels de récupération l’utilisent. |
| `admin.siteBranding.publicUrlPlaceholder` | https://debate.example.org | https://debate.example.org | https://debate.example.org |
| `admin.siteBranding.modeTitle` | 官网形态 | Landing page | Page d’accueil |
| `admin.siteBranding.modeDesc` | 打开站点地址时，先看到官网还是直接进入应用。此项可先保存；根路径布局切换将在后续版本支持后生效。 | When opening the site address, show the landing page or go straight to the app. You can save this choice now; the root-path layout switch will take effect once a later version supports it. | À l’ouverture de l’adresse du site : page de présentation ou application directement. Vous pouvez enregistrer ce choix dès maintenant ; la bascule de la racine du site prendra effet lorsqu’une version ultérieure le prendra en charge. |
| `admin.siteBranding.modeSite` | 官网 | Landing page | Page de présentation |
| `admin.siteBranding.modeApp` | 应用 | App | Application |
| `admin.siteBranding.modeDisabled` | 这种部署方式下，站点根路径不由本服务决定，此开关不可用。 | On this deployment the site root isn’t controlled by this service, so this switch is unavailable. | Sur ce déploiement, la racine du site n’est pas contrôlée par ce service — ce réglage est indisponible. |
| `admin.siteBranding.save` | 保存 | Save | Enregistrer |
| `admin.siteBranding.saved` | 已保存，立即生效。 | Saved. It takes effect immediately. | Enregistré. Prend effet immédiatement. |
| `admin.siteBranding.errName` | 站点名称必填，不超过 100 个字。 | Site name is required, up to 100 characters. | Le nom du site est requis, jusqu’à 100 caractères. |
| `admin.siteBranding.errColor` | 颜色格式是 #RRGGBB，例如 #1e3a5f。 | Colour format is #RRGGBB, e.g. #1e3a5f. | Le format est #RRGGBB, p. ex. #1e3a5f. |
| `admin.siteBranding.errUrl` | 请填写完整的站点地址，例如 https://example.org，结尾不要带路径。 | Enter the full site address, e.g. https://example.org — no trailing path. | Entrez l’adresse complète du site, p. ex. https://example.org — sans chemin final. |
| `admin.siteBranding.errMode` | 官网形态取值无效。 | Invalid landing-page option. | Option de page d’accueil invalide. |
| `admin.siteBranding.errModeDisabled` | 这种部署方式下不能更改官网形态。 | The landing-page option can’t be changed on this deployment. | Impossible de changer la page d’accueil sur ce déploiement. |
| `admin.siteBranding.cleared` | 已恢复站点默认。 | Site defaults restored. | Réglages par défaut du site rétablis. |
| `admin.siteBranding.clearLabel` | 恢复默认 | Restore defaults | Rétablir les valeurs par défaut |
| `admin.siteBranding.clearConfirm` | 恢复默认会删除此处保存的品牌设置，回到服务器默认配置或站点默认。 | Restoring defaults deletes the branding saved here — back to server defaults or the site default. | Rétablir supprime la marque enregistrée ici — retour aux réglages du serveur ou par défaut du site. |
| `admin.siteBranding.unsavedBody` | 品牌设置有未保存的改动，离开将丢弃。 | Site branding has unsaved changes; leaving will discard them. | La marque du site comporte des modifications non enregistrées; quitter les perdra. |

【R26 词条合计】站点品牌表单 **43 键**（卡片头与来源 5 + 字段标签与说明 9 + Logo 控件 9 + 主色与预览 4 + 形态组 5 + 保存 / 清除 / 未保存 6 + 校验文案 5）；守卫标题复用 `admin.mail.unsavedTitle`、按钮复用 `admin.mail.unsavedLeave` / `admin.mail.unsavedStay`、确认标题复用 `settings.confirmTitle`、失败兜底复用 `common.actionFailed` / `common.loadFailed` / `common.retry`——不新增。全局品牌层（登录壳 / AppBar / 大屏 / 标签页）**零新增词条**（名称与 Logo 是数据不是文案，见 site-branding PageSpec v1.0 §7）；审计筛选词条 3 键（`audit.event.site_branding_*` 两值 + `audit.eventGroup.brand`）已在 select-pool v1.9 登记为设计稿，随代码阶段落 `src/locales`。本册本轮词条合计 **43 键**。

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
| FX-122 | 路由声明 | 【R24 v2.0】后台路由组七条，均 `ProtectedRoute adminOnly` + `React.lazy`：`/admin`（总览）、`/admin/users`、`/admin/templates`、`/admin/announcements`、`/admin/mail`、`/admin/audit`、`/admin/settings`（规划：src/App.jsx 后台路由组）。`/admin` 由总览区域原地承接、不重定向（D151）；v1.x 的单路由五卡形态废止。邮件区域编辑态由查询参数 `?edit=<type>:<language>` 驱动，无独立路径。【R25 v3.0】七条路由不变（`src/App.jsx:107-122`）；`/admin` 改由卡片首页原地承接、不重定向（D206）；六个区域页的入口从左侧导航变为首页卡片，回首页走区域页顶部的「‹ 所有设置」返回链接（FX-18l / FX-18n） |
| FX-123 | 访问守卫（两层） | ① 组件层：未登录 → `<Navigate to="/login?next=<当前后台网址>">`；已登录非 admin → `<Navigate to="/">`（ProtectedRoute.jsx:13-20，loading 期返回 null）② HTTP 层：axios 401 拦截器 `/login?next=<当前路径>` 重定向（后台七网址均非公共路径，apiClient.js:8-10,21-30） |
| FX-124 | 入口 | ① 计时页用户菜单（仅 admin 可见，TimerControlPage.jsx:474-479——现为 :543 的菜单项）② 设置页 AppBar「管理」按钮（SettingsPage.jsx:179，词条 `admin.short`）③ URL 直达（任一区域网址）。【R25 v3.0】后台内部入口：首页六张卡 → 区域页（FX-18l）、区域页「‹ 所有设置」→ 首页（FX-18n）、首页账号行 → 设置页「账号与安全」栏（FX-18m） |
| FX-125 | 出口 | 【R25 v3.0】三个出口都先过未保存拦截：AppBar 首位「返回计时台」→ `/`（迁回 AppBar 首位，FX-18h；R24 导航底部的按钮随导航停用）；首页账号行 → `/settings/account`（FX-18m）；「退出」→ logout 成功后 navigate `/login`（既有，`AdminLayout.jsx:262-273`） |

## 8. 全局一致性（FX-126~137）

### 8.0 交互确认记录（d4 Step 4 七项，逆向归档以代码核对替代用户确认）

| 确认项 | 结论（代码事实） |
|--------|----------------|
| 1 模块元信息 | §1；页面类型 config、业务类型台账治理（FX-003/004）。【R25】v3.0：页面类型仍是 config（卡片首页 + 六个区域页，FX-004）；业务类型新增发信服务配置这一主数据类单实例八键管理（FX-003） |
| 2 查询条件 | 两台账均无查询条件（FX-022/032） |
| 3 表格列 | v1.0：§4.1/§4.2 列序与列定义；createdAt/updatedAt 不展示（§4.3）。【R20】v1.1：用户表增加「两步验证」「注册时间」两列；新增审计日志表（§4.6）。【R21】v1.2：新增公告管理卡展示区与表单（§4.7），无表格 |
| 4 operList | §4.4；可见性为前端本地规则而非后端 operList（本节头注记）。【R20】v1.1：用户行增加「重置两步验证」。【R21】v1.2：公告卡按钮可见性两条规则——「发布公告」恒显、「保存修改/撤下」仅在公告正在展示时（`active` 且未过自动下线）；Gate 1 W-3 用户裁定（2026-12-19），同为前端本地规则。【R23】v1.3：用户行增加「重置密码」（恒显于他人行，不随邮箱/禁用状态隐藏；成功后走专用链接结果弹窗 §4.8，不触发全量 refresh） |
| 5 表单分组 | 内联创建表单（非 Dialog）+ 独立开关卡（§5.1/5.2）；【R21】v1.2：公告编辑表单随管理卡（§4.7，四字段+动作钮，非 Dialog——与审计卡同属卡内表单形态）。【R25】v3.0：新增发信服务配置表单（§5.4，邮件区域第一块，卡片内一张表单；八个字段按服务端校验次序排列，保存 / 清除两钮；与模板编辑器共用一个区域级未保存守卫，FX-081） |
| 6 详情 Card | 不适用，以深链代管编辑替代（§6） |
| 7 页面类型覆盖 | 无 hybrid/code 覆盖（FX-004）。【R24】v2.0：页面类型仍是 config（左导航 + 区域页）；区域归属表见 §4.0；邮件区域含列表/编辑两态由查询参数驱动（FX-004 注）。【R25】v3.0：页面类型仍是 config；骨架见 §4.0 FX-18h~18r；邮件区域四块（配置表单 / 状态 / 模板 / 编辑视图） |

### 8.1~8.12 一致性项

| # | 项 | 现网实现 |
|---|----|---------|
| FX-126 | i18n | 全文案走 `useTranslation`（AdminPage.jsx:51），三语词条组见 §3；无硬编码 JSX 文案 |
| FX-127 | 错误反馈 | 页面级 Alert 常驻 + 服务端英文消息直显（§4.5）；confirm/notify 走全局 FeedbackContext |
| FX-128 | 加载反馈 | 开关卡 regBusy 禁用（FX-064）；两台账无加载指示（§4.5 已登记为现状缺口）。【R20】v1.1：审计日志卡有加载、空态、错误三态（§4.6）。【R21】v1.2：公告管理卡同有三态，动作按钮 busy 禁用（§4.7） |
| FX-129 | 暗色模式 | AppBar color 随 darkMode 切换（darkMode 时 paper 底+primary 文字，AdminPage.jsx:129-139）；toggleDarkMode 全局（useColorMode） |
| FX-130 | 语言切换 | AppBar 内 LanguageSwitcher（AdminPage.jsx:150，三语 EP-I18N-01） |
| FX-131 | 会话与安全 | 退出即销毁会话并跳登录页；被治理用户的会话失效由服务端保证（A3/A4 destroyUserSessions，api-D-01-admin.md DA-2）——前端无本地角色缓存残留问题（AuthContext 每次挂载 /me 重取，AuthContext.jsx:55-67）。【R20】v1.1：管理员自己的会话若仍有待办步骤，进入 `/admin` 会被重定向到引导页（S-01-account PageSpec FX-126），服务端对未放行的接口同样返回 403（api-S-01-auth.md v1.1 §3.5） |
| FX-132 | 无障碍 | 返回箭头/暗色切换带 Tooltip 与 aria-label（AdminPage.jsx:142-146,151-155）；注册开关 e2e 断言 role="switch"（registration-toggle.e2e.js:59-60）。【R25】v3.0：整卡链接有 2px primary 焦点环（FX-18l）；返回链接与账号行各有读屏名称（FX-18n / FX-18m）；状态只给图标上色、不给小字上色（FX-18r） |
| FX-133 | 响应式 | 创建表单 xs 纵排 / md 横排（AdminPage.jsx:175-176）；Container maxWidth lg。【R25】v3.0：首页卡片网格 <900 单列 / 900~1199 两列 / ≥1200 三列（FX-18i）；发信服务表单 <600px 单列（FX-070）；窄屏 AppBar 单行照旧（FX-18f） |
| FX-134 | 离线 | OfflineBanner 全局挂载（App.jsx:23，P-03）；管理操作离线时经 toServiceError 报网络错误消息 |
| FX-135 | 跳转安全 | 打开大屏 `window.open(..., 'noopener,noreferrer')` + `opened.opener = null` 双保险（AdminPage.jsx:322-329） |
| FX-136 | XSS/注入面 | 模板名/用户名仅作 React 文本节点渲染（无 dangerouslySetInnerHTML）与 encodeURIComponent 拼接（AdminPage.jsx:312-313） |
| FX-137 | 与 API 文档一致性 | v1.0：§2 十三项 Action 与 api-D-01-admin.md A1~A6、api-D-02-settings.md S1/S2、api-S-03-gallery.md GAL-UNPUBLISH、api-S-01-auth.md LOGOUT 一一对应，无未归档接口调用（adminService.js 全量 8 函数 + GalleryService.unpublish 均已对读）。【R20】v1.1：另增三项 Action，对应 api-S-01-auth.md v1.1 TOTP-STATUS、api-D-01-admin.md v1.1 A7、api-P-04-audit.md AUDIT-LIST。【R21】v1.2：另增四项 Action，对应 api-P-05-announcement.md v1.0 ANN-DETAIL / ANN-PUBLISH / ANN-UPDATE / ANN-WITHDRAW。【R25】v3.0：另增三项 Action，对应 api-P-06-mail.md v1.2 MAIL-SET-CURRENT / MAIL-SET-SAVE / MAIL-SET-CLEAR（邮件区域共七 Action）；首页的数据读取仍是 A10（v1.4 的 `mail` 状态对象与 `templateCount` / `publicTemplateCount` 在 §4.9 消费）；状态块改读 MAIL-SET-CURRENT，不读 MAIL-TPL-CURRENT 响应里的 `mail`（D211） |

### 8.13 已知现状缺口（逆向归档如实登记，非设计新增）

| # | 缺口 | 影响 | 【R20】v1.1 状态 | 【R23】v1.3 状态 |
|---|------|------|-----------------|-----------------|
| G1 | 用户行无「重置密码」入口 | A3 的 `password` 字段（api-D-01-admin.md A3 规则 5）无 UI 消费面——接口能力闲置，改密仅能经注册开关外的通道（现状无自助改密，api-S-01-auth.md §1.2 不做项） | 未处理（不在本轮范围） | **部分关闭**：新增「重置密码」行操作（签发一次性重置链接，§4.8，把设置新口令的一步交回账号持有人）；A3 的直接改密 `password` 字段仍无 UI——按 D101 并存决策，界面只提供链接签发，直接改密通道保留在接口层备用 |
| G2 | 台账无 createdAt/updatedAt 列 | 排序依据不可见（FX-033 注记） | 部分关闭：用户表已显示注册时间；模板台账的两个时间列仍不显示 | —（R23 未涉及） |
| G3 | 注册开关无来源/审计展示 | S1 返回的 source/updatedAt/updatedBy 未呈现（§4.3 注记） | 关闭：显示最后修改人与时间，以及「尚未在后台设置」的说明（FX-067）；每次变更另入审计日志 | —（R23 未涉及） |
| G4 | 台账无加载态与空态文案 | §4.5 | 部分关闭：审计日志卡有三态；用户与模板台账仍无 | —（R23 未涉及） |

### 8.14【R25 v3.0】旧后台结构的端到端测试逐文件调整清单（设计稿，待代码阶段执行）

依据：`e2e/` 目录现有 16 个文件（15 份规格 + `mocks.js`）与 `src/components/admin/`、`src/utils/` 下的相关单测。行号为本设计会话实读（2026-12-21 复核）；代码阶段改动后行号会漂移，以「现状」栏的引文定位。这些规格对旧后台结构的依赖有四处：左侧导航（`role="navigation"` 与汉堡按钮）、`/admin` 是总览、邮件区域读登录态 `mailReady` 与「通道未启用」横幅、`page.locator('form')` 假设邮件区域只有一个表单。规格里界面语言都固定为英文，下面的断言文案取自 §4.9 / §4.10 / §5.4 词条表的 en 列。

**现有文件（16 个）**：

| 文件 | 性质 | 现状（实读行号） | v3.0 调整 |
|------|------|------------------|-----------|
| `e2e/admin-areas.e2e.js`（246 行） | 重写 | 头注 :15-26（七区域、左侧导航、`/admin` 是总览、<900px 抽屉）；`AREAS` :28-36 七项含 `{ path: '/admin', name: 'Overview' }`（:29）；`nav()` :38 取 `role="navigation"`「Administration」；`openAdmin({ mailReady })` :40-52，`mailReady` 经 `**/api/auth/status`（:46-50）；用例「navigation reaches all seven areas」:54-72（h1「Overview」:59、`aria-current` :60 / :66、「Back to timer」:70-71）；用例「overview reads line by line」:74-129；用例「each area pulls only its own data」:131-161（经导航点「Site settings」:154、「Users」:158）；用例「plain user is sent away」:163-171（`expect(nav(page)).toHaveCount(0)` :169）；手机抽屉用例 :173-194（「Open navigation menu」:181、焦点回汉堡 :192）；邮件两例 :196-245（横幅文案 :199-201、「Email channel」:202、「Not enabled」:203、部署说明 :204、`mailReady: true` :215、「Enabled」:222、`page.locator('form')` :230） | 文件名不变，只管「外壳」：① `AREAS` 去掉 `/admin` 一项，删 `nav()`，头注改为卡片首页 + 六个区域页；② 用例 1 改为「首页 + 六个区域」——`/admin` 的 h1 是 `All settings`（FX-18n），AppBar 的「Administration」不再是标题；六张卡各是一枚名称以区域名开头的链接（FX-18l）；逐张点卡 → 网址、区域 h1、「‹ All settings」链接（可达名称 `Back to all settings`）是内容区第一个可聚焦元素；回到首页后焦点落在刚离开的那张卡（FX-18o）；删 `aria-current` 断言（没有常驻导航）；:70-71 的「Back to timer」保留——它现在是 AppBar 首位的图标按钮，可达名称不变（FX-18h）；③ 用例 2（总览逐行读数）迁到新增的 `admin-home.e2e.js`；④ 用例 3 改为直接 `goto` 区域网址，断言只请求该区域自己的接口（站点设置 → `['registration']`、用户 → `['users']`；区域页不读 A10）；⑤ 用例 4 的 :169 改为断言后台外壳没有渲染（h1 为区域名或 `All settings` 的都是 0）；⑥ 手机用例改为 375 宽下 AppBar 单行、「Back to timer」可见、六张卡单列（各卡左缘与宽度相同）、区域内「‹ All settings」可见；删汉堡、抽屉、焦点回汉堡的断言；⑦ 邮件两例：删横幅（:199-201、:221）与部署说明（:204）的断言（词条停用）；「Email channel」改断言「Mail service」（`admin.mail.settings.title`）；「Not enabled」:203 与「Enabled」:222 沿用；状态来源从 STATUS 换成 `**/api/admin/mail-settings/current` 的 mock（`mailSettingsCurrent({ configured: true, source: 'admin' })`），`openAdmin` 的 `mailReady` 选项随之换名；:230 的 `page.locator('form')` 改为从收件地址框找所属表单（`page.getByLabel('Recipient address').locator('xpath=ancestor::form')`）——v3.0 邮件区域有两个表单，裸 `form` 会命中两个；⑧ 已启用一例末尾补 503 一段：`MAIL_TEST_NOT_CONFIGURED` → 块内提示 `The mail service isn’t set up yet. Save the settings above first.`，随后 `mail-settings/current` 被重读、状态行回到「Not enabled」（§4.10 测试发送表单行） |
| `e2e/mocks.js`（574 行） | 小改 + 新增 | `overviewSummary()` :331-351 的 `mailReady: false`（:339），没有 `templateCount` / `publicTemplateCount`；`mailTemplatesCurrent({ mailReady })` :410-418 返回 `data.mailReady`（:417）；`mockBaseApi` 的后台默认路由 :553-566 里没有 `mail-settings/current`；`authStatus({ mailReady })` :14-19 | ① `overviewSummary`：`mailReady: false` 换成 `mail: { configured: false, source: 'env', userVisible: false, missing: ['host', 'from', 'link_base'] }`，补 `templateCount: 24`、`publicTemplateCount: 6`（A10 v1.4）；头注 :326-330 不再提横幅；② `mailTemplatesCurrent`：形参与返回改成 `mail` 状态对象（MAIL-TPL-CURRENT v1.2 去掉 `mailReady`、增 `mail`——api-P-06-mail.md v1.2 D197）；③ 新增 `mailSettingsCurrent(overrides)`（§4.4.9 读取视图；默认 = 未配置：`configured: false`、`source: 'env'`、`missing: ['host', 'from', 'link_base']`、`hasPassword: false`、`settings` 里除 `port: 587` 与 `security: 'starttls'` 外都是空串）、`mailSettingsSaved()`（`source: 'admin'`、`configured: true`、`updatedAt` / `updatedBy: 'boss'` 有值）、`mailSettingsCleared()`（回到 `env`）与三个错误样例——`MAIL_SETTINGS_FIELD_ERROR(field, message)`（`{ status: 400, json: { success: false, message, field } }`，`field` 在包络顶层，api-P-06-mail.md v1.2 §3.1 响应包络行）、`MAIL_SETTINGS_NO_KEY`（400，无 `field`）、`MAIL_TEST_NOT_CONFIGURED`（503，message `Email features are not available on this server`）；④ `mockBaseApi` 在 :565-566 旁加 `**/api/admin/mail-settings/current` 的默认应答（`mailSettingsCurrent()`），口径同 :553-555 的注释；⑤ `authStatus({ mailReady })` 不动——STATUS 的 `mailReady` 是第二级判定，用户侧规格（registration-email :30 / :34 / :108、password-recovery :39 / :152）继续用 |
| `e2e/mail-templates.e2e.js`（260 行） | 小改 | 头注 :25-26「The channel is off in every test」；`openMailArea` :29-39 的 STATUS 路由 :35-37；未保存用例 :208-240 经导航点「Overview」:213-214 触发守卫；读取失败用例 :242-259 只让 MAIL-TPL-CURRENT 失败 | ① :213-214 改为点「‹ All settings」（`getByRole('link', { name: 'Back to all settings' })`），:215-220 的断言不变（FX-42i，守卫合并为区域级——FX-081）；② :35-37 的 STATUS 路由可删（编辑与发信服务是否启用无关，状态块也不读 STATUS），头注 :25-26 同步；③ :242-259 不变；④ 发信服务表单自己的用例在新增的 `mail-settings.e2e.js` |
| `e2e/account-admin.e2e.js`（730 行） | 只改注释 + 删一个无人调用的分支 | 头注 :21-23 写「/admin: the two-step and "Registered" columns…」；注释 :52-55「the AppBar title names that area」；`AREA_TITLES` :56-60；`openAdmin` :77 的 `area === 'overview' ? '/admin' : …`；:78 断言 h1 | 断言不改（v3.0 区域标题仍是页面唯一的 h1，FX-18h / FX-18n）；注释 :52-55 与头注 :21-23 改为「区域页的 h1 是区域名、AppBar 标题固定」，头注里的 `/admin` 改 `/admin/users`；删 :77 的 `overview` 分支（无人调用；v3.0 下 `/admin` 的 h1 是 `All settings`，留着会失效） |
| `e2e/announcements.e2e.js`（332 行） | 只改注释 | `gotoAnnouncementArea` :46-51，:50 断言 h1「Announcements」；注释 :48-49「The AppBar title names the current area…」 | 断言不改；注释 :48-49 改为「区域页的 h1 是区域名」 |
| `e2e/registration-toggle.e2e.js`（119 行） | 不改 | :54-55 `goto('/admin/settings')` + h1「Site settings」；:100 / :115 是登录页的 h1 | 外壳变了，标题与开关的断言都不受影响 |
| `e2e/security.e2e.js`（834 行） | 小改 | `gatedAdmin` :608-612 为「过门控之后」预置 users / configurations / registration 三条路由；:660-663 落到 `/admin` 后断言 `12 in total`，注释 :660-661 写「read-only overview area since R24」 | :662-663 不改（v3.0 下 `12 in total` 是用户卡的状态行）；注释改为「卡片首页」；:609-612 三条路由可删（首页只读 A10，`mockBaseApi` :560-561 已有默认应答），留着也不影响断言 |
| `e2e/password-recovery.e2e.js`（527 行） | 不改 | 两条 admin 用例 :475-526 直接 `goto('/admin/users')`（:477、:498），断言都在用户表与弹窗上 | 无 |
| `e2e/admin-deeplink.e2e.js`（102 行） | 不改 | 三个用例 :80 / :87 / :96 都落在 `/settings…` | 无 |
| `e2e/settings-tabs.e2e.js`（137 行） | 不改 | :102 / :121 / :133 的「Back to timer」是设置页自己的按钮（`SettingsPage.jsx:153-160`）；:115 点「Admin」只断言未保存确认框 | 无 |
| `registration-email` / `timer-control` / `display` / `fonts` / `gallery` / `records`（六份规格） | 不改 | 不进后台网址（六份文件里没有 `admin` 字样） | 无 |

**新增两份规格**：

- `e2e/admin-home.e2e.js`（承接 `admin-areas.e2e.js` 的总览读数用例）：
  - 六张卡的读数（A10 mock 自定）：用户 `12 in total` + `2 new in the last 7 days`；赛制模板 `24 templates` + `6 of them public in the gallery`，`templateCount: 1` 时取 `_one` 键（`1 template`）；公告正文 + `Published …` + `Important`，`announcement: null` 时只有 `No announcement at the moment`、没有时间行；邮件的状态行四选一各一例（`Mail service on, using the settings saved here` / `Mail service on, using the server’s default settings` / `Mail service off, still missing server address, sender, site address` / `Mail service off: the saved password can no longer be used`），补充行以「Email features aren’t available to users yet」开头；审计 `128 entries` + `Latest: …`，`recentAudit.items` 为空时「最近动态」下只有 `No entries yet.`；站点设置：`source: 'admin'`、`registrationOpen: true` → `Registration open` + `Set by boss at …2026`（取自现用例 :76-79 的 mock）；mocks 默认（`source: 'env'`、`registrationOpen: false`）→ `Registration closed` + `Not set here yet. Server default: Closed`；`source: 'env'`、`registrationOpen: true` → `Registration open` + `Not set here yet. Server default: Open`。
  - 账号行：`boss` + `Two-step verification on`（`selfTotp.enabled: false` → `Two-step verification off`），可达名称 `Account and security for boss`，点它去 `/settings/account`（FX-18m）。
  - 最近动态：`Recent activity`、`Signed in`、`boss → —`、`carol → carol`、`View all` 去审计日志；「Quick links」不再出现，名称以「Users」开头的链接恰好 1 个（没有重复入口）。
  - 只请求 A10：进入首页只发 `overview/summary` 一个后台请求（FX-18k）。
  - 加载与失败：A10 回 500 → `Couldn’t load` + `Try again`，恢复后六张卡出现（FX-40a / FX-18q）。
  - 键盘与焦点：Tab 顺序 AppBar → 账号行 → 六张卡 → `View all`；卡上 Enter 与空格都能进入（FX-18o）。
- `e2e/mail-settings.e2e.js`（§5.4）：
  - 三态与预填：未配置（`configured: false`、`missing: ['host', 'from', 'link_base']`）→ 头行 `The mail service isn’t set up yet, so no email can go out. Fill this in and save to turn it on.`，八格按 `settings` 预填，密码框空、下方 `Not set. Leave it blank if the mail service needs no sign-in.`，没有「Clear settings」按钮；已配置（后台）→ `Now using the settings saved here by boss at …2026.`，密码下方 `Set. Leave it blank to keep it…`，「Clear settings」出现；服务器默认配置齐备 → `Now using the server’s default settings. Saving here replaces them.`；服务器默认配置不全 → `sourceEnvPartial` 的文案，已有的值照样预填。
  - 密码框：`type="password"`、`autocomplete="new-password"`，加载后恒空，页面上不出现任何已保存密码的字样（FX-074）。
  - 预校验：未配置态下不改任何格直接点「Save」→ SMTP 服务器、发件人邮箱、站点地址三格下同时出现红字，焦点在第一个出错字段（SMTP 服务器），没有发出请求；逐格各一例——服务器地址填 `https://smtp.example.com`、端口 `70000`、发件人邮箱 `a@b`、站点地址 `example.com`、账号 255 个字符、发件人名称 `a,b`、密码 1025 个字符（FX-075）。
  - 提交体：封闭八键；`port` 是数字；非密码各格去掉首尾空白；密码不去空白（填 ` pw ` 提交 `' pw '`）；服务器地址不转小写（规范化在服务端）（FX-072 / FX-074）。
  - 字段级 400：`MAIL_SETTINGS_FIELD_ERROR('linkBase', 'Invalid site address')` → 红字落在站点地址下（`Enter the full site address, e.g. https://example.com: …`），焦点移过去，八个输入（含密码框）都保留，状态块不变（FX-078 ①）。
  - 整份被拒：`MAIL_SETTINGS_NO_KEY` → 按钮上方 `This server isn’t ready to store passwords yet…`，焦点移到提示条，输入保留（FX-078 ② / FX-082）。
  - 保存成功：`mailSettingsSaved()` → 成功条 `Saved. It takes effect immediately…`，块二变成「Enabled」+「Using the settings saved here」，测试发送表单出现，密码框清空并显示 `Set.`，焦点留在「Save」上（FX-077 / FX-082）。
  - 交叉规则：已配置（后台）态下改服务器地址、密码留空 → 预校验 `The server or the account changed. Enter the password again.`，不发请求；只改发件人名称、服务器地址与账号都没改、密码留空 → 发出请求且 `password: ''`（FX-075）。
  - 清除：点「Clear settings」→ 确认框（标题 `Please confirm`、正文 `This deletes the mail service settings saved here…`、确认钮 `Clear settings`）→ 请求 `mail-settings/clear` → 回到未配置或服务器默认配置，「Clear settings」消失，提示 `Mail service settings cleared.`；表单有未保存改动时先问丢弃改动；对「本来就没有后台记录」的 200 响应照常回填（FX-079）。
  - 未保存拦截：任一格改动后点「‹ All settings」或「Back to timer」→ 确认框「Unsaved changes」+ `The mail service settings have unsaved changes; leaving will discard them.`，留在本页时改动还在，离开后丢弃；模板编辑器与表单同时有改动时先后各问一次（FX-081）。
  - 读取失败：`mail-settings/current` 回 500 → 块一 `Couldn’t load` + `Try again`、块二不渲染，模板块照常；重试后恢复（FX-080 / §4.10 加载与失败）。
  - 「Save」的可用条件：服务器默认配置态下不改任何格也能点（把默认配置搬进后台）；读取失败时不能点（FX-076）。

**相关单测**：

| 单测 | 现状（实读行号） | v3.0 调整 |
|------|------------------|-----------|
| `src/components/admin/navItems.test.js` | :4-5 断言七个区域、网址与词条键；:20-27 `activeAdminNavIndex`（:27「lands on the overview for /admin and for anything unmatched」） | 改写为卡片清单的测试（随实现改名 `homeCards.test.js`）：六张卡的顺序、网址、词条键、图标；`activeAdminNavIndex` 的两条用例删除（`navItems.js:20` 的函数停用） |
| `src/utils/overview.test.js` | :8 `truncateOverviewAnnouncement (admin-page §4.9 FX-40b)`；:28 `overviewParticipants (admin-page §4.9 FX-40c)` | 两个函数的用例不变；:28 描述里的编号随 v3.0 改为 FX-40e（FX-40c 在 v3.0 是邮件卡的状态行）；补摘要取数的纯函数用例——`_one` 复数分支、邮件卡四选一与 `missing` 的映射和连接符（中「、」、英法「, 」）、`newUsers7d` 为 0 与 `recentAudit.items` 为空时不出补充行 |
| `src/utils/auditView.test.js` | :14「lists the thirty-one server event types exactly once each」；:24「keeps the eight groups in display order」；:119-126 `detailValueKind` | :14 改为三十三；补两条新事件落在邮件组、`security` 详情按 SP-14 的标签显示（`detailValueKind` 新增一类，`auditView.js:113`）、`hasPassword` 按是 / 否显示 |
| `src/utils/mailSettings.test.js` | （无此文件） | 新增：FX-075 预校验规则逐条、提交体组装（去空白 / 不去空白 / `port` 转数字）、`missing` 列表映射——与 `mailTemplates.test.js` 同一做法 |

### 8.14.1【R26 v4.0】站点品牌块的端到端测试逐文件调整清单（设计稿，待代码阶段执行）

依据：`e2e/` 目录现有 **18 个文件**（17 份规格 + `mocks.js`，2026-12-21 实数；R25 收尾后又增 `admin-home.e2e.js`、`mail-settings.e2e.js` 两份）。本轮对 e2e 的额外面只有两条：① App 根新增品牌出口拉取（每页面加载一次，`/api/site/branding/current`）——所有页面都会多这一条请求，`mocks.js` 的默认应答兜住后多数规格零改动；② 站点设置区域新增品牌表单（`/admin/settings`），其用例落在新文件。规格里界面语言固定英文，断言文案取自 §5.5 词条表 en 列。

**代码阶段实况（2026-12-22 Gate 2 W-3 回写）**：与下表设计清单有两处出入——① `admin-home.e2e.js` **未按清单调整**：「只请求 A10」用例本就以 `/api/admin/` 前缀过滤请求（`admin-home.e2e.js:203-215`），App 根的品牌公开拉取不在断言范围内，「后台首页在后台接口中只发 A10」语义仍成立且全量 e2e 通过，维持不改；② 另新增设计清单外的 `e2e/site-branding.e2e.js`（公开面 10 例，正面增量——默认标签三件套不变 / 读取失败静默 / 名称跟随 / 计时台 AppBar / 大屏角落 / 仅 Logo / 主色浅深共用 / theme-color 与登录壳渐变 / favicon 缓存戳 / iOS 安装面降级）。目录实数 18→**20**（`ls e2e/*.js | wc -l` = 20，2026-12-22 实跑复核；汇总视图同步在 R26 设计说明 §7.3）。

**既有文件（18 个）**：

| 文件 | 现状（实读） | v4.0 调整 |
|------|-------------|-----------|
| `e2e/mocks.js` | 后台默认路由无 `site-branding`；无品牌相关 mock | ① 新增 `siteBrandingPublicCurrent(overrides)`（五字段，默认 = `default` 来源：`{ name: null, color: null, hasLogo: false, logoUrl: null, logoUpdatedAt: null }`）与 `siteBrandingConfigured()`（`{ name: 'Debate Cup Timer', color: '#2e7d32', hasLogo: true, logoUrl: '/api/site/branding/logo', logoUpdatedAt: 1766300000000 }`）；② 新增 `siteBrandingAdminCurrent(overrides)`（读取视图，默认 = `default` 来源、`siteModeAvailable: true`、`settings` 三字段 null、`hasLogo: false`、`logo: null`、`siteMode: 'site'`）与 `siteBrandingAdminSaved()`（`source: 'admin'`、settings 有值、`updatedAt`/`updatedBy: 'boss'`）与 `siteBrandingAdminEnv()`；③ 新增 `BRANDING_FIELD_ERROR(field, message)`（400 带顶层 `field`）与 `LOGO_NOT_FOUND`（404）；④ `mockBaseApi` 默认路由补两条：`**/api/site/branding/current` → `siteBrandingPublicCurrent()`、`**/api/admin/site-branding/current` → `siteBrandingAdminCurrent()`（口径同 :553-555 注释惯例）；⑤ 既有 `authStatus` / `overviewSummary` / `mailSettingsCurrent` 等 mock 不动（STATUS `mailReady` 语义不变——D249） |
| `e2e/admin-home.e2e.js` | 「只请求 A10」用例（§8.14 R25 新增段第 5 条：进入首页只发 `overview/summary` 一个后台请求） | 改为「A10 + 品牌公开出口」两个请求（App 根的品牌拉取在每次页面加载发生一次，`site-branding` PageSpec v1.0 §2 SB01）；其余读数断言不变 |
| `e2e/admin-areas.e2e.js` | 用例「each area pulls only its own data」（R25 v3.0 调整④）：站点设置 → `['registration']` | 站点设置的请求断言扩为 `['registration', 'admin/site-branding']`（区域页读注册开关 + 品牌读取两接口）；其余用例不变（品牌公开请求被默认 mock 覆盖、不计入「该区域自己的接口」断言口径的例外说明里加一句） |
| `e2e/admin-site-branding.e2e.js` | （无此文件） | **新增**，用例组见下 |
| 其余 14 份规格（`announcements` / `account-admin` / `admin-deeplink` / `display` / `fonts` / `gallery` / `mail-settings` / `mail-templates` / `password-recovery` / `records` / `registration-email` / `registration-toggle` / `security` / `settings-tabs` / `timer-control`） | 不含品牌断言 | **不改**：App 根的品牌拉取由 `mockBaseApi` 默认应答兜住（200 `default` 态）；各页品牌呈现维持现状（默认态零变化——`site-branding` PageSpec v1.0 §3 状态矩阵：`default` 来源时 title/favicon/渐变/AppBar 品牌行全部维持内置）；`registration-toggle.e2e.js` 的站点设置断言（h1「Site settings」与开关）不受第二张卡影响 |

**新增一份规格**：`e2e/admin-site-branding.e2e.js`（§5.5）：

- 来源三态与预填：`default`（默认 mock）→ 来源句 `Nothing set yet — the site’s default look and name are in use.`，名称 / 主色 / 地址三格空待填、Logo `Not set`、形态单选 `Landing page` 选中且可用；`env`（`siteBrandingAdminEnv()`）→ 来源句 `Now using the server’s default settings…`，env 值预填；`admin`（`siteBrandingAdminSaved()`）→ 来源句 `Now using the settings saved here, changed by boss at …`，Logo `Set`（FX-086）。
- 名称校验：清空直接保存 → 名称格红字 `Site name is required…`、焦点在名称格、无请求；101 个字符 → 同红字（FX-092）。
- 主色：填 `#2E7D32` → 输入框显示小写 `#2e7d32`；填 `green` → 红字 `Colour format is #RRGGBB…`；点一枚色票 → 输入框回填该色值（FX-089）。
- 对比度警告：填 `#90CAF9`（浅色背景低对比样例）→ 浅色小样下出现 `Low contrast as text…` 黄字、深色小样不警告；保存仍放行（FX-090 / D235）。
- Logo 上传：`setInputFiles` 一枚 1×1 PNG buffer → 预览变为新图、`logoRemove` 未置、提交体含 base64；非 PNG 字节 → `Only PNG images are supported.` 红字且无请求；>512 KB 假文件 → `The image exceeds 512 KB…`；>2048 px 假 IHDR → `An edge exceeds 2048 px…`；上传中按钮文案 `Reading image…`（用大 buffer + 延迟断言或状态桩，实现取其一）；已设置态点 `Remove image` → 预览回内置标记、提交体带 `logoRemove: true`（FX-088）。
- siteMode 两态：默认 mock（`siteModeAvailable: true`）→ 两项可点、点 `App` 后提交体 `siteMode: 'app'`；mock `siteModeAvailable: false` → 两项禁用 + 常驻 `On this deployment the site root isn’t controlled by this service…`，改为 `app` 再保存 → 预校验 `The landing-page option can’t be changed on this deployment.` 不发请求（FX-091）。
- 保存成功：`siteBrandingAdminSaved()` → 成功条 `Saved. It takes effect immediately.`、来源句变为 admin 态、焦点留在 `Save`；提交体断言六键封闭（`logo` 缺省 = 不带键或 null、`logoRemove` 省略）、名称 trim、主色小写（FX-087 / FX-094）。
- 字段级 400：`BRANDING_FIELD_ERROR('publicBaseUrl', 'Invalid site address')` → 红字落在地址格下（`Enter the full site address…`）、焦点移过去、输入保留（FX-095）。
- 恢复默认：admin 态点 `Restore defaults` → 确认框（`Please confirm` + `Restoring defaults deletes the branding saved here…` + 确认钮 `Restore defaults`）→ 请求 `site-branding/clear` → 回填 `default` 态、提示 `Site defaults restored.`；对无记录的 200 照常回填（FX-096）。
- 未保存守卫：改名称后点「‹ All settings」→ 确认框（`Unsaved changes` + `Site branding has unsaved changes; leaving will discard them.`）；注册开关翻转不触发该守卫（FX-098）。
- 读取失败：`site-branding`（admin）回 500 → 卡内 `Couldn’t load` + `Try again`、注册开关卡照常；重试恢复（FX-097）。
- 公开出口契约（同文件内）：拦截 `**/api/site/branding/current` 断言五字段键集恰好（`name`/`color`/`hasLogo`/`logoUrl`/`logoUpdatedAt`），默认 mock 态 `name`/`color` 为 `null`；`logo` 端点未设置时 404（FX / api-P-08-branding.md DA-17/DA-18）。
- 「Save」可用条件：`default` 态原样保存可点（把内置现状显式化）；读取失败时不可点（FX-093）。

**相关单测**：

| 单测 | 现状 | v4.0 调整 |
|------|------|-----------|
| `src/utils/brandColor.test.js` | （无此文件） | 新增：三口径对比度（按钮 ≥4.5 / 文字 ≥4.5 / UI ≥3:1）、`light`/`dark`/`contrastText` 推导（含深色不足自动提亮的 +5%L 步进与 +25%L 上限）、默认色（`#1e3a5f`/`#90caf9`）零变化回归 |
| `src/utils/siteBranding.test.js` | （无此文件） | 新增：FX-092 预校验次序与文案键、提交体组装（`logo` 四态 none/new/remove/keep、`logoRemove` 互斥由状态机保证、名称 trim、主色小写、六键封闭）、env 映射与保存校验同一函数（非法 env 值视同未设置） |
| `src/utils/auditView.test.js` | （R25 后含 33 事件断言） | +2 断言：事件总数 35、`brand` 组在 `mail` 与 `audit` 之间且含两事件（SP-12 v1.9 / select-pool 回填） |
| `src/components/admin/homeCards.test.js` 等 | 既有 | 不变（卡片清单与摘要不读品牌配置——D-01 API 零变更） |

## 9. 文档版本与变更记录（FX-138~141）

**版本号规则**：`vMAJOR.MINOR`；页面结构/Action 集不兼容变更升 MAJOR。
**变更类型词汇**：`initial` / `structural` / `action_added|changed|removed` / `field_added|changed|removed` / `copy_changed` / `route_changed`。

| 版本 | 日期 | 变更类型 | 变更说明 |
|------|------|---------|---------|
| v4.1 | 2026-12-26 | copy_changed | 【Gate 2 W-4 回写（就地，版本号不变；报告 05-reports/gate2-incremental-r27-passkey.md）】§4.0 路由表审计日志行与 §4.6 事件类型筛选行由 R26 口径「35 个选项 / 35 值」更正为 **40 个选项 / 40 值**：R27 `auth` 分组增五个通行密钥事件，九组不变；与同册 §4.12 FX-43e、select-pool v2.0 与实现（`src/utils/auditView.js` 40 值 / 9 组、`auditView.test.js` 断言 40）一致。词条、Action 与接口契约零变更 |
| v4.1 | 2026-12-26 | copy_changed | 【负责人裁定修订（就地，版本号不变）】D330（2026-12-26 负责人裁定，修订 D286）：§4.8 补注——「重置密码」链接被使用并完成重置后目标账号的全部通行密钥一并清空（口令验证器绑定不动、全部会话失效；S-01 API v1.5 PASSWORD-RESET-COMPLETE），本页不新增提示文案、词条与 Action 零变更 |
| v4.1 | 2026-12-25 | copy_changed | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】W-5：文档头「上游依据」补【R27】段（D-01 PRD v1.5 FR-2 / FR-6 / FR-12、api-D-01-admin.md v1.5 A1 / A7 / A10、api-P-04-audit.md v1.7、select-pool v2.0、设计方案 R27 §1.3 ⑤ 与决策 D328）；「交互确认方式」补 v4.0【R26】与 v4.1【R27】两段（此前止于 R25）；「文档性质」里 v4.1 一句移到 v4.0 之后（按版本倒序）。W-4①：词条 `admin.home.selfTotpPasskey` 的中文「口令验证器未开启」改为现有界面的叫法「验证器应用未开启」（en / fr 不变）。FX、Action 与其余词条零变更 |
| v4.1 | 2026-12-25 | field_changed / copy_changed | 【R27】通行密钥带来的后台随动（设计稿、未实现；D-01 PRD v1.5 FR-2 / FR-6 / FR-12，api-D-01-admin.md v1.5 A1 / A7 / A10，api-P-04-audit.md v1.7；设计方案 [R27-通行密钥登录设计说明.md](../../../prd/R27-通行密钥登录设计说明.md) §1.3 ⑤，决策 D328）：新增 §4.12——用户表「两步验证」列由两态变四态（FX-43a，现有两态文字不变）、「重置两步验证」按钮在对方有通行密钥时也显示（FX-43b）、重置确认文案写明通行密钥一并清除（FX-43c，`admin.confirmResetTotp` 改写）、首页账号行第三种状态（FX-43d）、审计筛选 35 → 40 与五个事件名词条定稿（FX-43e）、审计详情的新键与新取值（FX-43f）、站点对外地址字段增换域名后果一句（FX-43g）；新增三语词条 16 键。后台不查看、不管理他人通行密钥；本册 Action 数不变（28） |
| v4.0 | 2026-12-22 | copy_changed | 【Gate 2 第 1 轮 W-2 / W-3 回写登记（就地，版本号不变；2026-12-22 补更新记录行——I-4）】§4.6 事件类型筛选行由 R25 口径「八组 / 33 选项」更正为 **九组 / 35 选项**（含 `brand` 分组：`site_branding_updated` / `site_branding_cleared` 两事件——与实现 src/utils/auditView.js 及 auditView.test.js 断言一致，EP-AUDIT-01 33→35）；§8.14.1 补代码阶段实况：admin-home.e2e.js 维持不改的口径说明、新增 site-branding.e2e.js（公开面 10 例）、e2e 目录 18→20 文件。词条 43 键与键集零变更 |
| v4.0 | 2026-12-21 | action_added / copy_changed | 【W-2 / W-3 修订（Gate 意见，就地，版本号不变）】§2 Action 定义表补【R26】三行（getSiteBranding / saveSiteBranding / clearSiteBranding——接口编码、动作、所在区域与涉及词条按 §5.5 写齐），并在 §2 末尾显式登记本册 Action 总数 25→**28** 项（v1.0 13 + R20 3 + R21 4 + R23 1 + 【R24 追加】1 + R25 3 + R26 3）；M2 自检行的「本册 Action 共十三项」系 D4 引入的错计数，更正为 **28**；§9 v4.0 行③同步「25→28」。§5.5 词条合计与 §9 v4.0 行⑤的分项拆解由「5+9+10+6+5+5+5=45」（算术与总数 43 矛盾）更正为按实际表行 **5+9+9+4+5+6+5=43**（Logo 控件 9、主色与预览 4、保存 / 清除 / 未保存 6）——两处同改；词条 43 键与键集零变更 |
| v4.0 | 2026-12-21 | structural / action_added / field_added / copy_changed | 【R26】站点设置区域新增品牌定制块（设计稿、未实现；设计方案 [R26-站点品牌与部署形态定制设计说明.md](../../../prd/R26-站点品牌与部署形态定制设计说明.md) §1——frontend-design 方法（用户裁定沿 R24 D117 / R25 D165），决策 D256~D263 与全局决策 D243~D255 的界面落点）：①新增 §5.5 站点品牌表单（FX-085~100：一张卡一个保存、来源三态行 `sourceAdmin`/`sourceEnv`/`sourceDefault`（EP-BRAND-01，D247）、五行通栏布局、Logo 行内上传三态与客户端 PNG 魔数 / 512KB / 2048px 三检（D233/D244——base64 JSON 不做 multipart）、主色文本框 + 8 枚预置色票（D261）、双色小样卡三件套即时预览与即时对比度警告（D257/D258——警告不阻止，D235）、官网形态字段组含禁用态常驻原因句（D237/D250/D262）、客户端预校验与服务端字段级 400 共用文案（D245）、保存 / 恢复默认（确认、幂等）/ 区域级未保存守卫 / 焦点规则）；②§5.2 注册开关不变、§5.3 更新（Logo 为行内文件选择非附件组件）；③§2 新增三项 Action（getSiteBranding / saveSiteBranding / clearSiteBranding → api-P-08-branding.md v1.0 BRANDING-CURRENT / SAVE / CLEAR）——本册 Action 总数 25→**28** 项；④§8.14.1 新增站点品牌 e2e 逐文件调整清单（既有 18 文件中 mocks.js / admin-areas / admin-home 三处调整、新增 `admin-site-branding.e2e.js`、其余 14 份不改 + 四份单测）；⑤新增三语词条 **43 键**（`admin.siteBranding.*`：卡片头与来源 5 + 字段标签与说明 9 + Logo 控件 9 + 主色与预览 4 + 形态组 5 + 保存 / 清除 / 未保存 6 + 校验文案 5）；守卫标题与按钮复用 `admin.mail.unsavedTitle` / `unsavedLeave` / `unsavedStay` 与 `settings.confirmTitle`、失败兜底复用 `common.*`——不新增；全局品牌层零新增词条（名称与 Logo 是数据，见 site-branding PageSpec v1.0）；审计筛选三键（`audit.event.site_branding_*` ×2 + `audit.eventGroup.brand`）已登记 select-pool v1.9 设计稿、随代码阶段落 locales。接口契约零变更（本册只消费 D3 已成文的 BRANDING 三端点） |
| v3.0 | 2026-12-21 | copy_changed | 【Gate 1 第 1 轮 W-6 修订（就地，版本号不变）】`admin.mail.settings.errorNoKey` 三语去掉「按部署说明 / deployment guide / guide de déploiement」字样，改为与 R25 说明 §1.4 ⑩ 线框一致的「在服务器上完成配置后再试」（en: finish the server setup and try again；fr: terminez la configuration du serveur et réessayez）；该句指服务器主密钥 `TOTP_SECRET_KEY` 的准备，不是发信服务配置（理由注记见 R25 说明 §6）。词条键名与计数不变（`admin.mail.settings.*` 仍 45 键、合计仍 78 键） |
| v3.0 | 2026-12-21 | structural / action_added / field_added / copy_changed | 【R25】管理后台重设计——卡片首页（WinUI3 设置式）与网页后台配置发信服务（设计稿、未实现；设计方案 R25-后台重设计与发信服务设计说明.md v0.1，用户裁定 D164~D169、设计决策 D206~D219）：①§4.0 改写为「AppBar + 卡片首页 + 六个区域页」两级（FX-18h~18r）——首页六张卡（图标 + 区域名 + 状态行 + 补充行 + 箭头，整卡是一枚链接；网格 <900 单列 / 900~1199 两列 / ≥1200 三列）、区域页顶部「‹ 所有设置」返回 + 区域 h1、后台内嵌套主题（圆角 8、卡片无阴影 + 1px 描边）；R24 的左侧导航、选中态、手机抽屉与汉堡（FX-18a~18e）停用，六个区域网址不变、`/admin` 原地变首页（D206）；②§4.9 改写为卡片首页：A10 v1.4 一次聚合喂六张卡（数据与字段逐卡列明），v2.0 总览的五行拆进卡片与账号行、「最近动态」留在网格下方、「常用入口」取消（D207 / D208 / D172）；③§4.10 邮件区域改为四块——发信服务配置表单（新增）/ 发信服务状态（改读 MAIL-SET-CURRENT，与表单共用同一读取视图，保存与清除的响应直接回填，D211）/ 邮件模板 / 找回密码说明；两段「部署说明」提示停用（D166）；④新增 §5.4 发信服务配置表单（FX-070~084：三态头行、八字段与预填、密码恒空且「已设置、不回显」、客户端预校验与服务端字段级 400 共用一套文案、保存即生效并联动状态块与测试发送、清除带确认、区域级未保存守卫、焦点规则）；⑤§2 新增三项 Action（getMailSettings / saveMailSettings / clearMailSettings → api-P-06-mail.md v1.2 MAIL-SET-CURRENT / SAVE / CLEAR）；⑥§3 字典：EP-IDENT-04 复用、EP-MAIL-02（SP-14 标签定稿，select-pool v1.8）/ EP-MAIL-03、EP-AUDIT-01 扩至 **33** 值——§4.6 事件类型筛选 33 个选项、详情列新增五个键名；⑦§4.11 FX-42i / 42j 随骨架改：离开方式的守卫合并为区域级、编辑与发信服务是否启用无关；⑧§7 三个出口（返回计时台 / 账号行 / 退出）都先过未保存拦截（FX-125）；⑨新增 §8.14 旧后台结构的端到端测试逐文件调整清单（现有 16 个文件逐个处置 + 新增两份 e2e + 四份单测）。三语词条：新增 **78 键**（`admin.home.*` 18、`admin.mail.settings.*` 45、邮件状态与测试 8、审计 7），停用 **9 键**（`admin.nav.overview`、`admin.nav.openMenu`、`admin.overview.registration`、`admin.overview.currentAnnouncement`、`admin.overview.selfNote`、`admin.overview.quickLinks`、`admin.mail.channel`、`admin.mail.channelOffBanner`、`admin.mail.channelOffHint`）——净增 69 键。既有接口契约零变更（本册只消费 D3 已成文的 A10 v1.4 与 MAIL-SET 三端点；P-06 API v1.2 §4.4.12 加就地注，版本号不变） |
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
| M1 | 九章节结构完整（🔒 1/2/3/7/8/9 章全存在；4/5 章实设；6 章裁剪标注） | ✅ v1.1 新增 4.6 节；v1.2 新增 4.7 节；v1.3 新增 4.8 节；v2.0 新增 4.0/4.9/4.10/4.11 节；v3.0 新增 5.4 / 8.14 节并改写 4.0 / 4.9 / 4.10；v4.0 新增 5.5 / 8.14.1 节，其余章节编号未变 |
| M2 | 每个 Action 有接口编码对应且 API 编码在对应 API 文档中存在 | ✅ v1.0 十三项 Action 对读 A1~A6/S1/S2/GAL-UNPUBLISH/LOGOUT；【R20】新增三项对读 TOTP-STATUS、A7、AUDIT-LIST；【R21】新增四项对读 api-P-05-announcement.md v1.0 的 ANN-DETAIL/ANN-PUBLISH/ANN-UPDATE/ANN-WITHDRAW；【R23】issuePasswordResetLink 对读 api-D-01-admin.md v1.2 A8；【R24】总览对读 api-D-01-admin.md v1.3 A10、邮件区域三 Action 对读 api-P-06-mail.md v1.1 MAIL-TPL-CURRENT/SAVE/RESET，【R24 追加】sendTestMail 对读同册 v1.1 MAIL-TEST（邮件区域共四 Action）；【R25】三项 Action 对读 api-P-06-mail.md v1.2 MAIL-SET-CURRENT / MAIL-SET-SAVE / MAIL-SET-CLEAR（邮件区域共七 Action），首页读 api-D-01-admin.md v1.4 A10；【R26】三项 Action 对读 api-P-08-branding.md v1.0 BRANDING-CURRENT / BRANDING-SAVE / BRANDING-CLEAR（本册 Action 共 **28** 项） |
| M3 | 字典 Key 均在 enum-pool.md 有定义 | ✅ EP-IDENT-01/02/03、EP-CONFIG-07；【R20】EP-AUDIT-01/02、EP-IDENT-06；【R21】EP-ANN-01/02（enum-pool.md §3.8）、EP-AUDIT-01 扩值（§3.7）；【R23】EP-AUDIT-01 扩至 28 值、EP-IDENT-10（enum-pool.md v1.4）；【R24】EP-IDENT-12（v1.5 §3.1）、EP-MAIL-01（v1.5 §3.9）、EP-AUDIT-01 扩至 30 值、【R24 追加】再扩至 **31** 值（mail_test_sent，v1.6 §3.7）；【R25】EP-IDENT-04（v1.7 §3.1，复用）、EP-MAIL-02 / EP-MAIL-03（v1.7 §3.9）、EP-AUDIT-01 再扩至 **33** 值（v1.7 §3.7）；【R26】EP-BRAND-01 / EP-BRAND-02（v1.8 §3.10）、EP-AUDIT-01 再扩至 **35** 值（v1.8 §3.7） |
| M4 | 占位符残留 | ✅ 无（`{{…}}` 是 i18n 插值占位；v3.0/v4.0 同——`{{count}}`、`{{missing}}`、`{{name}}`、`{{time}}` 等都是插值占位） |
| M5 | 变更记录含本次更新行 | ✅ §9 v1.3 行；v1.4 行（【R21-W3】）；v2.0 两行（【R24】与【R24 追加】）；v3.0 两行（【R25】与 D190 就地注）；v4.0 行（【R26】） |
| FX 抽核 | FX-023/FX-034/FX-055/FX-063/FX-123 逐条对照 AdminPage.jsx/ProtectedRoute.jsx 行号（v1.0）；【R20】FX-025、FX-067、§4.4 重置按钮、§4.6 逐条对照 api-D-01-admin.md v1.1、api-D-02-settings.md v1.1、api-P-04-audit.md；【R21】§4.7 校验规则逐条对照 api-P-05-announcement.md §4.4.2（500 字符、http(s)、级别、未来时刻）与 PRD §5.5 一致；【R21-G1 修订】§4.7 按钮可见性两条规则（W-3 用户裁定「发布始终可见」）与时间行按段拼接（W-4）经用户裁定复核，接口语义不变（ANN-UPDATE 对已撤下仍 409）；【R23】§4.8 与 api-D-01-admin.md v1.2 A8 逐条对读（body `{userId}`、400/404 分支、`resetLink`/`expiresIn` 响应、签发不销毁会话不触发 refresh）、邮箱列与 A1 的 `emailMasked`/`email` 子文档语义（S-01 API v1.2 §4.1）一致、审计五新词条与 enum-pool v1.4 §3.7 追加顺序一致；【R25】§5.4 十条 message / field 对读 api-P-06-mail.md v1.2 §4.4.10、§4.9 六卡对读 api-D-01-admin.md v1.4 §4.4.2、§4.10 块二四字段对读 api-P-06-mail.md v1.2 §4.4.9 读取视图 | ✅ 引用行号均经归档会话 Read 核实；【R21】【R23】校验口径经与 API 文档对读核实；【R25】§8.14 的行号经本设计会话 Read 复核 |
| 【R27】v4.1 核查 | M1~M5 复核；FX-43a~43g 逐条对照 api-D-01-admin.md v1.5（A1 `passkeyCount`、A7 前置条件、A10 `selfTotp`）、api-P-04-audit.md v1.7 §4.4.4~§4.4.6、select-pool v2.0 SP-12 / SP-13 与设计方案 R27 §1.3 ⑤；代码锚点 `UsersArea.jsx:140`、`:343-344`、`:386-387`，`AdminHome.jsx:129`、`:196`，`AuditLogCard.jsx:229`，`auditView.js:16-51`、`:124-142` 本设计会话 Read 复核 | ✅ M1：第 4 章新增 4.12 一节，其余编号未变。M2：无新增 Action。M3：EP-AUDIT-01 扩至 **40** 值（enum-pool v1.9）、EP-IDENT-13 / 14 与 EP-AUDIT-04 只经审计详情与「我的登录记录」消费。M4：无占位符残留（`{{count}}`、`{{name}}` 是 i18n 插值）。M5：§9 v4.1 行在案。设计稿、未实现——代码阶段须重读 src/components/admin/UsersArea.jsx、AdminHome.jsx、AuditLogCard.jsx 与三个语言文件的 `admin` / `audit` 段 |
