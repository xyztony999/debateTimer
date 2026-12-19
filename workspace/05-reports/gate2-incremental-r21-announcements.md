# Gate 2 验证报告 — 代码→交付门控（增量轮 R21「站内公告」）

| 属性 | 值 |
|------|-----|
| 模块 | P-05 站内公告（P-05-01 公告发布与管理、P-05-02 公告横幅展示） |
| 扫描范围 | **增量口径**（GR-01 /fix 同级：只查本轮改动，范围外沿用上次 Gate 2 结论）——后端 8 文件、前端 14 文件、接口设计 9 文件、交互设计 6 文件，清单见 §0.2 |
| 扫描时间 | 2026-12-19 |
| 规则分层 | 引擎 `.claude/rules/engine-rules.md`（ER-04、GR-01~06）⊕ 栈 `react-vite-web/rules/frontend-rules.md`（R1~R6，与项目挂载 `.claude/rules/frontend-rules.md` diff 比对一致）⊕ 业务 `profiles/debate-timer/`（knowledge/business-concepts、约束清单） |
| 判定 | **第 1 轮 WARN（无阻断项，待确认 2 项 §7）→ 用户裁定后修订 → 第 2 轮完整复查（2026-12-19）：WARN（无阻断项）——W1/W2 处置核验闭合，新增待确认 1 项 W3（见 §8）** |

## 0. 检查方式与既定事实

### 0.1 确定性检查的执行归属

本次确定性检查（单测、代码规范、构建、端到端）**已由脚本执行且全部通过**（本 ask 给定事实），按 ask 约定**未重跑**。本轮所有「PASS」均指本报告 §1~§6 的文件级与机械核对，不含重跑结果。检查者本轮实际执行：源码与设计文档全文阅读、`git diff` 逐文件比对、`grep` 机械清单、`bun -e` locale 键集比对脚本（命令与结果随各节记录）。

### 0.2 本轮交付物（与 ask 清单一致，`git status` 核对）

- 后端新增：`server/routes/announcements.js`（306 行）、`server/routes/announcementsRoutes.test.js`（520 行，24 用例）；改动：`server/lib/auditLog.js`、`server/lib/auditLog.test.js`、`server/index.js`、`server/scripts/backup.js`、`server/scripts/backup.test.js`、`server/test/fakeCollection.js`
- 前端新增：`src/components/AnnouncementBanner.jsx`、`src/components/admin/AnnouncementCard.jsx`、`src/services/announcementService.js`、`src/utils/announcement.js`、`src/utils/announcement.test.js`（26 用例）、`e2e/announcements.e2e.js`（7 用例）；改动：`src/App.jsx`、`src/AdminPage.jsx`、`src/utils/auditView.js`、`src/utils/auditView.test.js`、`src/locales/{zh-Hans,en,fr-CA}.json`、`e2e/mocks.js`
- 设计文档：P-05 PRD v1.0、P-05 API v1.0（新建）、P-04 API v1.1 + changelog.md（新建）、P-04 PRD（本轮引用节）、枚举池 v1.3 / 通用枚举 v1.2 / 选择池 v1.2、announcement-banner PageSpec v1.0（新建，`interaction/global/` 新分组）、admin-page v1.2、timer-console v1.2、S-02-configurations v1.2、S-04-matchlogs v1.1

## 1. 后端规则扫描（Express + MongoDB 栈适配）

验证技能 BE-01~34 为 Java/Feign 栈清单，本栈按其机制语义（GR-01）逐项替换为下表执行：

| # | 检查项（栈适配） | 结果 | 证据 |
|---|------------------|------|------|
| BE-A | 接口路径三段式 `/api/announce/announcement/<操作>`，与 API §4.4.1 五接口逐一对应 | PASS | `announcements.js:201,211,220,244,275`（current/detail/publish/update/withdraw）↔ api-P-05 §4.4.1 表逐行一致；挂载 `server/index.js:185` |
| BE-B | 写接口 POST、读接口 GET、响应包络 `{success:true,data}` / `{success:false,message}` | PASS | `announcements.js:60-62`（fail 包装）、各路由；与 §3.1/§3.4 一致 |
| BE-C | 公告接口不入 `GATE_EXEMPT`（D72/DA-4） | PASS | `sed -n '35,58p' server/lib/authGates.js` 实读：白名单 10 条均为 auth/privacy 路径，`grep -c announce` = 0；`/api/announce` 挂载于全局门控 `app.use('/api', createEnforceGates())`（index.js:133）之后（index.js:185），注释明示同 /api/audit 位 |
| BE-D | 管理接口加 `requireAdmin`，用户接口仅 `requireAuth` | PASS | `announcements.js:199`（`adminOnly = [requireAuth, requireAdmin]`）用于 detail/publish/update/withdraw（:211,220,244,275）；current 仅 requireAuth（:201） |
| BE-E | 单文档不变量 INV-1~7 | PASS | INV-1 `replaceOne({},doc,{upsert})`/`updateOne({})`（:228,258,288，`_id` 恒 `'current'` :131）；INV-2 `revision=(existing?.revision??0)+1`（:132），修改/撤下不动它（update 只 `$set` 提供字段，:258）；INV-3 text trim 后 1–500（:85）、link http(s)（:47-58,93-97）、level ∈ EP-ANN-01（:103-107）；INV-4 offlineAt 整数且 > now（:112-115），读取不回改；INV-5 撤下同时置 status+withdrawnAt（:288），发布重置 withdrawnAt:null（:140）；INV-6 `isActiveNow` 过滤（:145-149,203-205）；INV-7 三写动作各至多一事件，重复撤下不写（:282-285） |
| BE-F | 枚举单一来源与白名单扩值 | PASS | `ANNOUNCE_LEVEL_VALUES` 定义于 `auditLog.js`（导出），`announcements.js:31` 再导出复用（注释明示 one source）；`AUDIT_DETAIL_KEYS` 增三行（auditLog.js diff :101-105 段），与 API §4.4.8 白名单逐键一致；`FIELD_VALIDATORS` 增 level/hasLink/hasOfflineAt/textLength 四校验器，沿既有模式 |
| BE-G | 审计语义：success 类、actor=管理员、subject=null、detail 记概要不抄正文/链接值（DA-6/D76） | PASS | `announcements.js:229-237,260-268,289-297`；`announceDetail()`（:187-194）只含 level/hasLink/textLength/hasOfflineAt；withdrawn detail `{}`（:296）；审计失败即 500（sendError :64-71；publish 在响应前 `await audit.record`，:229 在 :238 之前——与 P-04 PA-6 一致） |
| BE-H | 错误码表与 API §3.4 逐行一致 | PASS | 400 五种（:86,90,95,105,114,123）、404 `No announcement`（:248,279）、409 `Announcement withdrawn`（:253）、401/403 由既有 authMiddleware、500 `error.message`（:70）；消息字符串与测试断言一一对应（announcementsRoutes.test.js:228-231,359,364,374） |
| BE-I | 修改语义 DA-8：缺席=不变、显式 null=清除（仅 link/offlineAt） | PASS | `validateAnnouncementInput` partial 分支（:93-119）；无任何可识别字段 400 `No fields to update`（:121-124） |
| BE-J | 撤下幂等 DA-7：重复撤下 `withdrawn:false`、不改文档、不写事件 | PASS | `announcements.js:282-285`；测试 :505 |
| BE-K | 备份名单 +1、数值时间戳无日期复活、无账号 id 无孤儿清洗 | PASS | `backup.js` COLLECTIONS 增 `'announcements'`（diff），测试 `backup.test.js` 断言含 announcements；文档字段全为 number（announcements.js:129-142）；全文档无账号 id（userView/adminView/buildAnnouncementDoc 均无 actor 字段——操作者只进审计事件，PRD §11） |
| BE-L | 测试基建：fakeCollection 支撑 `replaceOne` | PASS | `server/test/fakeCollection.js` 新增 `replaceOne(filter,replacement,options)`（diff :364-384 段）——整文档替换保 `_id`、upsert 原样插入，语义与单文档窗口匹配 |
| BE-M | 测试覆盖链路（GR-03 适配：新增资源补完整链路测试） | PASS（存在性核对，未重跑） | 24 用例覆盖：401×5、门控 GATE_REQUIRED×1（:135）、403×4、400 校验×5、404×2、409×1、首发 revision=1、替换发布 revision+1、修改仅变提供字段、显式 null 清除、自动下线复活不重触达（:444）、审计一事件/PA-6 失败 500（:302,326）、撤下幂等（:505）；auditLog.test.js 增 23 值白名单与公告概要断言；backup.test.js 增集合断言 |

