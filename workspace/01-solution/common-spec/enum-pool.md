# 枚举池（enum-pool）

| 属性 | 值 |
|------|-----|
| 版本 | v1.9 |
| 状态 | 稳定 |
| 最后更新 | 2026-12-25 |
| 生成方式 | v1.0 为逆向归档：以现有代码常量为准逐一核对（系统已上线）。v1.2 起新增前瞻设计的枚举，以【R20】标注；v1.3 起以【R21】标注；v1.4 起以【R23】标注，来源为设计文档与规划落点，代码阶段实现后回填代码行号；v1.7 起以【R25】标注（已发布（2026-12-21，PR #96），代码行号随发版回填）；v1.8 起以【R26】标注（已发布（2026-12-22，PR #97），代码行号随发版回填）；v1.9 起以【R27】标注（已发布（2026-12-26，PR #98），代码阶段实现后回填代码行号） |

## 1. 文档定位

| 定位 | 说明 |
|------|------|
| 本文档做什么 | 汇总系统全部业务枚举与常量池（取值、语义、来源文件），作为 D3 各 API 设计文档「3.4 公共规范 / 4.4 枚举定义」的唯一引用来源（design 分册 d3-api.md 机械自检项 M3：本章引用的枚举 code 均在枚举池中有定义且无重复） |
| 本文档不做什么 | 不修改现有取值。v1.0 只登记代码中已存在的枚举；自 v1.2 起，按「先入池再引用」的扩展规则（§2 第 4 条）登记本轮前瞻设计的新枚举 |
| 上游依据 | workspace/00-architecture/ 三文档（模块编码 C/S/D/P 以 AA 为准）；v1.0 取值以代码常量为唯一事实源；【R20】条目以对应 PRD/API 设计文档为事实源 |

**核对方法**：v1.0 的每个枚举条目均由归档阶段直接读取源文件核对（来源列给出 `文件:行号`），未在代码中找到的取值未登记。【R20】条目尚未实现，来源列给出设计文档的节号与规划的落点文件。

## 2. 编码规约

1. **wire 值为准**：枚举值登记的是线上传输字符串（如 `single`/`double`/`free`），UI 显示文案走 i18n（见 select-pool.md），两者不混用。
2. **服务端权威**：凡服务端有校验白名单（`new Set([...])`），以服务端集合为准；客户端常量与之不符时在条目内注明差异。
3. **单一登记**：同一枚举在池内只登记一次、编号唯一；跨模块复用关系在 common-enums.md 中给消费矩阵，不在本册重复展开。
4. **扩展规则**：新增枚举必须先入池再引用；图标类 id 追加不复用（`src/config/pidIcons.js:5` 注释约定 ids append-only）。

## 3. 枚举池清单

> 编号规则 `EP-<域>-<序号>`。域：IDENT 身份准入 / TIMER 计时引擎 / SESSION 会话同步 / CONFIG 模板配置 / PROTECT 限流配额 / I18N 多语言 / AUDIT 审计日志（【R20】新增域）。

### 3.1 身份与准入（EP-IDENT）

#### EP-IDENT-01 用户角色 `role`

| 取值 | 含义 | 来源 |
|------|------|------|
| `admin` | 管理员：跨 owner 访问、用户治理、注册开关、广场下架 | 注册赋值 `server/routes/auth.js:93`（首个注册用户即为 admin）；鉴权判断 `server/lib/authMiddleware.js:52`、`server/lib/authPolicy.js:26,36` |
| `user` | 注册用户（普通用户） | 注册赋值 `server/routes/auth.js:93`（非首用户） |

- 落库字段 `users.role`（`server/routes/admin.js:105` 按 `role:'admin'` 统计最后管理员守卫）；对外输出经 `publicUser()` 白名单 `server/lib/authPolicy.js:42-51`（仅 id/username/role）。
- 角色不可自选：注册时由系统按「是否首个用户」判定（`server/routes/auth.js:88-93`）；降级守卫「不能降级/禁用/删除最后一个管理员」见 `server/routes/admin.js:172-181,229`。

#### EP-IDENT-02 注册准入状态 `registrationOpen`

| 取值 | 含义 | 来源 |
|------|------|------|
| `true` | 开放公开注册 | 优先级判定 `server/lib/authPolicy.js:11-23`（isRegistrationOpen） |
| `false` | 关闭注册，注册页提示联系管理员 | 同上 |

- 解析优先级：首个用户短路 `true`（`authPolicy.js:14-16`）＞管理侧 app_settings 单文档（`_id='registration'`，`server/lib/authPolicy.js:4`；写入 `server/routes/admin.js:76-79`，`registrationOpen` 必须布尔）＞环境变量 `ALLOW_REGISTRATION` 回落（`parseAllowRegistration` 仅认 `'true'/'1'`，`server/lib/authPolicy.js:6-9`；读取 `server/routes/auth.js:50`、`server/routes/admin.js:46,94`）。
- 布尔语义枚举，非多值字符串；`GET /api/auth/status` 向匿名暴露当前开态（`server/routes/auth.js:56`）。

#### EP-IDENT-03 用户禁用态 `disabled`

| 取值 | 含义 | 来源 |
|------|------|------|
| `true` | 已禁用：不能登录 | 管理侧补丁 `server/routes/admin.js:167-176`；列表输出 `server/routes/admin.js:24` |
| `false`（缺省） | 正常 | 新建管理员默认 `server/routes/admin.js:143` |

- 守卫：不能禁用自己（`admin.js:168-170`）、不能禁用最后一个管理员（`admin.js:172-174`）；禁用/改密即吊销全部会话（`admin.js:202`）。

#### EP-IDENT-04 注册开关生效来源 `source`

| 取值 | 含义 | 来源 |
|------|------|------|
| `env` | app_settings 从未写过 registration 文档，当前值回落环境变量 ALLOW_REGISTRATION | 判定 `server/lib/authPolicy.js:11-23`（三参优先级）；读取 `server/routes/admin.js:49,58` |
| `admin` | 管理员已写入设置，DB 值胜出 | 写入 `server/routes/admin.js:71-86`；文档 `_id:'registration'`（`authPolicy.js:4`） |

- 消费：D-02 GET /settings/registration 的 `source` 字段、S-01 管理台来源展示；纯派生视图（由文档存在性推导），不落库。
- 【R25】复用：P-06 发信服务配置的来源 `source`（MAIL-SET-CURRENT / SAVE / CLEAR 响应，以及 D-01 A10 的 `mail.source`）取同一组值——`admin` = 生效配置整份取自后台保存的记录（`app_settings` 单例 `_id='mail_smtp'`），`env` = 没有后台记录时整份取服务器环境变量（`SMTP_*` 与 `PUBLIC_ORIGIN`）。两者是同一种「管理面单例优先、环境变量兜底」的派生视图，按 common-enums §2 规则 2 复用、不另设枚举（P-06 API v1.2 D192）。注意本枚举名中的「注册开关」是 R20 归档时的命名，取值与语义自此跨两处使用。

#### EP-IDENT-05 二次验证方式 `totpMethod`【R20】

| 取值 | 含义 | 来源 |
|------|------|------|
| `code` | 6 位动态口令（TOTP） | S-01 API v1.1 §4.4「TOTP-VERIFY」；规划落点 `server/lib/totp.js` |
| `recovery_code` | 一次性恢复码 | S-01 API v1.1 §4.4「TOTP-RECOVER」 |

- 消费：审计事件 `totp_failed` 的 `detail.method`，区分输错的是动态口令还是恢复码。登录时的这两种方式与绑定确认共用同一个按账号的尝试计数（EP-PROTECT-03）。

#### EP-IDENT-06 两步验证操作渠道 `totpChannel`【R20】

| 取值 | 含义 | 来源 |
|------|------|------|
| `self` | 用户本人在设置页发起 | S-01 API v1.1 §4.4「TOTP-SETUP」「TOTP-DISABLE」 |
| `forced_enrollment` | 管理员的强制绑定引导 | S-01 API v1.1 §3.5 |
| `admin` | 管理员重置他人账号 | D-01 API v1.1 A7 |
| `cli` | 服务器脚本重置 | `server/scripts/reset-totp.js`（规划） |

- 消费：审计事件 `totp_bound`（`self` 或 `forced_enrollment`）、`totp_unbound`（`self`）、`totp_reset`（`admin` 或 `cli`）的 `detail.channel`。

#### EP-IDENT-07 登录后待办步骤 `authGate`【R20】

| 取值 | 含义 | 来源 |
|------|------|------|
| `privacy_consent` | 尚未确认当前版本的隐私说明 | S-01 API v1.1 §3.5 |
| `totp_enroll` | 管理员账号尚未绑定两步验证（且服务已配置主密钥）；【R27 修订】自 R27 起为「管理员账号既没有开启口令验证器、也没有通行密钥，且两者至少一种可用」——标识不变、只改判定（S-01 API v1.5 §3.5，D306） | 同上 |

- 顺序固定：`privacy_consent` 先于 `totp_enroll`。登录响应与 `/me` 的 `pending` 数组、门控拒绝响应的 `gates` 数组都按这个顺序，每次请求按账号当前状态派生，不落库。

#### EP-IDENT-08 登录结果状态 `loginStatus`【R20】

| 取值 | 含义 | 来源 |
|------|------|------|
| `ok` | 会话已建立 | S-01 API v1.1 §4.4「LOGIN」 |
| `totp_required` | 需要二次验证；返回预登录凭据，未建立会话 | 同上 |

#### EP-IDENT-09 隐私说明同意渠道 `consentChannel`【R20】

| 取值 | 含义 | 来源 |
|------|------|------|
| `register` | 注册页勾选同意 | S-01 API v1.1 §4.4「REGISTER」 |
| `login_gate` | 登录后的确认页 | 同上「PRIVACY-CONSENT」 |

- 消费：审计事件 `privacy_consented` 的 `detail.channel`。两种渠道写入账号的同意记录结构相同（版本、时间）。

#### EP-IDENT-10 密码重置通道 `passwordResetChannel`【R23】

| 取值 | 含义 | 来源 |
|------|------|------|
| `admin` | 管理员签发一次性重置链接（转交给账号持有人） | D-01 API v1.2 A8；S-01 API v1.2 §4.1 |
| `email` | 已验证邮箱自助请求重置邮件 | S-01 API v1.2 PASSWORD-RESET-REQUEST |
| `script` | 服务器脚本直接重置口令（不经链接） | `server/scripts/reset-password.js`（规划） |

- 消费：`users.passwordReset.channel` 子文档**只取 `admin`/`email`**（签发通道，`script` 不经链接）；审计事件 `password_reset_completed.detail.channel` 三值都可能（完成时的实际途径）；`password_reset_issued.detail.channel` 恒为 `admin`。
- 与 EP-IDENT-06（两步验证渠道）是两套语义，不复用编号（common-enums §2 规则 3）。

#### EP-IDENT-11 邮箱绑定动作 `emailBindAction`【R23】【R24 扩值】

