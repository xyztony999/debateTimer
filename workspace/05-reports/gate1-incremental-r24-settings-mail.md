# Gate 1 验证报告 — 增量轮 R24「设置与后台分区、邮件模板与注册邮箱验证」

**检查时间**：2026-12-19
**检查者**：引擎流水线设计门控检查员（validation skill，Gate 1）
**编号源声明**：检查项编号唯一来源为引擎规则 `G1-01~G1-11`（engine-rules.md §二，1.1.4 payload）；本报告另按 ask 要求执行 ask 自带专项检查 ①~⑩，两者编号不混用。
**判定**：**WARN（无阻断项；2 项 WARN 待确认 + 2 项注记，均为登记与计数级，不涉及接口契约、枚举取值、路径、数据边界与流程次序）**。按 D119 裁定（两道门控判定非 PASS 即停下等负责人裁定），本报告停在 WARN 等待裁定，不建议在未处置前进入代码阶段。

## 0. 范围与口径

- 检查对象：ask 给出的架构 / PRD / 接口 / 交互 / 横切五组产物清单（本轮全部逐一实读，见 §6 阅读清单）。历史文档中本轮未改动的部分不在检查范围。
- 上一轮状态基线：R23 已发版（PR #94，管理员签发通道上线，邮件通道待启用）；R24 为 D1~D4 全阶段设计增量，Gate 1 待跑。
- 证据口径：文件与行号引用均为本次会话实读；检索类证据附命令与结果。

## 1. ask 专项检查 ①~⑩

### ① 需求摘要用户裁定逐条落实 — PASS

R24 设计说明 §2.1 的裁定落实表（R24-分区与邮件设计说明.md:259-272）逐条核对其声称的落点，全部属实：

| 裁定 | 落实证据（实读） |
|------|-----------------|
| D114-1 模板在本应用后台、SMTP 通用配置不绑服务商 | AA v1.6 §2.4.6/§2.4.6.1/§2.4.6.2（application-arch.md:390-410，拆两子模块）；P-06 PRD §1/§3（P-06-mail-sending.md:18-46）；P-06 API 三端点（api-P-06-mail.md:273-278）；管理界面=后台邮件区域（admin-page.md:454-482 §4.10） |
| D114-2 HTML 排版 | R24 §4 六份默认 HTML 模板（R24:324-433）+ §5 兼容规范八条（R24:435-446） |
| D114-3 写源码+实时预览、不做可视化编辑器、前端不新增依赖 | admin-page §4.11 FX-42c/42d（多行文本框 + 沙箱 iframe，admin-page.md:491-492）；P-06 API DA-5/D136（sanitize-html 仅服务端、预览为前端原生 iframe，api-P-06-mail.md:38,56）；P-06 PRD §3.2/§5.6（P-06-mail-sending.md:50,133-137） |
| D114-4 四条默认做法 | ①正文必含 {{link}} 且保存校验不合规存不进去：P-06 API §4.4.2 校验次序 + §3.4 错误码 `Template must contain the {{link}} placeholder`（api-P-06-mail.md:290-292,132）；②没设置过用默认：P-06 API §4.1.4 步骤 1 + INV-3/INV-4（api-P-06-mail.md:200,189-191）；③发信模板有问题自动回退默认：P-06 API §4.1.4 步骤 6 / DA-6（api-P-06-mail.md:205,39）；④修改记审计：`mail_template_updated`/`mail_template_reset` 两事件（P-04 PRD §3.3 #26/#27，P-04-audit-log.md:92-93；P-06 API §4.4.6） |
| D114-5 邮件服务先不定、本轮通道仍关闭 | R24 §13 上线说明（R24:625-628：无新环境变量、服务器继续不配置 SMTP、`mailReady=false` 用户面整体收起、后台区域照常可用）；admin-page §4.10 横幅 `mailReady===false` 恒显（admin-page.md:456） |
| D115 设置页三栏、每栏独立网址、保存按钮只属赛制模板栏 | S-01-account §5.0 FX-15a/15b（S-01-account.md:154-155，三网址 `/settings`·`/settings/timer`·`/settings/account`；FX-15b「保存按钮只属于赛制模板栏」原文引用裁定）；R24 §1.4 ⑦（R24:196-219） |
| D116 后台七区域一页一网址、手机抽屉、邮件区域三块 | admin-page §4.0 FX-18a（七项三语导航）/FX-18d（temporary Drawer + 蒙层/Esc/焦点）（admin-page.md:91-97）；§4.10 三块（admin-page.md:458-481）；D-01 PRD FR-10（D-01-user-governance.md:128-134）；AA §2.3.1 D-01 功能说明（application-arch.md:330） |
| D117 frontend-design 方法 | R24 §1 属性表「设计方法」行（R24:11）+ §1 全章（先方案后规格）+ §1.6 对照需求自查七改四留（R24:230-240）+ D155；状态词对齐（§1.5-3：已启用/未启用、未修改/已修改、未绑定/待验证/已验证）在 admin-page 词条中兑现（`admin.mail.channelOn/channelOff`、`unchanged/edited`、`emailStatusUnbound/Pending/Verified`） |
| D118 注册邮箱选填（修订 R23 D86） | S-01 PRD §5.14（S-01-账号与准入.md:286-306）+ S-01 API REGISTER（api-S-01-auth.md:568-592）+ login §5.8（login.md:175-195）+ BA v1.5 §2.1.1.1（business-arch.md:58）+ AA §2.2.1.1（application-arch.md:161）+ FL 访客注册行（function-list.md:279）；修订登记见检查⑥ |
| D119 两道门控非 PASS 即停 | 流程约定——本轮 Gate 1 判 WARN 即停（见判定），执行即体现 |

### ② 六份默认模板三语齐全、与 R23 §8.2/§8.3 逐字一致；纯文本备用一致 — PASS

- **三语齐全**：R24 §4.1.1~§4.1.6 六份槽位表 = 两类型（重置密码/验证邮箱）× 三语言（zh-Hans/en/fr-CA），每份含 `{lang}`/`{intro}`/`{action}`/`{button}`/`{validity}`/`{not-you}` 六槽位 + 主题行，36 组文字槽位全部给出（R24:363-427）。
- **比对方法**：以 R23 设计说明 §8.2（R23-忘记密码设计说明.md:474-535）与 §8.3（R23:537-598）为基准，对 R24 §4.1.1~§4.1.6 的每个槽位**逐句人工比对**（本会话两文件全文实读后逐字核对）；再以现网 `server/lib/mailer.js` 的 `resetMailMessage`（:148-207）与 `verificationMailMessage`（:210 起）三语字符串数组做第三方印证（现网文案是 R23 §8.2/§8.3 的实现载体）。
- **比对结果**：36 组槽位逐字一致，零差异。主题三语一致（重置：重置你的 Debate Match Timer 密码 / Reset your Debate Match Timer password / Réinitialiser votre mot de passe Debate Match Timer；验证：确认你的… / Confirm your… / Confirmer votre adresse courriel…）。R24 声明的唯一排版改写（链接行→按钮，按钮文字取自上一句动词短语：设置新密码/Choose a new password/Choisir un nouveau mot de passe；完成验证/Finish the verification/Terminer la vérification）与 R23 正文动词短语逐字对应，属 R24:361 自行登记的排版规则，非文字改动。落款「—— Debate Match Timer」与 R23 正文末行一致。
- **纯文本备用一致**：R24 §4.2 声明派生文本以 R23 §8.2/§8.3 为逐字校验基准（R24:431-433）；本会话实读 `server/lib/mailer.js:148-215`，zh/fr/en 三语正文每行（含空行结构与主题）与 R23 §8.2 逐字一致；`verificationMailMessage` 起始的 zh 主题与首行与 R23 §8.3 逐字一致（R23 §8.3 基准全文已在本会话读取比对）。默认模板派生校验在代码阶段按 B1/A3 口径执行（P-06 API DA-7）。

### ③ 净化：白名单完整、基于解析器并附测试样例；{{link}} 规则；回退路径 — PASS

- **白名单完整且三处一致**：标签 35 个（逐一清点：a p div span br hr h1~h6 strong em b i u s small sub sup ul ol li blockquote table thead tbody tfoot tr td th caption img center = 35）、全局属性 12、专属属性（a.href 三协议/a.target 恒改写 _blank+rel/img.src 仅 https/img.alt/td·th colspan·rowspan）、style 属性 20（逐一清点相符）、协议表（href http/https/mailto；src https；data: 不允许）、一律去除 21 类标签（逐一清点相符）、连内容丢弃 5 类（script/style/noscript/textarea/option = 代码配置 `nonTextTags` 五值，api-P-06-mail.md:247）。三处清单（R24 §6.1、P-06 PRD §5.4、P-06 API §4.1.6 代码配置）逐项相同，无漂移。
- **基于解析器**：R24 §6.2 明确「解析→白名单重建，不在原始字符串上做正则」并列出正则绕过手法在该模型下失效的理由；§6.3 选型 sanitize-html（htmlparser2）+ 回退 parse5 的论证与 `server/bun.lock` 公告 0 条门槛；P-06 PRD §5.4/§10、P-06 API DA-5 同口径。
- **测试样例清单**：R24 §6.4 共 18 条（编号 1~18 逐一存在），覆盖 script 连内容丢弃、on* 剥除、javascript: 拒绝、哨兵往返、img 仅 https、data: 拒绝、style 属性过滤、id/class/注释剥离、保存接口集成与渲染往返（R24:471-492）。
- **{{link}} 规则**：R24 §7 七条完整——保存校验至少一次（400 文案与 P-06 API §3.4 逐字同源）、只在服务端替换、净化之后替换（哨兵往返）、存储存字面量、几次出现替换几次、其他 `{{...}}` 不识别、预览假地址占位（R24:494-504）。
- **回退路径**：R24 §8 与 P-06 API §4.1.4 一致：取模板→哨兵→净化→链接→派生，任一步失败整份放弃用默认重走；默认模板代码内置无自定义失败面；回退不写审计（运行时保护）。语言非法回退 `en`（沿 EP-I18N-01 既有回退）。

### ④ 注册流程：次序未改坏、不填邮箱一致、令牌归属与失效、泄露面、限流与审计 — PASS

- **次序固化且三处一致**：R24 §9.1 时序（R24:526-535）↔ S-01 PRD §5.14 处理次序（S-01-账号与准入.md:304-306，明写「隐私同意、是否开放注册、字段校验的先后次序不能被改坏」）↔ S-01 API REGISTER 处理顺序 ①开关→②同意→③格式（含 email）→④查重→④a 邮箱占用预检→⑤建号→⑥首用户迁移→⑦审计→⑧签发会话→⑨后台投递，限流中间件先于处理器（api-S-01-auth.md:571）。三处次序逐项相同。
- **不填邮箱与现状完全一致**：S-01 API REGISTER「不填时请求与响应和 v1.2 逐字节一致」+「响应结构不因携带 email 而变化」（api-S-01-auth.md:570,590）；S-01 PRD §5.14 选填规则与 §5.14 处理次序注「不填邮箱时上述次序中邮箱两步自然跳过，其余逐字节不变」（S-01-账号与准入.md:290,306）；login FX-52b/52d（留空即不带 email 字段，login.md:180,182）。
- **不依赖登录的验证**：EMAIL-VERIFY 改匿名持令牌、入 GATE_EXEMPT (b) 组，修订 R23 会话因子的理由完整（api-S-01-auth.md:906-925）；**令牌归属**=按 `emailPending.tokenHash` 定位候选所属账号（步骤 2，走新增部分索引 D30）；**失效条件**=24 小时过期、成功即清除、同账号重新发起覆盖作废、口令重置完成连带清除候选（api-S-01-auth.md:912-914 + S-01 PRD §7 emailPending 不变量 ④⑤，S-01-账号与准入.md:444）；失效/无效/已用统一 LINK_INVALID。
- **泄露面分析**：409 仅对「已是他人已验证邮箱」触发；泄露面显式登记于 S-01 PRD §13 G-6（S-01-账号与准入.md:554）与 §9 异常行（:509）、S-01 API D27 注（api-S-01-auth.md:72,208）、R24 §9.4（R24:552-557，含「待验证地址不触发占用、不构成第二条探测通道」）；双限流约束量级。
- **限流**：per-IP 10/h（既有）+ 新增 per-归一化邮箱 registerEmail 5/h 且无论占用与否都计数（S-01 API D28 + EP-PROTECT-05 行，enum-pool.md:478）；emailBind per-账号 5/h 既有；EMAIL-VERIFY 不限流（api-S-01-auth.md:908）。R24 §9.3 表与之一致。
- **审计**：注册路径 `registered`+`privacy_consented`（consent `consented`）→ 投递成功后后台写 `email_bind_requested {action:'register', maskedAddress}`（consent `consented`——同意发生在同一请求内）；验证完成写 `email_bind_completed`（consent 改 `consentOf(候选所属账号)`）（api-S-01-auth.md:583,915,935；P-04 API §4.4.5 行 :450-451）。不记令牌与邮箱全文。

### ⑤ 审计事件在所有必须登记的地方都登记 — **WARN（W-1）**

四处登记点核对：

| 登记点 | 结果 |
|--------|------|
| 白名单（P-04 PRD §3.3 #26/#27 + #24/#25 action 扩 register + 负面清单补模板正文全文） | ✅（P-04-audit-log.md:92-93,90,108-109,322） |
| 枚举池 EP-AUDIT-01 30 值 / EP-MAIL-01 / EP-IDENT-11 扩值 / EP-IDENT-12 | ✅（enum-pool.md:504-546,584-591,127-141；本会话点数 EP-AUDIT-01 表行 = 20 基础 + 3 公告 + 5 找回 + 2 邮件 = 30，无重复） |
| 选择池 SP-12 分组（`mail` 组 2 选项，9+1+5+4+3+5+2+1=30） | ✅（select-pool.md:128-129,156） |
| **前端事件分组与三语词条表（admin-page.md）** | ❌ **缺**：admin-page.md 全文检索 `mail_template` 零词条行——`audit.event.mail_template_updated` / `audit.event.mail_template_reset` / `audit.eventGroup.mail` 三组三语词条未登记（grep 证据：`grep -n "mail_template\|eventGroup.mail" admin-page.md` 仅命中 §3 引用行与 M3 自检行，无词条表行）；且 §4.6 筛选区描述（admin-page.md:233）仍写「下拉按五组分组显示」——该行在 R23 轮加 recovery 分组后已过时（应为六组），本轮 mail 分组后应为七组。R23 轮的五个事件词条是在 §4.8 登记的先例（admin-page.md:205-214），本轮应同法补登记 |

处置建议：按 SP-12 v1.4 的 `mail` 分组在 admin-page.md 词条区补 `audit.event.mail_template_updated`（修改邮件模板）/ `audit.event.mail_template_reset`（恢复邮件模板默认）/ `audit.eventGroup.mail`（邮件模板）三语 9 格，并把 §4.6 分组句改为七组（沿 R23 先例放 §4.8 或 §4.10 附近均可，需有登记行）。

### ⑥ 上一轮「注册页不动」裁定的修订已在相关 PRD 与文档登记 — PASS

修订登记点逐一核对（R23 D86 → R24 D118）：

- BA v1.5：更新记录行明写「修订 R23 D86『注册页不动』裁定」（business-arch.md:271）+ 2.1.1.1 业务说明改写（:58）。
- AA v1.6：更新记录 D118 行「修订 R23 D86」（application-arch.md:486）+ §2.2.1.1 功能说明（:161）。
- FL v1.7：更新记录（function-list.md:447）+ 访客注册行补选填（:279）。
- S-01 PRD v1.3：§1 增量行明写「本条修订 R23 用户裁定 D86 的『注册页不动』」（S-01-账号与准入.md:27）+ 更新记录「修订登记：R23 D86→R24 D118」（:660）+ §3.2【R23 修订】【R24 再修订】改写（:68）。
- login v1.3：§5.8 节标题与更新记录均注「修订 R23 D86」（login.md:175,263）。
- S-01 API v1.3 changelog：EMAIL-VERIFY 行注「修订 R23 的会话+令牌双因子」；REGISTER 行注修订来源（changelog.md:14-16）。
- R23 设计说明 §7.1：【R24 补充】注记注册收集场景并回指 D118 修订 D86（R23-忘记密码设计说明.md:217）。
- INDEX D1 行：D118 条目注「修订 R23 D86『注册页不动』」（INDEX.md:18）。

同批修订 R23 D99（候选不进管理面→脱敏进管理面）与 R23 D109（双因子→单因子）亦在 S-01 PRD §5.10/§5.14、D-01 PRD FR-2/DA-14、S-01 API D29、admin-page FX-025a 各自登记（S-01-账号与准入.md:235,654；D-01-user-governance.md:41,50,84,261）。

### ⑦ 隐私说明修订草案补注册场景、仍为草案、无合规结论 — PASS

- **注册场景三语并入**：R23 §7.4 zh 邮箱条目带【新增】【R24 补充】标注并含「注册时也可以填写（选填），填写后会收到一封验证邮件，验证之前账号照常使用、只是不能用邮箱找回密码。」（R23:260）；§7.5 en [R24 supplement]（:327）；§7.6 fr-CA [Complément R24]（:394）；§7.3 第一节对照行同步（:235）；§7.7 审定事项新增第 7 条（:457）；§7.1 增补充说明（:217）。三语句子语义一致（表述随语言自然，非逐字互译——与 R23 §7.7 第 5 条「三语表达同一组事实」口径一致）。
- **仍是草案**：R23 §7.1「供负责人审定」「草案仍是技术事实草稿、待负责人审定」（:213,217）；R24 §10 汇总表 + 「审定提示：……措辞是否需要更强的目的限定由负责人定」（R24:568-580）；占位符安全缺省保持（任一未填则不配 SMTP、不发布新版，R23 §7.2）。
- **无合规结论**：禁用语扫描（`grep -rn "已合规|确保合规|确保符合|符合 PIPL|符合 GDPR|符合 PIPEDA|已符合|完全合规|确保满足"` 覆盖本轮全部产物 + INDEX）退出码 1（零命中）。
- **privacyNotices.js 未改**：`git diff --stat server/lib/privacyNotices.js` 零输出、`git status --porcelain` 零输出（约束基线成立）。

### ⑧ 迁移章节 e2e 调整清单与 e2e 目录现状对得上 — PASS（附注记 I-2）

R24 §11.2 七个文件逐个实读核对（sed/grep -n 精确到行）：

| 清单引用 | 实读结果 |
|---------|---------|
| `e2e/account-admin.e2e.js:43-44` | ✅ :43 `await page.goto('/settings?ownerId=e2euser');`、:44 h2「Account and security」断言，逐字相符 |
| `e2e/account-admin.e2e.js:57-59,63` | ✅ :57/:58/:59 恰为三个 admin 端点 mock（users/configurations/settings·registration），:63 `goto('/admin')` |
| `e2e/announcements.e2e.js:39-41,49-52,71-72` | ✅ :39-41 emptyAdminLists 三 mock、:49-52 weekFromNowInput（公告表单自动下线时间助手）、:71-72 `goto('/settings')`+h2「Account and security」断言 |
| `e2e/registration-toggle.e2e.js:56-60` | ✅ :56 `goto('/admin')`、:60 `getByRole('switch')`（无名字） |
| `e2e/admin-deeplink.e2e.js:73,79` | ✅ :73 本人深链、:79 他人深链（`/settings?ownerId=…&name=…`） |
| `e2e/security.e2e.js:610` | ✅ :610 `expect(page).toHaveURL(/\/gate\?next=%2Fadmin$/)` |
| `e2e/password-recovery.e2e.js:352-392` | ✅ 范围覆盖 /verify-email 全部用例；「三例」实为**两个 test 函数**覆盖三个场景（:354 自动验证成功；:370 死链 + 未登录被送登录且令牌保留合并在同一用例内，:392 附近收尾）——场景枚举准确，用例计数表述见 I-2 |
| `e2e/mocks.js:11 AUTH_STATUS 含 mailReady:false` | ✅ :11 恰为 `export const AUTH_STATUS = { …, mailReady: false }`（:9-10 为其注释） |
| `src/utils/announcement.js:21 /^\/admin$/` | ✅ :21 恰为 BANNER_PATHS 内 `/^\/admin$/,` 一行 |
| e2e 目录现状 | ✅ 七个被引用文件全部存在（`ls e2e/`：account-admin、admin-deeplink、announcements、password-recovery、registration-toggle、security、mocks 等 13 项） |

### ⑨ 应用架构、功能清单、INDEX 的版本/计数/编号接续一致 — PASS（附 WARN W-2 计数项）

- **版本链**：BA v1.5 / AA v1.6 / FL v1.7 / R23 说明 v1.0（就地增补）/ R24 说明 v1.0 / P-06 PRD v1.0 / P-06 API v1.0 / S-01 PRD v1.3 / S-01 API v1.3 + changelog v1.3（6 行）/ D-01 PRD v1.3 / D-01 API v1.3 / D-02 PRD v1.2 / P-04 PRD v1.2 / P-04 API v1.3 + changelog v1.3（2 行）/ enum-pool v1.5 / common-enums v1.4 / select-pool v1.4 / admin-page v2.0 / S-01-account v1.2 / login v1.3 / password-recovery v1.1——各文件文档头版本与其更新记录行、INDEX 文档清单行三方一致（逐一比对）。
- **模块计数**：AA 子模块逐一清点 = 9（核心）+ 18（支撑）+ 0（基础）+ 4（P-05×2 + P-06×2）= **31**，模块 15——与 AA 更新记录「模块 15 不变、子模块 29→31」、FL 首段 15/31、INDEX D1 行一致。
- **菜单计数**：FL 逐一清点 = 计时操作员 6 + 注册用户 11 + 管理员新增 12 + 访客 4 + 大屏观众 1 = **34**——与 FL「菜单 32→34」、INDEX D1 行一致。新增两菜单（后台总览 :225、邮件 :263）均在管理员章。
- **决策编号接续**：上一轮止于 D113；本轮 D114~D119（用户裁定）→D120~D124（D1）→D125~D133（D2）→D134~D141（P-06 API 全局表）→D142~D147（S-01 D26~D31 全局落点，D32=D140 落点）→D148/D149（D-01 DA-14/DA-15）→D150~D155（D4 方案）→D156~D159（D4 规格），连续无断号无重号；INDEX 架构速览决策索引行已登记到 D149（INDEX.md:124）。
- **新增路径计数**：三段式 4 条（mail-templates×3 + overview/summary）——INDEX D3 行与 P-06 API/D-01 API 实文一致；S-01 本轮零新增路径（changelog「仍 19 个」）。
- **词条计数**：见 W-2——admin.mail.* 实测 26 键 vs 各处声明 24 键（三语合计实测 56 vs 声明 54）；同族两处文档内小计数失配（S-01-account unsaved 3 vs 表 4；login §5.8 表头 4 vs 表 5——其更新记录 5 键正确）。

### ⑩ 界面文案三语齐全、直白、无实现细节词；线框图与规格一致 — PASS