## 2. 前端规则扫描（R1~R6 + 交互规格落实）

| # | 检查项 | 结果 | 证据 |
|---|--------|------|------|
| FE-R1 | lint / build | 按脚本结果（本 ask 给定：lint 0 错误、构建通过），未重跑 | — |
| FE-R2 | 组件内不硬编码接口地址/密钥 | PASS | `announcementService.js` 全走 `apiClient`（:17,25,30,35,40）；横幅与管理卡无任何 URL/密钥字面量（卡片 placeholder `https://…` 为输入提示，非接口地址） |
| FE-R3 | 异步交互有加载/错误两态，不静默失败 | PASS | 管理卡三态：loading `LinearProgress`（AnnouncementCard.jsx:153）、error `Alert`+重试按钮（:154-162）、动作失败卡内 `Alert` 显示服务端消息（:118-121,143-145）；横幅静默失败为**设计登记的降级**（P-05 PRD §9、banner PageSpec AB-2——公告属附属信息不打断计时主任务），非规则违规 |
| FE-R4 | 暗色模式适配 | PASS | 横幅 MUI `Alert` severity 语义色随主题（AnnouncementBanner.jsx:65-67）；管理卡全用 MUI 组件与主题 token，无自定义色值 |
| FE-R5 | 依赖变更走锁定文件 | PASS（N/A） | 本轮无依赖变更（改动物清单无 package.json/bun.lock） |
| FE-R6 | 用户可见文案直白、说清结果与下一步 | PASS（含 1 项待确认，见 §7-W1） | 横幅 aria「关闭公告」；管理卡校验文案（「正文不能超过 500 个字符。」「请输入 http(s) 开头的完整链接。」「自动下线时间需要晚于现在。」）直白给结果；撤下确认说明后果并询问；toast 直述结果（「公告已发布」等）；无 emoji/感叹号堆叠/空洞夸赞 |
| FE-规格1 | 横幅显示判定与 PageSpec §3.1 判定式一致 | PASS | `shouldShowAnnouncement`（announcement.js:86-92）= 已登录 ∧ 白名单路径 ∧ announcement≠null ∧ revision 未关闭，与判定式逐项一致 |
| FE-规格2 | 路径白名单与排除面（D66 四页族） | PASS | 正则 `^/$`、`^/settings$`、`^/records(/[^/]+)?$`、`^/admin$`（announcement.js:17-22）= banner PageSpec §1.2；`/login`、`/gate`、`/display`、`/gallery`、404 不匹配自然排除；横幅仅在白名单路径发起请求（AnnouncementBanner.jsx:43-47，排除面不拉取，与 API §4.4.3 客户端约定一致） |
| FE-规格3 | App 根单实例挂载（AB-3/W-1 修订：AppBar 之上） | PASS | `App.jsx` OfflineBanner 同位 `<AnnouncementBanner />`（diff，Routes 之前）；普通文档流不悬浮 |
| FE-规格4 | 级别配色 AB-4（important→warning、normal→info） | PASS | `announcementSeverity`（announcement.js:95-97）；e2e 断言两级别样式（announcements.e2e.js:76,99） |
| FE-规格5 | 正文纯文本保留换行、链接 noopener、无注入面 | PASS | `whiteSpace:'pre-wrap'` 文本节点渲染（AnnouncementBanner.jsx:82-91）；`target="_blank" rel="noopener noreferrer"`（:95-104）；`grep dangerouslySetInnerHTML|innerHTML` 四个新前端文件零命中；管理卡正文同为文本节点（AnnouncementCard.jsx:192-194） |
| FE-规格6 | 关闭只记本机、降级链完整（D67/§5.3） | PASS | `storeDismissedRevision`/`readDismissedRevision`（announcement.js:42-79）：localStorage 不可用→会话内存；写入被拒→会话回退；非正整数视为未关闭；**无任何关闭回传接口**（announcementService.js 头注与五方法清单证实） |
| FE-规格7 | 管理卡规则（W-3 修订两条） | PASS | 发布恒显（AnnouncementCard.jsx:311-317）；保存/撤下仅 `announcementOnDisplay`（active 且 `autoOfflinePassed!==true`）时渲染（:318-340）；已自动下线派生 Chip（:183-185）；撤下带确认（:130-149） |
| FE-规格8 | D81 显式 null 语义由前端配合实现 | PASS | `buildPayload` 空链接/清空时间发显式 null（AnnouncementCard.jsx:95-102 注释与实现）；清除按钮仅存量有时显示（:290-303） |
| FE-规格9 | auditView 增 announce 分组（SP-12 同步） | PASS | `AUDIT_EVENT_GROUPS` 增 `{id:'announce', types:[三事件]}`（auditView.js diff），位置在 content 与 audit 之间 = 选择池 v1.2 SP-12 分组顺序；测试更新为 23 值/六组（auditView.test.js diff） |
| FE-规格10 | 管理卡按需加载 | PASS | `AdminPage.jsx` `lazy(() => import('./components/admin/AnnouncementCard'))` + Suspense（diff） |

## 3. 前后端接口对齐（AL-001~005）

| 编号 | 检查项 | 结果 | 证据 |
|------|--------|------|------|
| AL-001 | Controller 路径 vs API 文档 | PASS | `grep "router\.(get\|post)"` 实测五路径与 api-P-05 §4.4.1 逐行一致（§1 BE-A） |
| AL-002 | 前端 Action 路径 vs Controller 路径 | PASS | `grep "apiClient\.(get\|post)"` 实测 `announcementService.js:17,25,30,35,40` 五路径与后端逐字一致；admin-page PageSpec 四 Action（getAnnouncement/publishAnnouncement/updateAnnouncement/withdrawAnnouncement）+ banner B01（fetchCurrent→ANN-CURRENT）、B02（无接口，本机行为）登记与实现一致 |
| AL-003 | 响应/请求字段 vs 前端消费字段 | PASS | userView（announcements.js:160-168）恰含 revision/text/link/level/publishedAt，**不含** _id/updatedAt/status/withdrawnAt/offlineAt = API §4.4.3；adminView（:171-184）九字段 + autoOfflinePassed = §4.4.4；横幅消费 revision/text/link/level（AnnouncementBanner.jsx:63,75,91,96）；管理卡消费 status/autoOfflinePassed/offlineAt/updatedAt/publishedAt/text/link/level；请求体 publish `{text,link,level,offlineAt}` / update 同 / withdraw 无体 = §4.4.2/§4.4.5-7 |
| AL-004 | 枚举值前后端一致 | PASS | level：服务端 `ANNOUNCE_LEVEL_VALUES=['normal','important']`（auditLog.js），前端 MenuItem value + `announcementSeverity` 同二值；status：`ANNOUNCE_STATUSES=['active','withdrawn']`，前端 Chip 判 `doc.status==='active'`；audit 事件：`AUDIT_DETAIL_KEYS` 三新值 ↔ auditView 三值 ↔ locales `audit.event.announce_*` ↔ 选择池 SP-12 announce 分组，四处一致 |
| AL-005 | 错误响应前端可识别 | PASS | 包络 `{success:false,message}` 经 `unwrap`（apiClient.js:72-92）转 `{success:false,status,code,message}`；403 `GATE_REQUIRED` 由既有拦截器重定向 `/gate`（apiClient.js:22-40）；管理卡按 `result.success` 分支并显示 message（AnnouncementCard.jsx:118-121）——无裸抛英文异常路径 |