| 取值 | 含义 | 来源 |
|------|------|------|
| `bind` | 首次绑定（账号此前无已验证邮箱） | S-01 API v1.2 EMAIL-REQUEST-VERIFICATION |
| `change` | 更换（账号已有已验证邮箱，旧地址在验证完成前持续有效） | 同上 |
| `register`【R24】 | 注册时填写邮箱并发验证邮件（来源注明是注册；沿用既有两事件、不新增类型） | S-01 API v1.3 REGISTER（后台投递任务）/EMAIL-VERIFY（R24 D131/D147） |

- 消费：审计事件 `email_bind_requested`、`email_bind_completed` 的 `detail.action`；EMAIL-REQUEST-VERIFICATION 的响应 `data.action`（只取 `bind`/`change`——该接口没有注册来源）；EMAIL-VERIFY 的响应 `data.action` 三值都可能。

#### EP-IDENT-12 邮箱状态 `emailStatus`【R24】

| 取值 | 含义 | 来源 |
|------|------|------|
| `unbound` | 未绑定（email 与 emailPending 子文档均不存在） | D-01 API v1.3 A1 投影 |
| `pending` | 待验证（email 不存在且 emailPending 存在——候选地址未确认，不参与唯一性） | 同上 |
| `verified` | 已验证（email 子文档存在，存在即已验证） | 同上 |

- 消费：D-01 A1 的 `emailStatus` 字段（读出时由 S-01 的 `email`/`emailPending` 子文档派生，不落库）；管理页「邮箱状态」列（未绑定/待验证/已验证）。语义归属 S-01（子文档语义见 S-01 API v1.3 §4.1），投影消费方 D-01（DA-14，修订 R23 D99——候选地址以脱敏形式 `emailPendingMasked` 同行出现）。

#### EP-IDENT-13 登录方式 `loginMethod`【R27】

| 取值 | 含义 | 来源 |
|------|------|------|
| `password` | 口令登录（含「口令 + 动态口令 / 恢复码」与「口令 + 两步验证页的通行密钥」——第一因子都是口令） | S-01 API v1.5 §4.4（LOGIN、TOTP-VERIFY、TOTP-RECOVER、PASSKEY-VERIFY） |
| `passkey` | 免密通行密钥登录 | 同上（PASSKEY-LOGIN） |

- 消费：审计事件 `login_succeeded` 的 `detail.method`（自 R27 起写入；R27 之前写入的存量事件没有这个键，读出时不补值、界面按口令登录解读——P-04 API v1.7）。写入器校验器在 `server/lib/auditLog.js`（规划）。

#### EP-IDENT-14 通行密钥登录路径 `passkeyLoginPath`【R27】

| 取值 | 含义 | 来源 |
|------|------|------|
| `passwordless` | 免密登录——登录页选通行密钥，不输用户名与口令 | S-01 API v1.5 PASSKEY-LOGIN |
| `second_factor` | 两步验证页——口令通过后用通行密钥代替动态口令 | 同上（PASSKEY-VERIFY） |

- 消费：审计事件 `passkey_login_succeeded` 的 `detail.path`。

### 3.2 计时引擎（EP-TIMER）

#### EP-TIMER-01 阶段计时模式 `stageMode`（STAGE_MODES）

| 取值 | 含义 | 来源 |
|------|------|------|
| `single` | 单计时：一面时钟，双侧镜像 | 服务端白名单 `server/lib/timerSessions.js:3`；`server/lib/matchLogs.js:1` |
| `double` | 双计时：正反方各自计时 | 同上 |
| `free` | 自由辩论：共用总时长，一方停止自动交棒 | 同上 |

- 配置存储兼容表 `TIMER_SETTING_VALUES`：`single/double/free` 之外接受遗留数字 `0→single`、`1→double`（**数字 `2` 服务端不接受**，`free` 必须传字符串）——`server/lib/configDocs.js:22-29`（normalizeTimerSettings）。
- 客户端 UI 数值枚举 `TimerSetting`：`single:0 / double:1 / free:2`（`src/schema/TimerSetting.jsx:1-5`）；内存数值→wire 映射 `MODE_STRING` 含 `2:'free'`（`src/timer/engine.js:19`）。
- 归一化缺省：快照/会话中非法值回落 `double`（`server/lib/timerSessions.js:50-52`）；记录导出聚合按三值计数 `server/routes/gallery.js:8-19`。

#### EP-TIMER-02 侧时钟阶段 `phase`（TIMER_PHASES，计时状态机）

| 取值 | 含义 | 来源 |
|------|------|------|
| `running` | 计时中 | 服务端白名单 `server/lib/timerSessions.js:5`；客户端常量 `PHASE_RUNNING` `src/timer/engine.js:14` |
| `grace` | 超时宽限：收尾倒计时中 | `server/lib/timerSessions.js:5`；`PHASE_GRACE` `src/timer/engine.js:15` |
| `locked` | 锁定：时间（含宽限）耗尽 | `server/lib/timerSessions.js:5`；`PHASE_LOCKED` `src/timer/engine.js:16` |

- **状态机**（`src/timer/engine.js:9-11` 文件头注释 + `handleTimeUp` `engine.js:99-123`）：`running →（时间到且宽限>0）→ grace →（宽限耗尽）→ locked`；`running →（时间到且无宽限）→ locked`。锁定态再按「启动」重响必须停铃不复活（`startTransition` `engine.js:225-244`）；宽限态再按「启动」重启宽限窗口。
- **wire 不变式**：`grace ⇔ graceMs>0`，`running/locked` 必须无剩余宽限（`server/lib/timerSessions.js:348-360` readPhase）；快照缺相位时显示端按剩余秒≤0 推导 `locked` 兼容 pre-v2（`src/timer/snapshotCodec.js:86-101`）。
- 双方独立携带（`phaseAff`/`phaseNeg`）；single 模式服务端强制 neg 镜像 aff（`server/lib/timerSessions.js:379-385`）。

#### EP-TIMER-03 发言方 `activeSide`（ACTIVE_SIDES）

| 取值 | 含义 | 来源 |
|------|------|------|
| `aff` | 正方持麦（仅 free 模式） | 服务端白名单 `server/lib/timerSessions.js:4`；free 校验 `server/lib/timerSessions.js:387-389` |
| `neg` | 反方持麦（仅 free 模式） | 同上 |
| `none` | 无持麦（single/double 恒为 none） | single/double 强制归一 `server/lib/timerSessions.js:379-386`；选择器 `src/timer/engine.js:425-433` |

#### EP-TIMER-04 引擎侧键 `side`（SIDES）

| 取值 | 含义 | 来源 |
|------|------|------|
| `single` | 单计时时钟（引擎内部三槽之一） | `src/timer/engine.js:21`（SIDES） |
| `aff` | 正方时钟 | 同上 |
| `neg` | 反方时钟 | 同上 |

- 遥控指令侧白名单 `COMMAND_SIDES` = `single/aff/neg`（`server/lib/timerSessions.js:16`）。
- 记录/队名只认对阵两侧 `aff/neg`：`server/lib/configDocs.js:90`（normalizeTeamNames）、`server/lib/matchLogs.js:60`（teamNames）、超时计数键 `overrunAff`/`overrunNeg`（事件大写映射 `src/timer/engine.js:83-85`；累计 `src/timer/matchCapture.js:71-85`；校验 `server/lib/matchLogs.js:101-102`）。

#### EP-TIMER-05 引擎事件类型 `events[].type`

| 取值 | 载荷 | 含义 | 来源 |
|------|------|------|------|
| `sound` | `{ node }` | 铃声节点触发 | 事件工厂 `src/timer/engine.js:70-72` |
| `voice` | `{ node, side? }` | TTS 播报（side 指明报哪一队） | `src/timer/engine.js:74-80` |
| `overrun` | `{ side: 'Aff'\|'Neg' }` | 超时（必须停）计数 +1（大写对齐采集键） | `src/timer/engine.js:82-85` |

- 事件由 reducer 产出、组装钩子消费后清空（`CONSUME_EVENTS` `src/timer/engine.js:396-397`）；节点取值见 EP-TIMER-06。

#### EP-TIMER-06 告警节点 `node`（ALERT_NODES / SOUND_CHECK_KINDS）

| 取值 | 含义 | 来源 |
|------|------|------|
| `warn30` | 30 秒提醒（剩余 30s 触发，闪烁窗口 27–30s） | 客户端 `ALERT_NODES` `src/services/soundPrefs.js:7`；触发点 `src/timer/engine.js:138-140`；闪烁窗口常量 `BLINK_WINDOW_HIGH=30/LOW=27` `src/timer/engine.js:23-24,409-417` |
| `timeUp` | 时间到（进入宽限时响） | `src/services/soundPrefs.js:7`；触发 `src/timer/engine.js:114` |
| `mustStop` | 必须停（无宽限直接锁定，或宽限耗尽） | `src/services/soundPrefs.js:7`；触发 `src/timer/engine.js:117,160-165,228` |
| `handover` | （仅 TTS）自由辩论交棒播报 | `TTS_NODES` `src/services/soundPrefs.js:25`；触发 `src/timer/engine.js:120,214` |

- wire 侧试音种类 `SOUND_CHECK_KINDS` 只保留两档：`warn30` / `end`（`end` 在引擎展开为 mustStop 语义）——`server/lib/timerSessions.js:15`；本地试音分支 `src/timer/engine.js:340-371`（SOUND_CHECK kind）。
- 铃声/音量按节点为本设备偏好（select-pool.md SP-01/SP-02），偏好不随会话同步。

#### EP-TIMER-07 自动推进秒数 `advance`

| 常量 | 值 | 含义 | 来源 |
|------|-----|------|------|
| 自动推进倒计时 | `3` 秒 | 阶段彻底结束（双侧/单侧 locked）后武装倒计时，归零推进下一阶段；任意手动输入取消 | 武装条件 `src/timer/useDebateTimer.js:469-480`（`SET_ADVANCE value:3` 于 `:478`）；递减/归零推进 `src/timer/engine.js:317-324`（`useDebateTimer.js:368-374`）；「彻底结束」选择器 `src/timer/engine.js:445-451` |

- 武装前置条件（`src/timer/useDebateTimer.js:471-475`）：非跟随端（`!following`）＋非末阶段（`!isLast`）＋无侧在宽限（`!anyInGrace`）＋阶段彻底结束（`isStageFullyEnded`）＋该阶段模板开关 `stageAutoAdvance[stageId]` 为真（逐阶段布尔旗标，服务端校验 `server/lib/configDocs.js:198-202`）。

### 3.3 会话与同步（EP-SESSION）

#### EP-SESSION-01 会话角色（host / remote / display）

| 取值 | 含义 | 来源 |
|------|------|------|
| `host` | 计时主机：开启会话、上报快照、接收遥控指令；P2P 应答方 | 角色记忆 `timer.session.selfHost` `src/timer/useTimerSessionSync.js:11-13`；signal 目标白名单 `'host'` `server/lib/timerSessions.js:280`；owner 流接收 `sse.sendToOwner` `server/lib/timerSessions.js:267-268` |
| `remote` | 瘦遥控器：配对接入（4 位码）、发指令；P2P 发起方 | 角色记忆 `timer.session.lastRemote` `src/timer/useTimerSessionSync.js:16-18`；配对路由 `server/routes/pairing.js:11-27`；DataChannel 名 `'remote'` `src/timer/rtcChannel.js:30` |
| `display` | 大屏：只读跟随，`/api/display/:token/stream` 订阅 | `server/routes/display.js:19-44`；客户端 `isDisplay` 分支 `src/timer/useTimerSessionSync.js:574,775` |

