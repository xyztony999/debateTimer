# 跨模块通用枚举（common-enums）

| 属性 | 值 |
|------|-----|
| 版本 | v1.8 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-25 |
| 上游 | enum-pool.md v1.9（定义与取值以总册为准，本册只登记**跨模块复用**子集与消费矩阵） |

## 1. 文档定位

| 定位 | 说明 |
|------|------|
| 本文档做什么 | 从枚举池中挑出被 ≥2 个 AA 功能模块消费的枚举，给出消费矩阵与复用规则，供 D3 各 API 文档直接引用（引用写法：`EP-<域>-<序号>`） |
| 本文档不做什么 | 不重复定义取值；单模块私有的枚举（如 PID station 类型仅 S-02、gallery 排序仅 S-03）不入本册，直接查 enum-pool.md |

## 2. 复用规则

1. **先池后用**：任何 API 文档引用枚举必须先在 enum-pool.md 有编号（d3-api.md M3 自检项）；本文档中的编号即引用凭据。
2. **复用优先**：新接口遇到语义相同的枚举（如「计时模式」「正反方」）必须复用既有编号，禁止在同语义下另起取值集。
3. **差异即新枚举**：取值集或不变式不同（哪怕仅差一个值）不得复用编号，须在池内新增条目并注明派生关系（例：`SOUND_CHECK_KINDS` 与 `ALERT_NODES` 是近源但取值集不同的两枚举）。
4. **单一事实源**：每枚举的权威常量文件唯一（见「权威定义」列）；其他位置只做映射或白名单引用，改值先改权威文件。

## 3. 跨模块枚举清单

