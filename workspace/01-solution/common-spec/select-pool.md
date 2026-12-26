# 选择池（select-pool）

| 属性 | 值 |
|------|-----|
| 版本 | v2.0 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-25 |
| 上游 | enum-pool.md v1.9（业务枚举）；本册只登记**下拉/选择器类可选项**（id + 三语标签 + 消费组件） |

## 1. 文档定位

| 定位 | 说明 |
|------|------|
| 本文档做什么 | 汇总 UI 下拉框/选择器/调色板的选项集：选项 id、三语显示文案来源、消费组件、数据落点，供 D3/D4 界面与接口设计引用 |
| 本文档不做什么 | 不登记纯业务状态枚举（见 enum-pool.md）；不定义新选项 |
| 文案规则 | 选项 id 与翻译解耦——id 是稳定 wire 值，文案一律走 i18n 词条（`src/locales/{en,zh-Hans,fr-CA}.json`） |

## 2. 选择池清单

### SP-01 铃声方案（soundOption）

| id | zh-Hans | en | fr-CA | 来源 |
|----|---------|----|----|------|
| `split` | 提示铃 | Alert bell | Cloche d’alerte | 选项集 `src/services/soundPrefs.js:9-14`（SOUND_OPTIONS，含音频资源 import `:1-4`） |
| `notify` | 长鸣 | Long beep | Bip long | 同上 |
| `timeup` | 单响铃 | Single ding | Ding simple | 同上 |
| `chime` | 双音铃 | Two-tone chime | Carillon | 同上 |

- **文案来源**：`src/locales/zh-Hans.json:183-188`、`src/locales/en.json:183-188`、`src/locales/fr-CA.json:183-188`（`soundOption` 词条组）。
- **消费组件**：`src/components/SoundSettingsPanel.jsx`（每告警节点一行：方案下拉 + 音量 + 试听）。
- **落点**：本设备偏好 `localStorage['timer.soundPrefs']`（`src/services/soundPrefs.js:35`），按节点 `{ sound, volume }`；每节点缺省方案 `split/timeup/notify`（`DEFAULT_SOUND_PREFS` `soundPrefs.js:16-20`）；不随会话/模板同步。非法 id 加载时回落缺省（`soundPrefs.js:61-68`）。

### SP-02 告警节点行（节点 × 方案 × 音量矩阵的选择维度）

| 节点 id | 语义 | 缺省方案 | 来源 |
|---------|------|---------|------|
| `warn30` | 30 秒提醒 | `split` | `ALERT_NODES` `src/services/soundPrefs.js:7`；缺省 `:16-20` |
| `timeUp` | 时间到 | `timeup` | 同上 |
| `mustStop` | 必须停 | `notify` | 同上 |

- 音量滑杆：整数 0–100，越界钳制（`soundPrefs.js:67`）。
- 试听走 `previewSound(soundId, volume)`（`soundPrefs.js:129-134`）；30s 节点试音附带 27–30s 闪烁预览（引擎 `blinkOverride` `src/timer/engine.js:340-357,409-417`）。

### SP-03 TTS 节点开关（ttsNodes）

| 节点 id | 语义 | 缺省开关 | 来源 |
|---------|------|---------|------|
| `warn30` | 30 秒提醒播报 | 开 | `TTS_NODES` `src/services/soundPrefs.js:25`；`DEFAULT_TTS_PREFS` `:27-33` |
| `timeUp` | （某队）时间到播报 | 开 | 同上 |
| `mustStop` | （某队）必须停播报 | 开 | 同上 |
| `handover` | 自由辩论交棒播报 | 开 | 同上（仅 TTS，无铃声） |

- 总开关 `enabled` 缺省**关**（人工主持优先，`soundPrefs.js:22-24` 注释）；文案 `ttsTitle/ttsDesc` 见 `src/locales/fr-CA.json:189-190`（三语同组）。
- 播报语种随界面语言（EP-I18N-01），语音匹配档 exact/family/fallback（`src/services/speech.js:83-103`）。

### SP-04 计时模式选项（stageMode picker）