- host/remote 为同一 owner 内的授权角色（配对码 owner-scoped `server/lib/timerSessions.js:299-313`）；display 仅凭 shareToken 匿名可见（`isShareVisible` `server/lib/configDocs.js:284-286`）。

#### EP-SESSION-02 快照通道 SSE 事件名 `event`

| 取值 | 通道 | 含义 | 来源 |
|------|------|------|------|
| `state` | display 流（token 作用域） | 计时快照（含回放：连入即重放当前快照） | 发送 `server/lib/timerSessions.js:88`；重放 `server/routes/display.js:35-39` |
| `session` | display 流 | 会话生命周期（type/reason，见 EP-SESSION-03/04） | `server/lib/timerSessions.js:80-85` |
| `command` | display 流 + owner 流 | 遥控指令帧 | `server/lib/timerSessions.js:267-268` |
| `signal` | display 流 + owner 流 | WebRTC 信令中继帧（不解释载荷） | `server/lib/timerSessions.js:293-294` |
| `change` | owner 流（admin 广播全部） | 模板/用户/公开性变更通知 | 广播实现 `server/lib/sseHub.js:17-34`（帧名固定 `event: change`）；调用点 `server/routes/configurations.js:117,147,203,209,362`、`server/routes/admin.js:236,275` |

#### EP-SESSION-03 会话生命周期 `session.type`

| 取值 | 含义 | 来源 |
|------|------|------|
| `started` | 会话开启 | `server/lib/timerSessions.js:155`（emitSession） |
| `ended` | 会话结束（主动关闭/被顶替/共享关闭） | `server/lib/timerSessions.js:124,222`；客户端处理 `src/timer/useTimerSessionSync.js:832` |
| `expired` | 心跳超时惰性过期 | `server/lib/timerSessions.js:105-107`（lazy expiry，无定时器） |

#### EP-SESSION-04 会话结束原因 `session.reason`

| 取值 | 含义 | 来源 |
|------|------|------|
| `superseded` | 同 token 新会话顶替旧会话 | `server/lib/timerSessions.js:124` |
| `heartbeat_timeout` | 超过心跳窗口（默认 30s）未见上报 | `server/lib/timerSessions.js:105-106`（`heartbeatTimeoutMs=30000` `:75`） |
| `closed_by_operator` | 操作员主动结束（DELETE 会话的缺省原因） | `server/lib/timerSessions.js:217`；触发 `server/routes/configurations.js:337` |
| `share_disabled` | 关闭共享开关连带结束会话 | `server/routes/configurations.js:219` |

#### EP-SESSION-05 会话冲突码 `error.code`

| 取值 | 含义 | 来源 |
|------|------|------|
| `session_taken` | 上报携带的 sessionId 与现存会话不一致（另一控制端已占位）→ HTTP 409，客户端让位 | 主权检查 D29 `server/lib/timerSessions.js:166-178` |

#### EP-SESSION-06 遥控指令类型 `command.type`（COMMAND_TYPES）

| 取值 | 附加字段 | 含义 | 来源 |
|------|---------|------|------|
| `start` | `side` | 启动指定侧 | 白名单 `server/lib/timerSessions.js:14`；侧校验 `:250-256` |
| `stop` | `side` | 停止指定侧 | 同上 |
| `reset` | `side` | 重置指定侧 | 同上 |
| `toggle` | `side` | 一键启停（遥控布局单键换手） | 同上（注释 `:9-13`） |
| `applyStage` | `stageId` | 切换到会话模板内的阶段 | `server/lib/timerSessions.js:239-244`（stageId 必须在会话阶段集内） |
| `soundCheck` | `kind`（EP-TIMER-06 wire 两档） | 铃声试音在主机（会场音箱）播放 | `server/lib/timerSessions.js:245-249` |

- 指令帧附加 `commandSeq`（会话内单调递增）与 `at`（epoch ms）：`server/lib/timerSessions.js:262-264`；指令为即时转发 + 离线缓冲（`pendingCommands`，主机上报即视为消费 `:212`）。

#### EP-SESSION-07 信令目标 `signal.to` / 帧方向 `from`

| 取值 | 含义 | 来源 |
|------|------|------|
| `host` | 发往主机（from 自动取 `remote`） | `server/lib/timerSessions.js:280-292`（relaySignal） |
| `remote` | 发往遥控端（from 自动取 `host`） | 同上 |

- 信令帧 kind（客户端载荷约定，服务端不解释）：`offer` / `answer` / `ice`——`src/timer/rtcChannel.js:98,181,64,175`。

#### EP-SESSION-08 控制端会话状态 `sessionState`（客户端 UI 状态机）

| 取值 | 含义 | 来源 |
|------|------|------|
| `idle` | 未开启/已结束 | `src/timer/useTimerSessionSync.js:43`；回落点 `:275,286,309,322,387,415` |
| `starting` | 开启中（对话框期间） | `:43`；守卫 `:366` |
| `active` | 会话活跃（上报/遥控中） | `:246,342,405,648,685` |
| `weak` | 弱信号（仍可上报，告警横幅态） | `:268,353,574,755` |

#### EP-SESSION-09 大屏横幅 `displayBanner`

| 取值 | 含义 | 来源 |
|------|------|------|
| `null` | 无横幅 | `src/timer/useTimerSessionSync.js:47,859` |
| `following` | 正常跟随 | `:47,815,821,829` |
| `weak` | 弱信号：跟随中 5s 未收到快照 | 判定 `:773-785`（>5000ms）；置位 `:781` |
| `ended` | 会话结束（回退独立计时页提示） | `:849,875` |

#### EP-SESSION-10 快照 wire 字段（snapshot schema，v2）

| 字段 | 类型/取值 | 约束 | 来源 |
|------|----------|------|------|
| `seq` | 整数 | 必须大于会话内上一 seq（单调去重） | `server/lib/timerSessions.js:329-332` |
| `stageId` | 字符串 | 必须在会话模板阶段集内 | `:333-336` |
| `stageMode` | EP-TIMER-01 | 三值白名单 | `:337-340` |
| `remainingAffMs` / `remainingNegMs` | 整数 ms | 0 ≤ x ≤ 24h（`MAX_REMAINING_MS`） | `:341-347`，上限 `:6` |
| `runningAff` / `runningNeg` | 布尔 | 仅 `=== true` 视为真 | `:370-371` |
| `activeSide` | EP-TIMER-03 | free 必填白名单 | `:372,387-389` |
| `phaseAff` / `phaseNeg` | EP-TIMER-02 | 缺省 `running`；grace⇔graceMs>0 | `:348-360` |
| `graceAffMs` / `graceNegMs` | 整数 ms | 0 ≤ x ≤ 300s（`MAX_GRACE_MS`） | `:361-367`，上限 `:7` |
| `serverTime` | epoch ms | 每次下发重打（回放不陈旧） | `:28-39`（toSnapshot D20） |
| `sessionId` | 12 字节 hex | 随下发携带，供代际检测与去重重置（D23） | `:33-39`；会话 id 生成 `:140` |
| `captureServerAt` | epoch ms | 上报可选：主机估计的服务器时钟戳，服务端按上行链路修正（钳 ≤2s，D32） | `:180-207` |

- 显示端在途补偿上限 `MAX_IN_FLIGHT_MS=3000`（`src/timer/snapshotCodec.js:11-14`）；引擎追赶单次上限 `MAX_CATCHUP_BEATS=300`（`src/timer/engine.js:125-127`）。
- 上报心跳节拍 1s（D22）：`src/timer/useTimerSessionSync.js:753-761`；single 模式服务端强制双侧镜像（`server/lib/timerSessions.js:379-385`）。

#### EP-SESSION-11 配对码 `pairingCode`

| 约束 | 值 | 来源 |
|------|-----|------|
| 格式 | 4 位数字 `/^\d{4}$/`（1000–9999，会话内查重） | 生成 `server/lib/timerSessions.js:114-116,131-138`；校验 `:299-303` |
| 作用域 | owner 本人活跃会话内匹配，随会话生灭 | `:299-313`；配对路由 `server/routes/pairing.js:8-27` |

#### EP-SESSION-12 直连状态 `rtcState`

| 取值 | 含义 | 来源 |
|------|------|------|
| `off` | 遥控未启用直连（仅中转） | `src/timer/rtcChannel.js:106-123`；消费 `src/timer/useTimerSessionSync.js:85` |
| `connecting` | P2P 握手中（3s 超时输出 closed 回退中转） | `rtcChannel.js:198-214` |
| `open` | DataChannel 已开，指令走直连；顶栏 Chip「遥控中 · 直连」 | `useTimerSessionSync.js:484-489`；消费 `src/TimerControlPage.jsx:375-381` |

#### EP-SESSION-13 快照上报失败处置 `reportFailure`

| 取值 | 含义 | 来源 |
|------|------|------|
| `yield` | 冲突让位（409 session_taken）→ 终态「另一设备正在控制」 | `src/timer/snapshotReporting.js:27-42` |
| `end` | 终态错误（403/404）→ 停止上报，不恢复不存半场记录 | 同上 |
| `recover` | 可恢复错误（400 无活跃会话）→ 退避 5s×2ⁿ≤30s 重建会话后补报 | 同上；`useTimerSessionSync.js:296-357` |
| `ignore` | 恢复等待期内的上报直接丢弃（互斥窗） | 同上 |
| `retry` | 网络/5s 类瞬时错误 → 按退避重试同一快照 | 同上 |

- 消费：C-02 客户端会话自愈状态机（`useTimerSessionSync.js`）；服务端无此枚举（纯客户端分类）。

### 3.4 模板与配置（EP-CONFIG）

#### EP-CONFIG-01 预置阶段 id（PRESET_STAGE_IDS）

16 个稳定阶段 id（`sound_check`、`aff_c1`、`neg_x_aff_c1`、`neg_c1`、`aff_x_neg_c1`、`aff_rebuttal_2`、`neg_rebuttal_2`、`crossfire_2v2`、`aff_poii`、`neg_poii`、`aff_poii_sum`、`neg_poii_sum`、`tactical_pause`、`free_debate`、`neg_closing`、`aff_closing`）——集合 `src/config/stageRegistry.js:41`；缺省顺序 `DEFAULT_STAGE_ORDER` `:22-39`；旧中文键→稳定 id 映射 `LEGACY_STAGE_KEY_MAP` `:2-19`。阶段图标语义映射 `src/components/StageIcon.jsx:15-32`。

#### EP-CONFIG-02 PID 站点类型 `station`（PID_STATION_TYPES）

| 取值 | 含义 | 来源 |
|------|------|------|
| `auto` | 自动（哨兵值：客户端不落库该值，`''/null/'auto'` 均视为未设置） | 白名单 `server/lib/configDocs.js:17`；哨兵剥离 `configDocs.js:164` |
| `interchange` | 换乘站（多发言人交接节点） | `server/lib/configDocs.js:17`；错误提示 `:166` |
| `normal` | 普通站 | 同上 |