| 编号 | 枚举 | 取值 | 权威定义（唯一事实源） | 复用消费方（AA 模块） |
|------|------|------|----------------------|----------------------|
| EP-IDENT-01 | 用户角色 `role` | `admin` / `user` | `server/routes/auth.js:93`（赋值）；鉴权 `server/lib/authMiddleware.js:52`、`server/lib/authPolicy.js:32-40` | S-01（注册定角色）、S-03（下架 admin only）、D-01（用户治理/最后管理员守卫 `server/routes/admin.js:105,172,181`）、全模块（requireAdmin 挂载 `server/index.js:131-139`） |
| EP-IDENT-02 | 注册准入 `registrationOpen` | `true` / `false`（env→DB→首用户短路三级） | `server/lib/authPolicy.js:11-23` | S-01（注册入口 `server/routes/auth.js:50,68`）、D-02（app_settings 单文档 `REGISTRATION_SETTING_ID` `authPolicy.js:4`）、D-01（管理开关 `server/routes/admin.js:76-79`） |
| EP-IDENT-03 | 用户禁用态 `disabled` | `true` / `false` | `server/routes/admin.js:167-176` | D-01（治理）、S-01（禁用即拒登/吊销会话 `admin.js:202`） |
| EP-TIMER-01 | 阶段计时模式 `stageMode` | `single` / `double` / `free` | 服务端白名单 `server/lib/timerSessions.js:3`；存储兼容 `server/lib/configDocs.js:22-29` | C-01（引擎 `src/timer/engine.js:19`）、C-02（快照校验 `timerSessions.js:337-340`）、S-02（模板编辑 `TimerSetting.jsx:1-5`）、S-03（卡片模式构成 `server/routes/gallery.js:8-19`）、S-04（记录阶段 `server/lib/matchLogs.js:89-92`） |
| EP-TIMER-02 | 侧时钟阶段 `phase` | `running` / `grace` / `locked` | 客户端常量 `src/timer/engine.js:14-16`；服务端白名单+不变式 `server/lib/timerSessions.js:5,348-360` | C-01（状态机 `engine.js:9-11`）、C-02（快照 wire `phaseAff/phaseNeg`）、S-04（实绩折算 `src/timer/matchCapture.js:8-20` 经 locked/graceLeft） |
| EP-TIMER-03 | 发言方 `activeSide` | `aff` / `neg` / `none` | `server/lib/timerSessions.js:4` | C-01（free 交棒选择器 `src/timer/engine.js:425-433`）、C-02（快照 `:372,387-389`） |
| EP-TIMER-04 | 对阵/侧键 `aff`/`neg`（+引擎 `single`） | `single` / `aff` / `neg` | 引擎槽 `src/timer/engine.js:21`；指令侧白名单 `server/lib/timerSessions.js:16` | C-01（时钟槽）、C-02（遥控指令 side）、S-02（队名键 `server/lib/configDocs.js:90`）、S-04（实绩/超时键 `server/lib/matchLogs.js:60,101-102`） |
| EP-TIMER-06 | 告警节点 `warn30`/`timeUp`/`mustStop`/`handover` | 节点字符串 | `src/services/soundPrefs.js:7,25`（ALERT_NODES/TTS_NODES） | C-01（主机铃声+TTS `src/timer/engine.js:70-85`）、C-02（大屏同步响铃/播报：同一节点经快照驱动呈现；wire 试音两档 `server/lib/timerSessions.js:15`） |
| EP-SESSION-01 | 会话角色 host/remote/display | 角色约定字符串 | `src/timer/useTimerSessionSync.js:11-18`（角色记忆）+ `server/lib/timerSessions.js:280`（信号目标） | C-02 全部子模块（会话管理/跟随/配对/遥控）、C-01（主机即 host）、P-01（SSE token 流 `server/lib/sseHub.js:38-48`） |
| EP-SESSION-02/03/04 | SSE 事件名与会话生命周期 | `state`/`session`/`command`/`signal`/`change`；`started`/`ended`/`expired`；4 个 reason | `server/lib/sseHub.js` + `server/lib/timerSessions.js:80-85,105-107,124` | C-02（消费端 `src/timer/useTimerSessionSync.js:832`）、S-02（共享开关连带 `server/routes/configurations.js:219`）、P-01（通道实现） |
| EP-SESSION-10 | 快照 wire 字段 schema v2 | 见总册 | `server/lib/timerSessions.js:325-406`（validateSnapshot 权威）；编解码 `src/timer/snapshotCodec.js` | C-01（buildSnapshot 上行）、C-02（adoptSnapshot 下行 + P2P 直连同帧 `src/timer/useTimerSessionSync.js:238-239`）、S-04（不消费 wire，但实绩起点同 stageId 体系） |
| EP-CONFIG-01 | 预置阶段 id（16 个稳定 id） | `sound_check`…`aff_closing` | `src/config/stageRegistry.js:22-41` | S-02（模板编辑/图标 `src/components/StageIcon.jsx:15-32`）、C-01（APPLY_STAGE）、C-02（applyStage 指令校验 `server/lib/timerSessions.js:239-244`）、S-04（记录 stageId/label 快照 `server/lib/matchLogs.js:94-95`）、D-02（预置导入 `server/scripts/presets/*.json`） |
| EP-CONFIG-04 | 线路颜色 7 色白名单 | `#1e3a5f` 等 | `server/lib/configDocs.js:18-20` | S-02（调色板 `src/config/pidIcons.js:62-66`）、C-01/C-02（PID 呈现随配置快照下发 `server/lib/configDocs.js:268-282`） |
| EP-I18N-01 | 界面语言 | `en` / `fr-CA` / `zh-Hans` | `src/i18n.js:24-25` | 全模块 UI（i18n 骨架）；S-02（多语言阶段名 `stageLabels` 键随语言）；C-01（TTS 语种链 `src/services/speech.js:12-16`）；【R20】隐私说明按界面语言下发（S-01 `GET /api/privacy/notices/current?lng=`）；【R23】验证邮件与重置邮件按请求语言发送（S-01 PASSWORD-RESET-REQUEST / EMAIL-REQUEST-VERIFICATION 的 `lng`，缺失或非法回退 `en`）；【R24】邮件模板的语言维度复用本枚举（P-06 六键标识的语言位、审计 `mail_template_*` 的 `detail.language`） |
| EP-AUDIT-01【R20】 | 审计事件类型 `auditEventType` | 40 个取值（【R21】增 3 个公告事件；【R23】增 5 个找回与邮箱事件；【R24】增 2 个邮件模板事件；【R24 追加】增 1 个测试发送事件；【R25】增 2 个发信服务配置事件；【R26】增 2 个站点品牌事件；【R27】增 5 个通行密钥事件），见总册 §3.7 | `server/lib/auditLog.js`（规划） | S-01（注册、登录、两步验证、同意事件；【R23】找回与邮箱事件；【R27】通行密钥五事件与 `login_succeeded` 的 `method`）、D-01（账号治理、模板强制删除、两步验证重置；【R23】密码重置链接签发）、D-02（注册开关变更）、S-03（发布与下架）、P-04（存储与查询）、P-05【R21】（公告发布/修改/撤下事件）、P-06【R24】（邮件模板保存与恢复默认事件；【R24 追加】测试发送事件；【R25】发信服务配置保存与清除事件）、P-08【R26】（站点品牌保存与恢复默认事件） |
| EP-AUDIT-02【R20】 | 审计结果 `auditResult` | `success` / `failure` | P-04 PRD §7 | S-01（`login_failed` 与 `totp_failed` 取 failure）、P-04（列表筛选与本人视图的 IP 脱敏判定） |
| EP-IDENT-06【R20】 | 两步验证操作渠道 `totpChannel` | `self` / `forced_enrollment` / `admin` / `cli` | S-01 API v1.1 §4.4；D-01 API v1.1 A7 | S-01（绑定、解绑）、D-01（管理员重置）、`server/scripts/reset-totp.js`（脚本重置）、P-04（事件的 `detail.channel`） |
| EP-IDENT-10【R23】 | 密码重置通道 `passwordResetChannel` | `admin` / `email` / `script`（`users.passwordReset.channel` 子文档只取前两值） | S-01 API v1.2 §4.1/§3.4；D-01 API v1.2 A8/A9 | S-01（邮件自助签发、完成事件的 channel）、D-01（A8 签发）、`server/scripts/reset-password.js`（脚本通道）、P-04（`detail.channel` 校验器取值域 EP-IDENT-06 ∪ EP-IDENT-10，按 type 收窄） |
| EP-IDENT-12【R24】 | 邮箱状态 `emailStatus` | `unbound` / `pending` / `verified` | enum-pool.md §3.1（语义归属 S-01 的 email/emailPending 子文档；读出时派生不落库） | S-01（子文档语义与三态判定）、D-01（A1 的 `emailStatus` 投影与管理页「邮箱状态」列；【R24 修订 R23 D99】待验证候选以脱敏值 `emailPendingMasked` 同行出现） |
| EP-IDENT-04【R25】 | 配置生效来源 `source`（R20 归档时名为「注册开关生效来源」） | `env` / `admin` | `server/lib/authPolicy.js:11-23`（注册开关）；【R25】规划落点 `server/lib/mailSettings.js`（发信服务配置） | D-02（注册开关读取/写入响应与 D-01 A10 `registration.source`，既有消费）；【R25】P-06（发信服务配置三端点响应的 `source`——后台配置优先、服务器环境变量兜底，同构复用）、D-01（A10 `mail.source` 只读展示） |
| EP-MAIL-02【R25】 | 发信服务加密方式 `mailSecurity` | `starttls` / `ssl`（两项、不含「不加密」——D190 已于 2026-12-21 确认；总册 §3.9） | enum-pool.md v1.7 §3.9（规划落点 `server/lib/mailSettings.js`；写入器校验器在 `server/lib/auditLog.js`） | P-06（MAIL-SET-SAVE 入参、读取响应 `settings.security`、投递传输参数）、P-04（`mail_settings_updated.detail.security` 校验器） |
| EP-MAIL-03【R25】 | 发信服务未配置原因类别 `mailSettingsIssue` | `host` / `from` / `link_base` / `password` | enum-pool.md v1.7 §3.9（规划落点 `server/lib/mailSettings.js`；只读派生、不落库） | P-06（MAIL-SET-CURRENT / SAVE / CLEAR 响应的 `missing`）、D-01（A10 `mail.missing` 只读展示） |
| EP-BRAND-02【R26】 | 官网形态开关取值 `siteMode` | `site` / `app`（默认 `site`；总册 §3.10） | enum-pool.md v1.8 §3.10（规划落点 `server/lib/siteBranding.js`；写入校验器在 `server/lib/auditLog.js`） | P-08（品牌配置单例 `siteMode` 字段的存储与保存校验、BRANDING 响应、审计 `detail.mode` 校验器）、P-07（本进程托管页面时的根路径形态判定——取值的作用语义归 P-07，D227/D237） |
| EP-IDENT-13【R27】 | 登录方式 `loginMethod` | `password` / `passkey` | enum-pool.md v1.9 §3.1（规划落点 `server/lib/auditLog.js` 的写入器校验器） | S-01（`login_succeeded` 的写入点——口令登录与免密通行密钥登录）、P-04（`login_succeeded.detail.method` 校验与本人视图读出；R27 之前的存量事件没有这个键） |
| EP-IDENT-14【R27】 | 通行密钥登录路径 `passkeyLoginPath` | `passwordless` / `second_factor` | 同上 | S-01（`passkey_login_succeeded` 的写入点）、P-04（`detail.path` 校验） |
| EP-AUDIT-04【R27】 | 通行密钥登录失败原因 `passkeyFailureReason` | `verification_failed` / `counter_regression` / `account_disabled` | 同上（§3.7） | S-01（`passkey_login_failed` 的写入点）、P-04（`detail.reason` 校验器按事件类型收窄——与 EP-AUDIT-03 各管一种事件） |