## 4. 词条与文案（ER-04 / R6 / 三语齐全）

机械核对命令与结果（`bun -e` 键集扁平化比对）：

- 三份 locale **键集合完全一致**（`keysets identical across 3 locales: true`），JSON 均合法解析。
- 横幅 4 键逐字与 banner PageSpec §7 表一致：`announce.label/importantTag/linkLabel/close` = 公告·Notice·Avis｜重要·Important·Importante｜查看详情·View details·Voir le détail｜关闭公告·Dismiss notice·Fermer l'avis。
- 管理卡 `admin.announce*` 28 键、`audit.event.announce_*` 3 键、`audit.eventGroup.announce` 1 键、`audit.detail` 增 level/hasLink/textLength/hasOfflineAt 4 键——三语齐备；`announcement.test.js:265,290,302` 三用例把「每键三语可解析、计数与时间段插值、钉定文案」锁进单测。
- 复用键 `settings.confirmTitle`、`common.loadFailed`、`common.retry` 三语存在（实测打印）。
- UOMDC 禁用语：`grep -rn "UOMDC"` 对本轮 14 个代码文件 + 3 份 R21 设计文档（PRD/API/banner）**零命中**；文案无「遵循/按 UOMDC 赛制」类定位表述。
- 服务端面向用户的错误消息（`Invalid announcement text` 等）为简短直述结果，符合 ER-04 系统腔禁令；英文直显问题见 §7-W1。

## 5. 设计文档↔实现一致性抽查

| 项 | 结果 |
|----|------|
| PRD §5.6 审计三事件与 detail 白名单 | 实现与文档逐键一致（§1 BE-F/G）；EP-AUDIT-01 20→23 在枚举池 v1.3 §3.7、通用枚举 v1.2、选择池 v1.2 三册同步登记，P-04 changelog.md v1.1 结构化记录（enum_value_added，接口契约零变更声明在案） |
| PRD §5.7/D72 门控 | §1 BE-C 实测（authGates 无 announce 条目 + 挂载顺序） |
| PRD §5.3/D75 关闭与再触达 | 关闭键 `announce.dismissedRevision` 与枚举池 §4 登记一致；修改不重触达/发布重触达由 revision 语义保证（后端 :132 + 前端 :86-92） |
| PRD §5.4/D66 展示范围 | 白名单正则与四页族逐条一致；宿主四册登记节实读：timer-console §2.5、S-02 §5.13、S-04 §4.0（两路由）、admin-page §4.7 注记，均「本篇只登记位置、规格在 banner 册」且更新记录齐全 |
| PRD §9 异常降级 | 集合空返回 null 不报错（:203-205,214）；审计失败 500（PA-6）；localStorage 降级；读取失败静默——四条均落地 |
| API §4.1.4 生效判定 | `isActiveNow` 与文档伪代码同式；`autoOfflinePassed` 派生不落库（:152-157） |
| Gate 1 W-3/W-4 修订落点 | W-3 两条按钮规则落地（FE-规格7）；W-4 三键拼接 `announcementTimeSegments`（announcement.js:191-206）+ 卡内「 · 」连接（AnnouncementCard.jsx:208-226），`announceTimes` 固定句已不存在于词条 |
| 隐私与数据边界（D73） | 公告文档零账号字段、零个人数据；操作者身份仅入既有 P-04 审计事件（既有机制，无新增个人数据类别）；`server/lib/privacyNotices.js` **未触碰**（`git status --porcelain` 零输出）；关闭行为服务端零记录 |

## 6. 测试与 E2E 覆盖核对（存在性，未重跑）

| 层 | 本轮产物 | 核对方式 |
|----|---------|---------|
| 后端路由 | 24 用例（§1 BE-M 清单） | 逐用例读测试名与断言，覆盖全部五接口 × 全部错误分支 |
| 后端写入器/备份 | auditLog.test.js 增 2 组断言（23 值白名单、公告概要不含正文/链接）、backup.test.js 增 2 用例 | diff 逐行读 |
| 前端纯函数 | announcement.test.js 26 用例（白名单、降级、判定式、校验、D81、时间段、三语词条解析） | 逐用例读测试名 |
| 前端分组 | auditView.test.js 更新 23 值/六组 | diff 读 |
| E2E | announcements.e2e.js 7 例：无公告不显示且只读一次、普通级显示含链接、重要级琥珀+Important 标签、关闭后本机保持至 revision+1 重现、排除面不请求、后台发布→撤下全链路、失败发布保留输入；mocks.js 默认无公告、排除面路由记录请求 URL 断言零请求 | 逐用例读断言（含 :144-190 排除面读取计数） |
| 覆盖率百分比 | **未重测**——本轮脚本只跑测试通过性，未出覆盖率报告；沿用 R20 Gate 2 W3「覆盖率低于参考值处」口径，本轮不新增结论 | 如实登记 |

## 7. 结论与待确认项

**判定：WARN（无阻断项）**。CRITICAL 检查（接口契约、路径、门控、单文档不变量、审计语义、枚举一致、前后端对齐、隐私边界）全部通过；确定性检查（单测/规范/构建/端到端）由脚本执行全过、本轮未重跑。

待确认 2 项（均非阻断，确认或裁定后交付）：

- **W1 管理卡动作失败的英文直显**：`AnnouncementCard.jsx:120,144` 将服务端 `result.message` 原样显示（如竞态下 `No announcement`、`Announcement withdrawn`）。沿 admin-page PageSpec 既定口径（Action 后置统一行为行：「错误消息为服务端英文机器串直显」）与 apiClient unwrap 约定（「无译文才显示英文」——这两个失败当前确无译文），且表单前置校验错误已全部三语化，仅 404/409 竞态残窗会露出英文。**待确认**：接受既有口径，或为这两个竞态错误补三语映射。
- **W2 覆盖率百分比未重测**：本轮未出覆盖率数据（脚本只验证测试通过），技能参考阈值（后端 Service 80% / Controller 60% / 组件 60%）无法在增量口径下核对新代码覆盖率。测试存在性与分支覆盖已按 §6 逐用例核对。**待确认**：是否需要在交付前补一次带覆盖率的定向跑。

约束复核：未触碰 `.claude/`、`profiles/debate-timer/doc-center.json`、`.zcode/`、`server/lib/privacyNotices.js`；未提交、未推送；doc-center 领域视图按约束未再生成（R21 领域模型新增聚合根，需主会话处理）。

### 用户确认记录（2026-12-19）

用户裁定（2026-12-19）：W1 为这两种竞态失败补三语后交付；W2 由主会话补测覆盖率。处置记录（本节仅追加，不改写上文）：