#### EP-CONFIG-03 PID 图标 id 格式（icon / marker）

- 约束：字符串匹配 `/^[a-z0-9_]{1,32}$/`，哨兵 `auto` 允许（服务端格式校验，不校验注册表存在性）——`server/lib/configDocs.js:16,116,157`；客户端注册表 18 个 id `src/config/pidIcons.js:27-48`（追加不复用，`pidIcons.js:5-6`）。
- 模板级 marker 子集（8 个）见 select-pool.md SP-06。

#### EP-CONFIG-04 线路颜色 `lineColor`（PID_LINE_COLORS）

7 色白名单：`#1e3a5f` `#c62828` `#2e7d32` `#ef6c00` `#6a1b9a` `#00695c` `#455a64`——服务端 `server/lib/configDocs.js:18-20`（不在白名单即 400）；客户端同源调色板与缺省色 `#1e3a5f` `src/config/pidIcons.js:62-66`。

#### EP-CONFIG-05 配置 schema 版本 `schemaVersion`

| 值 | 含义 | 来源 |
|----|------|------|
| `2` | 当前客户端写入值（SCHEMA_VERSION） | `src/services/configurationShared.js:14` |
| （注释沿革）v3 | 追加可选字段 stageGrace/stageAutoAdvance/teamNames | `src/services/configurationShared.js:19-22` |
| （注释沿革）v4 | 追加 PID 呈现（stagePid/pidOptions） | `server/lib/configDocs.js:14` |

- 服务端不做版本枚举校验，字段按 `CONFIG_FIELDS` 白名单透传（`server/lib/configDocs.js:1-12,179-218`）。

#### EP-CONFIG-06 广场排序 `sort`

| 取值 | 含义 | 来源 |
|------|------|------|
| `updated` | 最近更新（缺省） | 排序白名单 `server/routes/gallery.js:62-66`（用户输入永不直通 Mongo sort） |
| `copies` | 复制数降序（次级 updatedAt） | 同上 |

#### EP-CONFIG-07 模板公开/共享开关

| 字段 | 取值 | 含义 | 来源 |
|------|------|------|------|
| `isPublic` | 布尔（POST body `public`） | 上架/下架广场（无独立状态枚举，未发布与不存在同为 404） | `server/routes/configurations.js:352-353`；查询 `server/routes/gallery.js:53-54,95-99` |
| `shareEnabled` | 布尔 | 大屏共享开关；关闭连带结束会话（reason `share_disabled`） | `server/routes/configurations.js:179-226` |
| `shareToken` | 18 字节 base64url 随机串 | 大屏链接凭证，唯一索引 | 生成 `server/lib/shareToken.js:3-5`；索引 `server/index.js:108-111` |
| `creditName` | 可选字符串 | 匿名发布时自愿署名（唯一归属展示） | `server/routes/gallery.js:32`、`server/lib/configDocs.js:237` |

#### EP-CONFIG-08 广场可见性 `visibilityState`

| 取值 | 含义 | 来源 |
|------|------|------|
| `unpublished` | 未上架广场（isPublic=false 或字段不存在） | 派生自 `server/lib/configDocs.js:254-266`；查询过滤 `server/routes/gallery.js:53-54,95-99` |
| `published` | 已上架广场可见 | 上架 `server/routes/configurations.js:352-353` |

- 消费：S-03 广场投影视角；存储为 `isPublic` 布尔（EP-CONFIG-07），此枚举为投影侧派生视图，非独立存储字段。

### 3.5 限流与配额（EP-PROTECT）

#### EP-PROTECT-01 限流窗口与阈值（内存滑动窗口，per-IP）

| 限流器 | 窗口（默认） | 阈值（默认） | 环境变量覆盖 | 挂载点 | 来源 |
|--------|-------------|-------------|-------------|--------|------|
| login | 900 000 ms（15 分钟） | 20 次 | `AUTH_LOGIN_RATE_WINDOW_MS` / `AUTH_LOGIN_RATE_MAX` | `POST /api/auth/login` | 工厂 `server/lib/rateLimits.js:18-23`；挂载 `server/routes/auth.js:32`、路由 `auth.js:115`；env 样例 `server/.env.example:30-31` |
| register | 3 600 000 ms（1 小时） | 10 次 | `AUTH_REGISTER_RATE_WINDOW_MS` / `AUTH_REGISTER_RATE_MAX` | `POST /api/auth/register` | `server/lib/rateLimits.js:26-31`；挂载 `server/routes/auth.js:33`、路由 `auth.js:65`；env 样例 `server/.env.example:32-33` |
| display | 60 000 ms（1 分钟） | 60 次 | `DISPLAY_RATE_WINDOW_MS` / `DISPLAY_RATE_MAX` | `/api/display` 匿名共享面（SSE 长连接仅在建立时计 1 次） | `server/lib/rateLimits.js:34-39`；挂载 `server/index.js:126`（注释 `:123-125`）；env 样例 `server/.env.example:35-36` |
| gallery | 60 000 ms（1 分钟） | 120 次 | `GALLERY_RATE_WINDOW_MS` / `GALLERY_RATE_MAX` | `/api/gallery`（匿名浏览与登录复制同桶） | `server/lib/rateLimits.js:42-47`；挂载 `server/index.js:127`；env 样例 `server/.env.example:37-38` |
| privacy【R20】 | 60 000 ms（1 分钟） | 60 次 | `PRIVACY_RATE_WINDOW_MS` / `PRIVACY_RATE_MAX` | `/api/privacy`（隐私说明读取，匿名） | P-02 API v1.1 §4.4.1 L5；规划落点 `server/lib/rateLimits.js` |
| passwordResetRequest【R23】 | 3 600 000 ms（1 小时） | 10 次 | `AUTH_PASSWORD_RESET_RATE_WINDOW_MS` / `AUTH_PASSWORD_RESET_RATE_MAX` | `POST /api/auth/password/request-reset`（忘记密码页，匿名） | S-01 API v1.2 §4.4；规划落点 `server/lib/rateLimits.js` |

- **实现语义**：单进程内存滑动窗口，键 `req.ip`（信任代理 1 跳 `server/index.js:41`）；超限返回 **429 + `Retry-After`（秒，向上取整）**，消息 `Too many requests, please retry later`——`server/lib/rateLimit.js:6-44`（核心 `:30-39`）。
- 各工厂调用一次即独立实例（桶互不共享）：`server/lib/rateLimits.js:4-8` 注释。

#### EP-PROTECT-02 会话与载荷配额

| 配额 | 值 | 语义 | 来源 |
|------|-----|------|------|
| 会话容量 | 100 | 全进程活跃控制会话上限，超限 409 `Session capacity reached` | `server/lib/timerSessions.js:75`（capacity 参数）、`:126-130` |
| 心跳超时 | 30 000 ms | 惰性过期窗口（无定时器） | `server/lib/timerSessions.js:75,105-107` |
| 待处理指令队列 | 32 | 超限 429 `Too many pending commands` | `server/lib/timerSessions.js:17`（MAX_PENDING_COMMANDS）、`:257-261` |
| 信令帧大小 | 32 KB | 超限 400（一次性转发不排队） | `server/lib/timerSessions.js:20`（MAX_SIGNAL_BYTES）、`:286-290` |
| 请求体上限 | 1 mb | express.json 全局 | `server/index.js:45` |
| 登录会话 TTL | 30 天（2 592 000 000 ms） | cookie `dt_session`（httpOnly，SameSite `lax`/`strict`/`none` 白名单） | `server/lib/session.js:3-4,15-19`；过期索引 `server/index.js:105-106` |
| 记录阶段数 | 64 | 超出截断并置 `truncated:true` | `server/lib/matchLogs.js:2,76-80` |
| 记录载荷 | 64 KB | 超限 400 | `server/lib/matchLogs.js:3,131-133` |
| 单阶段计划用时 | 1–3600 s；宽限 0–300 s；实绩 0–86 400 s；超时次数 0–99 | 记录字段整型区间 | `server/lib/matchLogs.js:97-104` |
| 队名长度 | ≤20 字符 | 配置与记录一致 | `server/lib/configDocs.js:32,95`、`server/lib/matchLogs.js:66` |

#### EP-PROTECT-03 两步验证尝试限流（按账号）【R20】

| 限流器 | 窗口（默认） | 阈值（默认） | 环境变量覆盖 | 作用点 | 来源 |
|--------|-------------|-------------|-------------|--------|------|
| totpAttempt | 900 000 ms（15 分钟） | 5 次失败 | `TOTP_ATTEMPT_RATE_WINDOW_MS` / `TOTP_ATTEMPT_RATE_MAX` | `POST /api/auth/totp/verify`、`/recover`（登录中的二次验证）、`/confirm`（绑定确认）——三者共用同一账号的计数 | S-01 PRD v1.1 §5.5；P-02 API v1.1 §4.4.1 L6 |

- **与 EP-PROTECT-01 的区别**：EP-PROTECT-01 按 IP 计数、请求进入即计；本项按**账号**计数、只计失败。键是账号 id，因此换 IP 或重新走口令步骤都不会重置计数。
- 动态口令、恢复码与绑定确认共用同一个计数，避免其中任何一个成为并行的猜测通道。
- 绑定确认接口 `POST /api/auth/totp/confirm` 同样计入：口令不匹配时失败计数加一，未达上限返回 401（带 `data.attemptsRemaining`），达到上限返回 429（带 `Retry-After`，此时不论口令是否正确）；格式不符的 400 不计入；确认成功清零该账号的计数。
- 登录二次验证命中后返回 429 并作废当前的预登录凭据；验证成功后计数清零。
- 内存态：进程重启清零，不跨进程，与既有内存限流一致。
- 不是账号锁定：只拦二次验证这一步，口令步骤不受影响，窗口滑过即恢复。
- 【R27】通行密钥验证失败另有一套按账号的计数（EP-PROTECT-05 `passkeyAttempt`），与本项各自独立：两步验证页的三条路里，动态口令与恢复码共用本项计数，通行密钥走自己的计数——一条被拦不影响另一条后备路径。

#### EP-PROTECT-04 两步验证、隐私说明与审计留存的参数【R20】