| id | 语义 | 图标 | 来源 |
|----|------|------|------|
| `single`（UI 数值 0） | 单计时 | TimerRounded | 数值枚举 `src/schema/TimerSetting.jsx:1-5`；图标 `src/components/StageIcon.jsx:34-41` |
| `double`（UI 数值 1） | 双计时 | CompareArrowsRounded | 同上 |
| `free`（UI 数值 2） | 自由辩论 | ForumRounded | 同上 |

- 消费组件：模板编辑（`src/DebateSetting.jsx` 阶段行模式选择，落库 `timerSettings[stageId]`）；服务端接受字符串三值 + 遗留数字 0/1（EP-TIMER-01 口径差异①）。

### SP-05 PID 图标（stagePid.icon）

18 个注册 id：`train` `mic` `volume` `question_answer` `reply` `forum` `summarize` `pause` `flag` `timer` `compare_arrows` `bell` `gavel` `school` `groups` `trophy` `record_voice_over` `schedule`——注册表 `src/config/pidIcons.js:27-48`（PID_ICONS/PID_ICON_IDS，append-only `:5-6`）；网格选择器与计时页 PID 时间线共用（`pidIcons.js:2-4` 注释）。

- 哨兵 `auto` = 交由阶段语义/模式回退（`pidIconElement` 对 `auto` 返回 null，`pidIcons.js:69-74`；服务端剥离 `auto` 不落库 `server/lib/configDocs.js:156-163`）。
- 落点：`stagePid[stageId].icon`（格式校验 `/^[a-z0-9_]{1,32}$/` `server/lib/configDocs.js:16,157`）。

### SP-06 当前站 marker（pidOptions.marker）

8 个子集 id：`train` `mic` `volume` `bell` `flag` `timer` `trophy` `record_voice_over`——`src/config/pidIcons.js:57-59`（MARKER_IDS，模板级选择器专用）。

- 落点：`pidOptions.marker`（`server/lib/configDocs.js:115-122`）。

### SP-07 线路颜色（pidOptions.lineColor）

| # | 色值 | 来源 |
|---|------|------|
| 1 | `#1e3a5f`（缺省 DEFAULT_LINE_COLOR） | 调色板 `src/config/pidIcons.js:62-66`；服务端白名单 `server/lib/configDocs.js:18-20` |
| 2 | `#c62828` | 同上 |
| 3 | `#2e7d32` | 同上 |
| 4 | `#ef6c00` | 同上 |
| 5 | `#6a1b9a` | 同上 |
| 6 | `#00695c` | 同上 |
| 7 | `#455a64` | 同上 |

- 白名单外一律 400（`configDocs.js:123-130`）。

### SP-08 PID 站点类型（station）

| id | zh 文案键 | 来源 |
|----|----------|------|
| `auto` | `settings.pidStation_auto` | 白名单 `server/lib/configDocs.js:17`；选择器 `src/DebateSetting.jsx:1326-1338`（选 auto 落空串，服务端剥离） |
| `interchange` | `settings.pidStation_interchange` | 同上 |
| `normal` | `settings.pidStation_normal` | 同上 |

### SP-09 界面语言切换（language switcher）

| id | 语言 | 来源 |
|----|------|------|
| `en` | English | `src/i18n.js:24-25`（supportedLngs/fallbackLng） |
| `fr-CA` | Français（加拿大） | `src/i18n.js:21` |
| `zh-Hans` | 简体中文 | `src/i18n.js:22` |

### SP-10 广场排序（sort）

| id | 语义 | 来源 |
|----|------|------|
| `updated` | 最近更新（缺省初值） | 服务端白名单 `server/routes/gallery.js:62-66`；UI 初值 `src/GalleryPage.jsx:53` |
| `copies` | 最多复制 | 同上 |

### SP-11 预置赛制导入（D-02 服务端脚本）