- **W1 已按裁定落地**：404 `No announcement` → `admin.announceErrorNone`、409 `Announcement withdrawn` → `admin.announceErrorWithdrawn`，判定依据服务端状态码 + message 精确匹配（纯函数 `announceActionErrorKey`，src/utils/announcement.js，单测锁死匹配与反例）；三份词典与 admin-page §4.7 词条表同步登记（`admin.announce*` 28 → 30 键），端到端补 1 例（模拟服务端 409，断言页面显示三语提示而非英文原句，announcements.e2e.js 共 8 例）。其余无译文的服务端错误保持既有口径（英文直显）。
- **W2 主会话已补测覆盖率**（以下数字为主会话补测时点口径）：`bun test --coverage src/ server/`：534 通过、0 失败；`server/routes/announcements.js` 行覆盖 98.17%、函数 100%；`src/utils/announcement.js` 行覆盖 98.26%、函数 100%；两个界面组件由 7 条端到端用例覆盖，与仓库其他组件的做法一致。W1 修复轮随后在其上新增纯函数单测与 1 例端到端，修复轮复跑 `bun test src/ server/` 536 通过、0 失败、`bun run e2e -- announcements.e2e.js` 8 通过（均为修复工程师实跑）。

---

## 8. 复查（第 2 轮，2026-12-19）——用户意见修订后的完整复查

> 本节为第 2 轮结果，**只追加不改写上文**。上文 §1~§7 为第 1 轮结论（其 W1/W2 待确认状态以本节复核结果为准）；§7 末尾「用户确认记录」为两轮之间的处置记录。

### 8.0 检查方式

第 2 轮为**完整复查**：对 ask 四组清单的全部 22 个代码文件与 15 份设计文档在当前工作树上重读重核（非只查 diff），第 1 轮每条结论在本轮以新的实测证据独立复验。确定性检查（单测、代码规范、构建、端到端）按本 ask 约定**未重跑**——由脚本执行且全部通过（含 W1 修复轮后的复跑，见 §7 用户确认记录）。本轮检查者实际执行：源码与设计文档全文阅读、`git diff`（server/index.js、server/lib/auditLog.js、server/scripts/backup.js、server/test/fakeCollection.js、src/App.jsx、src/AdminPage.jsx、src/utils/auditView.js、src/utils/auditView.test.js、e2e/mocks.js）、`grep`/`sed` 机械清单、`bun -e` 词条键集与取值打印、`wc -l` 行数核对。命令与结果随各小节记录。

### 8.1 W1 处置验证（裁定：为两个竞态失败补三语）——闭合

| # | 验证点 | 结果 | 证据 |
|---|--------|------|------|
| 1 | 纯函数 `announceActionErrorKey`：status+message 精确匹配、trim 容忍、其余返回 null 回退原文 | PASS | `src/utils/announcement.js:109-118`（404+`No announcement`→`admin.announceErrorNone`；409+`Announcement withdrawn`→`admin.announceErrorWithdrawn`；`String(message ?? '').trim()` 后精确比对） |
| 2 | 两个失败分支统一走该函数 | PASS | `AnnouncementCard.jsx:124-125`（runAction：`const key = announceActionErrorKey(result); setActionError(key ? t(key) : result.message)`）、`:151-152`（withdraw 同式，注释明示 404 分支在确认弹窗期间也可能触发） |
| 3 | 输入链路成立：unwrap 失败路径返回裸 `{success:false,status,message}`，无前缀污染 | PASS | `src/services/apiClient.js:72-92` 实读——`validateStatus: () => true`（:16）使 4xx 走 data 路径，`message: data?.message` 为服务端原句；带 `${prefix}: ` 前缀的 `toServiceError` 仅在网络异常路径（:44-51），此时 status 匹配自然落空、回退原文，行为一致 |
| 4 | 三语词条落地且文案直白（结果+下一步） | PASS | `bun -e` 实测打印：`admin.announceErrorNone` = 「当前没有公告，请刷新页面后重试。」/ "There is no announcement right now. Refresh the page and try again." / "Aucune annonce pour le moment. Actualisez la page et réessayez."；`admin.announceErrorWithdrawn` = 「这条公告已经被撤下，请刷新页面后重新发布。」/ "This announcement has been withdrawn. Refresh the page and publish again." / "Cette annonce a été retirée. Actualisez la page et publiez de nouveau."；三份 locale 键集合完全一致（534 键，脚本输出 `keysets identical across 3 locales: true`）；`admin.announce*` 实测 30 键（28+2） |
| 5 | 设计文档同步登记 | PASS | `admin-page.md:296-298`（失败提示映射表两行：精确匹配条件→词条键→场景说明）、`:299`（要求映射为纯函数 `announceActionErrorKey` 并由两个失败分支统一走它）、`:331-332`（词条表两行三语全文）；§4.7 词条总数与实测 30 键一致 |
| 6 | 单测锁死匹配与反例 | PASS | `announcement.test.js:163-191`（describe「announceActionErrorKey (admin-page.md §4.7 失败提示规则, gate2 W1 用户裁定)」）：正例含前后空白容忍（:172-173）；反例 11 条——状态错（400/500/409 配 `No announcement`、404 配 `Announcement withdrawn`，:178-181）、常规校验错误不翻（:183）、大小写/句点/空串/缺参/undefined 全不匹配（:185-189） |
| 7 | 端到端补例：竞态失败按界面语言显示 | PASS | `announcements.e2e.js:304-327`（第 8 例「admin: a save that lost the race says so in the interface language」）：mock detail 返回在展示公告、update 返回 409 原句（:309-312），断言三语词条句可见（:320-322）、**服务端原句在卡内 count=0**（:324）、已输入正文保留（:326）；第 7 例（:281-298）另验证常规校验错误仍显原文且输入不丢 |

**结论：W1 按裁定完整落地，判定闭合。** 其余无译文的服务端错误保持既有口径（英文直显），与本裁定范围一致。

### 8.2 W2 状态核验（裁定：主会话补测覆盖率）——闭合（引用既有记录，未重测）

§7 用户确认记录所载覆盖率数字（`bun test --coverage src/ server/`：534 通过、0 失败；`announcements.js` 98.17%/函数 100%；`announcement.js` 98.26%/函数 100%）为**主会话补测时点口径**，修复轮随后 +2 单测与 +1 端到端（复跑 536 通过 / E2E 8 通过，均为修复工程师实跑）。本轮按 ask 约定未重跑任何测试，上述数字**未经本轮重测**，如实引用；修复轮新增的测试本体已在本轮逐用例核读（§8.5）。W2 按裁定闭合。

### 8.3 第 1 轮 CRITICAL 结论全量复验（当前工作树）

后端（§1 各项全部维持 PASS，本轮独立证据）：

| # | 复验点 | 结果 | 本轮证据 |
|---|--------|------|---------|
| BE-A | 五路径三段式与 API §4.4.1 逐行一致 | PASS | `grep -n "router\.(get|post)('/announcement" server/routes/announcements.js` → :201/:211/:220/:244/:275；挂载 `server/index.js:185` |
| BE-B/C | 包络 `{success:false,message}`；门控：`GATE_EXEMPT` 无 announce 条目、挂载于全局门控之后 | PASS | announcements.js:60-62；`grep -n "announce" server/lib/authGates.js` 零命中（exit=1），白名单 10 条实读均 auth/privacy；`app.use('/api', createEnforceGates())` 在 index.js:133，公告挂载 :185 |
| BE-D~J | 权限、单文档不变量 INV-1~7、审计语义、错误码、D81、撤下幂等 | PASS | announcements.js 全文重读（129-157 不变量、187-194 概要、229-237/260-268/289-297 审计、248/253/279 错误码、282-285 幂等）——与第 1 轮逐条一致，修订轮未触碰本文件 |
| BE-F | 枚举单一来源与白名单扩值 | PASS | `git diff server/lib/auditLog.js` 实读：`ANNOUNCE_LEVEL_VALUES`（导出）、`AUDIT_DETAIL_KEYS` 增三行、`FIELD_VALIDATORS` 增四校验器 |
| BE-K/L | 备份名单 +1、fakeCollection `replaceOne` | PASS | `git diff server/scripts/backup.js`（COLLECTIONS 增 `'announcements'` + 注释）、`git diff server/test/fakeCollection.js`（replaceOne 实现段） |