| 参数 | 值 | 语义 | 来源 |
|------|-----|------|------|
| TOTP 步长 | 30 秒 | RFC 6238 | S-01 PRD v1.1 §5.5 |
| TOTP 位数与算法 | 6 位，SHA-1 | 兼容主流验证器应用 | 同上 |
| 允许的时间偏差 | 前后各 1 步 | 已用过的时间步不再接受 | S-01 API v1.1 §4.1（领域服务表 `totp` 行） |
| TOTP 密钥长度 | 20 字节，Base32 编码为 32 字符 | 绑定时生成 | 同上 |
| 密钥加密 | AES-256-GCM，IV 12 字节，认证标签 16 字节 | 主密钥取自环境变量 `TOTP_SECRET_KEY` | S-01 API v1.1 §4.1（领域服务表 `totpCrypto` 行） |
| 预登录凭据 | 32 字节随机数的 hex；有效期 300 秒；单次 | 口令通过后、二次验证完成前的临时凭据，不是会话 | S-01 API v1.1 §4.3 |
| 待确认绑定的有效期 | 600 秒 | 开始绑定后须在此期间确认 | S-01 API v1.1 §4.4「TOTP-SETUP」 |
| 近期密码证明窗口 | 600 秒 | 窗口内用过口令登录的会话，管理两步验证免输口令 | S-01 PRD v1.1 §5.5 |
| 恢复码 | 10 个，每个 10 字符；字母表 32 字符（去掉 0、O、1、I） | 只在绑定时展示一次明文，服务端存 SHA-256 | S-01 PRD v1.1 §5.5 |
| 审计留存天数 | 184 天（2026-11-24 用户裁决，由 180 天改定） | `expireAt = at + 184 天`，TTL 索引 P-04 PRD §5.3 |
| 审计分页上限 | 管理员 100 条 / 页；本人 50 条 / 页 | 超出按上限处理 | P-04 PRD §5.5 |
| 隐私说明版本 | `2026.11.1`（现网）；【R27】预期 `2026.12.1`（按实际发版月份定，发版前由主会话确认） | 当前版本常量；同意记录以此为准。【R27】生效日期在发版前为运行时占位符 `{{PRIVACY_EFFECTIVE_DATE}}`，发版当天填实 | R20 §7；S-01 API v1.5 §3.6 |

#### EP-PROTECT-05 找回与邮箱限流（按键计数）【R23】

| 限流器 | 窗口（默认） | 阈值（默认） | 环境变量覆盖 | 键 | 作用点 | 来源 |
|--------|-------------|-------------|-------------|-----|--------|------|
| passwordResetEmail | 3 600 000 ms（1 小时） | 5 次 | `AUTH_PASSWORD_RESET_EMAIL_RATE_WINDOW_MS` / `AUTH_PASSWORD_RESET_EMAIL_RATE_MAX` | 归一化邮箱地址 | `POST /api/auth/password/request-reset`——无论地址是否命中账号都计数，避免通过计数差异探测存在性 | S-01 API v1.2 §4.4 |
| emailBind | 3 600 000 ms（1 小时） | 5 次 | `EMAIL_BIND_RATE_WINDOW_MS` / `EMAIL_BIND_RATE_MAX` | 账号 id | `POST /api/auth/email/request-verification`（发送验证邮件） | 同上 |
| registerEmail【R24】 | 3 600 000 ms（1 小时） | 5 次 | `AUTH_REGISTER_EMAIL_RATE_WINDOW_MS` / `AUTH_REGISTER_EMAIL_RATE_MAX` | 归一化邮箱地址 | `POST /api/auth/register` 带 `email` 时另计（与既有 per-IP register 键叠加，任一命中即 429）——无论地址是否被占用都计数，防止同一地址被反复发信 | S-01 API v1.3 REGISTER（R24 D144） |
| mailTest【R24 追加】 | 3 600 000 ms（1 小时） | 5 次 | `MAIL_TEST_RATE_WINDOW_MS` / `MAIL_TEST_RATE_MAX` | 账号 id | `POST /api/admin/mail/test`（发送测试邮件）——每次调用都是一次真实 SMTP 外发，账号键防误触连发与滥用；管理面单管理员常态下账号键比 IP 键稳定 | P-06 API v1.1 §4.4.6（R24 追加 D161） |
| siteBranding【R26】 | 60 000 ms（1 分钟） | 120 次 | `BRANDING_RATE_WINDOW_MS` / `BRANDING_RATE_MAX` | 来源 IP | `GET /api/site/branding/current` 与 `GET /api/site/branding/logo`（匿名品牌出口，两端点共用同一限流器）——匿名公开面沿 display/gallery/privacy 先例，每个未登录页面加载都要取一次品牌；Logo 单次可达数百 KB 亦属应节流载荷；429 + `Retry-After` | P-08 API v1.0 §3.1/§4.4.1（D246） |
| passkeyAnonymous【R27】 | 900 000 ms（15 分钟） | 60 次 | `AUTH_PASSKEY_RATE_WINDOW_MS` / `AUTH_PASSKEY_RATE_MAX` | 来源 IP | `POST /api/auth/passkey/request-login`、`/login`、`/request-verify`、`/verify`（四个匿名通行密钥端点共用同一限流器）——挂处理器之前，503 与 400 同样计数；429 + `Retry-After` | S-01 API v1.5 §4.4（D42）；P-02 API v1.2 §4.4.1 L7 |
| passkeyAttempt【R27】 | 900 000 ms（15 分钟） | 5 次失败 | `PASSKEY_ATTEMPT_RATE_WINDOW_MS` / `PASSKEY_ATTEMPT_RATE_MAX` | 账号 id | `POST /api/auth/passkey/login` 与 `/verify`——通行密钥验证失败的尝试限流；只计失败；凭据解析到账号之后才计；与 EP-PROTECT-03 的计数各自独立 | 同上；P-02 API v1.2 §4.4.1 L8 |

- 与 EP-PROTECT-01（per-IP）、EP-PROTECT-03（per-账号、只计失败）的区别：passwordResetEmail 按**邮箱地址**计请求（防单一地址被邮件轰炸）、emailBind 按账号计请求（发送类，防验证邮件被滥用为骚扰）、registerEmail 按邮箱地址计注册请求（注册路径的发信面）；【R26】siteBranding 按 **IP** 计匿名公开读请求（匿名面无人可归账号，沿 display/gallery/privacy 的 per-IP 先例）。
- PASSWORD-RESET-COMPLETE、EMAIL-VERIFY（【R24】改单因子后仍不限流——令牌高熵单次）、D-01 A8、A10 与 P-06 三端点（CURRENT/SAVE/RESET）不限流：令牌高熵单次无暴力面；A8/A10/P-06 为管理员治理面（S-01 API §4.4 D24、P-06 API §4.4.1）。【R24 追加】P-06 现为四端点，其中仅 MAIL-TEST 限流（上行 mailTest——每次调用是一次真实 SMTP 外发，D161）。【R25】P-06 现为七端点（新增发信服务配置三端点 MAIL-SET-CURRENT / SAVE / CLEAR），其中仍仅 MAIL-TEST 限流：保存是一次单文档写入加一次对称加密、没有外部副作用，清除是一次单文档删除，读取只走缓存——管理面沿 A1~A8 惯例不限流，本表不新增限流器（P-06 API v1.2 D196）。
- 内存态，进程重启清零（与既有限流一致）。
- 【R27】`passkeyAnonymous` 按 **IP** 计匿名请求——一次免密登录占 2 个请求、两步验证页走通行密钥占 4 个，挑战 5 分钟过期后页面还要重新出题，阈值取口令登录限流器的三倍；`passkeyAttempt` 按**账号**只计失败，是 EP-PROTECT-03 那种限流器的第二个实例，两套计数分开。命中时的响应按路径不同：免密登录路径返回与验证失败相同的 401（不返回 429——那会泄露凭据属于某个账号），两步验证页路径返回 429 并作废票据。已登录的五个通行密钥端点（`/api/auth/passkey/list`、`setup`、`confirm`、`rename`、`remove`）不限流。

#### EP-PROTECT-06 通行密钥参数与配置【R27】