## 4. 消费矩阵（模块 × 枚举编号）

| 模块 | 引用编号 |
|------|---------|
| C-01 | EP-TIMER-01/02/03/04/06/07、EP-SESSION-01/10、EP-CONFIG-01/04、EP-I18N-01 |
| C-02 | EP-SESSION-01/02/03/04/05/06/07/08/09/10/11、EP-TIMER-01/02/03/04/06、EP-CONFIG-01 |
| S-01 | EP-IDENT-01/02/03；【R20】EP-IDENT-05~09、EP-AUDIT-01/02/03、EP-PROTECT-03、EP-I18N-01（隐私说明语言）；【R23】EP-IDENT-10/11、EP-AUDIT-01（找回与邮箱事件）、EP-PROTECT-01/05、EP-I18N-01（邮件语言）；【R24】EP-IDENT-11 扩值（register）、EP-PROTECT-05（registerEmail）、EP-MAIL-01、EP-I18N-01（模板语言）、EP-IDENT-12（三态判定语义源）；【R27】EP-IDENT-13 / EP-IDENT-14（登录方式与通行密钥登录路径——审计 detail 写入）、EP-AUDIT-01（通行密钥五事件）、EP-AUDIT-04（通行密钥登录失败原因）、EP-PROTECT-05（passkeyAnonymous、passkeyAttempt） |
| S-02 | EP-TIMER-01、EP-CONFIG-01/02/03/04/05、EP-I18N-01 |
| S-03 | EP-IDENT-01、EP-TIMER-01、EP-CONFIG-06/07；【R20】EP-AUDIT-01 |
| S-04 | EP-TIMER-01/02/04/06（记录侧复用）、EP-PROTECT-02、EP-CONFIG-01 |
| D-01 | EP-IDENT-01/03；【R20】EP-AUDIT-01、EP-IDENT-06；【R23】EP-IDENT-10、EP-AUDIT-01（password_reset_issued）；【R24】EP-IDENT-12（A1 emailStatus 投影）、EP-AUDIT-01（总览只读展示）；【R25】EP-IDENT-04、EP-MAIL-03（A10 `mail` 状态对象只读展示）、EP-AUDIT-01（发信服务配置两事件经首页只读展示）；【R27】EP-AUDIT-01（`totp_reset` 不变——A7 重置同时清空通行密钥） |
| D-02 | EP-IDENT-02、EP-CONFIG-01/05；【R20】EP-AUDIT-01；EP-IDENT-04（注册开关来源，既有消费——【R25】起入本册） |
| P-01 | EP-SESSION-01/02/03/04、EP-PROTECT-01（display 窗口） |
| P-02 | EP-PROTECT-01/02；【R20】EP-PROTECT-03；【R23】EP-PROTECT-05；【R27】EP-PROTECT-05（passkeyAnonymous、passkeyAttempt 两个限流器） |
| P-04【R20】 | EP-AUDIT-01/02/03、EP-IDENT-01（角色变更的前后值）、EP-PROTECT-04；【R23】EP-IDENT-10/11（detail 校验器）；【R24】EP-IDENT-11 扩值（register）、EP-MAIL-01/EP-I18N-01（邮件模板事件 detail 校验）；【R25】EP-MAIL-02（发信服务配置事件 `detail.security` 校验）；【R26】EP-BRAND-02（站点品牌事件 `detail.mode` 校验）；【R27】EP-IDENT-13 / EP-IDENT-14 / EP-AUDIT-04（通行密钥相关事件的 detail 校验） |
| P-05【R21】 | EP-ANN-01/02、EP-AUDIT-01（公告三事件） |
| P-06【R24】 | EP-MAIL-01（模板类型封闭集合）、EP-I18N-01（模板语言）、EP-AUDIT-01（模板保存与恢复默认两事件；【R24 追加】测试发送事件 `mail_test_sent`）；【R25】EP-MAIL-02（加密方式）、EP-MAIL-03（未配置原因类别）、EP-IDENT-04（配置来源，复用）、EP-AUDIT-01（发信服务配置保存与清除两事件） |
| P-07【R26】 | EP-BRAND-02（siteMode 生效值消费——形态判定；存储与校验在 P-08） |
| P-08【R26】 | EP-BRAND-02（siteMode 存储与校验、审计 detail.mode 校验器）、EP-AUDIT-01（站点品牌保存与恢复默认两事件）——EP-BRAND-01（配置来源三值）为单模块枚举，只在总册 |