前端（§2 各项全部维持 PASS）：banner/卡片/服务/工具/宿主/auditView 全文重读——白名单正则与排除面（announcement.js:17-22）、判定式（:86-92）、关闭降级链（:42-79）、App 根挂载（App.jsx diff：`<OfflineBanner />` 后 `<AnnouncementBanner />`）、按需加载（AdminPage.jsx diff）、AB-4 配色（announcementSeverity :95-97）、pre-wrap 纯文本与 noopener（AnnouncementBanner.jsx:82-104、AnnouncementCard.jsx:200-215）、W-3 两条按钮规则（AnnouncementCard.jsx:319-348：发布恒显、保存/撤下仅 `onDisplay`）、W-4 三段拼接（announcement.js:212-227 + 卡内 ` · ` 连接 :216-234）、D81 显式 null（:96-103 + 清除按钮 :296-311）逐项与第 1 轮结论一致。

接口对齐（§3 AL-001~005 全部维持 PASS）：服务层五路径与后端逐字一致（`grep -n "apiClient\.(get|post)" src/services/announcementService.js` → :17/:25/:30/:35/:40）；`userView` 恰五字段无 `_id`/`status`/`offlineAt`（announcements.js:160-168）、`adminView` 九字段+`autoOfflinePassed`（:171-184），与 API §4.4.3/§4.4.4 一致；audit 事件四处一致实测（后端 `AUDIT_DETAIL_KEYS` 三行 ↔ auditView.js announce 分组 ↔ 三语 `audit.event.announce_published`/`audit.eventGroup.announce`/`audit.detail.level`/`audit.detail.textLength` 打印值 ↔ select-pool.md:129 SP-12 announce 分组）；`unwrap` 包络与 AL-005 结论一致（§8.1 #3）。GR-06 对齐结果随本报告与 INDEX 门控记录落档。

### 8.4 词条与约束复核

- **三语齐全**：`bun -e` 键集扁平化比对——三份 locale 键集合完全一致、共 534 键、JSON 均合法解析（命令与输出见 §8.1 #4）。
- **UOMDC 禁用语**：`grep -rn "UOMDC"` 对 src/、server/、e2e/ 及三份 R21 设计文档（PRD/API/banner PageSpec）扫描——**本轮 22 个代码文件与 R21 设计文档零命中**；命中项均为**既有**测试夹具与预设数据中的用户自拟名称（`server/lib/matchLogs.test.js:63`、`server/routes/galleryRoutes.test.js:291`、`server/scripts/presets/uomdc-standard.json:3`、`e2e/gallery.e2e.js`、`e2e/records.e2e.js`——比赛/模板名称属用户数据，非「遵循/按 UOMDC 赛制」定位表述），且均不在本轮改动清单；另仓库既有守护测试 `src/i18n.security.test.js:65-69`（「keeps the project free of club positioning」）把「词条不含 UOMDC」锁进单测（该文件本轮未被改动，porcelain 零输出）。
- **隐私边界**：`git status --porcelain server/lib/privacyNotices.js` 零输出（未触碰）；公告文档零账号字段（buildAnnouncementDoc announcements.js:129-142，无 actor/id 字段）、关闭行为服务端零记录（announcementService.js 头注与五方法清单）、无新增个人数据。
- **注入面**：`grep -rn "dangerouslySetInnerHTML|innerHTML"` 对四个新前端文件零命中（exit=1）；正文/链接均为 React 文本节点与 href 属性渲染。
- **受保护路径**：本轮未触碰 `.claude/`、`profiles/debate-timer/doc-center.json`、`.zcode/`（会话开始时 git status 快照中这三处的既有改动早于本轮，非本轮产生）；未提交、未推送；doc-center 领域视图按约束未再生成，需主会话处理。

### 8.5 测试与 E2E 存在性复核（未重跑）

| 层 | 本轮实测计数 | 核对方式 |
|----|------------|---------|
| 后端路由 | 24 例（`grep -c "^test("` = 24），用例名逐条覆盖 401×5、门控 403（:135）、403×4、400 校验、404、409、首发 revision=1（:250）、替换发布（:283）、审计一事件（:302）、审计失败 500（:326）、修改语义（:401/:429）、自动下线复活不重触达（:444）、撤下幂等（:505） | 用例名清单实读 |
| 前端纯函数 | 27 例（`grep -c "    it("` = 27，9 个 describe），含 W1 describe 2 例（:163-191） | 用例名实读 |
| 前端分组 | auditView.test.js 更新 23 值/六组（diff 实读：`toHaveLength(23)`、组序 `['auth','privacy','account','content','announce','audit']`） | diff 逐行 |
| 写入器/备份 | auditLog.test.js 增「23 值白名单」与「公告概要不含正文/链接」断言；backup.test.js 增 COLLECTIONS 断言（diff 实读） | diff 逐行 |
| E2E | 8 例（`grep -c "^test("` = 8；`wc -l` = 327 行），第 8 例为 W1 竞态（§8.1 #7）；mocks.js 增 `announcementCurrent`/`NO_ANNOUNCEMENT`/`announcementDetail` 三个夹具（diff 实读） | 用例名与夹具实读 |

登记级注记 I-2（不判级）：§0.2/§7 记前端纯函数「26 用例」、§7 记修复轮「534→536（+2）」——按 +2 推算现应为 28 例，本轮实测 27 例；W1 两例俱在且内容完备，差 1 属第 1 轮/修复轮的**计数口径登记**（修复轮或合并了既有用例粒度，当前工作树无修复前快照，无法回溯核对原计数）。不影响任何结论，仅如实登记。

### 8.6 新发现（第 2 轮完整复查新增）

**W3（非阻断，待确认）——PRD 承诺的「最后操作人」展示在 D4 规格与实现中均不存在，三处文档未对齐**：

- PRD `P-05-announcement.md` §3.1 功能点「公告管理卡」列明「……发布/修改/撤下表单、**最后操作人与时间**（来自审计事件的展示口径见 §11）」（:43）；§11 两条（:221/:223）同样以「最后操作人」表述管理卡展示。
- 但 D4 定稿与管理卡数据面均无操作人：admin-page PageSpec §4.7 展示区仅五元素（状态 Chip/级别/正文/链接/时间行，admin-page.md:253-259），词条表 30 键中无操作人键；API §4.4.4 adminView 十字段（`revision/text/link/level/publishedAt/updatedAt/offlineAt/status/withdrawnAt/autoOfflinePassed`）无操作人字段（API :296-313）；实现 `adminView`（announcements.js:171-184）与卡片渲染（AnnouncementCard.jsx:172-241）随之均不含操作人。
- 影响评估：非阻断——「谁在何时发布/修改/撤下」在**同页的审计日志卡**可答（auditView 三事件分组与筛选已交付，§8.3 AL-004），时间行已交付「发布于/修改于」的「时间」半边；缺口是 PRD 功能清单与 D4/API 的**跨文档不一致**（Gate 1 三轮复查与第 1 轮 Gate 2 均未捕获，本轮 grep「操作人」对 admin-page.md 与 Gate 1 报告均零命中）。
- 处置建议（二选一，均为文档级改动）：① 修订 PRD §3.1/§11 为「时间在管理卡展示，操作人经同页审计日志卡查询」（与已交付实现一致，改动最小）；② 或在管理卡增操作人展示（需 ANN-DETAIL 增字段或加审计查询，超出本轮交付范围，属范围变更回 D3/D4）。**待用户裁定。**