| 参数 | 值 | 语义 | 来源 |
|------|-----|------|------|
| 挑战长度与有效期 | 32 字节随机（base64url）；300 秒；单次 | 服务端只存 SHA-256 与用途 / 所属账号 / 过期时间；进程内上限 10 000 条，满额淘汰最早到期的一条；第一次取出即作废 | S-01 PRD v1.6 §5.15（D291）；S-01 API v1.5 §4.1 |
| 每账号上限 | 5 条 | 超出时登记接口 400（`PASSKEY_LIMIT_REACHED`） | 同上 |
| 名称长度 | 1–64 字符（去首尾空白、不含控制字符） | 不符 400（`PASSKEY_NAME_INVALID`） | 同上 |
| 公钥算法 | -7（ES256）、-257（RS256） | 出题时允许的算法；其余算法在登记时拒绝 | 同上（适配模块规格） |
| 验证器要求 | `residentKey: 'required'`、`userVerification: 'required'`、`attestation: 'none'` | 凭据必须可发现、必须做用户验证；不要求证明格式 | 同上 |
| 签名计数器 | 存储值与本次值不全为 0 时，本次必须大于存储值 | 否则拒绝并审计 `passkey_login_failed`（`reason: 'counter_regression'`）；双方恒为 0 照常接受 | 同上（D294） |
| 适用域覆盖键 | `PASSKEY_RP_ID` | 小写域名或 `localhost`（不带端口、不能是 IP 地址）；与 `PASSKEY_ORIGIN` 成对生效，否则视同未设 | 同上 §3.4（D307） |
| 来源覆盖键 | `PASSKEY_ORIGIN` | `https://域名` 或 `http://localhost[:端口]`，不带路径、查询串与片段；主机名须与适用域一致 | 同上 |
| 本地开发取值 | `PASSKEY_RP_ID=localhost`、`PASSKEY_ORIGIN=http://localhost:3000` | 开发服务器 3000、接口 3001；不设则回落 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN` | 同上 |
| 功能停用条件 | 站点对外地址拿不到 / 派生结果不合法 / 隐私说明版本或生效日期仍是占位符 | 任一成立：九个通行密钥接口 503（`PASSKEY_UNAVAILABLE`）、STATUS `passkeyReady:false`、启动告警一条 | 同上（D297 / D308） |

- 两个覆盖键都不设时，适用域与来源由 P-08 `resolveSiteBranding()` 解析出的生效站点对外地址派生（适用域 = 主机名，来源 = 该地址）。
- 四个限流键与两个覆盖键写进 `server/.env.example` 的文档口径（S-01 API v1.5 §3.4），代码阶段落文件。

### 3.6 多语言（EP-I18N）

#### EP-I18N-01 界面语言 `lng`

| 取值 | 含义 | 来源 |
|------|------|------|
| `en` | 英语（回退语言） | `supportedLngs`/`fallbackLng` `src/i18n.js:24-25`；词条 `src/locales/en.json` |
| `fr-CA` | 法语（加拿大） | `src/i18n.js:21`；词条 `src/locales/fr-CA.json` |
| `zh-Hans` | 简体中文 | `src/i18n.js:22`；词条 `src/locales/zh-Hans.json` |

#### EP-I18N-02 TTS 语音匹配档 `matched`

| 取值 | 含义 | 来源 |
|------|------|------|
| `exact` | BCP-47 精确命中（如 zh-CN） | `src/services/speech.js:83-92` |
| `family` | 语言族前缀命中（zh-*） | `src/services/speech.js:93-98` |
| `fallback` | 系统缺省/首个语音 | `src/services/speech.js:99-103` |

### 3.7 审计日志（EP-AUDIT）【R20】

#### EP-AUDIT-01 审计事件类型 `auditEventType`

落库字段 `audit_logs.type`。事件目录、必要性与 `detail` 白名单见 P-04 PRD §3.3；取值集合的权威定义在 `server/lib/auditLog.js`（规划）。审计写入器对不在此集合内的类型直接抛错。

| 取值 | 含义 | 结果 |
|------|------|------|
| `registered` | 注册成功 | success |
| `login_succeeded` | 登录成功 | success |
| `login_failed` | 登录失败 | failure |
| `totp_succeeded` | 二次验证成功（动态口令） | success |
| `totp_failed` | 二次验证失败 | failure |
| `recovery_code_used` | 恢复码使用成功 | success |
| `totp_bound` | 两步验证绑定 | success |
| `totp_unbound` | 两步验证解绑 | success |
| `totp_reset` | 两步验证重置（管理员或服务器脚本） | success |
| `privacy_consented` | 隐私说明同意 | success |
| `user_created` | 管理员开号 | success |
| `role_changed` | 角色变更 | success |
| `status_changed` | 禁用或启用 | success |
| `password_reset` | 管理员重置密码 | success |
| `user_deleted` | 删除用户 | success |
| `registration_setting_changed` | 注册开关变更 | success |
| `gallery_published` | 模板发布到广场 | success |
| `gallery_unpublished` | 模板下架 | success |
| `template_deleted_by_admin` | 管理员强制删除模板 | success |
| `audit_scrubbed` | 账号删除引发的日志清洗 | success |
| `announce_published`【R21】 | 站内公告发布 | success |
| `announce_updated`【R21】 | 站内公告修改 | success |
| `announce_withdrawn`【R21】 | 站内公告撤下 | success |
| `password_reset_issued`【R23】 | 密码重置链接签发（D-01 A8） | success |
| `password_reset_email_requested`【R23】 | 邮件自助重置请求命中账号（未命中不写） | success |
| `password_reset_completed`【R23】 | 口令重置完成（S-01 完成接口 / 服务器脚本） | success |
| `email_bind_requested`【R23】 | 发起邮箱绑定或换绑（验证邮件发出）；【R24】注册时填写邮箱（来源 `action:'register'`） | success |
| `email_bind_completed`【R23】 | 邮箱验证完成（绑定或换绑生效）；【R24】注册来源同上 | success |
| `mail_template_updated`【R24】 | 修改邮件模板（P-06 MAIL-TPL-SAVE） | success |
| `mail_template_reset`【R24】 | 恢复邮件模板默认（P-06 MAIL-TPL-RESET，幂等重放不写） | success |
| `mail_test_sent`【R24 追加】 | 发送测试邮件（P-06 MAIL-TEST；投递失败是测试的预期输出，result 可为 failure） | success / failure |
| `mail_settings_updated`【R25】 | 保存发信服务配置（P-06 MAIL-SET-SAVE；内容没有变化的保存不写） | success |
| `mail_settings_cleared`【R25】 | 清除发信服务配置（P-06 MAIL-SET-CLEAR；没有后台记录时幂等不写） | success |
| `site_branding_updated`【R26】 | 保存站点品牌配置（P-08 BRANDING-SAVE；内容没有变化的保存不写，比较基准为保存前的后台记录） | success |
| `site_branding_cleared`【R26】 | 恢复站点品牌默认（P-08 BRANDING-CLEAR；没有后台记录时幂等不写） | success |
| `passkey_login_succeeded`【R27】 | 通行密钥登录成功（免密登录，或两步验证页代替口令）；先于随后的 `login_succeeded` 写入 | success |
| `passkey_login_failed`【R27】 | 通行密钥登录失败（凭据能解析到账号时才写：验证失败 / 计数器回退 / 账号已禁用） | failure |
| `passkey_added`【R27】 | 添加通行密钥（S-01 PASSKEY-CONFIRM） | success |
| `passkey_removed`【R27】 | 删除通行密钥（S-01 PASSKEY-REMOVE） | success |
| `passkey_renamed`【R27】 | 通行密钥改名（S-01 PASSKEY-RENAME；同值重放不写） | success |

- 值全小写、下划线分隔，与既有的 `session_taken`、`heartbeat_timeout` 等取值同一风格。
- 「本人登录记录」返回其中八类（【R23】由五类扩为八类）：`login_succeeded`、`login_failed`、`totp_succeeded`、`totp_failed`、`recovery_code_used`、`password_reset_issued`、`password_reset_completed`、`email_bind_completed`（P-04 PRD §5.5【R23】；`password_reset_email_requested` 与 `email_bind_requested` 为请求类噪声，不进本人视图）。【R27】扩为十二类：新增 `passkey_login_succeeded`、`passkey_login_failed`（通行密钥登录是本人的登录事实）、`passkey_added`、`passkey_removed`（增删能登录的凭据是账号安全状态的变更）；`passkey_renamed` 属噪声，不进本人视图（P-04 PRD v1.6 §5.5）。
- 【R21】公告三事件的 `detail` 白名单为 `level`、`hasLink`、`textLength`、`hasOfflineAt`（`announce_withdrawn` 无专属字段），定义见 P-05 API §4.4.8；不记正文与链接值（P-04 PRD §3.2 负面清单原则）。
- 【R23】找回与邮箱五事件的 `detail` 白名单：`password_reset_issued` → `channel`（EP-IDENT-10，恒 `admin`）；`password_reset_email_requested` → `maskedAddress`；`password_reset_completed` → `channel`（EP-IDENT-10）；`email_bind_requested`/`email_bind_completed` → `action`（EP-IDENT-11）+ `maskedAddress`。只记脱敏地址不记邮箱全文、不记令牌（明文或哈希）——P-04 PRD §3.2/§3.4 负面清单；失败侧不设事件（R23 D98）。
- 【R24】邮件模板两事件的 `detail` 白名单：`mail_template_updated` → `type`（EP-MAIL-01）+ `language`（EP-I18N-01）+ `subjectLength` + `bodyLength`；`mail_template_reset` → `type` + `language`。不记主题与 HTML 正文全文（负面清单「用户内容」，沿 P-05 D76 概要先例）——P-06 API §4.4.7；`email_bind_*` 的 `action` 扩第三值 `register`（EP-IDENT-11）。
- 【R24 追加】`mail_test_sent` 的 `detail` 白名单：`maskedAddress`（复用 R23 既有脱敏格式校验器）；不记 reason（投递失败摘要属接口响应与服务端日志，审计只回答「谁在何时向哪个地址测过、成没成」）、不记邮件正文——P-06 API v1.1 §4.4.7。
- 【R25】发信服务配置两事件的 `detail` 白名单：`mail_settings_updated` → `host`（SMTP 主机）+ `port` + `security`（EP-MAIL-02）+ `fromMasked`（发件地址的脱敏形式，复用 R23 脱敏格式校验器）+ `hasPassword`（布尔）；`mail_settings_cleared` 无专属字段。均恒为 success 类（校验不过的保存不落库也不写事件；清除无记录是幂等重放）；不记密码（明文、密文、封套）、不记登录账号与发件地址全文（P-04 PRD v1.4 §3.4 负面清单）——P-04 API v1.5 §4.4.7。EP-AUDIT-01 现为 **33** 值。
- 【R26】站点品牌两事件的 `detail` 白名单：`site_branding_updated` → `nameLength`（站点名称 trim 后长度）+ `hasLogo`（布尔）+ `color`（生效主色，严格 `#rrggbb` 小写）+ `publicBase`（生效对外地址 origin，复用对外地址来源校验）+ `mode`（EP-BRAND-02）；`site_branding_cleared` 无专属字段。均恒为 success 类（校验不过的保存不落库也不写事件；恢复默认无记录是幂等重放）；不记 Logo 图片数据（base64 一律不进审计）与站点名称全文（P-04 PRD v1.5 §3.4 负面清单）——P-04 API v1.6 §4.4.7、P-08 API v1.0 §4.4.7。EP-AUDIT-01 现为 **35** 值。
- 【R27】通行密钥五事件的 `detail` 白名单：`passkey_login_succeeded` → `path`（EP-IDENT-14）；`passkey_login_failed` → `reason`（EP-AUDIT-04）；`passkey_added` / `passkey_removed` → `remaining`（操作后的条数，0–5）；`passkey_renamed` → `nameLength`（非负整数）。不记凭据标识、公钥与名称全文——凭据只能用来登录，泄露面与口令同级；名称是用户自填内容（P-04 PRD v1.6 §3.4 负面清单）——P-04 API v1.7 §4.4.5。同轮 `login_succeeded` 的 detail 白名单由空扩为 `method`（EP-IDENT-13）。EP-AUDIT-01 现为 **40** 值。

#### EP-AUDIT-02 审计结果 `auditResult`

| 取值 | 含义 | 来源 |
|------|------|------|
| `success` | 动作成功 | P-04 PRD §7 |
| `failure` | 尝试失败（`login_failed` 与 `totp_failed` 会取此值；【R24 追加】`mail_test_sent` 亦可取 failure——投递失败是测试的预期输出，`AUDIT_FAILURE_TYPES` 已扩入；【R27】`passkey_login_failed` 亦可取 failure——验证失败 / 计数器回退 / 账号已禁用，`AUDIT_FAILURE_TYPES` 扩入） | 同上 |

#### EP-AUDIT-03 登录失败原因 `loginFailureReason`

| 取值 | 含义 | 来源 |
|------|------|------|
| `invalid_credentials` | 用户名不存在或口令错误（对外统一为 401，不区分） | S-01 API v1.1 §4.4「LOGIN」 |
| `account_disabled` | 口令正确但账号已被禁用 | 同上 |

- 消费：`login_failed.detail.reason`。`invalid_credentials` 在审计日志里也不区分「账号不存在」与「口令错误」，因为服务端走的是同一条短路路径。

#### EP-AUDIT-04 通行密钥登录失败原因 `passkeyFailureReason`【R27】

| 取值 | 含义 | 来源 |
|------|------|------|
| `verification_failed` | 验签没通过（签名、类型、来源、适用域、用户验证标志任一不符），或断言带回的账号句柄与凭据所属账号不一致 | S-01 API v1.5 §4.4（PASSKEY-LOGIN、PASSKEY-VERIFY） |
| `counter_regression` | 签名计数器没有严格递增（存储值与本次值不全为 0）——验证器可能被克隆的信号 | 同上 |
| `account_disabled` | 验签已通过，但账号处于禁用状态 | 同上（PASSKEY-LOGIN；PASSKEY-VERIFY 在票据签发后账号才被禁用的窄窗口） |

- 消费：审计事件 `passkey_login_failed` 的 `detail.reason`。与 EP-AUDIT-03（口令登录失败原因）是两套取值、语义不同构，不复用编号；写入器的 `reason` 校验器按事件类型收窄取值域（P-04 API v1.7 §4.4.2）。
- 凭据未能解析到账号的尝试不写事件（沿 R23 D98）——所以没有「凭据未知」这一类原因。

### 3.8 站内公告（EP-ANN）【R21】

#### EP-ANN-01 公告级别 `announceLevel`

| 取值 | 含义 | 来源 |
|------|------|------|
| `normal` | 普通公告，横幅常规配色 | P-05 PRD §5.5；仅影响横幅配色，不影响行为与权限 |
| `important` | 重要公告，横幅醒目配色（如警告色条，色值代码阶段按 MUI 主题定） | 同上 |