| 预置文件 | 模板名 | 来源 |
|----------|--------|------|
| `uomdc-standard.json` | UOMDC 标准赛制 | `server/scripts/presets/uomdc-standard.json:3`；导入脚本 `server/scripts/import-configurations.js` |
| `bp-sample.json` | 英国议会制 BP（样例） | `server/scripts/presets/bp-sample.json:3` |
| `oregon-sample.json` | 奥瑞冈制（样例） | `server/scripts/presets/oregon-sample.json:3` |

### SP-12 审计事件类型筛选（【R20】管理员后台「审计日志」卡）

| 维度 | 内容 |
|------|------|
| 选项 id | EP-AUDIT-01 的 40 个取值（【R21】增 3 个公告事件；【R23】增 5 个找回与邮箱事件；【R24】增 2 个邮件模板事件；【R24 追加】增 1 个测试发送事件；【R25】增 2 个发信服务配置事件；【R26】增 2 个站点品牌事件；【R27】增 5 个通行密钥事件），外加「全部」（不传 `type`） |
| 分组 id 与顺序 | `auth`（认证与两步验证）：`registered`、`login_succeeded`、`login_failed`、`totp_succeeded`、`totp_failed`、`recovery_code_used`、`totp_bound`、`totp_unbound`、`totp_reset`、【R27】`passkey_login_succeeded`、`passkey_login_failed`、`passkey_added`、`passkey_removed`、`passkey_renamed`（通行密钥五事件归本组，不另设分组）；`privacy`（隐私说明）：`privacy_consented`；`account`（账号治理）：`user_created`、`role_changed`、`status_changed`、`password_reset`、`user_deleted`；`content`（设置与内容）：`registration_setting_changed`、`gallery_published`、`gallery_unpublished`、`template_deleted_by_admin`；`announce`（站内公告）【R21】：`announce_published`、`announce_updated`、`announce_withdrawn`；`recovery`（找回与邮箱）【R23】：`password_reset_issued`、`password_reset_email_requested`、`password_reset_completed`、`email_bind_requested`、`email_bind_completed`；`mail`（邮件）【R24】：`mail_template_updated`、`mail_template_reset`、【R24 追加】`mail_test_sent`、【R25】`mail_settings_updated`、`mail_settings_cleared`；`brand`（站点品牌）【R26】：`site_branding_updated`、`site_branding_cleared`；`audit`（审计）：`audit_scrubbed` |
| 文案键 | `audit.event.<取值>`、`audit.eventGroup.<分组 id>`（三语，取值见 admin-page PageSpec v2.0 §4.6——【Gate 1 第 2 轮 I-4】版本引用由 v1.1 更正） |
| 消费组件 | admin-page PageSpec v2.0 §4.6 审计日志卡的「事件类型」下拉（单选）——【Gate 1 第 3 轮 W-4/I-4】版本引用由 v1.1 更正 |