范围观察（非发现）：ask 所列共享册（P-04 API v1.2 与 changelog、enum-pool、common-enums、select-pool、INDEX）在当前树上已含后续轮 R22/R23 的登记内容（如 EP-AUDIT-01 已记 28 值、SP-12 已有 recovery 分组）——R21 条目均完好且本轮逐一核过；R23 部分属该轮自己的门控范围（P-04 API 状态行明示「v1.2【R23】增量待代码阶段实现」，代码尚无 R23 内容，本轮 auditLog.js diff 中无 password_reset 等值），本轮结论不受其影响。

### 8.7 第 2 轮判定

**WARN（无阻断项）**。CRITICAL 全过（§8.3 全量复验维持）；第 1 轮 W1/W2 按用户裁定处置完毕并经本轮核验闭合（§8.1/§8.2）；确定性检查由脚本执行全过、按 ask 约定未重跑。待确认 1 项：

- **W3**：PRD §3.1/§11 的「最后操作人」展示 vs admin-page §4.7/API adminView/实现均无——跨文档不一致，处置建议见 §8.6，待用户裁定（① 改 PRD 表述，或 ② 范围变更补展示）。

登记级注记 2 条（不判级、不阻断）：I-2 前端纯函数用例计数 26+2 预期 vs 实测 27 的口径差（§8.5）；I-3 共享册含后续轮内容的范围观察（§8.6）。

### 8.8 用户确认记录（2026-12-19）

用户裁定（2026-12-19）：**W3 采 §8.6 处置建议②并按裁定方向扩展——补上操作人显示，属范围变更，文档与代码一起改**。落地记录（本节仅追加，不改写上文）：

- **接口**（先改文档后改代码）：ANN-DETAIL 响应新增 `lastAction`（api-P-05-announcement.md v1.1 §4.4.4，`field_added`）——`{action, actor, at}`：`action` 取 EP-AUDIT-01 三个公告事件值；`actor` 为操作账号当前账号名（读取时由 `actorUserId` 解析 `users` 集合），账号已删除或已不存在时为 `null`——其事件已被账号删除清洗（`scrubUserAuditLogs`）匿名化为无操作者，界面显示「—」（与审计卡删除账号口径一致）；`at` 为 epoch 毫秒；无公告审计事件留存（公告从未发布，或超 184 天留存期被清理）时整体为 `null`。取数 `find({type: $in 三事件}).sort({at: -1, _id: -1}).limit(1)`（同 AUDIT-LIST 排序口径）；**公告文档仍不存操作者**（PRD §11 不变式保持）。其余四接口契约零变更。
- **交互与前端**：admin-page §4.7（v1.4）展示区新增「最后操作」行，词条 `admin.announceLastAction`（「最后操作：{{actor}} · {{action}} · {{time}}」，三语直白无感叹号，法文冒号前空格沿本库 fr-CA 惯例；动作标签复用 `audit.event.announce_*` 三键，不另立词条），`lastAction` 为空时整行不显示；`AnnouncementCard.jsx` 每次 ANN-DETAIL 重拉后刷新该行。
- **测试**：路由测试补 4 例——有事件返回最近一次操作（actor 经 users 解析）、三类事件取最近一条（并核公告文档零新增字段）、无事件为 null（有公告文档亦然，无关事件类型不计入）、已删除/不存在操作人 actor 为 null；端到端 `announcementDetail` mock 增 `lastAction`，补 2 条断言（行按「Last action: boss · Notice published · …」显示、mock 无 lastAction 时整行隐藏）。
- **文档同步**：P-05 PRD v1.1（§3.1 功能点、§11 追溯口径、文档头状态改「已实现」、第二部分关联对象行、更新记录）；admin-page v1.4（§4.7 展示区行与词条表行、§9 v1.4 行、M1/M5 自检追加）；INDEX（三册文档清单版本与说明更新，admin.announce* 计数注记 30 → 31）。
- **复跑（修复工程师实跑，2026-12-19）**：`bun test src/ server/` 540 通过 0 失败、`bun run lint` 0 error（26 条均为既有警告）、`bun run build` 后 `bun run e2e -- announcements.e2e.js` 8 通过（含 W3 两条新断言）。未提交、未推送；`privacyNotices.js`、`.claude/`、`doc-center.json`、`.zcode/` 未触碰。

---

## 9. 复查（第 3 轮，2026-12-19）——W3 修订后的完整复查

> 本节为第 3 轮结果，**只追加不改写上文**。上文 §1~§7 为第 1 轮结论、§8 为第 2 轮结论；§8.8 为 W3 的处置记录，本节对其逐项核验。W1/W2 的闭合状态沿用 §8.1/§8.2（本轮未发现反转证据）。

### 9.0 检查方式

第 3 轮为**完整复查**：对 ask 四组清单的全部 22 个代码文件与 15 份设计文档在当前工作树上重读重核（非只查 diff）。确定性检查（单测、代码规范、构建、端到端）按本 ask 约定**未重跑**——由脚本执行且全部通过（含 W3 修复轮后的复跑数字，见 §8.8，均为修复工程师实跑口径）。本轮检查者实际执行：源码与设计文档全文阅读、`git diff`（server/index.js、server/lib/auditLog.js、server/lib/auditLog.test.js、server/scripts/backup.js、server/scripts/backup.test.js、server/test/fakeCollection.js、src/App.jsx、src/AdminPage.jsx、src/utils/auditView.js、src/utils/auditView.test.js、e2e/mocks.js）、`grep -E`/`sed`/`awk` 机械清单、`bun -e` 词条键集扁平化比对与取值打印、`wc -l` 行数核对。命令与结果随各小节记录。W3 修订使行号整体后移（`announcements.js` 306→348 行、`AnnouncementCard.jsx` 相应 +6 行），本节引用均为**当前工作树行号**。规则分层沿用 §0.1（引擎机制 ⊕ `frontend-rules.md` R1~R6 ⊕ 业务规则；`.claude/rules/` 下无独立 engine-rules 文件，机制项按 §1 栈适配清单执行）。

### 9.1 W3 处置验证（裁定：§8.6 建议②扩展——补「最后操作」行，文档与代码一起改）——闭合