#### EP-ANN-02 公告状态 `announceStatus`

| 取值 | 含义 | 来源 |
|------|------|------|
| `active` | 生效中（是否对用户可见还需过自动下线的读取时推导） | P-05 PRD §6；存储状态 |
| `withdrawn` | 已撤下（`withdrawnAt` 非空；只能被下一次发布替换） | 同上 |

- 消费：`announcements.status` 字段与管理端视图；用户端不感知 status（不可见公告一律等价于无公告）。
- 「已自动下线」是读取时派生提示，不是本枚举的取值（P-05 PRD §5.2）。

### 3.9 邮件（EP-MAIL）【R24】

#### EP-MAIL-01 邮件模板类型 `mailTemplateType`

| 取值 | 含义 | 来源 |
|------|------|------|
| `password_reset` | 重置密码邮件 | P-06 API v1.0 §4.4（SAVE/RESET 键校验、审计 `mail_template_*` 的 `detail.type`） |
| `email_verify` | 验证邮箱邮件（设置页绑定与注册时填写共用） | 同上 |

- 消费：P-06 三个管理端点的键校验（封闭集合，未知键 400 `Unknown mail template`）、审计 `mail_template_updated`/`mail_template_reset` 的 `detail.type`、`renderMailMessage(type, language, link)` 的类型参数。
- 模板的**语言维度不设新枚举**：复用 EP-I18N-01（界面语言三值，同语义——common-enums §2 规则 2 复用优先）；六份固定标识 = 本枚举二值 × EP-I18N-01 三值，封闭集合，不接受新增键（加邮件类型属范围变更回 D1）。

#### EP-MAIL-02 发信服务加密方式 `mailSecurity`【R25】

| 取值 | 含义 | 来源 |
|------|------|------|
| `starttls` | 先连接再升级加密（常见于 587 端口）；后台保存的配置取此值时强制升级，对方不支持即发信失败、不降级为明文 | P-06 PRD v1.2 §5.9.1 / §5.9.3；P-06 API v1.2 §4.4.10 |
| `ssl` | 连接即加密（常见于 465 端口） | 同上 |

- 消费：P-06 MAIL-SET-SAVE 的 `security` 字段（封闭集合，集合外 400 `Unknown encryption method`）、MAIL-SET-CURRENT 响应 `settings.security`、审计 `mail_settings_updated` 的 `detail.security`（P-04 写入器校验器）；界面下拉选项登记见 select-pool.md SP-14。
- 来源为服务器默认配置（环境变量）时没有这个取值：加密方式按端口推导（465 → `ssl`，其余 → `starttls`，即 `server/lib/mailer.js:142` 现行的 `secure: port === 465`），读取响应里给出推导结果、行为沿用现行（不强制升级）。
- **取值集合已确认**（P-06 PRD §13 D190；负责人补充裁定 2026-12-21）：两项 `starttls` / `ssl`，**不含「不加密」**——裁定 D166 列两项，需求澄清摘要的默认处理项不采纳；值集合封闭（集合外 400 `Unknown encryption method`）。
- 与 nodemailer 传输参数的对应（后台保存的配置）：`starttls` → `secure:false` + `requireTLS:true`；`ssl` → `secure:true`。

#### EP-MAIL-03 发信服务未配置原因类别 `mailSettingsIssue`【R25】

| 取值 | 含义 | 来源 |
|------|------|------|
| `host` | 缺 SMTP 主机（服务器默认配置未设 `SMTP_HOST`） | P-06 PRD v1.2 §5.9.3；P-06 API v1.2 §4.1.7 |
| `from` | 缺发件人（服务器默认配置未设 `SMTP_FROM`，或拆不出其中的地址） | 同上 |
| `link_base` | 缺合法的站点链接基址（【R26】服务器默认配置的兜底链 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 上无合法值——未设新键的既有部署按 `PUBLIC_ORIGIN` 判定，行为不变） | 同上（P-06 PRD v1.3 / P-06 API v1.3 §4.1.8，D253） |
| `password` | 后台保存的密码封套解不开（主密钥更换或缺失） | 同上（P-06 PRD §5.9.6） |

- 消费：MAIL-SET-CURRENT / SAVE / CLEAR 响应与 D-01 A10 `mail.missing` 的数组元素——「发信服务已配置」为否时说明缺的是哪一类，界面据此给一句可读提示；已配置时恒为空数组。多值可同时出现（如服务器默认配置三项全缺 → `['host','from','link_base']`，顺序固定按上表）。
- 只读派生，不落库；后台保存的记录三项必填字段齐备，因此 `host` / `from` / `link_base` 只会出现在来源为服务器默认配置时。

### 3.10 站点品牌（EP-BRAND）【R26】

#### EP-BRAND-01 站点品牌配置来源 `siteBrandingSource`

| 取值 | 含义 | 来源 |
|------|------|------|
| `admin` | 生效品牌配置整份取自后台保存的记录（`app_settings` 单例 `_id='site_branding'`） | P-08 PRD v1.0 §5.3；P-08 API v1.0 §4.1.4 |
| `env` | 没有后台记录，生效值整份取服务器环境变量（`SITE_NAME` / `SITE_PRIMARY_COLOR` / `SITE_PUBLIC_URL`，任一有值即为 env——来源是整份属性） | 同上（对外地址另有既有键 `PUBLIC_ORIGIN` 作次级兜底，D231） |
| `default` | 没有后台记录且 env 无值——生效字段为 `null`，各呈现面维持内置现状（标签页标题「辩论赛计时器」、主题令牌、内置品牌 Logo；默认行为与现网逐字节一致） | 同上（DA-18，D247） |

- 消费：P-08 BRANDING-CURRENT / SAVE / CLEAR 响应的 `source` 字段与后台「站点设置」区域的来源显示。**不与 EP-IDENT-04 复用**（common-enums §2 规则 3——差异即新枚举：注册开关与发信服务的来源是两值，品牌来源需要第三值「站点默认」，语义不同构）；且本枚举仅 P-08 单模块消费，不入 common-enums 跨模块清单（D247）。
- 只读派生，不落库。

#### EP-BRAND-02 官网形态开关取值 `siteMode`

| 取值 | 含义 | 来源 |
|------|------|------|
| `site` | 域名根路径是官网（默认值——与我们线上及自部署现状一致） | P-08 PRD v1.0 §5.6；P-07 PRD v1.0 §5（D237/D250） |
| `app` | 域名根路径直接是应用 | 同上 |

- 消费：P-08 品牌配置单例的 `siteMode` 字段存储与保存校验（BRANDING-SAVE；静态托管形态下不可变更——能力判定 `siteModeAvailable` 由服务端 `STATIC_DIR` 探测，DA-15）；P-07 形态判定（本进程托管页面时根路径是官网还是应用——取值的作用语义归 P-07，D227）。跨 P-08 / P-07 两模块，入 common-enums v1.7 §3。
- 无环境变量兜底：默认值 `site` 是部署形态的内置事实，不是可配项（P-07 PRD §3.2）。

## 4. 附：客户端本地存储键（常量池）

| 键 | 含义 | 来源 |
|----|------|------|
| `selectedConfigurationName` | 最近使用模板记忆 | `src/config/configConstants.js:5` |
| `timer.soundPrefs` | 本设备铃声/TTS 偏好 | `src/services/soundPrefs.js:35` |
| `timer.session.selfHost` | host 角色记忆 | `src/timer/useTimerSessionSync.js:11` |
| `timer.session.lastRemote` | remote 角色记忆 | `src/timer/useTimerSessionSync.js:16` |
| `默认配置`（DEFAULT_CONFIGURATION_NAME） | 缺省模板名 | `src/config/configConstants.js:2` |
| `announce.dismissedRevision`【R21】 | 本机已关闭公告的 revision（横幅关闭只记本机，服务端无关闭接口） | 规划落点：横幅组件（D4）；契约见 P-05 API §4.4.3 |
| `email.promptDismissed`【R23】 | 本机已关闭「绑定邮箱」引导提示的标记（提示一次、可关闭，不产生账号数据；已绑定邮箱不再提示） | 规划落点：设置页（S-01-account PageSpec 增量，D4）；决策 R23 D97 |

## 5. 与 AA 模块编码的覆盖对照

| 应用域 | 池内条目 |
|--------|---------|
| C-01 比赛计时 | EP-TIMER-01~07 |
| C-02 大屏同步与远程控制 | EP-SESSION-01~11 |
| S-01 账号与准入 | EP-IDENT-01~03；【R20】EP-IDENT-05~09、EP-PROTECT-03/04；【R23】EP-IDENT-10/11、EP-AUDIT-01（找回与邮箱事件）、EP-PROTECT-01/05（passwordResetRequest、emailBind）、EP-I18N-01（邮件语言）；【R24】EP-IDENT-11 扩值（register）、EP-PROTECT-05（registerEmail）、EP-MAIL-01（渲染类型参数）、EP-I18N-01（模板语言）；【R27】EP-IDENT-13 / EP-IDENT-14（登录方式与通行密钥登录路径——审计 detail）、EP-AUDIT-01（通行密钥五事件与 `login_succeeded` 的 `method`）、EP-AUDIT-04（通行密钥登录失败原因）、EP-PROTECT-05（passkeyAnonymous、passkeyAttempt）、EP-PROTECT-06（通行密钥参数与配置） |
| S-02 赛制模板管理 | EP-CONFIG-01~05 |
| S-03 模板广场 | EP-CONFIG-06~07、EP-IDENT-01（下架鉴权）；【R20】EP-AUDIT-01（发布与下架事件） |
| S-04 比赛记录与复盘 | EP-TIMER-01/04/06（记录字段复用）、EP-PROTECT-02（载荷配额） |
| D-01 权限与用户治理 | EP-IDENT-01/03；【R20】EP-AUDIT-01（治理事件）、EP-IDENT-06（两步验证重置渠道）；【R23】EP-IDENT-10（A8 签发渠道、脚本通道）、EP-AUDIT-01（password_reset_issued）；【R24】EP-IDENT-12（A1 邮箱状态投影）、EP-AUDIT-01（邮件模板事件经 A10 只读展示）；【R25】EP-IDENT-04（A10 `mail.source` 只读展示，复用）、EP-MAIL-03（A10 `mail.missing` 只读展示）、EP-AUDIT-01（发信服务配置两事件经 A10 只读展示）；【R27】EP-AUDIT-01（`totp_reset` 事件不变——A7 重置同时清空通行密钥） |
| D-02 系统配置 | EP-IDENT-02（app_settings）、EP-CONFIG-05；【R20】EP-AUDIT-01（开关变更事件） |
| P-01 实时通道 | EP-SESSION-02（SSE 帧）、EP-PROTECT-01（display 窗口） |
| P-02 接口防护 | EP-PROTECT-01/02；【R20】EP-PROTECT-03；【R23】EP-PROTECT-05（限流器登记）；【R27】EP-PROTECT-05（passkeyAnonymous 与 passkeyAttempt 两个限流器） |
| P-03 离线壳 | 无业务枚举（纯技术，不入池） |
| P-04 审计日志【R20】 | EP-AUDIT-01~03、EP-PROTECT-04（留存天数与分页上限）；【R23】EP-IDENT-10/11（detail 校验）；【R24】EP-MAIL-01/EP-I18N-01（邮件模板事件 detail 校验）、EP-IDENT-11（扩 register）；【R25】EP-MAIL-02（发信服务配置事件 `detail.security` 校验）；【R26】EP-BRAND-02（站点品牌事件 `detail.mode` 校验）；【R27】EP-IDENT-13 / EP-IDENT-14（`login_succeeded.detail.method` 与 `passkey_login_succeeded.detail.path` 校验）、EP-AUDIT-04（`passkey_login_failed.detail.reason` 校验） |
| P-05 站内公告【R21】 | EP-ANN-01/02、EP-AUDIT-01（公告发布/修改/撤下三事件） |
| P-06 邮件发送【R24】 | EP-MAIL-01（模板类型）、EP-I18N-01（模板语言）、EP-AUDIT-01（模板保存与恢复默认两事件；【R24 追加】测试发送事件 `mail_test_sent`，result 可为 failure）、EP-PROTECT-05（【追加】mailTest 限流器）；【R25】EP-MAIL-02（加密方式）、EP-MAIL-03（未配置原因类别）、EP-IDENT-04（配置来源，复用）、EP-AUDIT-01（发信服务配置保存与清除两事件）；【R26】EP-AUDIT-01 不扩值（站点品牌两事件写入点在 P-08） |
| P-07 官网【R26】 | EP-BRAND-02（siteMode 生效值消费——形态判定；取值的存储与校验在 P-08） |
| P-08 站点品牌【R26】 | EP-BRAND-01（配置来源三值）、EP-BRAND-02（siteMode 存储与校验）、EP-AUDIT-01（站点品牌保存与恢复默认两事件）、EP-PROTECT-05（siteBranding 匿名公开面限流器） |