- **三语齐全**：本轮新增词条表全部三列齐备——admin-page §4.9/§4.10/§4.11（nav 8/overview 6/mail 26）、S-01-account §5.0（7）、login §5.8（5）、password-recovery §5.4（4）。无单语缺格。
- **直白、说结果与下一步**：抽检关键句——缺占位符「正文里没有 {{link}} 占位符——邮件发出去时，一次性链接会无处可放。请在正文里至少写一次 {{link}}。」；净化移除「部分不安全内容已被移除（例如脚本标签）。预览与保存结果即最终邮件形态。」；409「这个邮箱已被使用。换一个邮箱，或留空继续注册。」（两条出路）；未启用横幅「邮件功能尚未启用：在服务器上配置好邮件发送服务后，这里编辑的模板会自动生效。」——均无感叹号堆叠、无空洞夸赞、无系统腔。
- **无实现细节词**：用户可见文案无环境变量名/接口名/数据库词——`channelOffBanner`/`channelOffHint` 说「在服务器上配置好邮件发送服务」「按部署说明配置」而非 SMTP 键名（P-06 PRD §5.8 明文约束「不出现环境变量键名等实现细节」，admin-page.md:456,464 兑现）。
- **线框图 ↔ 规格逐张一致**：①后台骨架（220px 实心导航、七网址、返回计时台在导航底部、AppBar 保留语言/暗色/退出）↔ admin-page FX-18a/18c/§7 FX-125；②抽屉（蒙层/Esc/焦点圈定/汉堡 aria-label）↔ FX-18d/18e；③总览（五状态行 + 最近动态 + 常用入口、无 KPI 卡）↔ §4.9 FX-40b~40e（状态词与邮件区域同一对词）；④区域搬迁对照（七行）↔ §4.0 归属表；⑤邮件区域三块（恒显横幅/通道状态/六行列表/找回密码说明）↔ §4.10 FX-41a~41c；⑥编辑视图（50/50 分栏、500ms 预览、缺占位符提示、保存/取消、未保存拦截）↔ §4.11 FX-42a~42i；⑦设置页三栏（三网址、Tab、保存按钮只属赛制模板栏、跨栏保留 + 离开确认、深链落赛制模板栏）↔ S-01-account FX-15a~15f。未发现线框与规格矛盾。

## 2. G1-01~G1-11 通用检查

| 编号 | 检查项 | 结果 | 证据（本轮增量范围内） |
|------|--------|------|----------------------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA v1.6 P-06 两子模块 ↔ P-06 PRD/API 模块编码与 §3.3 对照；AA D-01/D-02 功能说明 ↔ D-01 PRD FR-10/FR-11、D-02 PRD FR-3；BA §2.1.1.1/§2.1.1.6 ↔ S-01 PRD §5.14；FL 菜单 ↔ P-06 PRD §3.3 对照表、admin-page 上游依据；架构树第三部分与第二部分同步（application-arch.md:424-476） |
| G1-02 | PRD 覆盖所有业务场景和角色 | PASS | P-06 PRD G1~G5 自检全过且实核（角色表含管理员/调用方/审计机制/无入口三类用户；做什么/不做什么齐备 §3）；S-01 §5.14 覆盖选填/占用/并发同址候选/单因子/限流/审计/泄露面/投递失败各分支（§5.14、§9【R24】三行、§13 G-6/G-7）；D-01 FR-10/FR-11、D-02 FR-3、P-04 #26/#27 各覆盖其场景 |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | PASS | P-06 API：三端点三段式 + 请求体/响应 JSON/错误码表 8 行（含 401/403/GATE_REQUIRED/500）+ 渲染入口签名；S-01：REGISTER/EMAIL-VERIFY 详情修订 + 错误码新增 3 行（EMAIL_FORMAT/EMAIL_TAKEN/429 registerEmail）；D-01：A10 详情 + A1 字段表；P-04：查询接口结构零变更声明与扩值登记 |
| G1-04 | 交互设计覆盖所有页面类型 | PASS | admin-page（config：列表/表单/详情裁剪如实标注；新增列表态↔编辑态两视图）、S-01-account（表单区块 + 三栏骨架）、login（表单页新字段）、password-recovery（表单页 + 四态状态卡）；无遗漏页面类型未标注 |
| G1-05 | API 字段与交互规格字段对齐 | PASS | FX-025a `emailStatus`/`emailPendingMasked` ↔ D-01 A1 DA-14 三态判定逐字同源；邮件区域数据字段（mailReady/edited/defaultSubject/defaultHtml/updatedAt/updatedBy）↔ MAIL-TPL-CURRENT 响应逐字段；login 邮箱字段与 EMAIL_FORMAT/EMAIL_TAKEN/429 错误分支 ↔ REGISTER；verify 成功卡 {{address}} ↔ EMAIL-VERIFY 响应 `email`；409 takenNote ↔ EMAIL-VERIFY 409 |
| G1-06 | 状态机定义完整 | PASS | 模板两态机（默认↔已自定义，触发=SAVE/RESET，整份替换，P-06 PRD §6 + API §4.2 一致）；emailPending 状态图加「注册时填写」入口边与「完成不再要求会话」修订边（S-01 API §4.2 :500-503 + S-01 PRD §6 第 6 项一致） |
| G1-07 | 枚举统一且无冲突 | PASS | EP-AUDIT-01 30 值无重复（点数）；EP-MAIL-01 新入池（二值）；EP-IDENT-11 扩第三值 register（bind/change/register 无冲突）；EP-IDENT-12 新增三值；模板语言复用 EP-I18N-01（common-enums §2 规则 2，未另设枚举）；API 引用枚举全部在池有定义（P-06 API M3 自检复核属实） |
| G1-08 | 接口路径规范 | PASS | 本轮新增 4 条路径全部三段式：`/api/admin/mail-templates/{current,save,reset}`（读状态词+写动词，沿 privacy/announcement 先例）、`/api/admin/overview/summary`（资源+状态词）；S-01 零新增路径；既有路径未改 |
| G1-09 | changelog 已填写 | PASS | S-01 changelog v1.3 六行 + 逐章对比表；P-04 changelog v1.3 两行 + 逐章对比；P-06 API §6 v1.0 initial 行 + M1~M5 自检；四册 PageSpec 更新记录各含本轮行；五份 PRD 更新记录各含本轮行；R24 设计说明更新记录两行；R23 说明 v1.0 增补行 |
| G1-10 | 状态索引模块状态已更新 | PASS | INDEX 阶段状态 D1~D4 四段、阶段表 D1/D2/D3/D4 行、文档清单 20+ 行版本逐一与文件吻合（逐一比对，见 §1-⑨）；Gate 1 行由本报告追加 |
| G1-11 | 跨阶段模型一致性 | PASS | API 领域对象 ↔ D2 领域模型：P-06 邮件模板集聚合根+六值对象（PRD 第二部分 ↔ API §4.1.1/§4.1.2 不变量 INV-1~6 一致）；S-01 emailPending 来源三处（PRD §7/第二部分 ↔ API §1.4/§4.4）；PageSpec Action ↔ API 接口：admin-page M2 行 + 本会话抽查（邮件区域三 Action ↔ MAIL-TPL-*、总览 ↔ A10、用户表 ↔ A1 新字段、login register ↔ REGISTER、password-recovery §5.4 C04 引用与移册指路一致） |

## 3. 发现清单（待负责人裁定）

### WARN（建议修订后进入代码阶段；均为登记与计数级，不涉契约）

- **W-1 检查⑤：admin-page.md 缺两个新审计事件的显示词条与 mail 分组登记**。`audit.event.mail_template_updated` / `audit.event.mail_template_reset` / `audit.eventGroup.mail` 三组三语词条未在任何词条表登记（grep 全文零词条行）；§4.6 筛选区「下拉按五组分组显示」（admin-page.md:233）已两次过时（R23 recovery 后应为六组、本轮 mail 后应为七组）。枚举池、P-04 PRD/API、SP-12 四处已齐，唯前端词典表缺——影响：代码阶段照规格实现时下拉分组与事件显示文案无登记依据。修法：沿 R23 在 §4.8 登记五事件词条的先例（admin-page.md:205-214）补三组词条 + 更正分组句；同步把 admin-page §9 v2.0 行与 D159/INDEX 的词条合计改按实测。
- **W-2 检查⑨：词条计数声明与实测不符**。admin.mail.* 在 admin-page.md 词条表实测 **26 键**（列表态 11：channelOn/channelOff/channelOffBanner/channelOffHint/typeReset/typeVerify/unchanged/edited/editedBy/recoveryTitle/recoveryBody；编辑态 15：editTitle/backToList/subjectLabel/htmlLabel/placeholderHint/placeholderPreview/missingLink/sanitized/saved/resetConfirm/resetDone/unsavedTitle/unsavedBody/unsavedLeave/unsavedStay；grep 证据 `grep -o '`admin\.mail\.[a-zA-Z]*`' admin-page.md | sort -u | wc -l` = 26），而 admin-page §9 v2.0 行「admin.mail.* 24 键（列表态 10 + 编辑态 14）」、R24 设计说明 D159 与 INDEX D4 行「admin.mail 24、合计 54」均少记 2——三语合计实测 **56 键**。同族小计：S-01-account.md §9 v1.2 行记「settings.unsaved* 3 键」而其表实列 4 键（D159/INDEX 的 7 键=3+4 与表一致，属该册更新记录行笔误）；login.md §5.8 词条表头写「追加 4 键」而表列 5 键（其更新记录与 D159 的 5 键正确）。修法：三处声明改按实测（54→56、24→26、10/14→11/15），并顺手更正两处册内小计。

### 注记（不阻塞，顺手项）

- **I-1** S-01 PRD 文档头「状态」行（S-01-账号与准入.md:7）沿 v1.2 时的旧表述「v1.1【R20】已实现未发布；v1.2【R23】待代码阶段实现」——与自身更新记录、INDEX（v1.1 已随 PR #91 发布、v1.2 已随 PR #94 发布）不符；本轮在该行追加了 v1.3 段，建议顺手把前两段改为「已发布」。
- **I-2** R24 §11.2 password-recovery 行称「/verify-email 三例」：实为两个 test 函数覆盖三个场景（死链与未登录跳转合并在第二个用例内，e2e/password-recovery.e2e.js:354,370）；场景枚举与行号 352-392 本身准确，仅「例」字易读作三个用例。

## 4. 结论

- 增量范围核心契约全部成立：六份模板文字与现网/R23 基准逐字一致；净化白名单三处一致且基于真解析器并配 18 条测试样例；{{link}} 哨兵往返与回退路径闭合；注册次序、单因子验证、限流、审计、泄露面登记齐全；e2e 迁移清单锚点与代码现状逐行吻合；决策编号 D114~D159 连续接续；架构/清单/索引版本与计数（模块 15、子模块 31、菜单 34、枚举 30 值、新路径 4 条）全部一致；禁用语零命中；privacyNotices.js 零改动。
- 两项 WARN（W-1 前端词条登记缺口、W-2 词条计数）与两项注记均为文档登记级，处置不涉及任何接口契约、枚举取值、路径、数据边界与流程次序。
- 按 D119（两道门控判定非 PASS 即停下等负责人裁定）：**判 WARN，停下待裁定**。建议口径：按 R23/R21 轮先例「计数与登记级问题全部修订后复查」——W-1/W-2/I-1/I-2 修订后可由复查轮确认闭合再进代码阶段。

---

# 复查（第 2 轮）— 2026-12-20（设计产物按用户意见修订后，完整复查）

**复查者**：引擎流水线设计门控复查员（validation skill，Gate 1；与第 1 轮不同会话）
**复查口径**：完整复查——第 1 轮六项处置逐项核验 + ask ①~⑩ 全部重跑（含模板逐字比对、e2e 锚点逐行实读、计数重测）+ G1-01~G1-11 重跑 + 两类禁用语重扫。非只查 diff。
**判定**：**WARN（无阻断项；上一轮六项处置全部核验闭合、G1 重跑全过；新增 1 项 WARN 级词条登记项 W-3 与 5 项注记，均为文字/登记级，不涉接口契约、枚举取值、路径、数据边界与流程次序）**。按 D119 与既定「计数与登记级问题全部修订后复查」口径，停在 WARN 待修订处置。

## R-1. 上一轮六项处置核验 — 6/6 全部闭合

| 项 | 处置声明落点 | 实读核验（本会话） |
|----|--------------|--------------------|
| W-1 admin-page 缺审计词条与分组句过时 | §4.8 补三词条 + §4.6 分组更正 + select-pool 回填 | ✅ `audit.event.mail_template_updated`/`mail_template_reset`/`eventGroup.mail` 三行三语在 admin-page.md:215-217（注记 :219：中文名与 enum-pool v1.5 §3.7 一致、英法按既有风格补齐并回填 select-pool v1.5）；§4.6 筛选区改「随 SP-12 现行分组列全为**八组**」并注明与修订意见七组的差在 R21 announce 组、以 SP-12 为准（admin-page.md:238）——与 select-pool.md:129 实数八组（auth 9+privacy 1+account 5+content 4+announce 3+recovery 5+mail 2+audit 1=30 选项）逐组一致；select-pool v1.5 回填行在案（select-pool.md:134/:157） |
| W-2 词条计数实测差 2 | 五处按实测更正（合计 59） | ✅ 本会话重测：`grep -o '`admin\.mail\.[a-zA-Z]*`'` = **26 键**（列表态 11+编辑态 15，逐一列出与 §9 清单吻合）；admin-page §9 v2.0 行改 26（:640，含实测清单与「原记 24」注记）；R24 D159 改 **59 键**（R24:255，8+6+26+7+5+4+2+1=59）、§2.2 取舍登记行同步（:284）；INDEX D4 行与顶注均记 59/26（INDEX.md:12/:49）；admin.overview.* 实测 6 键（newUsers7d 2 处在案）、admin.nav.* 8 键；连带项 S-01-account §9 改「unsaved* **4 键**」（S-01-account.md:432，表实列 4：:168-171）、login §5.8 表头改「追加 **5 键**」（login.md:187，表实列 5：:191-195） |
| I-1 S-01 PRD 文档头状态行沿旧表述 | 改「已发布 + 设计稿」 | ✅ S-01-账号与准入.md:7 现为「已发布（v1.1【R20】随 PR #91，2026-11-24；v1.2【R23】随 PR #94，2026-12-19，邮件通道待启用）+ 设计稿（v1.3【R24】待代码阶段实现）」，文档性质行（:9）同步区分现网事实与前瞻设计 |
| I-2 R24 §11.2「三例」表述 | 改「两个用例覆盖三个场景」 | ✅ R24:603 现为「`/verify-email` **两个用例覆盖三个场景**：自动验证成功、死链、未登录被送登录且令牌保留」——与实读一致（e2e/password-recovery.e2e.js 两个 test 函数 :354/:371，第二个用例合并死链与未登录两断言） |
| 补查 A 横幅册白名单不覆盖分栏子网址 | banner v1.1（四条正则）+ R24 §11.2 白名单句与 isBannerPath 用例 | ✅ banner 册 v1.1：§1.2 四条正则（`^/$`、`^/settings(/timer|/account)?$`、`^/records(/[^/]+)?$`、`^/admin(/(users|templates|announcements|mail|audit|settings))?$`，:25）+ §5 挂载表按三栏七区域改写（:74-83）+ §10 v1.1 行（:157）；R24 §11.2 附注改「后台七网址加设置页三栏（横幅册 v1.1 §1.2 为准）」并补 `src/utils/announcement.test.js` isBannerPath 用例清单（R24:606）；代码落点 `src/utils/announcement.js:18-22` 实读确为两条裸路径现状（待代码阶段扩写，与清单一致） |
| 补查 B S-02 册未登记分栏 | S-02 v1.3 | ✅ 头部 v1.3/【R24】标注与状态行；Card 总览 C7/C10/C11 三行迁栏注记；§5 表单形态「页面离开无路由守卫」修订为应用内确认+beforeunload 兜底；§5.8/§5.12/§5.13 三节迁栏与横幅三栏注记；§7 路由表扩三条（`/settings`·`/settings/timer`·`/settings/account`）；§9 v1.3 行登记（git diff 全文实读）；16 Action/保存载荷/dirty 快照零变更声明与正文一致 |

## R-2. ask ①~⑩ 重跑结果

- **① 用户裁定逐条落实 — PASS（维持）**：R24 §2.1 落实表（:259-272）各落点本会话逐一复读仍属实——模板后台化（AA :390-410 两子模块、P-06 PRD/API、admin-page §4.10-4.11）；HTML 排版（§4/§5）；写源码+沙箱预览、前端零新增依赖（FX-42c/42d :496-497、DA-5/D136、PRD §3.2/§5.6）；四条默认做法（{{link}} 必含 400 文案 api-P-06:132/:290、无记录用默认 INV-3/INV-4、失败回退 DA-6/:205、两审计事件 P-04 :92-93）；邮件服务先不定（§13 :623-628、FX-42j、横幅 :461）；设置页三栏三网址与保存按钮归属（FX-15a/15b :154-155）；后台七区域七网址与抽屉（FX-18a~18g :91-97）；邮件区域三块（§4.10）；frontend-design 方法与自查（§1 属性行 :11、§1.6 七改四留 :228-240、D155）；注册邮箱选填与未启用注册页不变（S-01 PRD §5.14 :290、login FX-52a :179）。
- **② 六份默认模板三语逐字比对 — PASS（维持，本会话重新逐句比对）**：比对方法=本会话全文实读 R23 §8.2/§8.3（R23:474-598）与 R24 §4.1.1~§4.1.6（R24:363-427），36 组槽位（6 份×{lang,intro,action,button,validity,not-you}）+ 6 个主题逐字人工比对；再以现网 `server/lib/mailer.js:148-265`（resetMailMessage/verificationMailMessage 三语字符串数组）第三方印证。结果：36 组+主题+落款（骨架 :352「—— Debate Match Timer」）全部逐字一致、零差异；按钮文字（设置新密码/Choose a new password/Choisir un nouveau mot de passe；完成验证/Finish the verification/Terminer la vérification）取自上一句动词短语，与 R23 正文逐字对应，属 R24:361 自行登记的排版规则；纯文本备用部分声明与 R23 §8.2/§8.3 逐字一致并作派生校验基准（R24:431-433，代码阶段脚本比对，DA-7）。
- **③ 净化 — PASS（维持）**：三处清单本会话重新逐项比对（R24 §6.1 :448-460 ↔ P-06 PRD §5.4 :103-117 ↔ P-06 API §4.1.6 :232-249）：标签 35（清点相符）、全局属性 12、style 属性 20（清点相符）、去除清单 21 类（清点相符）、连内容丢弃 5 类 = `nonTextTags` 五值（api-P-06:247）、协议表（href 三协议/src 仅 https/data: 不允许）三处相同。解析器要求与 sanitize-html/parse5 回退论证三处同口径；§6.4 十八条样例逐一在案（:473-492）；{{link}} 七条规则（§7 :494-504）与保存校验次序（api §4.4.2 :290-292：长度→计数→哨兵→净化→还原→复验）与回退路径（§8 :506-520 ↔ api §4.1.4）闭合。
- **④ 注册流程 — PASS（维持）**：次序三处一致（R24 §9.1 :526-535 ↔ S-01 PRD §5.14 处理次序 :304-306（含「不能被改坏」原文）↔ S-01 API REGISTER ①开关→②同意→③格式（含 email）→④查重→④a 占用预检→⑤建号→⑥迁移→⑦审计→⑧会话→⑨后台投递、限流先于处理器（:571））；不填邮箱逐字节一致（api :570/:590、PRD :290/:306、login FX-52b/52d :180/:182）；令牌单因子修订理由完整（api :906-908）、归属按 `emailPending.tokenHash`+新增部分索引（:912、:1006-1013）、失效条件四条（:912-913 + PRD §7 ④⑤ :444）；泄露面显式登记（PRD §13 G-6 :554、§9 :509、api D27 :72、R24 §9.4 :552-557）；双限流无论占用与否都计数（api D28 :73、EP-PROTECT-05 registerEmail 行 enum-pool:478）；审计写点（registered+privacy_consented consent=consented、投递成功后 email_bind_requested{action:'register'}、完成 email_bind_completed consent=consentOf(候选所属账号)——api :583/:915/:935、P-04 API :450-451）。
- **⑤ 审计事件四处登记 — PASS（W-1 处置后闭合）**：白名单（P-04 PRD #26/#27 :92-93+#24/#25 扩 register :90-91+负面清单补模板正文 :108-109）；枚举池（EP-AUDIT-01 本会话逐行清点 §3.7 表 = 20 基础+3 公告+5 找回+2 邮件 = **30 行无重复**；EP-MAIL-01 §3.9 :584-591；EP-IDENT-11 三值 :127-135；EP-IDENT-12 :137-145；EP-PROTECT-05 :472-480）；选择池（SP-12 八组 30 选项 + v1.5 三语标签回填）；前端事件分组与词条表（admin-page §4.8 三词条 :215-217 + §4.6 八组 :238）——四处齐。
- **⑥ 「注册页不动」修订登记 — PASS（维持）**：BA v1.5（:271 + :56-58）、AA v1.6（:486 + :161）、FL v1.7（:447 + :279）、S-01 PRD（§1 :27、§3.2 :68、§13 增量 :654、更新记录 :660）、login（§5.8 标题 :175、§9 :263）、S-01 changelog（:14-19）、R23 §7.1（:217）、INDEX D1 行（:18）逐点复读在案；D99/D109 两同批修订的登记点亦复读在案。
- **⑦ 隐私草案 — PASS（维持）**：R23 §7.4 zh 邮箱条目【新增】【R24 补充】含注册选填句（:260）、§7.5 en（:327）、§7.6 fr（:394）、§7.3 首行（:235）、§7.7 第 7 条（:457）、§7.1（:217）逐一复读；R24 §10 汇总与审定提示（:568-580）；占位符安全缺省（§7.2 :229）。「仍是草案」「供负责人审定」措辞在案；两类禁用语全量重扫零命中（命令与输出见 R-4）；`git status --porcelain server/lib/privacyNotices.js` 与 `git diff --stat` 零输出（约束基线维持）。
- **⑧ e2e 迁移清单与现状 — PASS（维持，本会话逐文件重新实读）**：`ls e2e/` = 12 项，七个被引用文件全在。逐锚点：account-admin.e2e.js :43 `goto('/settings?ownerId=e2euser')`、:44 h2「Account and security」；:57-59 恰为 users/configurations/settings·registration 三 mock、:63 `goto('/admin')`；announcements.e2e.js :39-41 emptyAdminLists 三 mock、:48-52 weekFromNowInput、:71-72 `goto('/settings')`+h2 断言；registration-toggle.e2e.js :56 `goto('/admin')`、:60 `getByRole('switch')`；admin-deeplink.e2e.js :73 本人深链、:79 他人深链（`/settings?ownerId=…&name=…`）；security.e2e.js :610 `toHaveURL(/\/gate\?next=%2Fadmin$/)`；password-recovery.e2e.js :352-392 覆盖 /verify-email 全部用例（两个 test 函数三场景，I-2 修订后的表述与现状吻合）；mocks.js :11 `AUTH_STATUS` 含 `mailReady:false`（:9-10 注释）；src/utils/announcement.js :21 恰为 `/^\/admin$/,` 一行。清单的「R24 调整」列与上述现状一一对得上。
- **⑨ 版本/计数/编号 — PASS（计数项 W-2 处置后闭合）**：版本链 25 份文档头与更新记录、INDEX 文档清单三方逐一比对吻合（BA v1.5/AA v1.6/FL v1.7/R23 v1.0/R24 v1.0/P-06 PRD v1.0/P-06 API v1.0/S-01 PRD v1.3/S-01 API v1.3+changelog v1.3 六行/D-01 PRD v1.3/D-01 API v1.3/D-02 PRD v1.2/P-04 PRD v1.2/P-04 API v1.3+changelog v1.3 两行/enum-pool v1.5/common-enums v1.4/select-pool v1.5/admin-page v2.0/S-01-account v1.2/login v1.3/password-recovery v1.1/banner v1.1/S-02 v1.3）；AA 子模块 `grep -cE '^##### 2\.'` = **31**、模块 15（§2 各模块小节清点）——与 AA :486、FL :10、INDEX 一致；FL 菜单逐章清点 = 6+11+12+4+1 = **34**——新增「后台总览」:225、「邮件」:263 均在管理员章；决策 D114~D159 逐号检索本轮八份核心文档全部在案、无断号无重号；新增路径 4 条三段式（mail-templates×3 + overview/summary :165/:167）+ S-01 零新增（M2 :1063）；EP-AUDIT-01 30 值无重复。词条计数：admin.mail 26、admin.nav 8、admin.overview 6、settings.tab 3+unsaved 4、auth.email 5 全部与声明一致——唯 password-recovery §5.4 一处口径出入，见 W-3。
- **⑩ 界面文案 — PASS（附新发现 W-3，见 R-3）**：本轮新增词条表三列齐备（admin-page §4.9/4.10/4.11 共 40 行、S-01-account §5.0 七行、login §5.8 五行、admin-page §4.8 三行）；抽检关键句维持直白（缺占位符/净化移除/409 两条出路/未启用横幅——复查复读无感叹号堆叠、无空洞夸赞、无系统腔）；用户可见文案无环境变量名/接口名/数据库词（channelOffBanner/channelOffHint 复读仍指向「部署说明」）；线框七张与规格逐张复读无矛盾（后台骨架↔FX-18a~18c/§7 FX-125；抽屉↔FX-18d/18e；总览↔§4.9 FX-40a~40e；区域搬迁↔§4.0 归属表；邮件区域三块↔FX-41a~41c；编辑视图↔FX-42a~42k；设置页三栏↔S-01-account FX-15a~15f）。唯一例外为 password-recovery §5.4 的三处词条级出入（W-3），不影响线框与规格的结构一致性。