- 选项 id 即 wire 值，文案走 i18n；下拉选项在前端以 EP-AUDIT-01 的常量镜像生成，不在服务端下发字典（本栈无字典接口，见 §3）。
- 【R24 回填（2026-12-20）】`mail` 分组与三事件的三语标签（取值与分组已登记如上；admin-page v2.0 §4.8 词条表为准）：`audit.event.mail_template_updated` = 修改邮件模板 / Mail template updated / Modèle de courriel modifié；`audit.event.mail_template_reset` = 恢复默认邮件模板 / Mail template restored to default / Modèle de courriel rétabli par défaut；`audit.eventGroup.mail` = 邮件 / Email / Courriel。【R24 追加】`audit.event.mail_test_sent` = 发送测试邮件 / Test email sent / Courriel de test envoyé。中文名与 enum-pool v1.6 §3.7 一致（该处事件中文名「恢复邮件模板默认」与词条动宾短句「恢复默认邮件模板」为同一事实的两种行文，以词条表为准）。
- 【R25 回填（2026-12-20，设计稿）】`mail` 分组增两个发信服务配置事件，三语标签（取值与分组已登记如上；admin-page PageSpec v3.0 词条表为准，已由 D4 落实、两处逐字一致）：`audit.event.mail_settings_updated` = 保存发信服务配置 / Mail service settings saved / Paramètres du service de courriel enregistrés；`audit.event.mail_settings_cleared` = 清除发信服务配置 / Mail service settings cleared / Paramètres du service de courriel effacés。分组标签沿用 `audit.eventGroup.mail` = 邮件 / Email / Courriel。两事件只有成功一种结果（保存被拒不写事件、清除无记录不写事件）——结果筛选的「失败」档不含它们（见 SP-13）。
- 【R26 回填（2026-12-21，设计稿）】新增 `brand` 分组（位于 `mail` 与 `audit` 之间）与两个站点品牌事件，三语标签设计稿（词条键与最终文案随 D4 定稿）：`audit.event.site_branding_updated` = 保存站点品牌配置 / Site branding saved / Paramètres de marque du site enregistrés；`audit.event.site_branding_cleared` = 恢复站点品牌默认 / Site branding restored to default / Marque du site rétablie par défaut；分组标签 `audit.eventGroup.brand` = 站点品牌 / Site branding / Marque du site。两事件只有成功一种结果（保存被拒不写事件、恢复默认无记录不写事件）——结果筛选的「失败」档不含它们（见 SP-13）。前端分组常量落点：`src/utils/auditView.js` 的 `AUDIT_EVENT_GROUPS` 增 `brand` 组（代码阶段）。
- 【R27 回填（2026-12-25，设计稿）】`auth` 分组增五个通行密钥事件，三语标签（词条键与最终文案已由 D4 定稿，与 admin-page PageSpec v4.1 §4.12 词条表逐字一致）：`audit.event.passkey_login_succeeded` = 通行密钥登录成功 / Passkey sign-in succeeded / Connexion par clé d’accès réussie；`audit.event.passkey_login_failed` = 通行密钥登录失败 / Passkey sign-in failed / Échec de la connexion par clé d’accès；`audit.event.passkey_added` = 添加通行密钥 / Passkey added / Clé d’accès ajoutée；`audit.event.passkey_removed` = 删除通行密钥 / Passkey removed / Clé d’accès supprimée；`audit.event.passkey_renamed` = 修改通行密钥名称 / Passkey renamed / Clé d’accès renommée。不新增分组，分组标签 `audit.eventGroup.auth` 不变。`passkey_login_failed` 有成功之外的失败侧（见 SP-13）；其余四事件恒为成功。

### SP-13 审计结果筛选（【R20】管理员后台「审计日志」卡）

| id | 语义 | 来源 |
|----|------|------|
| `success` | 只看成功事件 | EP-AUDIT-02 |
| `failure` | 只看失败事件（即登录失败与二次验证失败；【R24 追加】测试发送事件 `mail_test_sent` 失败侧也在此档——测试的预期输出；【R27】通行密钥登录失败 `passkey_login_failed` 也在失败档——添加、删除、改名三事件恒为成功，不在此档；【R25】发信服务配置两事件恒为成功，不在此档；【R26】站点品牌两事件恒为成功，不在此档） | 同上 |

- 「全部」为不传 `result`。与 SP-12 一样不单独建字典接口。

### SP-14 发信服务加密方式（【R25】后台「邮件」区域发信服务配置表单）

| id | zh-Hans | en | fr-CA | 来源 |
|----|---------|----|-------|------|
| `starttls` | STARTTLS（连上后加密，通常用 587 端口） | STARTTLS (encrypts after connecting, usually port 587) | STARTTLS (chiffrement après connexion, généralement le port 587) | EP-MAIL-02（enum-pool.md v1.7 §3.9）；P-06 API v1.2 §4.4.10 |
| `ssl` | SSL/TLS（一开始就加密，通常用 465 端口） | SSL/TLS (encrypted from the start, usually port 465) | SSL/TLS (chiffré dès la connexion, généralement le port 465) | 同上 |