| # | 验证点 | 结果 | 证据 |
|---|--------|------|------|
| 1 | API 文档先行：P-05 API v1.1 §4.4.4 登记 `lastAction {action, actor, at}` | PASS | 文档头 v1.1 与状态行（api-P-05-announcement.md:5,:8）；§4.4.1 表 ANN-DETAIL 行补 lastAction 说明（:249）；§4.4.4 处理规则五条（:293-298：排序同 AUDIT-LIST、公告文档不存操作者、`actor` null=账号已删除或不存在、`at`=epoch 毫秒、整体 null=无可引用事件）+ 响应示例（:301-324）+「仅本接口」范围声明（:326）；§6 v1.1 field_added 行（:436）；自检 M5 含 v1.1 行（:448） |
| 2 | 取数实现与规格逐项一致 | PASS | `ANNOUNCE_EVENT_TYPES` 三事件（announcements.js:187-191）；`lastAnnounceAction`（:202-220）：`find({type:{$in}})` + `.sort({at:-1,_id:-1})` + `limit(1)`——与 AUDIT-LIST 排序口径逐字一致（实测 `grep -n "sort(" server/routes/audit.js` → :64 同式）；无事件返回 null（:208-210）；`actor` 由 `users.findOne({_id:actorUserId},{projection:{username:1}})` 解析、账号缺失/已清洗为 null（:211-217）；`at` 经 `new Date(...).getTime()` + `Number.isFinite` 守卫（:214-218） |
| 3 | 公告文档仍不存操作者（PRD §11 不变式保持） | PASS | `buildAnnouncementDoc`（:129-142）十字段无任何操作者字段；路由测试断言 stored 文档键集恰十字段（announcementsRoutes.test.js:257-260） |
| 4 | 仅 detail 接口返回；其余四接口契约零变更 | PASS | `lastAnnounceAction` 仅被 detail 路由调用（announcements.js:250-252,255）；publish/update/withdraw 响应仅 `adminView`（:280,:311,:341）；路由签名与第 2 轮一致，新增注入 `users` 集合（index.js:185-192） |
| 5 | 管理卡展示落地 | PASS | `lastAction` 状态（AnnouncementCard.jsx:53），每次 ANN-DETAIL 重拉刷新（:61-79，注释明示 W3「rides on the same read」；动作成功后 `await load()` :135,:162）；行渲染（:241-254）：`lastAction` 非 null 才显示、`actor ?? DASH`（:38「—」，注释明示与审计卡删除账号同口径）、动作标签复用 `t('audit.event.' + action)`（:249）、时间按界面语言格式化（:250）；行位于展示区（doc 非 null 分支内）与 admin-page §4.7「当前公告展示区」定义一致 |
| 6 | 交互规格同步：admin-page v1.4 | PASS | 文档头 v1.4（:6）+ 文档性质注明 v1.4 增量以【R21-W3】标注（:5）、状态行 v1.4 已随代码实现（:7）；§4.7 展示区第六元素「最后操作」全规则行（:306）；词条表 `admin.announceLastAction` 三语全文（:380，法文冒号前空格沿本库 fr-CA 惯例）；§9 v1.4 变更行（:487，`admin.announce*` 30 → 31）；自检 M1（:500）/M5（:504）含 v1.4 行 |
| 7 | PRD 同步 v1.1 | PASS | 文档头 v1.1/已实现（:6-7）；§3.1 管理卡功能点改「最后操作」行（:43）；§11 两条改最终口径（:221,:223）；第二部分关联领域对象行同步（:280）；更新记录 v1.1 行（:309） |
| 8 | 测试锁死：路由 +4 例 | PASS | announcementsRoutes.test.js 28 例（`grep -c "^test("` = 28）：最近事件返回（:235-245，actor 经 users 解析 'chief'）、三类事件取最近一条 + 文档零新增字段（:247-261）、无事件为 null 且无关事件类型不计入（:263-271）、已清洗 actor=null 与不存在 id 并存时取最近且为 null（:273-282）；detail 无文档响应含 `lastAction:null`（:206-208） |
| 9 | 词条与单测锁死三语 | PASS | `bun -e` 实测：三份 locale 键集合完全一致、共 **535** 键（534+1）、JSON 均合法解析；`admin.announce*` 实测 **31** 键；`admin.announceLastAction` 三语 =「最后操作：{{actor}} · {{action}} · {{time}}」/"Last action: …"/"Dernière action : …"；`announcement.test.js` 把该键加入三语解析清单（:307）并钉定三语拼接结果（en :346-347、zh :355-356、fr :364-365） |
| 10 | E2E 两条断言 | PASS | mocks `announcementDetail` 含 lastAction（mocks.js:111-129，actor=`ADMIN_SELF.username`='boss' :273）；第 8 例断言「Last action: boss · Notice published · …」行显示（announcements.e2e.js:320-323）；第 7 例 detail mock 不带 lastAction，断言整行 count=0（:279-281）；文件共 8 例（`grep -c "^test("` = 8） |

**结论：W3 按裁定完整落地（接口 → 实现 → 交互 → PRD → 词条/单测 → E2E 六个落点齐全），判定闭合。**

### 9.2 第 1/2 轮 CRITICAL 结论全量复验（当前工作树）

后端（§1 各项维持 PASS，本轮独立证据）：五路径 `grep -E "router\.(get|post)\('/announcement"` → announcements.js:237/:247/:262/:286/:317 ↔ API §4.4.1 逐行一致；挂载 `server/index.js:133`（全局门控）→ `:185-192`（announce，注入 announcements/auditLogs/users）；`GATE_EXEMPT` 实读 10 条（authGates.js:39-54）均 auth/privacy、`grep announce server/lib/authGates.js` 零命中（exit=1）；INV-1~7 全文重读维持（:129-142 固定 `_id`+revision 替换、:145-157 生效/派生、:262-284 发布、:286-315 修改缺席=不变/显式 null=清除、:317-345 撤下幂等不重写事件）；审计语义（:222-230 概要不抄正文/链接、:271-279/:302-310/:331-339 三事件 actor=管理员 subject=null、PA-6 失败 500 测试 :396-415）；错误码 400 五种（:86-124）/404（:290,:321）/409（:295）与测试断言一一对应；枚举单一来源与白名单扩值（auditLog.js diff：`ANNOUNCE_LEVEL_VALUES` 导出、`AUDIT_DETAIL_KEYS` +3、`FIELD_VALIDATORS` +4）↔ API §4.4.8 逐键一致；`backup.js:33` COLLECTIONS +1（diff 实读）；fakeCollection `replaceOne`（diff :364-384 段，整文档替换保 `_id`、upsert 原样插入）。

前端（§2 各项维持 PASS）：路径白名单四正则（announcement.js:17-22）、判定式（:86-92）、关闭降级链（:31-79）、W1 映射（:109-118）、W-3 两条按钮规则（:186-188 + AnnouncementCard.jsx:339-368：发布恒显、保存/撤下仅 `onDisplay`）、W-4 三段拼接（:212-227 + 卡内 :222-240）、D81 显式 null（buildPayload :102-109 + 清除按钮 :316-331）、AB-4 配色（:95-97 + AnnouncementBanner.jsx:63-67）、pre-wrap 纯文本与 noopener（AnnouncementBanner.jsx:82-104、卡片 :206-221）、App 根挂载（App.jsx diff：`<OfflineBanner />` 后 `<AnnouncementBanner />`，Routes 之前）、按需加载（AdminPage.jsx diff：lazy + Suspense）、auditView announce 组（auditView.js diff：六组 23 值，位置 content 与 audit 之间）——逐项与第 1/2 轮结论一致。

接口对齐（§3 AL-001~005 维持 PASS）：后端五路径 ↔ 服务层五路径逐字一致（`grep -E "apiClient\.(get|post)" src/services/announcementService.js` → :17/:27/:32/:37/:42）；admin-page §2 Action 表四公告动作（:49-52）+ 横幅 B01/B02（banner §2）与实现一致；`userView` 恰五字段（announcements.js:160-168）、`adminView` 十字段（:171-184）↔ API §4.4.3/§4.4.4；audit 事件四处一致（auditLog.js 三行 ↔ auditView.js announce 组 ↔ 三语 `audit.event.announce_*`/`audit.eventGroup.announce`/`audit.detail` 四键打印值 ↔ select-pool.md:129 announce 分组位次）；`unwrap` 失败路径裸 `{success:false,status,message}` 无前缀污染（apiClient.js:72-92 实读），W1 映射输入链成立。

### 9.3 词条、约束与共享册复核