## R-3. 本轮新发现（待修订处置）

### WARN（登记/文字级，不涉契约）

- **W-3 password-recovery §5.4（/verify-email 移入规格）词条登记三处出入**（本轮新增节，第 1 轮未逐字核到）：
  1. **`account.email.verify.done` 的引用值与现值不符**：FX-31e 引用为「邮箱已验证：{{address}}」（password-recovery.md:141），而该键为 R23 已实现既有键、§5.4 自声明「词条沿用 `account.email.verify.*` 既有组（键名不迁移）」（:144/:147）——现值（src/locales/zh-Hans.json:456）为「**邮箱验证完成**：{{address}}」（en "Email verified: {{address}}"、fr "Courriel vérifié : {{address}}"），S-01-account §5.6 词条表（:370）与 e2e 断言（e2e/password-recovery.e2e.js:367 'Email verified: …'）同证。按「沿用现值」的口径，FX-31e 的 zh 引用应照抄现值（或如需改文案须显式登记 copy_changed）。
  2. **既有键 `goSettings` 被列入「新增 4 键」且 en 值漂移**：§5.4 词条表（:154）列 `account.email.verify.goSettings`（en「Go to Settings」）为新增键之一，但该键 R23 已存在（S-01-account.md:373；locale 现值 en「Go to **s**ettings」小写 s，src/locales/en.json:459）——既非「追加」，en 值又与现值大小写不一致；同表 fr/zh 两列与现值一致，仅 en 漂移。
  3. **FX-31f 引用的 `account.email.verify.takenNote` 无词条行**：FX-31f（:142）新增 409 冲突说明行并给出中文文案「验证没有完成。如果你刚注册，账号本身不受影响。」，但 §5.4 词条表无此行（en/fr 两语缺失；`grep -rn takenNote` 全工作区仅命中 FX-31f 引用处）；§9 v1.1 行与 INDEX D4 行的「新增 4 键」口径与正文实际新键集合不符——真新增键为 `doneNote`/`invalidRegisterNote`/`goLogin`/`takenNote` 四个（其一无行），`goSettings` 为既有键。修法：词条表补 `takenNote` 三语一行、`goSettings` 移出「新增」表述（或注明「沿用既有键」并按现值抄 en）、FX-31e 的 done 引用值照现值更正，§9 v1.1 行与 INDEX D4 行的键数口径随之按实测（沿 W-2 同款更正法）。

### 注记（不阻塞，顺手项）

- **I-3** banner 册文档头出现**两行「上游依据」**（:9 为本轮补查 A 新增的 R24 增量行、:13 为 R21 既有行，两者内容重叠）——补查 A 新增行未与旧行合并，建议合并为一行（一行修订）。
- **I-4** 版本引用漂移两处：select-pool.md:130/:131 SP-12 表仍引「admin-page PageSpec **v1.1** §4.6」（应为 v2.0，节号 §4.6 仍存在；该册本轮出过 v1.5 版，相邻引用可顺手更正）；P-04 changelog 衔接表 :54 引「select-pool.md **v1.4** SP-12」（12-20 已升 v1.5 回填标签；:14/:15/:26 等**带日期的历史行**内 v1.4 引用按追加式惯例保留不动，仅此无日期的衔接表行建议更 v1.5）。
- **I-5** login.md M5 自检行（:276）仍指「§9 **v1.2** 行」——v1.3 行在案（:263），实质检查成立，仅指针未随本轮刷新（admin-page M5 同类已更新至 v2.0 行，:659）。
- **I-6** admin-page FX-41b（:476）称语言名取「`settings.tabLanguage` 既有语言词条」——该键在 src/locales 三文件中不存在（grep 零命中）；现网语言名是 LanguageSwitcher.jsx:7-11 的组件内字面量（English/Français/中文），FX-41b 已带「或原语言名」兜底故实现不受阻，但引用的键名不存在，建议改为「语言名（LanguageSwitcher 同款原语言名，或代码阶段补一枚语言名词条）」。
- **I-7** R24 §11.2 附注（:606）设置页横幅正则印作 `` `/^/settings(/timer|/account)?$/` `` ——分隔线内的斜杠未转义（同段 admin 七网址正则转义正确）；意图无歧义且该行已声明「横幅册 v1.1 §1.2 为准」，纯排版顺手项。

## R-4. G1-01~G1-11 重跑（第 2 轮）

| 编号 | 检查项 | 结果 | 证据（本会话重跑） |
|------|--------|------|--------------------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA §2.4.6 两子模块（:390-410）↔ P-06 PRD/API 模块编码与 §3.3 对照；AA D-01（:330）/D-02（:336）↔ D-01 FR-10/11、D-02 FR-3；BA §2.1.1.1（:56-58）/§2.1.1.6（:211）↔ S-01 §5.14；FL 首段 15/31 与菜单行；架构树第三部分同步（:440-473） |
| G1-02 | PRD 覆盖场景与角色 | PASS | P-06 PRD G1~G5 与适用 T 项自检（:311-319）实核；S-01 §5.14 各分支+§9【R24】四行+§13 G-6/G-7；D-01 FR-10/FR-11/FR-2、D-02 FR-3、P-04 #26/#27 |
| G1-03 | API 设计完整 | PASS | P-06 三端点+错误码表 8 行（:127-136）+渲染签名；S-01 REGISTER/EMAIL-VERIFY 详情修订+错误码 3 行（changelog :61）；D-01 A10 详情+DA-14/15；P-04 扩值与校验器、查询接口零变更 |
| G1-04 | 交互覆盖页面类型 | PASS | admin-page（config+两态视图如实标注）、S-01-account（表单区块+三栏骨架）、login（表单页新字段）、password-recovery（表单页+四态状态卡+S-02 补查 B 分栏登记） |
| G1-05 | API 字段与交互字段对齐 | PASS | FX-025a ↔ DA-14 三态判定逐字同源；邮件区域数据字段 ↔ MAIL-TPL-CURRENT 响应；login ↔ REGISTER 错误分支；verify 成功卡 {{address}} ↔ EMAIL-VERIFY `email`；409 takenNote ↔ EMAIL-VERIFY 409（词条行缺口见 W-3-3，属登记级非字段错位） |
| G1-06 | 状态机完整 | PASS | 模板两态机（PRD §6 ↔ API §4.2 逐句一致）；emailPending 状态图注册入口边与单因子修订边（S-01 API :496-506 ↔ S-01 PRD §6 第 6 项 :384-394） |
| G1-07 | 枚举统一无冲突 | PASS | EP-AUDIT-01 30 行逐行清点无重复；EP-MAIL-01 新入池二值；EP-IDENT-11 三值无冲突；EP-IDENT-12 三值；语言复用 EP-I18N-01（common-enums §2 规则 2）；API 引用枚举全部在池（P-06 M3、P-04 M3 复核属实） |
| G1-08 | 接口路径规范 | PASS | 4 条新增路径全部三段式；S-01 零新增；既有路径未改 |
| G1-09 | changelog 已填写 | PASS | S-01 changelog v1.3 六行+逐章对比；P-04 changelog v1.3 两行+逐章对比；P-06 API §6 initial+M1~M5；四册 PageSpec 更新记录各含本轮行（含 12-20 修订行：R24 :643、banner :157、S-02 v1.3 行）；五份 PRD 与 R23/R24 说明更新记录在案 |
| G1-10 | 状态索引已更新 | PASS | INDEX 阶段状态四段、阶段表 D1~D4 行、文档清单版本逐一吻合（R-2-⑨）；门控记录由本节同步（复查结论追加至 R24 行，只动本轮行） |
| G1-11 | 跨阶段模型一致 | PASS | P-06 邮件模板集聚合根+值对象（PRD 第二部分 ↔ API §4.1.1-4.1.3 INV-1~6）；emailPending 三来源（PRD §7/第二部分 ↔ API §1.4/§4.4）；PageSpec Action ↔ API（邮件区域三 Action ↔ MAIL-TPL-*、总览 ↔ A10、用户表 ↔ A1 新字段、login register ↔ REGISTER、password-recovery C04 ↔ EMAIL-VERIFY） |