- **选项即 wire 值**：id 取 EP-MAIL-02 的取值，直接作为 MAIL-SET-SAVE 的 `security` 字段提交；封闭集合，集合外 400。
- **消费组件**：后台「邮件」区域第一块「发信服务配置」表单的加密方式下拉（单选、必填）——交互规格见 admin-page PageSpec v3.0 §5.4（字段表「加密方式」行，FX-072）；表单默认值 587 端口对应 `starttls`。
- **标签已定稿**（v1.8，D4 设计决策 D219）：上表三语与 admin-page PageSpec v3.0 §5.4 词条表逐字一致，词条键 `admin.mail.settings.securityStarttls` / `admin.mail.settings.securitySsl`；只说明「什么时候加密、常配哪个端口」。
- **取值集合已确认**（P-06 PRD §13 D190；负责人补充裁定 2026-12-21）：两项 `starttls` / `ssl`，**不含「不加密」**——裁定 D166 列两项，澄清摘要的默认处理项不采纳；本表两行即全部选项。

## 3. 与枚举池的边界

| 池 | 收录范围 | 例 |
|----|---------|-----|
| enum-pool.md | 业务状态/流转/wire 校验枚举 | `stageMode`、`phase`、会话生命周期、限流窗口 |
| 本册 | UI 可选项目录（id + 文案 + 组件 + 落点） | 铃声方案、图标注册表、调色板、排序项 |
| 两册重叠 | 选择项的 id 本身也是业务枚举时，双册同编号引用 | SP-04 → EP-TIMER-01；SP-08 → EP-CONFIG-02；SP-07 → EP-CONFIG-04；SP-12 → EP-AUDIT-01；SP-13 → EP-AUDIT-02；【R25】SP-14 → EP-MAIL-02 |

## 更新记录