## 5. 已知口径差异（如实登记，不判错）

1. **数字模式兼容面不一致**：配置存储兼容遗留数字仅 `0→single`、`1→double`，数字 `2` 不被服务端接受（`server/lib/configDocs.js:22-29`）；客户端内存映射 `MODE_STRING` 齐备 `2:'free'`（`src/timer/engine.js:19`）。新接口一律传字符串三值。
2. **告警节点两套取值集**：本地节点四值（含 `handover`，`src/services/soundPrefs.js:7,25`）与 wire 试音两档 `warn30`/`end`（`server/lib/timerSessions.js:15`）语义对齐但集合不同，引用时注意区分场景（本地试音 vs 遥控转发）。
3. **会话角色无 wire 枚举**：host/remote/display 是架构角色约定（角色记忆键 + 路由职责划分），服务端没有单一 role 字段承载；signal 帧中的 `host`/`remote`（`server/lib/timerSessions.js:280`）是该约定唯一的线上投影。

## 更新记录

| 版本 | 日期 | 更新说明 |
|------|------|---------|
| v1.8 | 2026-12-25 | 【R27】（设计稿、未实现）：EP-AUDIT-01 取值 35 → **40**（S-01 通行密钥五事件 `passkey_login_succeeded` / `passkey_login_failed` / `passkey_added` / `passkey_removed` / `passkey_renamed`，随总册 v1.9；`login_succeeded` 增 `method`）；新入本册三组跨模块枚举——EP-IDENT-13（登录方式 `password` / `passkey`：S-01 写入 + P-04 校验两方）、EP-IDENT-14（通行密钥登录路径 `passwordless` / `second_factor`：同两方）、EP-AUDIT-04（通行密钥登录失败原因：同两方；EP-PROTECT-06 通行密钥参数为 S-01 单模块条目，只在总册）；消费矩阵更新 S-01 / D-01 / P-02 / P-04 四行 |
| v1.7 | 2026-12-21 | 【R26】（设计稿、未实现）：EP-AUDIT-01 取值 33 → **35**（P-08 站点品牌保存与恢复默认两事件 `site_branding_updated` / `site_branding_cleared`，随总册 v1.8）；新入本册一组跨模块枚举——EP-BRAND-02（官网形态开关取值 `site`/`app`：P-08 存储与保存校验 + P-07 形态判定两方；EP-BRAND-01 配置来源三值为 P-08 单模块枚举，只在总册）；消费矩阵更新 P-04 行并新增 P-07/P-08 两行 |
| v1.6 | 2026-12-21 | 【D190 已确认（负责人补充裁定 2026-12-21，就地，版本号不变）】EP-MAIL-02 取值集合确认为两项 `starttls` / `ssl`、不含「不加密」；§3 该行注记改为已确认，取值与消费矩阵不变 |
| v1.6 | 2026-12-20 | R25（设计稿、未实现）：EP-AUDIT-01 取值 31 → **33**（P-06 发信服务配置保存与清除两事件 `mail_settings_updated` / `mail_settings_cleared`，随总册 v1.7）；新入本册三组跨模块枚举——EP-IDENT-04（配置生效来源 `env`/`admin`：D-02 注册开关既有消费 + P-06 发信服务配置复用 + D-01 A10 只读展示）、EP-MAIL-02（发信服务加密方式：P-06 入参与投递 + P-04 detail 校验；取值集合于 2026-12-21 确认为两项、不含「不加密」，D190）、EP-MAIL-03（发信服务未配置原因类别：P-06 响应 + D-01 A10 只读展示）；消费矩阵更新 D-01/D-02/P-04/P-06 四行 |
| v1.5 | 2026-12-20 | R24 追加需求（D160~D163）：EP-AUDIT-01 取值 30 → 31（P-06 MAIL-TEST 增测试发送事件 `mail_test_sent`，随总册 v1.6），消费方 P-06 行同步（§4 消费矩阵）；其余枚举零变化 |
| v1.4 | 2026-12-19 | R24：EP-AUDIT-01 取值 28 → 30（邮件模板保存与恢复默认两事件），消费方增 P-06；新增 EP-IDENT-12（邮箱状态，跨 S-01/D-01 两方——S-01 语义源、D-01 A1 投影消费，【R24 修订 R23 D99】候选脱敏值进管理面）；EP-I18N-01 增「邮件模板语言」消费方（P-06 六键标识的语言位，复用不另设枚举）；EP-IDENT-11 扩值 `register`（S-01/P-04 两方，随总册引用）；消费矩阵更新 S-01/D-01/P-04 三行并新增 P-06 一行 |
| v1.3 | 2026-12-19 | R23：EP-AUDIT-01 取值 23 → 28（找回与邮箱五事件），消费方增 S-01/D-01 的新事件；新增 EP-IDENT-10（密码重置通道，跨 S-01/D-01/P-04/脚本四方）；EP-I18N-01 增「邮件语言」消费方（回退 en）；消费矩阵更新 S-01/D-01/P-02/P-04 四行（EP-IDENT-11 为 S-01/P-04 两方，随总册引用） |
| v1.2 | 2026-12-19 | R21：EP-AUDIT-01 取值 20 → 23（公告发布/修改/撤下三事件），消费方增 P-05；消费矩阵新增 P-05 一行（EP-ANN-01/02 为 P-05 单模块枚举，只在总册，不入本册 §3） |
| v1.1 | 2026-11-24 | R20：新增三组跨模块枚举（EP-AUDIT-01 审计事件类型、EP-AUDIT-02 审计结果、EP-IDENT-06 两步验证渠道）；EP-I18N-01 增加隐私说明语言这一消费方；消费矩阵补 S-01、S-03、D-01、D-02、P-02 的新引用并新增 P-04 一行 |
| v1.0 | 2026-11-11 | 初始生成：从枚举池挑选 13 组跨模块枚举，给出权威定义、消费矩阵与 3 条口径差异登记 |