**约束复核**：未提交、未推送；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`（porcelain 零输出）；未运行 engine-cli doccenter（应用域子模块清单变化——平台支撑域 P-06 0→2——已在 D1 行登记待主会话处理，维持开放）；未访问线上站点。

## R-5. 结论（第 2 轮）

- 上一轮六项处置（W-1/W-2/I-1/I-2/补查 A/补查 B）**全部核验闭合**；ask ①~⑨ 全过，G1-01~G1-11 重跑全过；模板逐字比对、净化三处清单、e2e 锚点、计数与编号在本会话全部重新实测成立。
- 新增 **W-3**（password-recovery §5.4 词条登记三处出入：done 引用值、goSettings 既有键误列新增且 en 值漂移、takenNote 缺行与「+4 键」口径）与注记 I-3~I-7，均为文字/登记级，处置不涉接口契约、枚举取值、路径、数据边界与流程次序。
- 判定 **WARN（无阻断项）**：按既定「计数与登记级问题全部修订后复查」口径，W-3（可连带 I-3~I-7 顺手项）修订后由下一轮复查确认闭合，即可进代码阶段。

---

# 复查（第 3 轮）— 2026-12-20（W-3/I-3~I-7 修订与负责人追加需求「发送测试邮件」落盘后，完整复查）

**复查者**：引擎流水线设计门控复查员（validation skill，Gate 1；与前两轮不同会话）
**复查口径**：完整复查——第 2 轮遗留（W-3 三处 + 注记 I-3~I-7）逐项核验 + ask 追加项（负责人追加需求 D160~D163「发送测试邮件」的全部落点产物，以工作区现状为准）专项核对 + ask ①~⑩ 全部重跑（含模板逐字比对、e2e 锚点逐行实读、计数重测、两类禁用语重扫）+ G1-01~G1-11 重跑。非只查 diff。
**判定**：**WARN（无阻断项；W-3 三处闭合、I-3/I-5/I-6/I-7 闭合、I-4 半闭合；追加需求 D160~D163 的路径、鉴权、字段校验、未启用行为、限流、同步返回与失败原因可读性、审计与日志脱敏、不新增依赖、界面规格与三语词条核对全部成立；新增 7 项 WARN（W-4~W-10）与 6 项注记（I-8~I-13），均为登记/计数/文字级，不涉及接口契约、枚举取值、路径、数据边界与流程次序）**。按 D119 与既定「计数与登记级问题全部修订后复查」口径，停在 WARN 待修订处置。

## R-1. 第 2 轮处置核验 — W-3 三处闭合；I-3/I-5/I-6/I-7 闭合、I-4 半闭合（5.5/6）

| 项 | 处置声明落点 | 实读核验（本会话） |
|----|--------------|--------------------|
| W-3-1 done 引用值照现值 | password-recovery FX-31e | ✅ password-recovery.md:141 改「既有键，引用值照 src/locales 现值」并逐字给出 zh「邮箱验证完成：{{address}}」/ en "Email verified: {{address}}" / fr « Courriel vérifié : {{address}} »——与现值逐字一致（实读 src/locales/zh-Hans.json:456、en.json:456、fr-CA.json:456） |
| W-3-2 goSettings 既有键 | §5.4 词条表 | ✅ :155 单列「既有键沿用」行，en 注明现值 "Go to settings"（小写 s；en.json:459 实读一致）、fr/zh 照现值抄录；§9 v1.1 行（:208）带 W-3 修订登记 |
| W-3-3 takenNote 补行 | §5.4 词条表 | ✅ :154 补三语一行（标注「新增（Gate 1 第 2 轮 W-3 补行）」）；:144/:147 的「真新增 4 键」组成更正为 doneNote/invalidRegisterNote/goLogin/takenNote；INDEX D4 行同步（INDEX.md:49） |
| I-3 banner 两行上游依据 | banner 册合并 | ✅ announcement-banner.md:9 单行，带「【Gate 1 第 2 轮 I-3】本行由两行『上游依据』合并为一行」注记；全册仅此一处该属性行 |
| I-4 两处版本引用 | select-pool SP-12 表 + P-04 changelog 衔接表 | ⚠️ **半闭合**：select-pool.md:130 文案键行已改「admin-page PageSpec v2.0 §4.6」并带 I-4 注记 ✅；但 **:131 消费组件行仍写「admin-page PageSpec v1.1 §4.6」** 未更正；P-04 changelog 衔接表已改「select-pool.md v1.5 SP-12（【Gate 1 第 2 轮 I-4】版本引用由 v1.4 更正…）」✅ |
| I-5 login M5 指针 | login.md M5 | ✅ :276 改「§9 v1.3 行（【Gate 1 第 2 轮 I-5】指针由 v1.2 更正；v1.3 行 :263 在案）」 |
| I-6 settings.tabLanguage 不存在 | admin-page FX-41b | ✅ :478 改「语言名用**原语言名**（English / Français / 中文——与 LanguageSwitcher.jsx:7-11 组件内字面量同款，不引用不存在的词条键【Gate 1 第 2 轮 I-6】…；如需词条化由代码阶段补一枚语言名词条）」 |
| I-7 设置页正则转义 | R24 §11.2 | ✅ :607 现印 `` `^/settings(/timer|/account)?$` ``（无分隔线内未转义斜杠）并带 I-7 注记 |

## R-2. 追加需求「发送测试邮件」（D160~D163）专项核对 — ask 指定八要点全部成立

| 要点 | 实读证据（本会话） | 结论 |
|------|--------------------|------|
| 1 路径 | `POST /api/admin/mail/test` 三段式：追加 doc §1.1（R24-追加-发送测试邮件.md:19）；P-06 API §4.4.1 接口清单第 4 行（api-P-06-mail.md:281）、§4.4.6 详情（:359）、M2 自检「四端点」（:462） | ✅ |
| 2 鉴权 | requireAuth + requireAdmin、**不进 GATE_EXEMPT**（管理员会话欠待办步骤 403 `GATE_REQUIRED`）：P-06 API :361；与既有 admin 面口径一致；P-04 API 事件源行 actor=管理员（:454） | ✅ |
| 3 字段校验 | `{address}` 必填、trim、复用 S-01 既有地址规则（含一个 @、域名含点）、≤254 字符，不符 400 `Invalid test recipient address`：追加 :21、P-06 API :362、错误表行（:133）；处理顺序里地址校验在通道判定之后（:364-:366） | ✅ |
| 4 未启用通道行为 | `isMailReady()` 为 false → 503 `Email features are not available on this server`——**不触 SMTP、不写审计**：P-06 API :364（步骤 1）与错误表（:138）；503 message 与 S-01 既有 EMAIL_UNAVAILABLE 文案逐字一致（api-S-01-auth.md:201/:846 对照；P-06 包络无 code 字段的差异已在 :138 显式登记）；界面侧未启用**不渲染表单**（追加 :84、admin-page :470、FL 邮件行备注 function-list.md:261） | ✅ |
| 5 限流 | per-账号 5 次/3600s：EP-PROTECT-05 `mailTest` 行（enum-pool.md:479——窗口/阈值/env `MAIL_TEST_RATE_WINDOW_MS`/`MAIL_TEST_RATE_MAX`/键=账号 id/作用点与 P-06 API v1.1 §4.4.6 逐字一致）；429 走 P-02 限流器 JSON body + Retry-After（P-06 API :137）；账号键不按 IP 另计的理由在案（追加 :23） | ✅ |
| 6 同步返回与失败原因可读性 | **同步等 SMTP 结果再响应**（追加 :24、P-06 API :367 步骤 4——与 REGISTER/PASSWORD-RESET-REQUEST 的响应先行相反，目的即当场看到结果）；成功 200 `{sent:true}`（:370）；投递失败 **200** `{sent:false, reason}`（:371——测试的预期输出之一，不是接口错误）；`reason` = `describeDeliveryError(error)` 脱敏摘要——实读 server/lib/mailer.js:45-57：既有纯函数在案，message 中地址/URL/64-hex 分别替换为 [address]/[link]/[token]、无 message 记类型名；**绝不带出配置密钥、SMTP 口令、收件地址全文与邮件正文；原始错误对象不进响应不进日志**（追加 :26/:100、P-06 API :371） | ✅ |
| 7 审计与日志脱敏 | `mail_test_sent` 五处登记：P-04 PRD §3.3 #28（P-04-audit-log.md:94——result 可 success/**failure**、detail 只 `maskedAddress`、不记 reason 与正文）+ 31 值注记（:96）+ 更新记录 v1.3 行（:323）；P-04 API EP-AUDIT-01 31 值（:123）、`AUDIT_EVENT_TYPES` 31（:246）、**`AUDIT_FAILURE_TYPES` 扩入本事件**（:251）、事件源 +1 行（:454——actor 管理员、subject null、consent `consentOf(admin)`）、更新记录 v1.4 行（:525）；enum-pool EP-AUDIT-01 行（:541，result 双值）+ v1.6 更新记录（:631）；写入时机=SMTP 返回后、响应前 `await recordAudit`，写入失败 500（PA-6 语义不变，追加 :96、P-06 API :400）；投递失败写 failure 事件与「保存失败不写」的区分理由在案（P-06 API :401）；日志红线 §1.5 三条（追加 :98-:102）——收件地址全文/口令/密钥/正文不进日志，审计只记脱敏地址 | ✅ |
| 8 不新增依赖 | 追加 :28（复用既有 SMTP 传输与 describeDeliveryError，`server/lib/mailer.js` 加 `sendTestMail`、路由扩展）；P-06 API v1.1 更新记录「不新增任何依赖」（:454）；P-06 PRD §10 依赖行未变（仅既有 sanitize-html 一项后端依赖，P-06-mail-sending.md:227）；git status 实测 `server/`、`src/`、`package.json` 零改动（设计产物轮，代码未动） | ✅ |

**界面规格与三语词条**：admin-page §2 新增 Action `sendTestMail`（admin-page.md:54——POST /api/admin/mail/test、mailTemplateService.sendTest、同步等 SMTP 结果、三态呈现）；§4.10 块一【追加】测试发送表单（:470——收件地址输入框 type=email/autocomplete/提交 trim/「含 @」最小预检、主按钮、发送中禁用、成功 notify+块内确认行、投递失败块内 Alert `{{reason}}`、格式不符复用 `auth.emailFormatError`、429 `{{minutes}}`）；未启用不渲染表单（:470、追加 :84）。词条 `admin.mail.test.*` 三语齐全（:546-:552，实测 **7 键**：addressLabel/send/sending/success/failed/tooMany/hint，三列齐备、无感叹号堆叠与系统腔；`{{reason}}` 为英文脱敏摘要属 admin 面既有「服务端英文机器串直显」口径的延续）。复用的 `auth.emailFormatError` 是 R24 login §5.8 计划新增键（login.md:187/:193，本轮同批落盘），非悬空引用。
**旧表述清除**：全量检索「不做发送测试邮件／发送测试邮件（以预览代替）／以预览代替」（grep 证据见 R-4 W-6）——合法保留=划线改写并标注覆盖（P-06 API :26、P-06 PRD :53）与带日期历史行/覆盖声明（P-06 PRD :329、admin-page :650、追加 doc :9/:126、INDEX :164）；**残留 1 处=AA 来源裁定注记（application-arch.md:398）**，无覆盖标注（W-6）。

## R-3. ask ①~⑩ 重跑结果

- **① 用户裁定逐条落实 — PASS（维持）**：R24 §2.1 落实表（R24-分区与邮件设计说明.md:259-272）各落点本会话复读仍属实；追加需求对 D114-3「不做」默认的覆盖由负责人本人提出且在追加 doc 头（:9）、§2.2 追加行（:285）、P-06 API/PRD/admin-page/AA/FL 各自登记——裁定链完整。设置页三栏（FX-15a/15b）、后台七区域与抽屉（FX-18a~18g）、邮件区域三块（§4.10）、frontend-design 方法与自查（§1、§1.6 七改四留、D155）、注册邮箱选填与未启用注册页不变（S-01 PRD §5.14 :290、login FX-52a :179）均复读在案。
- **② 六份默认模板三语逐字比对 — PASS（维持，本会话重新逐句比对）**：比对方法=本会话全文实读 R23 §8.2/§8.3（R23-忘记密码设计说明.md:474-598）与 R24 §4.1.1~§4.1.6（R24:364-428），**36 组槽位（6 份 × {lang, intro, action, button, validity, not-you}）+ 6 个主题逐句人工比对**；再以骨架落款行（R24:353「—— Debate Match Timer」）对照 R23 三语正文末行。结果：36 组+主题+落款全部逐字一致、零差异（zh/en/fr 重置与验证两类的 intro/action/validity/not-you 每句与 R23 对应语种逐字相符）；按钮文字（设置新密码/Choose a new password/Choisir un nouveau mot de passe；完成验证/Finish the verification/Terminer la vérification）取自上一句动词短语，与 R23 正文逐字对应，属 R24:362 自行登记的排版规则；纯文本备用部分声明以 R23 §8.2/§8.3 为逐字校验基准（R24:434，代码阶段脚本比对，DA-7）——声明与现网 `server/lib/mailer.js` 文案函数的既有事实一致。
- **③ 净化 — PASS（维持）**：三处清单重新逐项比对（R24 §6.1 :448-461 ↔ P-06 PRD §5.4 :108-118 ↔ P-06 API §4.1.6 :237-252）：标签 35（清点相符）、全局属性 12、style 属性 20（清点相符）、去除清单 21 类（清点相符）、连内容丢弃 5 类=nonTextTags 五值（api-P-06:250）、协议表（href 三协议/src 仅 https/data: 不允许）三处相同；解析器要求与 sanitize-html/htmlparser2+parse5 回退论证三处同口径（R24 §6.2/§6.3 :463-470）；18 条测试样例逐一在案（:474-493）；{{link}} 七条规则（:494-505）与保存校验次序（api §4.4.2 :298）与回退路径（§8 :506-521 ↔ api §4.1.4）闭合——本轮追加未触及净化面（测试邮件纯文本固定文案不走模板，追加 :70）。
- **④ 注册流程 — PASS（维持）**：次序三处一致（R24 §9.1 :527-536 ↔ S-01 PRD §5.14 ↔ S-01 API REGISTER 处理顺序——本会话实读 api-S-01-auth.md:570-571「①开关→②同意→③格式（含 email）→④查重→④a 邮箱占用预检→⑤建号→⑥迁移→⑦审计→⑧会话→⑨后台投递；限流中间件先于处理器」）；不填邮箱逐字节一致（api :569、PRD、login FX-52b/52d）；令牌归属/失效/泄露面/双限流/审计写点复读在案（P-04 API :450-451 consent 行实读）；追加需求不触及注册路径（MAIL-TEST 为独立治理面端点，`GATE_EXEMPT` 无新增条目——authGates 语义由设计登记，代码阶段实测）。
- **⑤ 审计事件在所有必须登记的地方都登记 — WARN（新缺口 W-4）**：白名单（P-04 PRD #28 :94 ✅）、枚举池（EP-AUDIT-01 本会话逐行清点 :511-:541 = 20 基础+3 公告+5 找回+2 邮件+1 测试 = **31 行无重复** ✅；EP-PROTECT-05 mailTest :479 ✅）、common-enums（§3 EP-AUDIT-01 行改 31 值与 P-06 消费方【R24 追加】，:42 ✅）、select-pool（SP-12 31 选项、mail 组含 mail_test_sent，:128-:129 ✅）四处齐；**前端事件分组与三语词条表缺**：admin-page §4.8 事件词条表无 `audit.event.mail_test_sent` 三语行（:206-:220 只到 mail_template 两事件），且 §4.6 筛选区仍写「30 个选项」（:239——SP-12 v1.6 后应为 31）；SP-12 v1.6 行声明「标签随 admin-page 词条表」（select-pool.md:157），链条断在前端词典——第 1 轮 W-1 同类缺口（W-4）。
- **⑥ 「注册页不动」修订登记 — PASS（维持）**：BA v1.5、AA v1.6（:486-:487 实读）、FL、S-01 PRD（:7/:10/:27）、login、S-01 changelog、R23 §7.1、INDEX D1 行（:18 实读含「修订 R23 D86『注册页不动』」）各登记点复读维持。
- **⑦ 隐私说明修订草案 — PASS（维持）**：R23 §7.4 zh（:260）、§7.5 en（:327）、§7.6 fr（:394）三语邮箱条目带【R24 补充】/【R24 supplement】/【Complément R24】标注且含注册选填句——本会话逐条实读；§7.7 审定事项第 7 条（:457）；仍为草案、占位符安全缺省与「供负责人审定」措辞在案（R24 §10 :569-:581）；合规结论式禁用语全量重扫零命中（grep 退出码 1，命令与输出见 R-6）；`git status --porcelain server/lib/privacyNotices.js` 与 `git diff --stat` 零输出（约束基线维持）。
- **⑧ 迁移章节 e2e 清单与 e2e 目录现状 — PASS（维持，本会话逐锚点重新实读）**：`ls e2e/` = 12 项，七个被引用文件全在。逐锚点：account-admin.e2e.js :43 `goto('/settings?ownerId=e2euser')`、:44 h2「Account and security」、:57-59 恰为 users/configurations/settings·registration 三 mock、:63 `goto('/admin')`；announcements.e2e.js :39-41 三 mock、:71-72 `goto('/settings')`+h2 断言；registration-toggle.e2e.js :56 `goto('/admin')`、:60 `getByRole('switch')`；admin-deeplink.e2e.js :73 本人深链、:79 他人深链；security.e2e.js :610 `toHaveURL(/\/gate\?next=%2Fadmin$/)`；password-recovery.e2e.js /verify-email 两个 test 函数（:354/:371，I-2 修订后表述吻合）；mocks.js :11 `AUTH_STATUS` 含 `mailReady:false`；src/utils/announcement.js :21 恰为 `/^\/admin$/,`。追加需求增补行（R24:609——`sendTestMail` 后端八例单测、e2e 三态+限流 429、mocks 增 `/api/admin/mail/test` 模拟）为代码阶段待办清单，与追加 doc §1.6 八例一致、与 mocks.js 现状（无该 mock）相符。
- **⑨ 版本/计数/编号 — WARN（计数与登记项 W-5/W-8/W-10 + 注记 I-10/I-12/I-13）**：决策编号 D160~D163 本会话全库检索在案且无 D164+ 断号；AA 模块 15/子模块 31、FL 菜单 34 未变（追加零新增模块/菜单）；版本链主体成立（P-06 PRD v1.1、P-06 API v1.1、P-04 PRD v1.3、P-04 API v1.4+changelog v1.4、admin-page v2.0+12-20 行、AA v1.6+12-20 行、FL **v1.8**（:5/:447 实读）、R24 追加说明 v1.0、enum-pool/common-enums/select-pool 更新记录 v1.6/v1.4(缺 v1.5 行)/v1.6）；但——FL v1.8 行自称「就地修订，版本号不变」与出现 v1.8 版本行矛盾（上一版为 v1.7）；三份通用规约版本头与更新记录互不同步（W-8）；R24 主说明就地修订无更新记录行且文档头日期 12-19 落后于 12-20 内容（W-10）；词条计数声明与实测差（W-5）；INDEX 文档清单 FL 行 v1.7、enum-pool 行 v1.5/30 值两行滞后与 D4 行词条合计 59 未随追加更新（I-10，与 W-5 同根）。模块/子模块/菜单/路径计数无失配（本轮零新增模块与菜单；新增路径 1 条三段式 `/api/admin/mail/test`，M2 已列）。
- **⑩ 界面文案与线框 — WARN（线框 W-7）**：追加词条三语齐全且直白（成功「测试邮件已发送到 {{address}}，请查收。」给结果与下一步；失败「测试邮件发送失败：{{reason}}」直说结果；429「尝试次数过多，请 {{minutes}} 分钟后再试。」；hint 一句说清做什么——无感叹号堆叠、无空洞夸赞、无系统腔、无环境变量/接口名/数据库词）；既有线框六张（后台骨架/抽屉/总览/区域搬迁/编辑视图/设置页三栏）与规格复读无矛盾；**唯 §1.4 ⑤ 邮件区域线框（R24:143-164）未随追加更新——块一只画了状态行，无测试发送表单**，与 admin-page §4.10 块一（:470）的表单与三态规格不一致（W-7）。

## R-4. 本轮新发现（待修订处置）

### WARN（登记/计数/文字级，不涉契约；处置不涉及接口契约、枚举取值、路径、数据边界与流程次序）

- **W-4 检查⑤：admin-page.md 前端审计词条与选项数未随 mail_test_sent 登记**。§4.8 事件词条表无 `audit.event.mail_test_sent` 三语行（grep 全文仅 enum-pool/select-pool/P-04/追加 doc 命中，admin-page 词条区零命中）；§4.6 筛选区「30 个选项」（admin-page.md:239）已过时（enum-pool v1.6 后应为 31）。SP-12 v1.6 已增该选项并声明「标签随 admin-page 词条表」（select-pool.md:157/:129）——链条断在前端词典。影响：代码阶段照规格实现时下拉选项与事件显示文案无登记依据。修法：沿第 1 轮 W-1 处置法（§4.8 补三语词条行 + §4.6 改 31，中文名与 enum-pool :541「发送测试邮件」一致、英法按既有风格补齐并回填 select-pool v1.7）。
- **W-5 检查⑨/追加 doc：admin.mail.test.* 计数声明与实测差 1，合计未随追加更新**。实测 7 键（grep 证据：`` grep -o '`admin\.mail\.test\.[a-zA-Z]*`' admin-page.md | sort -u `` = addressLabel/failed/hint/send/sending/success/tooMany），而三处声明 6 键（admin-page §9 v2.0 12-20 行 :650、追加 doc §2 :124、INDEX 更新记录 :164——均列「addressLabel/send/sending/success/failed/tooMany」漏 hint）；admin.mail.* 合计实测 **33**（26+7），R24 D159 与 INDEX D4 行/顶注的 59 未随追加更新（应 66）。修法沿 W-2 同款按实测更正。
- **W-6 AA §2.4.6 来源裁定注记残留旧默认且无覆盖标注**。application-arch.md:398 仍写「不做：可视化编辑器、图片上传（…）、**发送测试邮件（以预览代替）**；…」——与同节 :402/:408 的【R24 追加 D160】句、FL 邮件行、追加 doc 相抵；INDEX :164 自称「全部旧『不做发送测试邮件』表述逐处改除（…AA P-06-01/02）」但漏了该行。修法：在该句加覆盖标注（如「~~发送测试邮件（以预览代替）~~——【R24 追加 D160】已由负责人追加需求纳入」）或改写，并在 AA 更新记录行补一句登记。
- **W-7 检查⑩：R24 §1.4 ⑤ 邮件区域线框未含测试发送表单**。追加后 admin-page §4.10 块一新增测试表单与六态呈现，而设计方案 §1.4 ⑤ 的 ASCII 线框与要点（R24:143-164）仍只有「邮件通道 未启用（要启用它，见部署说明）」一行——设计方案与规格不同步（追加需求说明 §1.3 有完整界面规格）。修法：线框补一行测试表单（输入框+按钮+结果 Alert）或在 §1.4 ⑤ 加【R24 追加】注记指向追加 doc §1.3。
- **W-8 检查⑨：三份通用规约的版本头/更新记录/交叉引用不同步**。enum-pool：头 v1.5、最后更新 12-19（enum-pool.md:5-7）vs 更新记录已有 v1.6（:631）；v1.6 行声称「§5 覆盖对照 P-06 行随 EP-AUDIT-01 更新」但 :630 P-06 行仍写「EP-AUDIT-01（模板保存与恢复默认两事件）」未列 mail_test_sent——声明与实态不符；EP-PROTECT-05 注记仍写「P-06 三端点不限流」（:483——现四端点其一限流）；§3.7 注记区无 mail_test_sent 的 detail 白名单行（其他事件组均有，:543-:547）。common-enums：头升 v1.5 但更新记录止于 v1.4（无 v1.5 行，:74-:76）；§4 消费矩阵 P-06 行未列 mail_test_sent（:64——与 §3 EP-AUDIT-01 行「P-06【R24 追加】测试发送事件」:42 同册不一致）；上游引 enum-pool v1.5（:8）。select-pool：头 v1.5 vs 更新记录 v1.6（:5 vs :157）；SP-12「消费组件」行仍引 admin-page v1.1（:131——I-4 只更正了 :130）。修法：三册版本头/最后更新/记录行对齐，补 §5 P-06 行、§4 P-06 行、EP-PROTECT-05 注记、§3.7 detail 注记、:131 引用。
- **W-9 P-06 两册的汇总章节与文档头未随 v1.1 同步**。P-06 API：§4.4.1 表后残留 v1.0 的重复行（:285 与 :287 两行「进程内（非 HTTP）renderMailMessage…」重复）；§3.3 权限模型表无 MAIL-TEST 列（:113-:119 只有三端点+renderMailMessage）；§5.1 对外服务清单未列 MAIL-TEST（:429）；§5.2 audit_logs insertOne 行未含 MAIL-TEST 写入点（:440）；§3.4 枚举定义表 auditEventType 行未提 31 值/mail_test_sent（:147）；§1.2 「做什么」仍写「三个管理端点…两个审计事件接入」（:25）；§4.4.1 服务依赖清单指「mailer 传输与 describeDeliveryError（§3.2）」但 §3.2 表无该行（:283 vs :100-:109）；文档头「输入」仍引 P-06 PRD v1.0/FL v1.7、「实现索引」仍写「三个管理端点」「白名单扩两事件」（:9-:11）。P-06 PRD：§3.1「审计留痕」行仍写「扩展两个事件类型」（:46——模块现三事件）；§5.7 审计节仍只两事件（:140-:152）；上游依据与 §3.3/§12 引 FL v1.7（:10/:65/:240，FL 现 v1.8）。修法：各汇总行/文档头随 v1.1 刷新；P-06 PRD 审计计数可引追加 doc 与 P-04 #28。
- **W-10 R24 主说明的就地修订未登记且文档头滞后**。追加落点（D160 行 §2.2 :285、§12 #3 改写 :617、§11.2 增补 :609）已落实，但更新记录三行（:644-:648）均无 D160~D163/追加需求行——就地修订未登记（沿 R23 Gate 2 W-2 同类口径）；文档头日期仍 2026-12-19（:6）落后于 12-20 内容；上游依据仍引 P-06 PRD v1.0/P-06 API v1.0/FL v1.7（:10）。修法：补一行就地修订登记 + 头日期与版本引用刷新。

### 注记（不阻塞，顺手项）

- **I-8** 追加 doc §2 落点表（:122-:133）与 INDEX :164 的落点描述与实际节号不符：P-06 API「§4.4.9 详情」实为 §4.4.6、「§4.5 审计」实为 §4.4.7；admin-page「§1.2 边界」节不存在（§1.2 边界说明属 P-06 API；admin-page §1 为模块元信息 FX-001~005）、「FX-41a2」编号未在 admin-page 使用（实际为 §4.10 块一表内「【追加】测试发送表单」行）；P-06 PRD 落点「§12 T8」实文未动（T8 行无 MAIL-TEST 内容）。
- **I-9** P-04 changelog：缺 v1.4 的「逐章对比说明（相对 v1.3）」段（v1.4 结构化行在案，:12-:13；v1.3/v1.2 均有对比段）；衔接表 P-06 行仍写「MAIL-TPL-SAVE/RESET 两个写入点…P-06 API v1.0 §4.4.6」（应 v1.1、含 MAIL-TEST 三个写入点）。
- **I-10** INDEX：顶注「最后更新」仍 2026-12-19（:8——已有 12-20 更新记录行）；更新记录第 2 轮复查行（:165）只有标题句、无正文（gates 行 :148 有完整第 2 轮内容，信息不丢失，属空行残缺）；文档清单 FL 行 v1.7（实 v1.8）、enum-pool 行 v1.5/「30 值」（实 v1.6/31 值）、admin-page 行与 R24 主说明行未提追加内容；D4 行词条合计 59 未随追加更新（与 W-5 同根）。
- **I-11** admin-page 文档头「上游依据」仍引 api-P-06-mail.md v1.0（:11）与 M2 自检行「邮件区域三 Action 对读 api-P-06-mail.md v1.0」（:666）——实为 v1.1/四 Action（I-5 同类指针滞后）。
- **I-12** 交叉引用两处：P-06 API §4.4.7 的 IP 策略引用写「沿 P-04 §5.1 既有策略」（:402——§5.1 是对外服务清单；IP 记录策略在 P-04 API §4.1.4，追加 doc §1.4 :95 引用正确）；FL v1.8 更新记录行自称「就地修订，版本号不变」（function-list.md:447）与出现 v1.8 版本行矛盾（上一版为 v1.7，实际已升版）。
- **I-13** 版本引用漂移同族（无日期的文档头/正文引用行未随升版刷新；带日期历史行按追加式惯例不动）：S-01 PRD 上游依据引 FL v1.7（S-01-账号与准入.md:10）、password-recovery 上游依据引 FL v1.7（password-recovery.md:11）、P-06 PRD/P-06 API/R24 主说明头引 FL v1.7 与 P-06 PRD v1.0/P-06 API v1.0（W-9/W-10 已含部分）。

## R-5. G1-01~G1-11 重跑（第 3 轮）

| 编号 | 检查项 | 结果 | 证据（本会话重跑） |
|------|--------|------|--------------------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA :402/:408 两子模块【R24 追加 D160】句 ↔ P-06 PRD v1.1/API v1.1/追加 doc；FL :255-:261 邮件菜单行 ↔ admin-page §4.10、追加 doc；模块 15/子模块 31/菜单 34 未变；BA 无涉及（测试发送属机制面细节，沿 D123 不入 BA——BA :5 v1.5 零改动核实）；唯 AA :398 旧默认残留记 W-6 |
| G1-02 | PRD 覆盖场景与角色 | PASS | P-06 PRD v1.1 §3.1 功能点行（:44）/§3.2 改写（:53）/§8 接口行（:201）/§13 D160 行（:259）；追加 doc 角色（管理员单角色）、边界（§1.5 隐私红线、§1.6 测试要点）齐备；P-04 PRD #28 必要性论证（:94）——唯 §3.1/§5.7 审计计数滞后记 W-9 |
| G1-03 | API 设计完整 | PASS | MAIL-TEST：路径/鉴权/请求体/处理顺序六步/两种 200/错误 8 类（400/401/403/403 GATE_REQUIRED/429/503/500）+ 渲染入口签名（api-P-06:359-:372、错误表 :133/:137-:138）——汇总章节滞后记 W-9 |
| G1-04 | 交互覆盖页面类型 | PASS | admin-page §4.10 块一表单六态（默认/发送中/成功/失败/格式不符/429）+ 未启用不渲染 + 键盘（role=alert、Tab 序，追加 :85）；其余区域规格未动 |
| G1-05 | API 字段与交互字段对齐 | PASS | `{address}` ↔ 输入框；`sent:true/false`+`reason` ↔ 成功 notify+确认行/失败 Alert `{{reason}}`；429 Retry-After ↔ `{{minutes}}`；`maskedAddress` 审计 ↔ 脱敏；无臆造字段 |
| G1-06 | 状态机定义完整 | PASS | 本追加无新业务状态机（模板两态机与 emailPending 未动；测试表单三态为 UI 态且规格完整） |
| G1-07 | 枚举统一无冲突 | PASS | EP-AUDIT-01 31 行逐行清点无重复（enum-pool :511-:541）；EP-PROTECT-05 mailTest 行与 P-06 API env/键/阈值逐字一致（:479 ↔ api :361）；三份规约 31 值一致（enum-pool/common-enums :42/select-pool :128）——规约册版本头滞后记 W-8 |
| G1-08 | 接口路径规范 | PASS | `/api/admin/mail/test` 三段式（资源 mail、操作 test，api-path-rules §2 第 2 条；M2 自检已列四端点 api-P-06:462） |
| G1-09 | changelog 已填写 | PASS（带缺口） | P-06 API §6 v1.1 行（:454）、P-06 PRD v1.1 行（:329）、P-04 PRD v1.3 行（:323）、P-04 API v1.4 行（:525）+ changelog v1.4 行、AA v1.6 12-20 行（:486）、FL v1.8 行（:447）、admin-page §9 12-20 行（:650）、enum-pool v1.6（:631）、select-pool v1.6（:157）、追加 doc v1.0 行（:139）——唯 common-enums 与 R24 主说明就地修订无登记行（W-8/W-10） |
| G1-10 | 状态索引已更新 | PASS（带滞后） | INDEX 顶注（:12 追加需求段）、架构速览 D160~D163 区间（:125）、文档清单多数行（P-06 PRD v1.1 :78、追加说明新行 :79、P-04 四行、common-enums/select-pool :104-:105）；FL/enum-pool 两行与词条合计滞后（I-10/W-5）；门控记录由本节追加（只动 R24 gate1 行 + 本轮更新记录行） |
| G1-11 | 跨阶段模型一致 | PASS | 追加 doc §1.1/§1.3/§1.4 ↔ P-06 API §4.4.6/§4.4.7 ↔ P-04 PRD #28/API 事件源与校验器 ↔ admin-page §2/§4.10/词条 ↔ FL/AA 功能说明，五落点逐项一致；测试要点 §1.6 八例 ↔ R24 §11.2 增补一致 |

**约束复核**：未提交、未推送（git status 仅工作区文档改动 + 既有未跟踪设计产物）；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`（porcelain 零输出）；未运行 engine-cli doccenter（本轮零模块/子模块清单变化，无待办新增）；未访问线上站点。

## R-6. 结论（第 3 轮）

- **第 2 轮处置核验**：W-3 三处全部闭合（引用值/既有键/补行均与 src/locales 现值印证）；I-3/I-5/I-6/I-7 闭合；I-4 半闭合（select-pool :131 一行残留）。**追加需求 D160~D163 专项**：接口八要点（路径/鉴权/字段校验/未启用行为/限流/同步返回与可读失败原因/审计与日志脱敏/不新增依赖）全部成立，五落点（追加 doc/P-06 API/PRD/admin-page/P-04 两侧+三份规约）登记链完整；界面规格与三语词条齐备；「不做发送测试邮件」仅 AA :398 一处残留。
- **ask ①~⑩ 重跑**：①②③④⑥⑦⑧ 维持 PASS（模板 36 组槽位+主题+落款逐字重比零差异；净化三处清单重比一致；e2e 七文件锚点逐行重读全部相符；禁用语两扫零命中；privacyNotices.js porcelain 零输出）；⑤ 出 W-4（前端审计词条缺口）、⑨ 出 W-5/W-8/W-10、⑩ 出 W-7；另 W-6（AA 旧表述残留）、W-9（P-06 两册汇总滞后）。
- **新增 7 项 WARN（W-4~W-10）与 6 项注记（I-8~I-13）均为登记/计数/文字级**，处置不涉及接口契约、枚举取值、路径、数据边界与流程次序。
- 判定 **WARN（无阻断项）**：按 D119 与既定「计数与登记级问题全部修订后复查」口径，停下待修订处置；W-4~W-10（可连带 I-8~I-13 顺手项）修订后由下一轮复查确认闭合，即可进代码阶段。


---

# 复查（第 4 轮）— 2026-12-20（W-4~W-10 与 I-8~I-13 修订落盘后，完整复查）