- **三语齐全**：`bun -e` 键集扁平化比对——三份 locale 键集合完全一致、共 535 键、JSON 均合法解析；横幅 4 键逐字与 banner PageSpec §7 一致、审计三事件 3 键 + announce 分组 1 键、`audit.detail` 4 键、复用键 `settings.confirmTitle`/`common.loadFailed`/`common.retry` 三语存在（实测打印在案）。
- **UOMDC 禁用语**：`grep -rn "UOMDC"` 对本轮 22 个代码文件 + 4 份 R21 设计文档（P-05 PRD/API、banner、admin-page）零命中（exit=1）；仓库既有守护测试 `src/i18n.security.test.js` 不在本轮改动清单。
- **隐私边界**：`git status --porcelain server/lib/privacyNotices.js` 零输出（未触碰）；公告文档零账号字段（:129-142）；`lastAction` 为**只读派生**——操作者身份本就经 P-04 既有机制入审计事件，展示侧仅是管理员视图的派生读取，无新增个人数据收集（PRD v1.1 §11/API v1.1 §4.4.4/admin-page v1.4 已登记，属 W3 用户裁定范围）；关闭行为服务端零记录（announcementService.js 头注与五方法清单）。
- **注入面**：`grep -rn "dangerouslySetInnerHTML|innerHTML"` 四个新前端文件零命中（exit=1）；正文/链接均为 React 文本节点与 href 属性。
- **共享册 R21 条目完好**（当前树含 R22/R23 后续登记，延续 §8.6 I-3 观察口径）：enum-pool §3.7 三事件（:518-520）+ detail 白名单注记（:529）、§3.8 EP-ANN-01/02（:548-564）、§4 存储键（:576）、§5 对照行（:595）；common-enums v1.2（:62,:75）；select-pool v1.2 行（:157）与 SP-12 announce 分组位次（content 与 audit 之间，:129——与 auditView.js 六组顺序一致，recovery 组为 R23 增量、代码零命中：`grep "password_reset_issued|email_bind" server/lib/auditLog.js` exit=1）；P-04 changelog v1.1 基线与扩值行（:6,:16）、api-P-04-audit v1.2 的 R21 三值注记（:123,:244）、P-04 PRD §3.3 注记（:93）。
- **受保护路径**：`.claude/`（.profile-mounts.json、rules/frontend-rules.md）、`profiles/debate-timer/doc-center.json`、`.zcode/plans/…` 的改动为会话开始快照中的既有项（与第 2 轮观察一致），本轮未触碰；未提交、未推送；doc-center 领域视图按约束未再生成（P-05 聚合根入档需主会话处理，事项仍开放）。

### 9.4 测试与 E2E 存在性复核（未重跑）

| 层 | 本轮实测计数 | 核对方式 |
|----|------------|---------|
| 后端路由 | 28 例（`grep -c "^test("` = 28；`wc -l` = 590），W3 四例 :235-282；用例名覆盖 401×5、门控 403（:151）、403×4、400 校验×5 组（:295-318,:438-469）、404×2（:427,:545）、409（:432）、首发 revision=1（:320）、替换发布（:353）、修改语义（:471-512）、自动下线复活不重触达（:514）、审计一事件/PA-6 失败 500（:372,:396）、撤下幂等（:575） | 逐用例读 |
| 后端写入器/备份 | auditLog.test.js「23 值白名单」与「公告概要不含正文/链接」两组断言（diff 实读，含 level/hasLink/hasOfflineAt/textLength 五反例与 withdrawn 零字段断言）；backup.test.js 2 用例（diff 实读） | diff 逐行 |
| 前端纯函数 | 27 例 / 9 describe，与第 2 轮持平——W3 以断言并入既有用例（三语解析清单 :307、钉定拼接 :346-347/:355-356/:364-365），未新增 it 块 | 逐用例读 |
| 前端分组 | auditView.test.js 23 值/六组（diff 实读：`toHaveLength(23)`、组序含 announce） | diff 逐行 |
| E2E | 8 例（`grep -c "^test("` = 8；`wc -l` = 334）；mocks 三夹具（announcementCurrent :86 / NO_ANNOUNCEMENT :103 / announcementDetail :111 含 lastAction）+ base mock 默认无公告（:325-328，diff 实读） | 逐用例读 |
| 覆盖率 | 沿 §8.2 口径：主会话补测数字（announcements.js 98.17%/函数 100%、announcement.js 98.26%/函数 100%）与 W1/W3 修复轮增量复跑（540 单测/8 E2E 通过）均为修复工程师实跑记录，**本轮未重测** | 如实登记 |

### 9.5 新发现（第 3 轮完整复查新增）

**W4（非阻断，待确认）——admin-page.md 文档头「上游依据」行仍引用 api-P-05-announcement.md v1.0，未随 W3 增量升到 v1.1**：

- W3 修订把 P-05 API 升 v1.1（ANN-DETAIL +`lastAction`），admin-page §4.7（:306）与 §9 v1.4 行（:487）均正确引用 v1.1，但文档头「上游依据」行（admin-page.md:11）对 P-05 API 的版本引用仍是 v1.0——同文件内两处口径不一致。
- 对照该行内其它 API 引用（api-P-04-audit.md v1.2、api-S-01-auth.md v1.2 等均引当前版本），此行惯例是引用当前版本号，v1.0 属漏改。
- 同文件 :469（FX-137【R21】v1.2 行）与 :501（M2【R21】行）引用 v1.0 为**历史增量记录**（当时 API 确为 v1.0），不应改。
- 影响评估：非阻断——纯引用级漂移（Gate 1 W-6/I-4 同类），不涉及任何接口契约、行为或词条；处置为一行修订（:11 的 v1.0 → v1.1 并补 lastAction 说明）。全库扫描确认无其它文件存在同类漂移（`grep -rn "api-P-05-announcement.md v1\.0"` 对 workspace 全目录仅命中 admin-page :11/:469/:501 三处，后两处为历史行）。**待用户裁定（一行文档修订，或知悉后保留）。**

登记级注记（不判级、不阻断）：

- **I-2（沿用 §8.5）**：前端纯函数用例计数口径差（26+2 预期 vs 实测 27）在本轮实测中维持 27；W3 修复轮以断言并入既有用例而非新增 it 块，计数未再变化。
- **I-3（沿用 §8.6）**：共享册含 R22/R23 后续轮登记的范围观察维持；本轮复验 R21 条目完好、R23 五事件在代码中零命中，结论不受影响。
- **I-4（新）**：INDEX 阶段状态表 B/F 两行的自检计数为**首发交付口径**（后端「新增 24 条路由测试」、前端「e2e 七例/534 通过」）——W1/W3 两轮修复后的实态为 28 例/八例/540 通过（修复工程师实跑，见 §8.8）。该两行属代码阶段记录、不在本轮（验证阶段）更新范围，如实登记，供主会话在代码阶段记录回填时一并处理。

### 9.6 第 3 轮判定

**WARN（无阻断项）**。CRITICAL 全过（§9.2 全量复验维持；§9.1 W3 处置闭合）；第 1/2 轮 W1/W2/W3 按用户裁定处置完毕并经核验闭合；确定性检查（单测/规范/构建/端到端）由脚本执行全过、按 ask 约定未重跑。待确认 1 项：

- **W4**：admin-page.md:11 上游依据行 P-05 API 版本引用漂移（v1.0 应为 v1.1），一行文档修订，待用户裁定（§9.5）。

登记级注记 3 条（不判级、不阻断）：I-2（沿用）、I-3（沿用）、I-4（INDEX B/F 行计数为首发口径，§9.5）。