## 更新记录

| 版本 | 日期 | 更新说明 |
|------|------|---------|
| v1.9 | 2026-12-25 | 【R27】前瞻设计枚举入池（均标注【R27】，设计稿、未实现）：EP-AUDIT-01 由 35 值扩至 **40** 值（S-01 通行密钥增 `passkey_login_succeeded`、`passkey_login_failed`（可取 failure）、`passkey_added`、`passkey_removed`、`passkey_renamed`——detail 白名单 `path` / `reason` / `remaining` / `nameLength`，不记凭据标识、公钥与名称全文；`login_succeeded` 的 detail 白名单由空扩为 `method`；本人登录记录八类扩为十二类）；新增 EP-IDENT-13（登录方式 `password` / `passkey`——S-01 写入与 P-04 校验两方）、EP-IDENT-14（通行密钥登录路径 `passwordless` / `second_factor`——同两方）、EP-AUDIT-04（通行密钥登录失败原因 `verification_failed` / `counter_regression` / `account_disabled`——同两方）；EP-IDENT-07 的 `totp_enroll` 判定注记修订（标识不变）；EP-PROTECT-05 增 `passkeyAnonymous`（per-IP 60 次 / 15 分钟）与 `passkeyAttempt`（per-账号 5 次失败 / 15 分钟）两行；新增 EP-PROTECT-06（通行密钥参数与配置——挑战、上限、名称、算法、验证器要求、计数器、两个覆盖键、本地开发取值、停用条件）；EP-PROTECT-04 的隐私说明版本行补 R27 预期版本与占位符说明；EP-AUDIT-02 补 `passkey_login_failed` 可取 failure；§5 覆盖对照更新 S-01 / D-01 / P-02 / P-04 四行；§4 本地存储键本轮不变（D4 如需新增客户端键再回填） |
| v1.8 | 2026-12-21 | 【W-1 就地修订（Gate 意见，版本号不变）】EP-PROTECT-05 表 mailTest【R24 追加】行补回丢失的「来源」列（P-06 API v1.1 §4.4.6，R24 追加 D161），siteBranding【R26】行去掉被并进的多余列——两行恢复各 7 列、与表头一致；取值、窗口、阈值、env 键、键与作用点零变更 |
| v1.8 | 2026-12-21 | 【R26】前瞻设计枚举入池（均标注【R26】，设计稿、未实现）：EP-AUDIT-01 由 33 值扩至 **35** 值（P-08 站点品牌增 `site_branding_updated`——detail 白名单 `nameLength`/`hasLogo`/`color`/`publicBase`/`mode`、不记 Logo 图片数据与名称全文；`site_branding_cleared`——无专属字段；均恒 success 类）；新增组 §3.10 站点品牌（EP-BRAND）——EP-BRAND-01（配置来源三值 `admin`/`env`/`default`，仅 P-08 单模块消费、不入 common-enums；与 EP-IDENT-04 两值不同构不复用，D247）与 EP-BRAND-02（官网形态开关取值 `site`/`app`，跨 P-08/P-07、入 common-enums v1.7 §3）；EP-PROTECT-05 增 `siteBranding` 行（匿名品牌出口 per-IP 120/min，两端点共用）；EP-MAIL-03 `link_base` 行注记随发信链接基址兜底链改述（`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`，D253）；§5 覆盖对照更新 P-04/P-06 两行并新增 P-07/P-08 两行；§4 本地存储键零变化 |
| v1.7 | 2026-12-21 | 【D190 已确认（负责人补充裁定 2026-12-21，就地，版本号不变）】EP-MAIL-02 加密方式取值集合确认为两项 `starttls` / `ssl`，**不含「不加密」**（需求澄清摘要的默认处理项不采纳）；§3.9 EP-MAIL-02 的未决注记改为已确认，取值与消费不变；P-06 PRD v1.2 §13 D190 同步改为已确认，select-pool SP-14 两行标签与 admin-page v3.0 不变 |
| v1.7 | 2026-12-20 | R25 前瞻设计枚举入池（均标注【R25】，设计稿、未实现）：EP-AUDIT-01 由 31 值扩至 **33** 值（P-06 发信服务配置增 `mail_settings_updated`——detail 白名单 `host`/`port`/`security`/`fromMasked`/`hasPassword`、不记密码与账号；`mail_settings_cleared`——无专属字段；均恒 success 类）；新增 EP-MAIL-02（发信服务加密方式 `starttls`/`ssl`——取值集合于 2026-12-21 确认为两项、不含「不加密」，D190）与 EP-MAIL-03（发信服务未配置原因类别 `host`/`from`/`link_base`/`password`）；EP-IDENT-04 登记复用（P-06 配置来源 `source` 跨 D-02/P-06/D-01 三方）；EP-PROTECT-05 注记 P-06 七端点仍仅 MAIL-TEST 限流；§5 覆盖对照更新 D-01/P-04/P-06 三行；§4 本地存储键零变化 |
| v1.6 | 2026-12-20 | R24 追加需求（D160~D163）枚举入池：EP-AUDIT-01 由 30 值扩至 **31** 值（P-06 MAIL-TEST 增 `mail_test_sent`——result 可为 success/failure，首个可 failure 的治理触发事件；detail 白名单 `maskedAddress` 复用既有校验器）；EP-PROTECT-05 增 mailTest 限流器一行（POST /api/admin/mail/test 按账号 5/h——真实 SMTP 外发防误触连发）；§5 覆盖对照 P-06 行随 EP-AUDIT-01 更新 |
| v1.5 | 2026-12-19 | R24 前瞻设计枚举入池（均标注【R24】）：EP-IDENT-11（邮箱绑定动作）扩第三值 `register`——注册时填写邮箱沿用 `email_bind_requested/completed` 两事件注明来源（S-01 API v1.3，不新增事件类型）；新增 EP-IDENT-12（邮箱状态 unbound/pending/verified——D-01 A1 读出时派生的投影，语义归属 S-01）；EP-AUDIT-01 由 28 值扩至 30 值（P-06 邮件模板管理增 mail_template_updated、mail_template_reset，detail 白名单 `type`/`language`/`subjectLength`/`bodyLength` 与概要不抄正文注记随行）；EP-PROTECT-05 增 registerEmail 限流器一行（REGISTER 带 email 按归一化地址 5/h，无论占用与否都计数）；新增 §3.9 邮件（EP-MAIL）组与 EP-MAIL-01（邮件模板类型 password_reset/email_verify——模板语言复用 EP-I18N-01 不另设枚举）；§5 覆盖对照更新 S-01/D-01/P-04 三行并新增 P-06 一行；§4 本地存储键零变化（模板编辑在服务端，无新客户端键） |
| v1.4 | 2026-12-19 | R23 前瞻设计枚举入池（均标注【R23】）：新增 EP-IDENT-10（密码重置通道 admin/email/script——`passwordReset.channel` 子文档只取 admin/email）、EP-IDENT-11（邮箱绑定动作 bind/change）；EP-AUDIT-01 由 23 值扩至 28 值（password_reset_issued、password_reset_email_requested、password_reset_completed、email_bind_requested、email_bind_completed，detail 白名单与负面清单注记随行——只记脱敏地址不记令牌与邮箱全文）；EP-PROTECT-01 增 passwordResetRequest 限流器一行、新增 EP-PROTECT-05（找回与邮箱按键限流：per-邮箱 5/h、per-账号 5/h）；§4 本地存储键增 `email.promptDismissed`（绑定引导提示关闭只记本机）；§5 覆盖对照更新 S-01/D-01/P-02/P-04 四行 |
| v1.3 | 2026-12-19 | R21 前瞻设计枚举入池（均标注【R21】）：新增 §3.8 站内公告域 EP-ANN-01（公告级别 normal/important，仅影响配色）、EP-ANN-02（公告状态 active/withdrawn）；EP-AUDIT-01 由 20 值扩至 23 值（announce_published/updated/withdrawn，detail 白名单见 P-05 API §4.4.8）；§4 本地存储键增 `announce.dismissedRevision`（横幅关闭只记本机）；§5 覆盖对照增 P-05 一行 |
| v1.2 | 2026-11-24 | R20 前瞻设计枚举入池（均标注【R20】）：新增 EP-IDENT-05~09（二次验证方式、两步验证渠道、登录后待办步骤、登录结果状态、同意渠道）、EP-AUDIT-01~03（审计事件类型 20 个取值、审计结果、登录失败原因）并新增 AUDIT 域、EP-PROTECT-03（两步验证按账号尝试限流）、EP-PROTECT-04（两步验证、隐私说明与审计留存参数）；EP-PROTECT-01 增 privacy 限流器一行；§5 覆盖对照同步 |
| v1.1 | 2026-11-11 | （补记）全量补档轮 Gate 1 的 W-2 处置增补 4 个派生枚举：EP-IDENT-04 `source`、EP-CONFIG-08 `visibilityState`、EP-SESSION-12 `rtcState`、EP-SESSION-13 `reportFailure`。INDEX 当时已登记为 v1.1，但本文件的版本头与更新记录未同步，此处补齐 |
| v1.0 | 2026-11-11 | 初始生成：逆向归档现有代码常量，6 域 32 组枚举/配额全部逐条核对源文件行号；未登记任何代码中不存在的取值 |