**复查者**：引擎流水线设计门控复查员（validation skill，Gate 1；与前三轮不同会话）
**复查口径**：完整复查——第 3 轮遗留（W-4~W-10 七项 + 注记 I-8~I-13 六项）逐项核验 + ask ①~⑩ 全部重跑（含模板逐字比对、e2e 锚点逐行实读、计数 grep 实测、两类禁用语重扫、privacyNotices.js 零改动复核）+ G1-01~G1-11 重跑 + 追加需求「发送测试邮件」（D160~D163）落点维持性核对。非只查 diff。
**判定**：**WARN（无阻断项；第 3 轮 13 项处置全部核验闭合、ask ①~⑩ 与 G1-01~G1-11 重跑全过；新增 4 项 WARN（W-11~W-14）与 2 项注记（I-14~I-15），均为计数/登记/文字级，不涉及接口契约、枚举取值、路径、数据边界与流程次序）**。按 D119 与既定「计数与登记级问题全部修订后复查」口径，停在 WARN 待修订处置。

## R-1. 第 3 轮处置核验 — 13/13 全部闭合

| 项 | 处置声明落点 | 实读核验（本会话） |
|----|--------------|--------------------|
| W-4 admin-page 缺 mail_test_sent 审计词条且 §4.6 仍 30 选项 | §4.8 补行 + §4.6 改 31 + select-pool 回填 | ✅ `audit.event.mail_test_sent` 三语行在 admin-page.md:219（发送测试邮件 / Test email sent / Courriel de test envoyé——中文名与 enum-pool v1.6 §3.7 :541 逐字一致）；§4.6 :240 改「八组……31 个选项」并带【Gate 1 第 3 轮 W-4：选项数 30→31】注记；select-pool :134 【R24 回填】注记补该键三语标签（并入 v1.6 行就地回填而非另开 v1.7——v1.5/v1.6 均为同日未发布版本，登记实质成立，出处注记在案） |
| W-5 admin.mail.test.* 计数 6 vs 实测 7；合计未更新 | 四处按 7 键更正、admin.mail 33 | ✅ 本会话重测：`grep -o` 模式 `` `admin\.mail\.test\.[a-zA-Z]*` `` = **7 键**（addressLabel/failed/hint/send/sending/success/tooMany，逐一在 admin-page.md:547-553）；admin.mail.* 非 test 前缀实测 **26 键**（列表态 11 + 编辑态 15，grep 逐键列出）→ 33；admin-page §9 v2.0 12-19 行改「admin.mail.* **33 键**（……测试发送 7……W-5 补 hint 原记 6）」+ 12-20 行「本册三语词条合计 **51 键**（8+6+33+4，自洽）」；追加 doc §2 :124 改 7 键全列；INDEX admin-page 行 :35 改 51/33/4。**但**——第 3 轮 W-5 指令「合计应 66」本身少加 1（59+7+1=**67**），执行者照 66 落盘，见新发现 W-11 |
| W-6 AA 来源裁定注记残留旧默认 | :398 加覆盖标注 + 更新记录行 | ✅ application-arch.md:398 现为「发送测试邮件（以预览代替；**【R24 追加 D160】负责人追加需求已覆盖此项**——测试发送立项，见 2.4.6.1/2.4.6.2 功能说明与追加需求说明……本注记按史注保留原文不改写）」；AA 更新记录 v1.6 12-20 行（:486）登记就地修订并注明「子模块划分与架构树零变更」 |
| W-7 R24 §1.4 ⑤ 线框未含测试表单 | 线框补行 + 注记 | ✅ R24:150-151 线框通道状态块内补「【R24 追加】已启用时本块下方出现测试发送表单：收件地址 [ ＿＿＿＿＿＿ ] （发送测试邮件）」；:167 要点行带【R24 追加 D163】三态说明并指向追加 doc §1.3 与 admin-page v2.0 §4.10——线框与 admin-page §4.10 块一（:471）规格一致 |
| W-8 三份通用规约版本头/更新记录/交叉引用 | 头/日期/记录/四处引用对齐 | ✅ enum-pool 头 v1.6、最后更新 2026-12-20（:5-7）；v1.6 行声称的 §5 P-06 行已含 mail_test_sent 与 mailTest（:626）；EP-PROTECT-05 注记改「P-06 现为四端点，其中仅 MAIL-TEST 限流」（:482）；§3.7 注记区补 mail_test_sent detail 白名单行（:548）。common-enums 头 v1.5/12-20/上游 enum-pool v1.6（:5-8）+ v1.5 更新记录行在案（:76）+ §3 EP-AUDIT-01 行「31 个取值（……【R24 追加】增 1 个测试发送事件）」（:42）+ §4 P-06 行含 mail_test_sent（:64）。select-pool 头 v1.6（:5-7）；I-4 残留的 :131 消费组件行改「admin-page PageSpec v2.0 §4.6……【Gate 1 第 3 轮 W-4/I-4】版本引用由 v1.1 更正」 |
| W-9 P-06 两册汇总章节与文档头 | 十余处逐一刷新 | ✅ P-06 API：§4.4.1 表后重复 renderMailMessage 行已去（:284 动作接口行 / :286 进程内行各一）；§3.3 权限表补 MAIL-TEST 列（:114-120）；§3.4 枚举表 auditEventType 行「再增 mail_test_sent（30→**31** 值，enum-pool.md v1.6 §3.7）」（:148）；§1.2 「做什么」改四个管理端点、三个审计事件（:25）；§3.2 补 mailer 传输与 describeDeliveryError 依赖行（:107，§4.4.1 :284 指向成立）；§5.1 补 MAIL-TEST 行（:429）；§5.2 audit_logs 行含 MAIL-TEST（:440）；文档头「输入」P-06 PRD v1.1 + FL v1.8（:9）、「实现索引」四端点/+1 事件/+1 失败类（:11）。P-06 PRD：§3.1 审计留痕改三事件（:46）；§5.7 审计节三事件表 + AUDIT_FAILURE_TYPES + maskedAddress 复用 + IP 引 P-04 API §4.1.4（:141-154）；上游依据/§3.3 对照/§12 T1a 引 FL v1.8（:10/:65-66/:242）；§3.3 增追加行（:66）、§8 增 MAIL-TEST 行（:203）、§12 T8 增刻意不幂等（:249）、§13 增【追加】D160~D163 行（:262） |
| W-10 R24 主说明就地修订未登记且头部滞后 | 补登记行 + 头日期 + 上游升级 | ✅ R24 更新记录 v1.0 12-20 行在案（:649——「【Gate 1 第 3 轮修订 + 追加需求登记（就地，版本号不变）】……」逐项列 W-7/迁移清单/§12 #3/D159 更正/上游升级）；文档头日期 2026-12-20（:6）；上游依据 P-06 PRD v1.1、P-06 API v1.1、FL v1.8、P-04 API v1.4 + 补追加说明（:10） |
| I-8 追加 doc §2 落点节号/描述不符 | 三处更正 | ✅ 追加 doc :122 P-06 API 行改「§4.4.6 MAIL-TEST 详情、§4.4.7 审计（原计划 §4.4.9/§4.5 的内容实落于此）」；:124 admin-page 行改「本册无独立边界节——本册以 §4.10 表单行落实」并去 FX-41a2；:123 P-06 PRD 行含 §5.7/§8/§12 T8/§13——§12 T8 实文有内容（P-06 PRD :249） |
| I-9 P-04 changelog 缺 v1.4 对比段、衔接表滞后 | 补段 + 改行 | ✅ changelog「逐章对比说明（相对 v1.3）」段在案（:26-36，七行逐章）；衔接表 P-06 行改「三个写入点……P-06 API v1.1 §4.4.7」（:69）；SP-12 行改 31 值 + select-pool v1.6（:70） |
| I-10 INDEX 五处滞后 | 顶注日期/第 2 轮行/文档清单各行 | ✅ 顶注最后更新 2026-12-20（INDEX.md:8）；第 2 轮复查更新记录行补齐正文（:167）；文档清单 FL v1.8（:61）、enum-pool v1.6/31（:24）、common-enums v1.5/31（:25）、select-pool v1.6/31（:26）、admin-page v2.0 51 键 + 追加明细（:35）、P-04 PRD v1.3（:76）、P-06 PRD v1.1（:78）、R24 主说明追加登记（:64）、追加说明新行（:79）；架构速览决策索引补 D160~D163 区间（:125） |
| I-11 admin-page 头引 P-06 API v1.0、M2 三 Action | 头与 M2 升版 | ✅ 文档头上游依据改「api-P-06-mail.md v1.1（MAIL-TPL-CURRENT/SAVE/RESET、MAIL-TEST【R24 追加】）」并同步 FL v1.8、api-P-04-audit.md v1.4 31 值（admin-page.md:11）；M2 自检行改「邮件区域共四 Action」（:667） |
| I-12 P-06 API IP 引用、FL v1.8 行矛盾 | 两处更正 | ✅ P-06 API §4.4.7 IP 行改「沿 P-04 API §4.1.4 既有策略」（:402）；FL v1.8 更新记录行改「【R24 追加需求 D160（升版 v1.7→v1.8）】」（function-list.md:437）——矛盾消除 |
| I-13 三处无日期引用 FL v1.7 | 升 v1.8 | ✅ S-01 PRD 上游依据 FL v1.8（:10）；password-recovery 上游依据 FL v1.8（:11）；R24 主说明上游 FL v1.8（:10）；P-06 PRD/P-06 API 头 FL v1.8（:10/:9）。**残留三处同类**（第 3 轮清单未列）见 I-14 |

## R-2. ask ①~⑩ 重跑结果

- **① 用户裁定逐条落实 — PASS（维持）**：R24 §2.1 落实表（:265-275）各落点本会话复读仍属实；追加需求对 D114-3「不做」默认的覆盖链完整（追加 doc 文档头 :9「覆盖该默认」→ AA :398 覆盖标注 → P-06 两册/admin-page/FL 各自登记——负责人本人提出，D160~D163 保持不动，未引入新改动）。设置页三栏（S-01-account FX-15a/15b :154-155，FX-15b 引裁定原文）、后台七区域七网址与抽屉（admin-page FX-18a~18g :92-98）、邮件区域三块（§4.10 :465-489）、frontend-design 方法与自查（R24 §1 属性表 :11、§1.6 七改四留 :233-243、D155）、注册邮箱选填与邮件未启用注册页不变（S-01 PRD §5.14 :289-290「不填时注册的请求与响应和现在完全一致」「邮件未启用时……注册页与现在完全一样」、login FX-52a）均复读在案。
- **② 六份默认模板三语逐字比对 — PASS（维持，本会话重新逐句比对）**：比对方法=本会话全文实读 R23 §8.2（R23-忘记密码设计说明.md:490-535）与 §8.3（:536-598）为基准，对 R24 §4.1.1~§4.1.6（R24:367-431）**36 组槽位（6 份 × {lang, intro, action, button, validity, not-you}）+ 6 个主题逐句人工比对**；再以现网 `server/lib/mailer.js:148-265`（resetMailMessage/verificationMailMessage 三语字符串数组，本会话实读）第三方印证——现网文案是 R23 §8.2/§8.3 的实现载体。结果：36 组+主题+落款（骨架 R24:356「—— Debate Match Timer」）全部逐字一致、零差异（zh/en/fr 重置与验证两类的每句与 R23 对应语种逐字相符，含空行结构）；按钮文字（设置新密码/Choose a new password/Choisir un nouveau mot de passe；完成验证/Finish the verification/Terminer la vérification）取自上一句动词短语，与 R23 正文逐字对应，属 R24:365 自行登记的排版规则；纯文本备用部分声明以 R23 §8.2/§8.3 为逐字校验基准（R24:437，代码阶段脚本比对，DA-7）——mailer.js 实读佐证声明与现网一致；mailer.js 无 `sendTestMail`，与「追加为设计稿、代码未动」相符。
- **③ 净化 — PASS（维持）**：三处清单本会话重新逐项比对（R24 §6.1 :457-464 ↔ P-06 PRD §5.4 :109-119 ↔ P-06 API §4.1.6 :238-253）：标签 35（清点相符）、全局属性 12、style 属性 20（清点相符）、去除清单 21 类（清点相符）、连内容丢弃 5 类 = nonTextTags 五值（api-P-06:251）、协议表（href 三协议/src 仅 https/data: 不允许）三处相同；解析器要求与 sanitize-html/htmlparser2 + parse5 回退论证三处同口径（R24 §6.2/§6.3 :466-473）；18 条测试样例逐一在案（:477-496）；{{link}} 七条规则（§7 :500-508）与保存校验次序（api §4.4.2 :297）与回退路径（§8 :512-524 ↔ api §4.1.4）闭合——追加未触及净化面（测试邮件纯文本固定文案不走模板，追加 doc :70）。
- **④ 注册流程 — PASS（维持）**：次序三处一致（R24 §9.1 :530-539 ↔ S-01 PRD §5.14 处理次序 :304-306（含「先后次序不能被改坏」原文与「不填邮箱时……逐字节不变」）↔ S-01 API REGISTER 处理顺序①开关→②同意→③格式（含 email）→④查重→④a 邮箱占用预检→⑤建号→⑥迁移→⑦审计→⑧会话→⑨后台投递、限流中间件先于处理器（api-S-01-auth.md:570-571，本会话实读））；令牌单因子修订理由、归属（`emailPending.tokenHash` 部分索引，步骤 2 :912）与失效（24h/成功清除/重发覆盖/重置连带清除 :912-916）实读；泄露面 G-6（S-01 PRD §13 :554）与 §9 异常行（:509）；双限流（EP-PROTECT-05 registerEmail 行 enum-pool:478）；审计写点（P-04 API 事件源 email_bind_requested/completed 行 consent 口径 :450-451 一带）——追加需求不触及注册路径（MAIL-TEST 独立治理面端点，GATE_EXEMPT 无新增条目）。
- **⑤ 审计事件在所有必须登记的地方都登记 — PASS（W-4 处置后闭合；带新残留 W-12/W-14）**：白名单（P-04 PRD #28 :94 + 目录注记 31 值 :96 + v1.3 更新记录 :323）；枚举池（EP-AUDIT-01 本会话逐行清点 :511-541 = 20 基础 + 3 公告 + 5 找回 + 2 邮件 + 1 测试 = **31 行无重复**；EP-PROTECT-05 mailTest :479）；common-enums（§3 :42 31 值 + §4 P-06 行 :64）；select-pool（SP-12 31 选项 :128-129 + :134 标签回填）；前端词典（admin-page §4.8 :219 三语行 + §4.6 :240 八组 31 选项）——五处登记链齐。唯两处**释义行**未随 failure 扩展更新（EP-AUDIT-02 :555、SP-13 :141——W-12）与五处计数/自检行残留 30 值（W-14），均不涉取值冲突。P-04 PRD 事件来源头行（:11）未列 MAIL-TEST 写入点而 v1.3 更新记录自称「事件来源补 P-06 MAIL-TEST 写入点」——顺手项并入 W-14 处置。
- **⑥ 「注册页不动」修订登记 — PASS（维持）**：BA v1.5（:271 更新记录行 + §2.1.1.1 业务说明修订）、AA v1.6（:487 + §2.2.1.1 架构树 :440）、FL（:442 v1.7 行 + :279 访客注册行）、S-01 PRD（§1 :27「本条修订 R23 用户裁定 D86」、§5.14、§13 增量 :653、更新记录 :659）、login（§5.8 标题 :175、交互确认方式 :13、更新记录 :263）、S-01 changelog（:14-19）、R23 §7.1（:217）、INDEX D1 行（:18）与 D4 行各登记点复读维持。
- **⑦ 隐私说明修订草案 — PASS（维持）**：R23 §7.4 zh 邮箱条目【新增】【R24 补充】含注册选填句（:260）、§7.5 en [R24 supplement]（:327）、§7.6 fr [Complément R24]（:394）、§7.3 第一节对照行（:235）、§7.7 审定事项第 7 条（:457）、§7.1 增补充说明（:217）——本会话逐条实读；仍是草案、「供负责人审定」「草案仍是技术事实草稿」措辞在案（:217、R24 §10 :584）；占位符安全缺省（任一未填则不配 SMTP、不发布新版，R23 §7.2）；合规结论式禁用语全量重扫零命中（grep 退出码 1，命令见 R-4 约束复核）；`git status --porcelain server/lib/privacyNotices.js` 与 `git diff --stat server/lib/privacyNotices.js` 零输出（约束基线维持）。
- **⑧ 迁移章节 e2e 清单与 e2e 目录现状 — PASS（维持，本会话逐锚点重新实读）**：`ls e2e/` = 12 项，七个被引用文件全在。逐锚点：account-admin.e2e.js :43 `goto('/settings?ownerId=e2euser')`、:44 h2「Account and security」、:57-59 恰为 users/configurations/settings·registration 三 mock、:63 `goto('/admin')`；announcements.e2e.js :39-41 三 mock、:49-52 weekFromNowInput 日期助手、:71-72 `goto('/settings')`+h2 断言；registration-toggle.e2e.js :56 `goto('/admin')`、:60 `getByRole('switch')`；admin-deeplink.e2e.js :73 本人深链、:79 他人深链（`/settings?ownerId=…&name=…`）；security.e2e.js :610 `toHaveURL(/\/gate\?next=%2Fadmin$/)`；password-recovery.e2e.js /verify-email 两个 test 函数（:354/:370，第二个合并死链与未登录两断言——I-2 修订后表述吻合）；mocks.js :11 `AUTH_STATUS` 含 `mailReady:false`（:9-10 注释）；src/utils/announcement.js :21 恰为 `/^\/admin$/,` 一行。追加增补行（R24:612——sendTestMail 后端八例单测、e2e 三态+限流、mocks 增 /api/admin/mail/test 模拟）与追加 doc §1.6 八例一致、与 mocks.js 现状（无该 mock）相符——代码阶段待办清单性质正确。
- **⑨ 版本/计数/编号 — WARN（计数声明 W-11/W-12/W-14；其余全对）**：版本链三方逐一比对吻合（BA v1.5 / AA v1.6+12-20 行 / FL v1.8+12-20 行 / R23 v1.0 / R24 v1.0+12-20 行 / 追加 v1.0 / P-06 PRD v1.1 / P-06 API v1.1 / S-01 PRD v1.3 / S-01 API v1.3+changelog v1.3 六行 / D-01 PRD v1.3 / D-01 API v1.3 / D-02 PRD v1.2 / P-04 PRD v1.3 / P-04 API v1.4+changelog v1.4 / enum-pool v1.6 / common-enums v1.5 / select-pool v1.6 / admin-page v2.0+12-20 行 / S-01-account v1.2 / login v1.3 / password-recovery v1.1 / banner v1.1 / S-02 v1.3 / INDEX 12-20）；AA 子模块 `grep -cE '^##### 2\.'` = **31**、模块 15；FL 菜单行逐章清点 = 6+11+12+4+1 = **34**（邮件行 :263 带【R24 追加 D160】）；决策编号本会话 `grep -ohE '\bD1(1[4-9]|[2-6][0-9])\b'` 去重 = D114~D163 **全 50 个在案、无断号无重号**；EP-AUDIT-01 31 行无重复；P-06 API M2 四端点（:462）。唯词条合计四处声明 66 vs 分项实测和 67（W-11）、EP-AUDIT-02/SP-13 释义滞后（W-12）、五处 30 值/自检行残留（W-14）。
- **⑩ 界面文案与线框 — PASS（维持）**：追加词条三语齐全（admin-page :219 审计一行、:547-553 test 七键、追加 doc §1.3 七态表、select-pool :134 回填——三列齐备）；抽检关键句直白（成功「测试邮件已发送到 {{address}}，请查收。」、失败「测试邮件发送失败：{{reason}}」、429「尝试次数过多，请 {{minutes}} 分钟后再试。」、hint「用当前邮件配置向这个地址真实发一封测试邮件。」——无感叹号堆叠、无空洞夸赞、无系统腔；{{reason}} 为服务端脱敏摘要，追加 doc :26/:100 明确不带出密钥/口令/地址全文/正文）；无实现细节词（hint/channelOffHint 指「部署说明」而非 SMTP 键名）；七张线框与规格逐张复读无矛盾（W-7 修复后 ⑤ 线框含测试表单行，与 admin-page §4.10 一致；后台骨架↔FX-18a~18c、抽屉↔FX-18d/18e、总览↔§4.9、搬迁对照↔§4.0、编辑视图↔FX-42a~42k、设置页三栏↔S-01-account FX-15a~15f）。

## R-3. 本轮新发现（待修订处置）

### WARN（计数/登记级，不涉契约；处置不涉及接口契约、枚举取值、路径、数据边界与流程次序）