| 版本 | 日期 | 更新说明 |
|------|------|---------|
| v2.0 | 2026-12-25 | 【Gate 1 第 1 轮修订（就地，版本号不变；报告 05-reports/gate1-incremental-r27-passkey.md）】W-4②：SP-12 五个通行密钥事件标签与下方 v2.0 行里的法文「Clé d’accès」由直引号改为弯引号（U+2019），与 admin-page PageSpec v4.1 词条表、R27 设计说明 §5.3 及 `src/locales/fr-CA.json` 的现有写法一致（五个标签与 admin-page v4.1 §4.12 逐字比对相同）；两处「词条键与最终文案随 D4 定稿」改为已定稿并指向 admin-page PageSpec v4.1 §4.12。选项、取值与分组零变更 |
| v2.0 | 2026-12-25 | 【R27】（设计稿、未实现）：SP-12 选项随 EP-AUDIT-01 扩值 35 → **40**，`auth`（认证与两步验证）分组增 `passkey_login_succeeded`、`passkey_login_failed`、`passkey_added`、`passkey_removed`、`passkey_renamed` 五个通行密钥事件，三语标签设计稿（`audit.event.passkey_login_succeeded` = 通行密钥登录成功 / Passkey sign-in succeeded / Connexion par clé d’accès réussie；`audit.event.passkey_login_failed` = 通行密钥登录失败 / Passkey sign-in failed / Échec de la connexion par clé d’accès；`audit.event.passkey_added` = 添加通行密钥 / Passkey added / Clé d’accès ajoutée；`audit.event.passkey_removed` = 删除通行密钥 / Passkey removed / Clé d’accès supprimée；`audit.event.passkey_renamed` = 修改通行密钥名称 / Passkey renamed / Clé d’accès renommée；最终词条已由 D4 定稿——admin-page PageSpec v4.1 §4.12）；不新增分组、分组标签不变；SP-13 注记 `passkey_login_failed` 在失败档；§3 两册重叠映射不变（SP-12 → EP-AUDIT-01、SP-13 → EP-AUDIT-02） |
| v1.9 | 2026-12-21 | 【R26】（设计稿、未实现）：SP-12 选项随 EP-AUDIT-01 扩值 33 → **35**，新增 `brand`（站点品牌）分组（位于 `mail` 与 `audit` 之间）含 `site_branding_updated`、`site_branding_cleared` 两事件，三语标签设计稿（`audit.event.site_branding_updated` = 保存站点品牌配置 / Site branding saved / Paramètres de marque du site enregistrés；`audit.event.site_branding_cleared` = 恢复站点品牌默认 / Site branding restored to default / Marque du site rétablie par défaut；`audit.eventGroup.brand` = 站点品牌 / Site branding / Marque du site；最终词条随 D4 定稿）；SP-13 注记两事件恒成功、不在失败档；§3 两册重叠映射不变（SP-12 → EP-AUDIT-01、SP-13 → EP-AUDIT-02）。前端分组常量落点 `src/utils/auditView.js` 增 `brand` 组（代码阶段） |
| v1.8 | 2026-12-21 | 【D190 已确认（负责人补充裁定 2026-12-21，就地，版本号不变）】SP-14 取值集合确认为两项 `starttls` / `ssl`，**不含「不加密」**；SP-14 注记改为已确认，两行标签与词条键不变、不追加第三行 |
| v1.8 | 2026-12-21 | D4 定稿（设计稿、未实现）：SP-14 三语标签与 admin-page PageSpec v3.0 §5.4 词条表逐字对齐——`starttls` 中文「常用」改「通常用」、英文改 `encrypts after connecting`；`ssl` 中文「一连上就加密，常用」改「一开始就加密，通常用」；法语不变。词条键 `admin.mail.settings.securityStarttls` / `securitySsl`（D219）。SP-12 的 R25 回填词条已在 admin-page v3.0 落实（文字不变）。取值集合于 2026-12-21 确认为两项（D190，不含「不加密」） |
| v1.7 | 2026-12-20 | R25（设计稿、未实现）：SP-12 选项随 EP-AUDIT-01 扩值 31 → **33**，`mail` 分组增 `mail_settings_updated`、`mail_settings_cleared`（三语标签设计稿，词条表随 D4 定稿；分组说明由「邮件模板」更正为「邮件」）；SP-13 注记两新事件恒成功、不在失败档；新增 SP-14 发信服务加密方式下拉（EP-MAIL-02 两值的三语标签设计稿；取值集合于 2026-12-21 确认为两项、不含「不加密」，D190）；§3 两册重叠补 SP-12/SP-13/SP-14 三条既有与本轮映射 |
| v1.6 | 2026-12-20 | R24 追加需求（D160~D163）：SP-12 选项随 EP-AUDIT-01 扩值 30 → **31**，`mail` 分组增 `mail_test_sent`（文案键 `audit.event.mail_test_sent` 三语，标签随 admin-page 词条表） |
| v1.5 | 2026-12-20 | Gate 1 W-1 回填：SP-12 的 `mail` 分组补三语标签登记（mail_template_updated / mail_template_reset / eventGroup.mail 三键，admin-page v2.0 §4.8 词条表为准；取值与分组 v1.4 已登记，本次只补标签文字与其出处注记） |
| v1.4 | 2026-12-19 | R24：SP-12 选项随 EP-AUDIT-01 扩值 28 → 30，新增 `mail`（邮件模板）分组（`mail_template_updated`、`mail_template_reset`，文案键沿用 `audit.event.<取值>` 与 `audit.eventGroup.mail` 三语）；其余组未变 |
| v1.3 | 2026-12-19 | R23：SP-12 选项随 EP-AUDIT-01 扩值 23 → 28，新增 `recovery` 分组（`password_reset_issued`、`password_reset_email_requested`、`password_reset_completed`、`email_bind_requested`、`email_bind_completed`，文案键沿用 `audit.event.<取值>` 三语）；其余组未变 |
| v1.2 | 2026-12-19 | R21：SP-12 选项随 EP-AUDIT-01 扩值 20 → 23，新增 `announce` 分组（`announce_published`、`announce_updated`、`announce_withdrawn`，文案键沿用 `audit.event.<取值>` 三语）；其余组未变 |
| v1.1 | 2026-11-24 | R20：新增 SP-12 审计事件类型筛选、SP-13 审计结果筛选（选项 id 即 EP-AUDIT-01、EP-AUDIT-02 的 wire 值）；前 11 组未变 |
| v1.0 | 2026-11-11 | 初始生成：11 组选择池全部核对源文件（选项集/文案/消费组件/落点），三语标签逐一比对 locale 词条 |