- **W-11 词条合计声明 66，分项实测和为 67（四处同源）**。R24 D159（R24:258）与 §2.2 取舍登记行（:287）、INDEX 顶注（INDEX.md:12）与 INDEX D4 行（:49）四处均记「66 键」，但其自列分项 **8（admin.nav）+ 6（admin.overview）+ 33（admin.mail）+ 7（settings.tab/unsaved）+ 5（auth.email）+ 4（account.email.verify）+ 3（audit.event）+ 1（audit.eventGroup）= 67**。各分项本身经 grep 逐一实测正确（admin.mail.test.* 7 键见 W-5 核验；audit.event 3 = mail_template_updated/mail_template_reset/mail_test_sent，admin-page :216-219；settings.tab 3+unsaved 4 = S-01-account 七键实列；auth.email 5 = login :187；account.email.verify 真新增 4 = doneNote/invalidRegisterNote/goLogin/takenNote），唯总数加错——根因是第 3 轮 W-5 指令「应 66」本身少加 mail_test_sent 的 1（59+7+1=67），执行者照改。admin-page 本册小计 51（8+6+33+4）自洽无误；51+7+5+4=67。修法：四处 66→67（沿 W-2/W-5 同款更正法，注记「原记 66 系第 3 轮指令算术差 1」）。
- **W-12 EP-AUDIT-02 与 SP-13 的 failure 释义未随 mail_test_sent 可 failure 更新**。enum-pool EP-AUDIT-02 行（enum-pool.md:555）「failure｜尝试失败（**只有 `login_failed` 与 `totp_failed` 会取此值**）」与 select-pool SP-13 failure 行（select-pool.md:141）「只看失败事件（**即登录失败与二次验证失败**）」——与本轮同一批改动建立的「mail_test_sent result 可为 success/**failure**」（EP-AUDIT-01 :541、P-04 API `AUDIT_FAILURE_TYPES` :251 已扩入、P-04 PRD #28 :94）直接相抵：管理员审计筛选的「失败」一档将出现 mail_test_sent 行，两处释义行会误导代码阶段实现与文档读者。取值集合本身未变（仍 success/failure 二值），属释义登记滞后。修法：两处补「【R24 追加】`mail_test_sent` 亦可取 failure（测试的预期输出）」。
- **W-13 P-06 PRD 第三部分「增量影响范围」与 §10 限流行未随 v1.1 刷新（W-9 同类残留，第 3 轮清单未覆盖）**。P-06-mail-sending.md:326 仍写「审计白名单扩两事件（EP-AUDIT-01 28→30）」「管理路由新增三个行为（读取/保存/恢复，路径 D3 定）」——现为三事件/四行为（§3.1 :46、§8 :203 已是新口径，同册自相矛盾）；:226 §10 限流行「管理面写接口沿 admin 路由既有防护」未提 mailTest per-账号 5/h 限流器（EP-PROTECT-05 :479 与 §8 429 行已有）。另 v1.1 更新记录行（:332）写「§13 增 D160 决策行」而实为「【追加】D160~D163」一行（措辞顺手校正）。修法：影响范围段按 v1.1 实态改写（可注明「v1.0 时为两事件/三行为，v1.1 起三事件/四行为」）、§10 限流补一句、更新记录行措辞对齐。
- **W-14 计数与自检行残留「30 值/扩至 30」五处 + P-04 PRD 事件来源行**：admin-page 区域归属表「筛选值域随 EP-AUDIT-01 30 值」（admin-page.md:109）、admin-page M3 自检行「EP-AUDIT-01 扩至 30 值」（:668——同册 §4.6 :240 已改 31，自相矛盾）；P-04 API M3 自检行止于「扩至 30 在 v1.5 定义」（api-P-04-audit.md:538）、M5 自检行仍指「§6 v1.3 一行……changelog.md v1.3」（:539——v1.4 行与 changelog v1.4 在案）；R24 §1.4 ④ 搬迁对照「审计日志卡（第四卡原样，筛选随 30 值）」（R24:135）；P-04 PRD 事件来源头行（:11）只列「【R24】P-06（邮件模板保存与恢复默认）」未含发送测试邮件（其 v1.3 更新记录 :323 自称已补）。R24 §2.2 模板机制细节组的「审计两事件（EP-AUDIT-01 30 值）」（:285）经复读**不判错**——该组描述的是 D125~D128/D134~D141 那批决策当时的增量（28→30），追加组 D160~D163 行已单列 31 值。修法：随 31/v1.6/v1.4 刷新（沿 W-8/W-9 同款）。

### 注记（不阻塞，顺手项）

- **I-14 版本引用漂移残留三处（I-13 同族，第 3 轮清单未列）**：password-recovery.md:9 用户类型行仍引「FL v1.7 §2.4.1.1」；api-S-01-auth.md:11 上游依据仍引「FL v1.7 §2.2.1.1 / §2.3.1.1 / §2.4.1.1」；api-D-01-admin.md:9 「输入」行仍引「FL v1.7」。均为无日期的现行引用行（带日期历史行不动），随升版刷新为 v1.8 即可。
- **I-15 三册文档头「最后更新」滞后于 12-20 更新记录行**：admin-page.md:8、function-list.md:8、P-04-audit-log.md:8 均仍 2026-12-19（三册的 12-20 内容行分别在 :651、:437、:323）；P-04 PRD 状态行（:7）亦止于「v1.1【R23】与 v1.2【R24】」未提 v1.3【R24 追加】。S-01 PRD :8 同为 12-19（其 12-20 改动仅上游依据一行，较弱）。与 I-10 对 INDEX 的处置同款：头日期随最新记录行刷新。

## R-4. G1-01~G1-11 重跑（第 4 轮）

| 编号 | 检查项 | 结果 | 证据（本会话重跑） |
|------|--------|------|--------------------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA §2.4.6 两子模块 + 2.4.6.1【R24 追加 D160】句（:402）/2.4.6.2【R24 追加 D160】句（:408）↔ P-06 PRD v1.1/API v1.1/追加 doc/admin-page §4.10；AA :398 覆盖标注（W-6）；FL 邮件菜单行（:263）↔ admin-page §4.10、追加 doc；架构树 :472-474 同步；BA v1.5 零改动核实（追加未入 BA——AA v1.6 12-20 行「子模块划分与架构树零变更」:486）；模块 15/子模块 31/菜单 34 实测 |
| G1-02 | PRD 覆盖场景与角色 | PASS | P-06 PRD G1~G5 与 T 项自检（:320-324）实核；§3.1 追加功能点/§12 T8 刻意不幂等/§13 D160~D163；追加 doc 角色边界（§1.5 隐私红线、§1.6 测试八例）；P-04 PRD #28 必要性论证（:94）——汇总段滞后记 W-13 |
| G1-03 | API 设计完整 | PASS | P-06 API 四端点 + 错误码表 10 行（:128-140，含【追加】400/429/503）+ MAIL-TEST 详情六步（:358-371）+ 503 message 与 S-01 API :201 `Email features are not available on this server` 逐字一致（本会话 grep 实证）；P-04 API v1.4 增量（:123/:246/:251/:454/:525）；汇总自检行滞后记 W-14 |
| G1-04 | 交互覆盖页面类型 | PASS | admin-page §4.10 块一测试表单六态（默认/发送中/成功/失败/格式不符/429）+ 未启用不渲染（:471、追加 doc :84）；其余区域规格未动 |
| G1-05 | API 字段与交互字段对齐 | PASS | `{address}` ↔ 输入框（type=email/trim/含 @ 预检）；`sent:true/false`+`reason` ↔ 成功 notify+块内确认行/失败 Alert `{{reason}}`；429 Retry-After ↔ `{{minutes}}`；`maskedAddress` ↔ 脱敏；复用 `auth.emailFormatError` 为 login 既有计划键（login.md:187/:193）非悬空；无臆造字段 |
| G1-06 | 状态机定义完整 | PASS | 本追加无新业务状态机（模板两态机与 emailPending 未动——P-06 API §4.2 :255-267 复读在案）；测试表单三态为 UI 态且规格完整 |
| G1-07 | 枚举统一无冲突 | PASS（带释义残留） | EP-AUDIT-01 31 行逐行清点无重复（enum-pool :511-541）；EP-PROTECT-05 mailTest 行与 P-06 API env/键/阈值/作用点逐字一致（:479 ↔ api :360）；common-enums/select-pool 31 值一致；取值集合零冲突——唯两处 failure **释义行**滞后记 W-12 |
| G1-08 | 接口路径规范 | PASS | `/api/admin/mail/test` 三段式（资源 mail、操作 test；M2 :462 已列四端点）；既有路径未改 |
| G1-09 | changelog 已填写 | PASS（带自检行残留） | P-06 API §6 v1.1 行（:454）、P-06 PRD v1.1 行（:332）、P-04 PRD v1.3 行（:323）、P-04 API v1.4 行（:525）+ changelog v1.4 行 + v1.4 逐章对比段（I-9）；AA v1.6 12-20 行（:486）、FL v1.8 行（:437）、admin-page §9 12-20 行（:651）、三份规约 v1.6/v1.5/v1.6 行、追加 doc v1.0 行（:139）、R24 12-20 行（:649）、INDEX 更新记录 12-20 行——齐；唯 P-04 API M5 指针滞后（W-14） |
| G1-10 | 状态索引已更新 | PASS（带计数残留） | INDEX 顶注（:12 追加段）、架构速览 D160~D163（:125）、文档清单 24+ 行、gates 行（第 3 轮处置已录）逐一复读吻合；本轮门控记录由本节追加（只动 gate1 行 + 新增更新记录行）；D4 行词条合计 66 同 W-11 |
| G1-11 | 跨阶段模型一致 | PASS | 追加五落点逐项一致（追加 doc §1.1/§1.3/§1.4 ↔ P-06 API §4.4.6/§4.4.7 ↔ P-04 PRD #28/API 事件源与校验器 ↔ admin-page §2 sendTestMail/§4.10/词条 ↔ FL/AA 功能说明）；R24 §11.2 增补与追加 doc §1.6 八例一致；测试邮件内容三语（追加 doc §1.2）不走模板存储与 P-06 API D160 口径一致 |

**约束复核（本会话实际执行）**：`git status --porcelain`——工作区文档改动与既有未跟踪设计产物，无 src/server/e2e 代码改动；`grep -rn "遵循 UOMDC|按 UOMDC|UOMDC 赛制"` 覆盖本轮全部产物 + INDEX = 零命中（退出码 1）；`grep -rn "已合规|确保合规|确保符合|符合 PIPL|符合 GDPR|符合 PIPEDA|已符合|完全合规|确保满足"` 同范围 = 零命中（退出码 1）；`git status --porcelain server/lib/privacyNotices.js` 与 `git diff --stat server/lib/privacyNotices.js` 零输出；未提交、未推送；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`；未运行 engine-cli doccenter（本轮零模块/子模块清单变化）；未访问线上站点。

## R-5. 结论（第 4 轮）

- **第 3 轮处置核验**：W-4~W-10 七项与 I-8~I-13 六项 **13/13 全部闭合**（含第 2 轮 I-4 的最后一处残留 select-pool :131）。追加需求「发送测试邮件」（D160~D163）五落点在修订后维持一致，负责人追加内容未被本轮修订触动。
- **ask ①~⑩ 重跑**：①②③④⑥⑦⑧⑩ 维持 PASS（模板 36 组槽位+主题+落款逐字重比零差异并以 mailer.js 第三方印证；e2e 七文件锚点逐行重读全部相符；禁用语两扫零命中；privacyNotices.js porcelain 零输出）；⑤ 出 W-12/W-14、⑨ 出 W-11/W-14、另 W-13（P-06 PRD 汇总段）、I-14/I-15。
- **新增 4 项 WARN（W-11~W-14）与 2 项注记（I-14~I-15）均为计数/登记/文字级**：W-11 是第 3 轮 W-5 指令自身的算术差 1（66 应为 67）落盘所致；W-12/W-14 是 mail_test_sent 扩值后释义行与自检行的同族滞后；W-13 是第 3 轮 W-9 清单未覆盖的 P-06 PRD 影响范围段。处置不涉及接口契约、枚举取值、路径、数据边界与流程次序。
- 判定 **WARN（无阻断项）**：按 D119 与既定「计数与登记级问题全部修订后复查」口径，停下待修订处置；W-11~W-14（可连带 I-14~I-15 顺手项）修订后由下一轮复查确认闭合，即可进代码阶段。

---

# 复查（第 5 轮）— 2026-12-20（W-11~W-14 与 I-14/I-15 修订落盘后，完整复查）

**复查者**：引擎流水线设计门控复查员（validation skill，Gate 1；与前四轮不同会话）
**复查口径**：完整复查——第 4 轮遗留（W-11~W-14 四项 + 注记 I-14/I-15）逐项核验 + ask ①~⑩ 全部重跑（含模板 36 组槽位逐句比对、e2e 锚点逐行实读、计数 grep 实测、两类禁用语重扫、privacyNotices.js 零改动复核）+ G1-01~G1-11 重跑 + 负责人追加需求「发送测试邮件」（D160~D163）落点维持性核对 + 新不一致专项扫描（计数/释义行/自检行/版本引用四族）。非只查 diff。
**判定**：**WARN（无阻断项；第 4 轮 6 项处置全部核验闭合、ask ①~⑩ 与 G1-01~G1-11 重跑全过、D160~D163 落点未被本轮修订触动；新增 1 项 WARN（W-15）与 1 项注记（I-16），均为登记级，不涉及接口契约、枚举取值、路径、数据边界与流程次序）**。按 D119 与既定「计数与登记级问题全部修订后复查」口径，停在 WARN 待修订处置。

## R-1. 第 4 轮处置核验 — 6/6 全部闭合

| 项 | 处置声明落点 | 实读核验（本会话） |
|----|--------------|--------------------|
| W-11 词条合计 66→67（四处） | R24 D159 行、§2.2 取舍登记行、INDEX 顶注与 D4 行 | ✅ 四处实测均为 **67**：R24:258（D159——「67 键……原记 66 系第 3 轮指令算术差 1（分项和 8+6+33+7+5+4+3+1=67）」）、R24:287（§2.2 同口径）、INDEX.md:12（顶注「三语词条合计 **67 键**」）、INDEX.md:49（D4 行「合计 **67 键**……第 4 轮 W-11 更正 67，原记 54→59→66，66 系第 3 轮指令算术差 1；与 D159 一致」）；分项本会话重测自洽——`grep -o` `` `admin\.mail\.test\.[a-zA-Z]*` `` = **7 键**（addressLabel/failed/hint/send/sending/success/tooMany）、非 test 前缀 `admin.mail.*` = **26**（合计 33），admin-page 本册 51（8+6+33+4）自洽（:651） |
| W-12 EP-AUDIT-02 与 SP-13 failure 释义 | 两处补 mail_test_sent 注 | ✅ enum-pool.md:555「尝试失败（`login_failed` 与 `totp_failed` 会取此值；**【R24 追加】`mail_test_sent` 亦可取 failure**——投递失败是测试的预期输出，`AUDIT_FAILURE_TYPES` 已扩入）」；select-pool.md:141「只看失败事件（即登录失败与二次验证失败；**【R24 追加】测试发送事件 `mail_test_sent` 失败侧也在此档**——测试的预期输出）」——与 EP-AUDIT-01 :541（result success/failure）、P-04 API `AUDIT_FAILURE_TYPES` :251（已扩入）同口径 |
| W-13 P-06 PRD 影响范围段与 §10 限流行 | 按 v1.1 实态改写 + 补限流句 + 记录行措辞 | ✅ 影响范围段现写「审计白名单扩**三事件**（EP-AUDIT-01 28→30→**31**——v1.0 时为两事件 28→30，【R24 追加】v1.1 起含 `mail_test_sent`，result 可 failure）」「管理路由新增**四个行为**（读取/保存/恢复默认/发送测试邮件……v1.0 时为三个行为，【R24 追加】v1.1 起增 MAIL-TEST，四端点中唯一设限流）」；§10 限流行「【R24 追加】发送测试邮件为四端点中**唯一设限流**的行为——per-账号 5 次/小时（EP-PROTECT-05 `mailTest`……D161）」；v1.1 更新记录行措辞已改「§13 增【追加】D160~D163 一行」 |
| W-14 五处 30 值/自检行残留 + P-04 PRD 事件来源行 | 随 31/v1.6/v1.4 刷新 | ✅ 逐处实读：admin-page.md:109（区域归属表「筛选值域随 EP-AUDIT-01 **31** 值【R24 追加】」）、admin-page.md:668（M3「EP-AUDIT-01 扩至 30 值、【R24 追加】再扩至 **31** 值（mail_test_sent，v1.6 §3.7）」——30 保留为扩值链历史、现行 31，自洽）、api-P-04-audit.md:538（M3「【R24 追加】EP-AUDIT-01 扩至 **31** 值（mail_test_sent）在 enum-pool.md v1.6 §3.7 定义」）、:539（M5「§6 v1.4 一行 + v1.3 两行……changelog.md v1.4（含 v1.4 逐章对比说明段）」）、R24:135（搬迁对照「筛选随 **31** 值——【R24 追加】含 mail_test_sent」，与 admin-page :109 一致）；P-04 PRD :11 事件来源头行「【R24】P-06（邮件模板保存与恢复默认；**【R24 追加】发送测试邮件——MAIL-TEST，result 可为 failure**）」。R24:285「审计两事件（EP-AUDIT-01 30 值）」复读仍在——沿第 4 轮口径不判错（该组描述 D125~D128/D134~D141 批次当时增量，追加组 D160~D163 已单列） |
| I-14 三处 FL v1.7 无日期引用 | 升 v1.8 | ✅ password-recovery.md:9（用户类型行 FL **v1.8** §2.4.1.1）、api-S-01-auth.md:12（上游依据 FL **v1.8** §2.2.1.1/§2.3.1.1/§2.4.1.1——因上方增行由 :11 移至 :12，内容已更正）、api-D-01-admin.md:9（输入行 FL **v1.8**）；三文件 `grep -rn "FL v1.7"` 零命中 |
| I-15 五处头日期/状态行 | 随最新记录行刷新 | ✅ admin-page.md:8、function-list.md:8、P-04 PRD:8、S-01 PRD:8 均为 2026-12-20；P-04 PRD :7 状态行补「v1.3【R24 追加】测试发送事件扩值（待代码阶段实现）」段 |

## R-2. ask ①~⑩ 重跑结果

- **① 用户裁定逐条落实 — PASS（维持）**：R24 §2.1 落实表（:264-275，本会话实读 D114-1 行与表头）各落点复读在案——模板后台化（AA §2.4.6 两子模块、AA :398 覆盖标注维持（本会话实读）、P-06 PRD/API、admin-page §4.10）；HTML 排版（§4 六份模板与 §5 八条，本会话全文实读）；写源码+实时预览、前端零新增依赖（admin-page §2 sendTestMail Action :54 与 §4.10/§4.11 规格、追加 doc :19-28 实读「不新增任何依赖」）；四条默认做法（{{link}} 必含 400 文案 R24 §7 规则 1 :501 与 P-06 API 校验次序、无记录用默认 INV-3/INV-4、失败回退 DA-6、两审计事件+追加第三事件 P-04 PRD #26/#27/:94）；邮件服务先不定（R24 §13、FX-42j、横幅 `mailReady===false`）；设置页三栏三网址与保存按钮归属（S-01-account :154-155 FX-15a/15b 本会话实读——FX-15b「保存按钮只属于赛制模板栏」原文在）；后台七区域七网址（admin-page :109 区域归属表本会话实读七行、:650 行七网址）；邮件区域三块（:109「通道状态、邮件模板、找回密码说明三块」）；frontend-design 方法与自查（R24:11 属性表设计方法行、:254 D155 自查登记、§1.6 七改四留——本会话 grep 实证在案）；注册邮箱选填与邮件未启用注册页不变（S-01 PRD §5.14 :27「不填也能注册；邮件未启用时注册页与现在完全一样」、login FX-52a :179「`mailReady` 缺失或为 false 时字段不渲染——邮件未启用时注册页与现在完全一样，D118」本会话实读）。
- **② 六份默认模板三语逐字比对 — PASS（维持，本会话重新逐句比对）**：比对方法=本会话全文实读 R23 §8.2（R23-忘记密码设计说明.md:474-535）与 §8.3（:537-598）为基准，对 R24 §4.1.1~§4.1.6（R24:367-431）**36 组槽位（6 份 × {lang, intro, action, button, validity, not-you}）+ 6 个主题逐句人工比对**，再以骨架落款行（R24:356「—— Debate Match Timer」）对照 R23 三语正文末行，并抽验现网 `server/lib/mailer.js:148-160`（resetMailMessage zh 主题与首两行）与 :210-222（verificationMailMessage zh 主题与首两行）第三方印证。结果：36 组+主题+落款全部逐字一致、零差异（zh/en/fr 重置与验证两类每句与 R23 对应语种逐字相符，含 `·`/`’`/«» 标点）；按钮文字（设置新密码/Choose a new password/Choisir un nouveau mot de passe；完成验证/Finish the verification/Terminer la vérification）取自上一句动词短语，与 R23 正文逐字对应，属 R24:365 自行登记的排版规则；纯文本备用部分声明以 R23 §8.2/§8.3 为逐字校验基准（R24:437，代码阶段脚本比对，DA-7）；mailer.js 无 `sendTestMail`、`git status --porcelain src/ server/ e2e/ package.json` 零输出——设计稿轮代码未动，与「追加为设计」相符。
- **③ 净化 — PASS（维持，本会话三处清单重新逐项比对）**：R24 §6.1（:456-464）↔ P-06 PRD §5.4（:109-120）↔ P-06 API §4.1.6 代码配置（:238-253）：标签 **35**（逐一清点：a p div span br hr h1~h6 strong em b i u s small sub sup ul ol li blockquote table thead tbody tfoot tr td th caption img center，三处相同）、全局属性 **12**（style/align/valign/width/height/border/cellpadding/cellspacing/bgcolor/dir/lang/title/role，三处相同）、专属属性（a.href 三协议/a.target 恒改写 _blank+rel="noopener noreferrer"/img.src 仅 https/img.alt/td·th colspan·rowspan，三处相同）、style 属性 **20**（逐一清点相符）、协议表（href http/https/mailto；src https；data: 不允许，三处相同）、去除 21 类+连内容丢弃 5 类 = `nonTextTags` 五值（api-P-06:250）；解析器要求与 sanitize-html/htmlparser2+parse5 回退三处同口径；**18 条测试样例本会话计数在案**（R24:477-496 恰 18 行）；{{link}} 七条规则（§7 :500-508，本会话逐条实读——唯一占位符/仅服务端替换/净化后哨兵往返/存字面量/几次出现替换几次/其他 {{...}} 不识别/预览假地址）与回退路径闭合。
- **④ 注册流程 — PASS（维持，本会话实读）**：次序三处一致（S-01 API REGISTER 处理顺序「①开关→②同意→③格式（含 email）→④查重→④a 邮箱占用预检→⑤建号→⑥迁移→⑦审计→⑧会话→⑨后台投递」+「【R24】次序固化——隐私同意、开关、字段校验的先后不可改坏」（api-S-01-auth.md:569-571 本会话实读）↔ S-01 PRD §5.14 处理次序（:304-306「沿既有次序不可破坏」，含邮箱格式/占用预检插入位）↔ R24 §9.1）；不填邮箱逐字节一致（api :569「不填时请求与响应和 v1.2 逐字节一致」）；不依赖登录的验证（EMAIL-VERIFY 匿名持令牌+GATE_EXEMPT (b) 组、修订 R23 会话因子理由完整 :906-908）；令牌归属（按 `emailPending.tokenHash` 定位候选账号+新增部分索引 D30，步骤 2 :912）与失效（24h 过期/成功清除/重发覆盖/重置连带清除 :912-916）；泄露面登记（S-01 PRD §13 G-6、api D27）；限流（per-IP 既有+registerEmail 5/h 无论占用与否都计数 EP-PROTECT-05 :478）；审计写点（registered+privacy_consented、email_bind_requested{action:'register'} consent `consented`、完成 consent `consentOf(候选所属账号)`——P-04 API 事件源 :450-451 本会话实读）。
- **⑤ 审计事件在所有必须登记的地方都登记 — PASS（W-12/W-14 处置后闭合）**：白名单（P-04 PRD #26/#27/#28 :92-94 + 事件来源头行 :11 本会话实读已含发送测试邮件）；枚举池（EP-AUDIT-01 本会话逐行清点 :511-541 = **31 行、`sort|uniq -d` 零重复**；EP-MAIL-01、EP-IDENT-11/12、EP-PROTECT-05 mailTest :479）；common-enums（§3 31 值 :42、§4 P-06 行含 mail_test_sent :64）；select-pool（SP-12 31 选项 :128 + SP-13 failure 释义 :141 已补、v1.6 行 :157）；前端词典（admin-page §4.8 :219 三语行 + §4.6 :240「八组……31 个选项」本会话实读）——五处登记链齐。
- **⑥ 「注册页不动」修订登记 — PASS（维持，本会话抽验）**：INDEX D1 行（:18）D118 条目「（**修订 R23 D86『注册页不动』**）」本会话实读；S-01 PRD §1 :27「本条修订 R23 用户裁定 D86…」实读；login §5.8、BA/AA/FL/R23 §7.1 各登记点沿第 4 轮复读维持（本轮修订未触及这些行——本会话 grep 复核无回退）。
- **⑦ 隐私说明修订草案 — PASS（维持）**：R23 §7.4 zh 邮箱条目【新增】【R24 补充】含「注册时也可以填写（选填）……验证之前账号照常使用」句（:260 本会话实读）；§7.5/§7.6 三语与 §7.7 第 7 条沿前轮复读维持；R24 §10「供负责人审定」措辞在案；两类禁用语本会话对产物范围（00-architecture/01-solution/02-detailed/INDEX）重扫**零命中**（UOMDC 定位表述与合规结论式措辞均无命中行——命中仅存在于 05-reports 历史报告对扫描本身的记述，非产物文案）；`git status --porcelain server/lib/privacyNotices.js` 与 `git diff --stat` 本会话实跑零输出。
- **⑧ 迁移章节 e2e 清单与 e2e 目录现状 — PASS（维持，本会话逐锚点重新实读）**：`ls e2e/` = 12 项，七个被引用文件全在。逐锚点 sed 实读：account-admin.e2e.js :43 `goto('/settings?ownerId=e2euser')`、:44 h2「Account and security」、:57-59 恰为 users/configurations/settings·registration 三 mock、:63 `goto('/admin')`；announcements.e2e.js :39-41 三 mock、:49-52 周后时间日期助手、:71-72 `goto('/settings')`+h2 断言；registration-toggle.e2e.js :56 `goto('/admin')`、:60 `getByRole('switch')`；admin-deeplink.e2e.js :73 本人深链、:79 他人深链（`/settings?ownerId=otherowner&name=…`）；security.e2e.js :610 `toHaveURL(/\/gate\?next=%2Fadmin$/)`；password-recovery.e2e.js /verify-email 节起于 :352，两个 test 函数（:353/:370）覆盖三场景（第二用例合并死链与未登录）——与 I-2 修订后表述吻合；mocks.js :11 `AUTH_STATUS` 含 `mailReady:false`（:9-10 注释）；src/utils/announcement.js :18-22 BANNER_PATHS 现为两条裸路径（`/^\/settings$/` :19、`/^\/admin$/` :21）——待代码阶段按横幅册 v1.1 §1.2 四条正则扩写，与清单一致；追加增补行（R24:612 sendTestMail 单测/MAIL-TEST e2e/mocks 增模拟）为代码阶段待办，与 mocks.js 现状（无该 mock）相符。
- **⑨ 版本/计数/编号 — PASS（W-11/W-12/W-14 处置后闭合；唯 R24 自身登记行见 W-15）**：版本链本会话三方比对吻合（BA v1.5 / AA v1.6 / FL v1.8 / R23 v1.0 / R24 v1.0 / 追加 v1.0 / P-06 PRD v1.1 / P-06 API v1.1 / S-01 PRD v1.3 / S-01 API v1.3+changelog / D-01 PRD v1.3 / D-01 API v1.3 / D-02 PRD v1.2 / P-04 PRD v1.3 / P-04 API v1.4+changelog v1.4 / enum-pool v1.6 / common-enums v1.5（上游引 enum-pool v1.6） / select-pool v1.6 / admin-page v2.0 / S-01-account v1.2 / login v1.3 / password-recovery v1.1 / banner v1.1 / S-02 v1.3——三份规约版本头/最后更新/更新记录本会话实读同步）；AA 子模块 `grep -cE '^##### 2\.'` = **31**、模块 `grep -cE '^#### 2\.'` = **15**；FL 菜单本会话直接计数第二部分菜单数据行 = **34 行**（另有 1 行概览表行），与 FL :37「五类用户覆盖 34 个菜单项」、INDEX 一致；决策编号 `grep -ohE '\bD1(1[4-9]|[2-6][0-9])\b'`（八份核心文档+INDEX）去重 = **50 个**（D114~D163 全在案、无断号无重号）；EP-AUDIT-01 31 行无重复；新增路径 4 条三段式（mail-templates×3 :279-281 + overview/summary）+ S-01 零新增；词条合计 67 四处在案（R-1 W-11 行）且分项实测自洽。唯一残留：R24 更新记录缺本轮就地修订行（W-15，登记级）。
- **⑩ 界面文案与线框 — PASS（维持）**：新增词条三语齐全（admin-page test 7 键三列 :547-553、审计三行 :215-219、S-01-account 七行、login 五行——抽验三列无缺格）；抽检关键句直白（成功「测试邮件已发送到 {{address}}，请查收。」、失败「测试邮件发送失败：{{reason}}」、429「尝试次数过多，请 {{minutes}} 分钟后再试。」——无感叹号堆叠、无空洞夸赞、无系统腔；无环境变量/接口名/数据库词入用户文案）；线框与规格逐张一致——本会话复读 W-7 修复后的邮件区域线框（R24:149-152 通道状态块含【R24 追加】测试发送表单行「收件地址 [＿＿] （发送测试邮件）」）↔ admin-page §4.10 块一；搬迁对照线框（R24:135 筛选随 31 值【R24 追加】含 mail_test_sent）↔ admin-page :109 区域归属表同口径；其余五张（后台骨架/抽屉/总览/编辑视图/设置页三栏）本轮修订未触及，沿第 4 轮复读维持。

## R-3. 本轮新发现（待修订处置）

### WARN（登记级，不涉契约）

- **W-15 R24 主说明缺第 4 轮就地修订的登记行，且其最新更新记录行残留「66 键」旧结论**。本会话实读 R24 更新记录尾部（:645-652）：最新行为 :649（v1.0 | 2026-12-20 |【Gate 1 第 3 轮修订 + 追加需求登记（就地，版本号不变）】……「D159/§2.2 词条合计……更正为 **66 键**……」），其后无第 4 轮行；而第 4 轮 W-11 已就地改正 :258（D159）与 :287（§2.2）为 67——同一文件内更新记录的最新结论（66）与正文现值（67）相抵，读者沿更新记录追溯会停在错误值上。此为第 3 轮 W-10「就地修订未登记」的同类复发：第 4 轮批次已在 INDEX :164 集中登记，但 W-10 先例确立的口径是文件自身的更新记录行仍需补（当时 INDEX 亦有集中行仍判缺登记）。本轮第 4 轮修订在 R24 内的落点为 :258/:287/:135 三处。修法：在 R24 更新记录补一行就地修订登记（内容：W-11 66→67 及算术差 1 说明、W-14 :135 筛选值随 31 值、可注记「原 :649 行所记 66 已被本行覆盖」），并顺手把 :649 行内「66 键」措辞按「带日期历史行」惯例保留（由新行覆盖即可，不必改史行）。

### 注记（不阻塞，顺手项）

- **I-16 FL v1.7 无日期现行引用残留三处（I-14 同族，第 3/4 轮清单均未列）**：本会话全产物 `grep -rn "FL v1.7"`（过滤改写语后）命中——login.md:11（上游依据「FL v1.7 §2.4.1.1 / §2.2.1.1」）、S-01-account.md:11（上游依据「FL v1.7 §2.2.1.1 / §2.2.2.1 / §2.3.1.1」）、S-02-configurations.md:13（【R24】FL v1.7 §2.2.1.2——带批次标注，最弱一处）。三行均为无版本升级说明的无日期现行引用，随升版刷新为 v1.8 即可（沿 I-14 同款一行修订）。除这三处外其余 FL v1.7 命中均为改写语（「v1.7→v1.8」「升版 v1.7→v1.8」）或带日期历史行，符合追加式惯例。另：P-04 PRD :10 引「P-06 PRD v1.0 §13」为【R24】标注的决策出处引用（D131/D132 登记于该版 §13），非漂移，不列。

## R-4. G1-01~G1-11 重跑（第 5 轮）

| 编号 | 检查项 | 结果 | 证据（本会话重跑） |
|------|--------|------|--------------------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA §2.4.6 两子模块 + :398 覆盖标注（本会话实读「发送测试邮件（以预览代替；【R24 追加 D160】负责人追加需求已覆盖此项…」）↔ P-06 PRD v1.1/API v1.1/追加 doc/admin-page §4.10；FL v1.8 邮件菜单行 ↔ admin-page §4.10；模块 15/子模块 31 本会话 grep 实测；本轮修订零触及 AA |
| G1-02 | PRD 覆盖场景与角色 | PASS | P-06 PRD G1~G5/T 项自检与第三部分影响范围段（W-13 处置后三事件/四行为口径一致）；S-01 §5.14 各分支+§13 G-6/G-7；P-04 PRD #28 必要性 + 事件来源头行含 MAIL-TEST（W-14 处置） |
| G1-03 | API 设计完整 | PASS | P-06 API 四端点 + MAIL-TEST 详情六步与 503/400/429/审计行（:358-372 本会话实读）+ 错误码表；S-01 REGISTER/EMAIL-VERIFY 详情实读（:569-571/:906-916）；P-04 API M3/M5 自检行随 v1.4/31 值刷新（:538-539） |
| G1-04 | 交互覆盖页面类型 | PASS | admin-page（config+区域两态视图）、S-01-account（三栏骨架）、login（表单页新字段）、password-recovery（四态状态卡）；本轮修订零触及页面类型标注 |
| G1-05 | API 字段与交互字段对齐 | PASS | `{address}` ↔ 输入框、`sent:true/false`+`reason` ↔ 三态呈现、429 Retry-After ↔ `{{minutes}}`、`maskedAddress` ↔ 脱敏；emailStatus/emailPendingMasked ↔ DA-14；409 takenNote ↔ EMAIL-VERIFY 409——本轮修订零触及字段 |
| G1-06 | 状态机定义完整 | PASS | 模板两态机与 emailPending 状态图本轮零触及（P-06 API §4.2、S-01 API §4.2 沿第 4 轮复读维持）；测试表单三态为 UI 态 |
| G1-07 | 枚举统一无冲突 | PASS | EP-AUDIT-01 31 行本会话 `sort|uniq -d` 零重复；EP-AUDIT-02/SP-13 failure 释义随 mail_test_sent 补注（W-12 处置）；common-enums/select-pool 31 值一致；语言复用 EP-I18N-01 |
| G1-08 | 接口路径规范 | PASS | 4 条新增路径全部三段式（本会话实读 :279-281 + overview/summary）；S-01 零新增；既有路径未改 |
| G1-09 | changelog 已填写 | PASS（带登记残留） | P-06 API §6 v1.1 行（:454）、P-06 PRD v1.1 行（含 W-13 措辞更正）、P-04 PRD v1.3 行、P-04 API v1.4 行+changelog v1.4+对比段、AA/FL/admin-page/三规约/追加 doc/R24 各轮行均在案（本会话逐一实读）；唯 R24 缺第 4 轮就地修订行（W-15） |
| G1-10 | 状态索引已更新 | PASS | INDEX 顶注 67、D4 行 67、文档清单与决策索引沿第 4 轮复读吻合；门控记录由本节追加（只动 R24 gate1 行 + 新增更新记录行） |
| G1-11 | 跨阶段模型一致 | PASS | 追加五落点维持一致（追加 doc §1.1/§1.3/§1.4 ↔ P-06 API §4.4.6/§4.4.7 ↔ P-04 PRD #28/API 校验器与失败类 ↔ admin-page §2/§4.10/词条 ↔ FL/AA）；R24 §11.2 增补与追加 doc §1.6 八例一致；本轮修订零触及模型 |

**约束复核（本会话实际执行）**：`git status --porcelain`——工作区文档改动与既有未跟踪设计产物，src/server/e2e/package.json 零输出；两类禁用语对产物范围重扫零命中（UOMDC 定位表述、合规结论式措辞；命中仅存在于 05-reports 历史报告对扫描动作自身的记述）；`git status --porcelain server/lib/privacyNotices.js` 与 `git diff --stat server/lib/privacyNotices.js` 零输出；未提交、未推送；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`；未运行 engine-cli doccenter（本轮零模块/子模块清单变化）；未访问线上站点。

## R-5. 结论（第 5 轮）

- **第 4 轮处置核验**：W-11~W-14 与 I-14/I-15 **6/6 全部闭合**（四处 66→67 且分项实测自洽；两处 failure 释义补注；P-06 PRD 影响范围/限流/记录行措辞三处改写；五处 30 值残留+事件来源行刷新；三处 FL v1.8；五处头日期与状态行）。
- **ask ①~⑩ 重跑**：全部 PASS（模板 36 组槽位+主题+落款逐字重比零差异并以 mailer.js 抽验印证；净化三处清单重比一致、18 样例在案；e2e 七文件锚点逐行重读全部相符；注册次序/令牌/泄露面/限流/审计实读在案；审计五处登记链齐；禁用语两扫零命中；privacyNotices.js porcelain 零输出；计数——AA 15/31、FL 34、D114~D163 全 50 个、EP-AUDIT-01 31 无重复、词条 67 四处在案——全部实测吻合）。
- **D160~D163 维持性**：追加 doc :19-28 接口八要点、P-06 API §4.4.6 MAIL-TEST 详情、P-04 PRD #28/失败类、admin-page :54/:651、EP-PROTECT-05 mailTest、AA :398 覆盖标注逐处复读**未被本轮修订触动**——负责人追加内容保持原样。
- **新增 1 项 WARN（W-15：R24 缺第 4 轮就地修订登记行且最新记录行残留 66 旧结论）与 1 项注记（I-16：login/S-01-account/S-02 三处 FL v1.7 无日期引用残留）**，均为登记级一行修订，处置不涉及接口契约、枚举取值、路径、数据边界与流程次序。
- 判定 **WARN（无阻断项）**：按 D119 与既定「计数与登记级问题全部修订后复查」口径，停下待修订处置；W-15（可连带 I-16 顺手项）修订后由下一轮复查确认闭合，即可进代码阶段。

---

# 复查（第 6 轮）— 2026-12-20（W-15 与注记 I-16 修订落盘后，完整复查）

**复查者**：引擎流水线设计门控复查员（validation skill，Gate 1；与前五轮不同会话）
**复查口径**：完整复查——第 5 轮遗留（W-15 + 注记 I-16）逐项核验 + ask ①~⑩ 全部重跑（含模板 36 组槽位逐句比对、e2e 锚点逐行实读、计数 grep 实测、两类禁用语重扫、privacyNotices.js 零改动复核）+ G1-01~G1-11 重跑 + 负责人追加需求「发送测试邮件」（D160~D163）落点维持性核对（负责人追加内容保持不动）+ 新不一致专项扫描（计数/释义行/自检行/版本引用四族；含 ask 点名的两处专项：R24 主说明更新记录与正文自洽、FL 版本引用无日期 v1.7 残留）。非只查 diff。
**判定**：**PASS（无阻断项、无 WARN 级发现）**——W-15 与 I-16 处置核验全部闭合、ask ①~⑩ 与 G1-01~G1-11 重跑全过、D160~D163 落点未被本轮修订触动；新增 1 项注记（I-17，两处指针级滞后，不涉接口契约、枚举取值、路径、数据边界与流程次序）。沿 R21 Gate 1 第 3 轮终验与 R23 Gate 1 第 2 轮复查先例（仅余注记/INFO 级顺手项即判 PASS），**R24 设计门控通过，可进入代码阶段**；I-17 建议由设计执行者在进入代码阶段前一行顺手更正，不另开复查轮。

## R-1. 第 5 轮处置核验 — 2/2 全部闭合

| 项 | 处置声明落点 | 实读核验（本会话） |
|----|--------------|--------------------|
| W-15 R24 主说明缺第 4 轮就地修订登记行且最新记录行残留「66 键」旧结论 | 更新记录补登记行 | ✅ R24 更新记录顶部新行 :649（v1.0 \| 2026-12-20 \|【Gate 1 第 4 轮修订（就地，版本号不变）】）：写明 W-11 词条合计四处按分项实测 66→**67**（本册落点 D159 行与 §2.2 取舍登记行，分项 8+6+33+7+5+4+3+1=67、附「原 66 系第 3 轮指令算术差 1（59+7+1 应为 67）」）、W-14 §1.4 ④ 搬迁对照改「筛选随 31 值——【R24 追加】含 mail_test_sent」，并注明「上一行（第 3 轮修订行）所记『更正为 66 键』已被本行覆盖，带日期旧行按惯例保留不改写」——原第 3 轮行现移至 :650 保留原文。**更新记录与正文自洽复核（ask 点名）**：正文 :258（D159=67 键、含 54→59→66→67 更正链）与 :287（§2.2 取舍登记行=67、同口径）现值均为 67，与最新记录行 :649 一致；:135 现值「筛选随 31 值【R24 追加】含 mail_test_sent」与 :649 所记 W-14 一致；文档头日期 :6 为 2026-12-20、上游依据 :10 为 P-06 PRD v1.1/P-06 API v1.1/FL v1.8/P-04 API v1.4——无滞后；全文唯一「66 键」残留在 :650 带日期历史行（新行已显式覆盖），符合 W-10/W-15 确立的「就地修订须补登记行、史行不改写」口径 |
| I-16 三处 FL v1.7 无日期现行引用残留 | 升 v1.8 | ✅ 逐处实读：login.md:11 上游依据「FL **v1.8** §2.4.1.1 / §2.2.1.1」；S-01-account.md:11 上游依据「FL **v1.8** §2.2.1.1 / §2.2.2.1 / §2.3.1.1」；S-02-configurations.md:13 【R24】行「FL **v1.8** §2.2.1.2」（同行的 FL v1.0/v1.3 为带版本溯源/带【R21】批次标注的历史引用，按惯例不动）。**全库残留扫描（ask 点名）**：`grep -rn "FL v1\.7" 00-architecture 01-solution 02-detailed INDEX.md`（排除「v1.7→v1.8」「升版」改写语）命中仅四类合规形态——application-arch.md:487（AA v1.6 带日期 2026-12-19 行内「D124 FL v1.7 归组」）、INDEX.md:18/:46（2026-12-19 带日期增量行）、INDEX.md:125（决策编号索引「D114~D124……见 BA v1.5 / AA v1.6 / FL v1.7 更新记录」——D114~D124 确登记于 FL v1.7 更新记录，属决策出处引用，沿第 5 轮对 P-04 PRD :10 的同款排除口径）、INDEX.md:165/:167/:176（带日期门控/更新记录行引述历史发现）——**无一条无日期的现行引用残留** |

## R-2. ask ①~⑩ 重跑结果

- **① 用户裁定逐条落实 — PASS（维持，本会话逐条复读落点）**：R24 §2.1 落实表（:264-275）各落点实读属实——D114-1 模板在本应用后台（P-06 API §1.2 :19「三个管理端点+渲染入口+测试发送端点」、admin-page 区域归属表 :109 邮件区域行、AA :398 覆盖标注维持）；D114-2 HTML 排版（§4 骨架 :332-363 + §5 兼容八条 :439-450 本会话全文实读）；D114-3 写源码+实时预览、前端不新增依赖（§1.4 ⑥ 线框 :169-197 多行文本框+沙箱 iframe、追加 doc :28「不新增任何依赖」、§1.6-3）；D114-4 四条默认做法（{{link}} 必含且存不进去：§7 规则 1 :502 + P-06 API §4.4.2 净化次序 :294-296 与 400 文案 :131 逐字同源；没设置过用默认：§8 :516 取模板无记录→默认；发信回退：§8 :517-518 与 P-06 API §4.1.4 步骤 6 :207-208；修改记审计：P-04 PRD #26/#27 :92-93）；D114-5 邮件服务先不定（§13 :629-634 本会话实读——无新环境变量、通道保持关闭、用户面整体收起、后台区域照常可用；线框 :145-146 恒显横幅）；D115 设置页三栏与网址、保存按钮只属赛制模板栏（S-01-account FX-15a/15b :154-155 本会话实读，FX-15b 引 D115 裁定原文；§1.4 ⑦ 线框 :199-221）；D116 后台七区域七网址、抽屉、邮件区域三块（admin-page FX-18a~18g :91-97 本会话实读、区域归属表七行 :105-110、§4.10 三块 :465-471）；D117 frontend-design 方法（R24:11 属性表设计方法行、§1.1 :18、§1.6 七改四留 :233-243 本会话逐行实读、D155 :254；状态词三对 :228）；D118 注册邮箱选填、邮件未启用注册页不变（S-01 PRD §5.14 :286-289「邮件未启用时……注册页与现在完全一样」、login FX-52a :179「`mailReady` 缺失或为 false 时字段不渲染——邮件未启用时注册页与现在完全一样」本会话实读）；D119 两道门控非 PASS 即停（流程约定——第 1~5 轮判 WARN 即停、本轮判 PASS 继续，执行即体现）。
- **② 六份默认模板三语逐字比对 — PASS（维持，本会话重新逐句比对）**：比对方法=本会话全文实读 R23 §8.2（R23-忘记密码设计说明.md:474-535，含三语主题表与三语正文）与 §8.3（:537-598）为基准，对 R24 §4.1.1~§4.1.6（R24:367-431）**36 组槽位（6 份 × {lang, intro, action, button, validity, not-you}）+ 6 个主题逐句人工比对**；再以骨架落款行（R24:356「—— Debate Match Timer」）对照 R23 三语正文末行，并以现网 `server/lib/mailer.js` 抽验（:148-162 resetMailMessage zh 主题+intro+action+validity 四段、:210-222 verificationMailMessage zh 同四段——本会话 sed 实读）第三方印证。结果：36 组+主题+落款全部逐字一致、零差异（zh/en/fr 每句含 `·`/`’`/«»/「」标点逐字相符；`<br>` 连接的 validity 两行与 R23 正文两行逐字对应）；按钮文字（设置新密码/Choose a new password/Choisir un nouveau mot de passe；完成验证/Finish the verification/Terminer la vérification）取自上一句动词短语、与 R23 正文逐字对应，属 R24:365 自行登记的排版规则非文字改动；纯文本备用部分声明以 R23 §8.2/§8.3 为逐字校验基准（R24:437，代码阶段脚本比对，DA-7）——mailer.js 实读佐证声明与现网一致；mailer.js 无 `sendTestMail`（grep 退出码 1），与「追加为设计稿、代码未动」相符。
- **③ 净化 — PASS（维持，本会话三处清单重新逐项比对）**：R24 §6.1（:456-464）↔ P-06 PRD §5.4（P-06-mail-sending.md :105-118）↔ P-06 API §4.1.6 代码配置（api-P-06-mail.md:236-253）：标签 **35**（逐一清点：a p div span br hr h1~h6 strong em b i u s small sub sup ul ol li blockquote table thead tbody tfoot tr td th caption img center，三处相同）、全局属性 **12+style**（style 按下表过滤，另有 align/valign/width/height/border/cellpadding/cellspacing/bgcolor/dir/lang/title/role 共 12，三处相同）、专属属性（a.href 三协议/a.target 恒改写 _blank+rel="noopener noreferrer"/img.src 仅 https/img.alt/td·th colspan·rowspan，三处相同；API transformTags :250 兑现）、style 属性 **20**（逐一清点相符）、协议表（href http/https/mailto；src https；data: 不允许，三处相同，API :245-246）、去除 **21** 类+连内容丢弃 **5** 类 = `nonTextTags` 五值（api-P-06:251）；解析器要求（解析→白名单重建、不用正则，R24 §6.2 :466-469）与 sanitize-html/htmlparser2 选型 + parse5 回退 + bun.lock 0 公告门槛三处同口径（R24 §6.3 :471-473 ↔ PRD §5.4 选型段 :107 ↔ API DA-5 :38/:105）；**18 条测试样例本会话逐行在案**（R24:477-496 恰 18 行）；{{link}} 七条规则（§7 :500-508 本会话逐条实读）与保存校验次序（P-06 API §4.4.2 :294-296「长度→计数（原始输入）→哨兵→sanitize-html→还原→还原后复含断言」、400 文案 :131 `Template must contain the {{link}} placeholder` 与 §7 规则 1 逐字同源）与回退路径（§8 :512-524 ↔ P-06 API §4.1.4 :198-216 步骤 1~6：任一步失败整份放弃用默认重走、默认渲染失败才上抛、回退不写审计 :521）闭合——追加需求未触及净化面（测试邮件固定文案不走模板，追加 doc §4.4.6 步骤 4）。
- **④ 注册流程 — PASS（维持，本会话实读）**：次序三处一致——S-01 PRD §5.14 处理次序（S-01-账号与准入.md:304-306 本会话实读：「按 IP 限流→是否开放注册→隐私同意与说明版本→字段校验→用户名占用→邮箱占用预检（仅查已验证地址）→写入账号→首用户迁移→审计→发会话响应→后台投递」，含原文「**不填邮箱时上述次序中邮箱两步自然跳过，其余逐字节不变**」与「隐私同意、是否开放注册、字段校验的先后次序不能被改坏」）↔ S-01 API REGISTER 处理顺序（api-S-01-auth.md:569-571 本会话实读：「①开关→②同意→③格式（含 email）→④查重→④a 邮箱占用预检→⑤建号→⑥首用户迁移→⑦审计→⑧会话→⑨后台投递；限流中间件先于处理器」）↔ R24 §9.1 时序（R24:530-539）——三处逐项相同；不填邮箱逐字节一致（api :569/:590 本会话实读）；**不依赖登录的验证**：EMAIL-VERIFY 匿名持令牌入 GATE_EXEMPT (b) 组、修订 R23 双因子的理由完整（api :905-908）、**令牌归属**=按 `emailPending.tokenHash` 定位候选所属账号（api :912 步骤 2、部分索引 D30）、**失效条件**=24h 过期入查询条件、条件更新单次使用、并发他人先完成 E11000→409（api :912-916）+ S-01 PRD §7 不变量 ④⑤（:444——重置口令完成连带清除、候选不占唯一性先完成者占用）；**泄露面分析**：409 仅对他人已验证地址触发、待验证地址不触发且不构成第二条探测通道（R24 §9.4 :556-560）、显式登记 S-01 PRD §13 G-6（:554 本会话实读，含收紧选项）与 G-7（:555 单因子风险面）与 §9 异常行（:509）；**限流**：per-IP 10/h 既有 + registerEmail per-归一化邮箱 5/h 无论占用与否都计数（R24 §9.3 :549-554、api :571）；**审计**：registered+privacy_consented（consent `consented`）→ 投递成功后 `email_bind_requested {action:'register', maskedAddress}`（consent `consented`——同意发生在同一请求内）→ 完成写 `email_bind_completed`（consent `consentOf(候选所属账号)`）（api :583/:918/:935-936 本会话实读）；不记令牌与邮箱全文（负面清单）。
- **⑤ 审计事件在所有必须登记的地方都登记 — PASS（五处登记链本会话全部重验）**：白名单（P-04 PRD #26/#27/#28 :92-94——detail 白名单/必要性与「不记正文全文」逐行在案；目录注记 :96 记 31 值与 result 可 failure；v1.2/v1.3 更新记录行 :324/:323；事件来源头行 :11 本会话实读含「【R24 追加】发送测试邮件——MAIL-TEST，result 可为 failure」）；枚举池（EP-AUDIT-01 本会话 `awk` 逐行计数 = **31 行**、`sort|uniq -d` 零重复；EP-MAIL-01/EP-IDENT-11 三值/EP-IDENT-12/EP-PROTECT-05 沿第 5 轮复读维持）；common-enums（§3 EP-AUDIT-01 行 31 值 :42、§4 P-06 行含 mail_test_sent :64、v1.5 行 :76——本会话 grep 实读）；select-pool（SP-12 分组表 :129 含 `mail` 组三事件、:134 三语回填行、SP-13 failure 释义 :141 已补 mail_test_sent、v1.6 行 :157）；前端事件分组与三语词条表（admin-page §4.8 :216-219 四行三语——mail_template_updated/mail_template_reset/eventGroup.mail/mail_test_sent【R24 追加】、§4.6 :240「八组……31 个选项」带 W-4 注记；:221 词条注为批次范围注记、与 :219 追加行各归其位不冲突）——五处齐、无缺口。
- **⑥ 上一轮「注册页不动」修订登记 — PASS（维持，本会话逐点实读）**：S-01 PRD §13 修订登记段（:654「R23 D86『注册页不动』被 R24 D118 修订」）+ v1.3 更新记录行（:660）本会话实读；login §5.8 节标题（:175「用户裁定 D118——修订 R23 D86『注册页不动』」）、交互确认方式行（:13）、v1.3 更新记录行（:263）实读；BA v1.5 更新记录行（business-arch.md:271「修订 R23 D86『注册页不动』裁定」）实读；FL v1.7 更新记录行（function-list.md:448）实读；S-01 changelog §1.1 行（changelog.md:54「追加【R24】注册可选邮箱与验证（修订 R23 D86）」）实读；R23 §7.1【R24 补充】（:217）与 R23 v1.0 增补行（:713）实读；INDEX D1 行（:18）D118 条目「修订 R23 D86『注册页不动』」在案——八个登记点全齐；同批 D99/D109 修订登记（S-01 PRD :654 一并登记）维持。
- **⑦ 隐私说明修订草案补注册场景、仍为草案、无合规结论 — PASS（维持）**：R23 §7.4 zh 邮箱条目（:260 本会话实读：「【新增】【R24 补充】……注册时也可以填写（选填），填写后会收到一封验证邮件，验证之前账号照常使用、只是不能用邮箱找回密码。」）、§7.5 en（:327 "you may also provide one when signing up (optional)…"）、§7.6 fr-CA（:394 "vous pouvez aussi en fournir une lors de l'inscription (facultatif)…"）三语语义一致且各带批次标注；§7.1 补充说明（:217「草案仍是技术事实草稿、待负责人审定」）、§7.7 审定事项第 7 条（:457）实读；R24 §10 汇总表 + 审定提示（:572-584——「注册收集是新的收集场景……措辞是否需要更强的目的限定由负责人定」「`privacyNotices.js` 本轮不改」）本会话实读；占位符 `{{VERSION}}`/`{{EFFECTIVE_DATE}}` 安全缺省（:582）；**仍是草案**、无合规结论式措辞——两类禁用语本会话对产物范围（00-architecture/01-solution/02-detailed/INDEX.md）重扫**零命中**（`grep -rln` 命中仅存在于 05-reports 历史报告对扫描动作自身的记述，非产物文案）；`git -C . status --porcelain -- server/lib/privacyNotices.js` 与 `git diff --stat --` 本会话实跑**零输出**（约束基线维持）。
- **⑧ 迁移章节 e2e 清单与 e2e 目录现状 — PASS（维持，本会话逐文件逐锚点重新实读）**：`ls e2e/` = 12 项，七个被引用文件全在。逐锚点 sed 实读：account-admin.e2e.js :43 `goto('/settings?ownerId=e2euser')`、:44 h2 'Account and security'、:57-59 恰为 users/configurations/settings·registration 三 mock、:63 `goto('/admin')`；announcements.e2e.js :39-41 三 mock、:49-52 周后时间日期助手、:71-72 `goto('/settings')`+h2 断言；registration-toggle.e2e.js :56 `goto('/admin')`、:60 `getByRole('switch')`；admin-deeplink.e2e.js :73 本人深链、:79 他人深链（`/settings?ownerId=otherowner&name=…`）；security.e2e.js :610 `toHaveURL(/\/gate\?next=%2Fadmin$/)`；password-recovery.e2e.js :352 `/verify-email` 节起、:353/:370 两个 test 函数覆盖三场景、:392 `toHaveURL(/\/login\?next=%2Fverify-email%3Ftoken%3D/)`（第二用例合并死链与未登录——与 I-2 修订后表述吻合）；mocks.js :11 `AUTH_STATUS` 含 `mailReady:false`（:9-10 注释）；src/utils/announcement.js :18-22 BANNER_PATHS 现为两条裸路径（`/^\/settings$/` :19、`/^\/admin$/` :21）——待代码阶段按横幅册 v1.1 §1.2 四条正则扩写，与清单一致；追加增补行（R24:612——sendTestMail 后端八例单测、MAIL-TEST e2e 三态+限流 429、mocks 增 `/api/admin/mail/test` 模拟）为代码阶段待办清单，与 mocks.js 现状（无该 mock，grep 实证）相符。
- **⑨ 版本/计数/编号 — PASS（本会话全部重新实测）**：版本链 24 份文档头 grep 实测与更新记录、INDEX 文档清单三方吻合（BA v1.5 / AA v1.6 / FL v1.8+12-20 / R23 v1.0 / R24 v1.0 / 追加 v1.0 / P-06 PRD v1.1 / P-06 API v1.1 / S-01 PRD v1.3 / S-01 API v1.3+changelog v1.3 / D-01 PRD v1.3 / D-01 API v1.3 / D-02 PRD v1.2 / P-04 PRD v1.3 / P-04 API v1.4+changelog v1.4 / enum-pool v1.6 / common-enums v1.5 / select-pool v1.6 / admin-page v2.0 / S-01-account v1.2 / login v1.3 / password-recovery v1.1 / banner v1.1 / S-02 v1.3）；AA 模块 `grep -cE '^#### 2\.[0-9]'` = **15**、子模块 `grep -cE '^##### 2\.'` = **31**——与 AA 更新记录、FL 首段、INDEX 一致；FL 第二部分菜单数据行 sed 计数（39~326 行，剔除表头/分隔/概览行）= **34**——与 FL :37「五类用户覆盖 34 个菜单项」、INDEX D1 行一致；决策编号 `grep -ohE '\bD1(1[4-9]|[2-6][0-9])\b'`（八份核心文档+INDEX）sort -u = **50 个**（D114~D163 全在案、无断号无重号）；EP-AUDIT-01 31 行零重复（见 ⑤）；新增路径 4 条全部三段式（P-06 API 接口清单 :279-282 mail-templates/{current,save,reset} + mail/test :94 路径格式行、D-01 API :165 A10 `/api/admin/overview/summary`）；S-01 零新增路径（沿第 5 轮 M2 复核维持）；词条合计 67 四处在案且分项实测自洽——R24:258/:287、INDEX:12/:49 均 67；`admin.mail.test.*` grep 实测 **7 键**、非 test 前缀 **26 键**（合计 33）、`admin.nav/overview` 13（8+6）、`settings.tab` 3+`unsaved` 4（S-01-account :165-171 表实列七行）、`auth.email` 5（login :191-195 表实列五行）、audit.event 3+eventGroup 1——8+6+33+7+5+4+3+1=67 吻合。
- **⑩ 界面文案三语齐全、直白、无实现细节词；线框图与规格一致 — PASS（维持，本会话抽验）**：新增词条表三列齐备（admin-page test 七行 :547-553、审计四行 :216-219、S-01-account §5.0 七行 :165-171、login §5.8 五行 :191-195——本会话逐行实读无单语缺格）；抽检关键句直白（成功「测试邮件已发送到 {{address}}，请查收。」/失败「测试邮件发送失败：{{reason}}」/429「尝试次数过多，请 {{minutes}} 分钟后再试。」/hint「用当前邮件配置向这个地址真实发一封测试邮件。」/409「这个邮箱已被使用。换一个邮箱，或留空继续注册。」两条出路/未保存「赛制模板栏有未保存的改动，离开将丢失这些改动。」——无感叹号堆叠、无空洞夸赞、无系统腔）；无实现细节词（`channelOffHint`/`channelOffBanner` 说「按部署说明配置邮件发送服务」而非 SMTP 键名，admin-page :468 实读；`{{reason}}` 为服务端脱敏摘要、追加 doc :26 明确不带出密钥/口令/地址全文/正文）；七张线框与规格逐张复读无矛盾——①后台骨架（220px 实心导航、七网址、返回计时台在导航底部、AppBar 保留）↔ FX-18a/18b/18c；②抽屉（蒙层/Esc/焦点圈定/汉堡 aria-label）↔ FX-18d/18e；③总览（标签—值行+最近动态+常用入口、无 KPI 卡）↔ §4.9（本轮未触及，沿第 5 轮维持）；④区域搬迁对照七行（R24:131-136）↔ 区域归属表 :105-110（含审计 31 值【R24 追加】与邮件三块，两处同口径）；⑤邮件区域线框（:144-167 含【R24 追加】测试发送表单行 :150-151 与 D163 三态说明 :167）↔ §4.10 块一 :465-471（表单+三态+未启用不渲染逐项一致）；⑥编辑视图（50/50 分栏、500ms 预览、缺占位符提示、按份保存、未保存拦截）↔ §4.11 FX-42（本轮未触及维持）；⑦设置页三栏（三网址、Tab、保存按钮只属赛制模板栏、跨栏保留+离开确认、深链落赛制模板栏）↔ FX-15a~15f。

## R-3. 本轮新发现

### 注记（不阻塞，顺手项；不涉接口契约、枚举取值、路径、数据边界与流程次序）

- **I-17 指针级滞后两处（版本引用族新扫出面，第 1~5 轮清单均未列）**：① api-P-04-audit.md **:30**（边界注记，无日期现行行）与 **:488**（接口来源表 AUDIT-LIST 行，无日期现行行）仍引「admin-page PageSpec **v1.1**」——admin-page 自 R24 起为 **v2.0**（所引 §4.6 在 v2.0 仍存在，:240 筛选区在案，节号有效、仅版本号滞后）；此系第 2 轮 I-4（select-pool :130/:131 引 v1.1）同族残留，当时扫描仅覆盖 select-pool 与 admin-page 自身的引用方向，未扫 P-04 API 侧。② INDEX 阶段表「Gate 1 门控」行（INDEX.md:50）判定链止于「复查（第 2 轮）」——第 3~5 轮的处置与复查只追加到了门控记录节 gates.gate1 行（:148，已同步至第 5 轮处置），该阶段表摘要行未被同步；权威记录（gates 节）无损，属摘要滞后。修法：两处一行修订（:30/:488 改 v2.0；INDEX:50 判定链补「→ 第 3~6 轮见门控记录节与报告」一句或同步至本轮），建议随下一批文档修订顺手更正，不另开复查轮。

### D160~D163 维持性核对 — 未被本轮修订触动

追加 doc :19-28 接口八要点（路径/鉴权/字段校验/503/限流/同步时序/两种 200/错误包络+不新增依赖）↔ P-06 API §4.4.6 :358-372（六步处理顺序、`{sent:true}`/`{sent:false,reason}`、503/429/审计行）本会话并排实读逐项一致；P-04 PRD #28 :94、P-04 API :251/:454/:525、admin-page §4.10 块一 :470（表单行）、EP-PROTECT-05 mailTest、AA :398 覆盖标注逐处复读维持原样——负责人追加内容保持不动。

## R-4. G1-01~G1-11 重跑（第 6 轮）

| 编号 | 检查项 | 结果 | 证据（本会话重跑） |
|------|--------|------|--------------------|
| G1-01 | 架构文档与模块设计一致 | PASS | AA §2.4.6 两子模块 + :398 覆盖标注（本会话 grep 确认维持）↔ P-06 PRD v1.1/API v1.1/追加 doc/admin-page §4.10-4.11；FL v1.8 首段 15/31 与邮件菜单行 ↔ admin-page 区域归属表；架构树沿第 5 轮维持（本轮零触及 AA）；模块 15/子模块 31 本会话 grep 实测 |
| G1-02 | PRD 覆盖所有业务场景和角色 | PASS | P-06 PRD G1~G5/T 项自检与第三部分影响范围段（三事件/四行为口径）沿第 5 轮维持；S-01 §5.14 各分支+§9 :509+§13 G-6/G-7 本会话实读；P-04 PRD #26~#28 必要性论证 :92-94 与事件来源行 :11 本会话实读 |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | PASS | P-06 API：四端点（:279-282）+ 错误码表 10 行（:127-140 本会话实读，含【追加】400/429/503）+ MAIL-TEST 详情六步（:358-372 本会话实读）+ 渲染签名（:198-216）；S-01 REGISTER/EMAIL-VERIFY 详情（:569-593/:905-927 本会话实读）；D-01 A10 详情（:19/:47/:165 本会话实读） |
| G1-04 | 交互设计覆盖所有页面类型 | PASS | admin-page（config 型：列表态↔编辑态两视图+区域页如实标注）、S-01-account（三栏骨架+表单区块）、login（表单页新字段）、password-recovery（表单页+四态状态卡+移册 §5.4）——本轮修订零触及页面类型标注 |
| G1-05 | API 字段与交互规格字段对齐 | PASS | 邮件区域数据字段 mailReady ↔ MAIL-TPL-CURRENT（admin-page :471 注明来源）；`{address}`/`sent:true/false`+`reason`/429 Retry-After ↔ 测试表单三态（§4.10 :470 ↔ §4.4.6 :369-371 并排实读）；`emailStatus`/`emailPendingMasked` ↔ D-01 DA-14（admin-page :11 上游行实读）；login 邮箱字段与 EMAIL_FORMAT/EMAIL_TAKEN/429 分支 ↔ REGISTER（FX-52c~52g :181-187 与 api :586-588 同源）；verify 成功卡 {{address}} ↔ EMAIL-VERIFY `email`（:922）——无臆造字段 |
| G1-06 | 状态机定义完整 | PASS | 模板两态机（默认↔已自定义，触发=SAVE/RESET）与 emailPending 状态图（注册入口边+单因子修订边）本轮零触及，沿第 5 轮复读维持；测试表单三态为 UI 态且规格完整（追加 doc §1.3） |
| G1-07 | 枚举定义统一且无冲突 | PASS | EP-AUDIT-01 31 行 `awk` 计数+`sort|uniq -d` 零重复（本会话）；EP-MAIL-01 二值、EP-IDENT-11 三值、EP-IDENT-12 三值、模板语言复用 EP-I18N-01 沿第 5 轮维持；common-enums §3 31 值 :42 与 select-pool 31 选项 :128-129 一致（本会话 grep）；API 引用枚举全部在池（P-06/P-04 M3 自检沿第 5 轮复读） |
| G1-08 | 接口路径符合规范 | PASS | 4 条新增路径全部三段式（mail-templates/{current,save,reset} + mail/test + overview/summary——本会话 :279-282/:94/:165 实读）；既有路径未改（S-01 changelog「仍 19 个」沿第 5 轮维持） |
| G1-09 | 设计文档 changelog 已填写 | PASS | R24 主说明更新记录 6 行（:649~:653 本会话全文实读——含第 4 轮 W-15 补登行）；P-04 PRD v1.3 行 :323、P-04 API v1.4 行 :525+changelog v1.4、S-01 changelog v1.3 六行、admin-page §9 v2.0 两行（:651-652 本会话实读）、追加 doc v1.0 行、三份规约 v1.6/v1.5/v1.6 行——G1-10 项下逐处核验在案 |
| G1-10 | 状态索引模块状态已更新 | PASS | INDEX 顶注 67（:12）、D4 行 67（:49）、阶段表 D1~D4 行、文档清单 24+ 行、决策索引 D160~D163（:125）、gates.gate1 行（:148 已同步至第 5 轮处置）；本轮门控记录由本节追加（只动 gates.gate1 行 + 新增更新记录行）；阶段表 Gate 1 摘要行 :50 滞后记 I-17（注记级） |
| G1-11 | 跨阶段模型一致性 | PASS | API 领域对象 ↔ D2 领域模型：邮件模板集聚合根+六值对象与 INV-1~6（P-06 PRD 第二部分 ↔ API §4.1.1-4.1.3）、emailPending 三来源（S-01 PRD §7 :444 ↔ API §1.4/§4.4）沿第 5 轮维持；PageSpec Action ↔ API：admin-page M2 四 Action（:666 本会话实读）↔ MAIL-TPL-*/MAIL-TEST、总览 ↔ A10、sendTestMail ↔ MAIL-TEST（追加 doc :19-28 ↔ §4.4.6 并排实读） |

**约束复核（本会话实际执行）**：`git status --porcelain`——工作区仅设计文档改动与既有未跟踪产物，`server/ src/ e2e/ package.json bun.lock` 路径 porcelain **零输出**（`git -C D:/Project/debateTimer status --porcelain -- src/ server/ e2e/ package.json bun.lock`）；`git status --porcelain -- server/lib/privacyNotices.js` 与 `git diff --stat --` **零输出**；两类禁用语对产物范围重扫**零命中**（UOMDC 定位表述、合规结论式措辞；`grep -rln` 命中仅存在于 05-reports 历史报告对扫描动作自身的记述）；未提交、未推送；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`；未运行 engine-cli doccenter（本轮零模块/子模块清单变化，D1 已登记的 P-06 子模块变化仍待主会话处理）；未访问线上站点。

## R-5. 结论（第 6 轮）

- **第 5 轮处置核验**：W-15 与 I-16 **2/2 全部闭合**（R24 更新记录补第 4 轮就地修订登记行 :649、原 :650 带日期行保留并被显式覆盖；三处 FL v1.8；全库无日期 v1.7 现行引用零残留）。ask 点名的两项专项均干净：R24 更新记录与正文自洽（:258/:287/:135 与 :649 一致、头部日期与上游引用无滞后）；FL v1.7 残留仅带日期历史行与决策出处引用。
- **ask ①~⑩ 重跑全部 PASS**：模板 36 组槽位+主题+落款逐字重比零差异并以 mailer.js 抽验印证；净化三处清单重比一致（35 标签/12+style 全局/20 style/21 去除/5 连内容丢弃）+ 18 样例在案；注册次序三处一致、令牌归属失效/泄露面 G-6/G-7/双限流/审计写点实读在案；审计五处登记链齐（EP-AUDIT-01 31 行零重复、admin-page §4.8 四词条+§4.6 八组 31 选项）；e2e 七文件锚点逐行重读全部相符；版本/计数实测——AA 15/31、FL 菜单 34、D114~D163 全 50 个无断号、词条 67 四处在案且分项 grep 自洽、新路径 4 条三段式；禁用语两扫零命中；privacyNotices.js 与代码树零改动；D160~D163 五落点未被本轮修订触动。
- **新增 1 项注记 I-17**（api-P-04-audit.md:30/:488 引 admin-page v1.1 应 v2.0；INDEX 阶段表 Gate 1 行 :50 判定链止于第 2 轮、权威 gates.gate1 行 :148 已同步）——指针级滞后、一行修订即可，不涉接口契约、枚举取值、路径、数据边界与流程次序。
- 判定 **PASS（无阻断项）**：沿 R21 Gate 1 第 3 轮终验与 R23 Gate 1 第 2 轮复查先例（仅余注记/INFO 级顺手项即判 PASS），**R24 设计门控通过，可进入代码阶段**；I-17 建议由设计执行者在进入代码阶段前一行顺手更正（可并入下一批文档修订），不另开复查轮。
