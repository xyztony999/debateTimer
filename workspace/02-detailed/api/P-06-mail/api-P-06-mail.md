# API 设计 — 邮件发送（P-06-mail）

| 属性 | 值 |
|------|-----|
| 版本 | v1.3 |
| 日期 | 2026-12-21 |
| 模块编码 | P-06（平台支撑域；子模块 P-06-01 邮件模板管理、P-06-02 模板渲染与投递、【R25】P-06-03 发信服务配置；文件夹 `P-06-mail`） |
| 状态 | 已发布（v1.0 与 v1.1【R24 追加需求 D160~D163】，2026-12-20，PR #95）；v1.2【R25】增量已发布（2026-12-21，PR #96）；v1.3【R26】行为注记已发布（2026-12-22，PR #97）——发信链接基址兜底链接入生效站点对外地址、渲染品牌字样替换 |
| 输入 | P-06-mail PRD v1.1（含 D126 净化选型与哨兵往返、D160~D163 追加）+ AA v1.6 §2.4.6 + FL v1.8 §2.3.3.3 + R24 用户裁定 D114 与设计决策 D120/D121/D160~D163（AA v1.6 更新记录）、D125~D133（P-06 PRD §13 与各 PRD 更新记录）；【R25】P-06 PRD v1.2 §5.9~§9 + AA v1.7 §2.4.6（含 2.4.6.3 P-06-03）+ FL v1.9 §2.3.3.3 + R25 用户裁定 D164~D170 与设计决策 D171~D190（AA v1.7 更新记录、P-06 PRD §13、D-01 PRD v1.4 FR-12、P-04 PRD v1.4 §3.3 #29/#30、S-01 PRD v1.4 §5.12）；【R26】P-06 PRD v1.3（D238）+ AA v1.8 §2.4.6/§2.4.8（D226/D232）+ P-08 PRD v1.0 §5.4/§5.5/§5.12 与 P-08 API v1.0 §4.1.5/§4.4.8（D232/D253）+ 本轮 D253（§1.3 与 changelog） |
| 功能类型 | 主数据类（单实例六键管理 + 纯机制渲染；无审批、无导出、无列表筛选；承 PRD 第三部分完备性检查）；【R25】增「配置管理（单例）」——发信服务配置为本模块第二个聚合根，同样无审批、无列表、无版本 |
| 实现索引（规划落点） | `server/lib/mailTemplates.js`（新：读取/保存/恢复/渲染/派生纯文本/缓存）、`server/lib/mailer.js` 扩展（`sendVerificationMail`/`sendResetMail` 改经渲染取主题与正文；【R24 追加】`sendTestMail(to, lng)` 固定内置三语测试文案）、`server/routes/admin.js` 扩展（四个管理端点，MAIL-TEST 接 mailTest 限流器）、`server/lib/auditLog.js`（白名单扩两事件与四校验器；【追加】+1 事件、+1 失败类）、新增依赖 `sanitize-html`（`server/package.json`/`bun.lock`，公告保持 0 条）、客户端后台「邮件」区域（交互规格 D4 细化）；【R25】`server/lib/mailSettings.js`（新：读取视图/校验/加密/生效配置解析/两级判定/缓存）、`server/routes/admin.js` 扩展（新增 MAIL-SET-CURRENT / SAVE / CLEAR 三端点；MAIL-TEST 与 MAIL-TPL-CURRENT 改判据）、`server/lib/mailer.js` 扩展（`isMailReady` 改异步并表第二级、新增 `isMailConfigured`、投递取生效配置）、`server/lib/auditLog.js`（白名单再扩两事件与五校验器）、后台「邮件」区域第一块与首页邮件卡（D4 已细化：admin-page PageSpec v3.0 §4.9 / §4.10 / §5.4）；**不新增任何依赖**（加密用 Node 内置 `node:crypto`） |

> 章节裁剪依据 d3-api 分册裁剪矩阵（主数据类，单聚合根、无子流程）：第 1 章必填；第 2 章不适用；第 3 章必填；第 4 章必填（4.2 简化、4.3 不适用）；第 5 章给出集合与索引清单；第 6 章必填。【R25】起本模块有两个聚合根（邮件模板集、发信服务配置），各自单例、无跨聚合根编排——第 2 章仍裁剪并标注（§2）。

## 1. 模块设计概述

### 1.1 业务背景及目标

R23 建成了邮件投递通道，但两类邮件的文案写死在 `server/lib/mailer.js`。本轮把文案交给负责人在后台维护：三个管理端点（读取/保存/恢复默认）+ 一个进程内渲染入口（S-01 发信时调用）+ 一个测试发送端点（【R24 追加 D160~D163】MAIL-TEST——管理员当场验通道配置，详情 §4.4.6）。接口面刻意很小：模板是六份固定标识的配置内容，没有列表、筛选、版本或草稿；复杂度全部在**净化**（保存与渲染双净化、{{link}} 占位符与白名单的共存）与**回退**（渲染任一步失败自动改用默认模板）上。

【R25】v1.2 起本模块接手**发信服务怎么配**（子模块 P-06-03，用户裁定 D166「管理员可以在 web 端配置，不是在部署的时候配置」）：管理员在后台「邮件」区域第一块填写 SMTP 主机、端口、加密方式、账号、密码、发件人与站点链接基址，保存即生效；服务器环境变量退为兜底（D168）；可清除（D169）。接口面同样很小——读取、保存、清除三个管理端点加一组进程内判定函数。复杂度在**生效配置的解析**（后台配置整份优先、服务器默认配置整份兜底、绝不逐项合并）、**密码的保护**（只写不读、封套存库、任何响应与日志都不出现）与**两级可用性**（「发信服务已配置」管后台，「邮件功能已对用户开放」管用户侧；后者本轮恒为否——隐私说明不升版，用户侧邮件界面继续隐藏，用户裁定 D167）。

### 1.2 边界说明

| 边界 | 说明 |
|------|------|
| 做什么 | `app_settings` 单例 `_id='mail_templates'` 的存储与四个管理端点（三个模板端点 + 【R24 追加】MAIL-TEST 发送测试邮件，验通道配置）；保存时校验（{{link}} ≥1、长度、封闭键集）与净化（哨兵往返）；恢复默认（幂等）；发信渲染入口 `renderMailMessage`（进程内，非 HTTP）与失败回退；测试发送 `sendTestMail`（固定内置三语文案，不走模板存储，同步等 SMTP 结果）；三个审计事件接入 P-04 写入器；进程内缓存（保存/恢复即失效）；【R25】发信服务配置（P-06-03）——三个管理端点（读取 / 保存 / 清除）与进程内两级可用性判定：后台保存的配置整份优先、服务器默认配置（环境变量）整份兜底，密码只写不读（封套存库），保存即生效、清除幂等且不触动模板；生效配置接入投递（两条邮件通道与测试发送都取生效配置）；审计再接入保存与清除两事件 |
| 不做什么 | 【R24 追加 D160 改写】~~不做发送测试邮件~~——v1.1 起提供 MAIL-TEST（固定内置三语文案验通道配置，预览承担排版职责）；不做可视化编辑器与图片上传；不做模板版本历史与草稿；~~不改变邮件通道启用条件（`isMailReady` 三键判定属 mailer 既有事实）~~——【R25 修订】本条作废：自 v1.2 起启用所需的三项内容不变（主机、发件人、合法的站点链接基址），**来源**扩展为「后台配置优先、服务器默认配置兜底」，本模块提供配置界面（D197/D198）；仍不提供「对用户开放」的开关——它随新版隐私说明发布（用户裁定 D167）；不承担发送时机、收件人、限流与防探测（属 S-01，D120/D129——MAIL-TEST 的限流为本模块治理面自身限流，非邮件业务限流）；不做面向用户的邮件接口（`mailReady` 驱动的界面显隐属 S-01）；【R25】不做连通性预检或加密方式自动探测（配置对不对由 MAIL-TEST 验证）；不提供密码的显示、复制或找回；不做发信服务配置的版本、草稿与历史对比；未配置主密钥时不降级为明文保存密码 |
| 用户类型 | MAIL-TPL-CURRENT / SAVE / RESET：管理员；【R24 追加】MAIL-TEST：管理员；【R25】MAIL-SET-CURRENT / SAVE / CLEAR：管理员；`renderMailMessage`：无用户面（S-01 进程内调用）；【R25】`isMailConfigured` / `isMailReady`：无用户面（后台端点、投递路径与 S-01 STATUS 进程内调用） |
| 边界注记 | 后台「邮件」区域的布局、预览沙箱与三语词条由 D4 PageSpec 细化；本档只定接口契约、校验与渲染语义；【R25】后台「邮件」区域第一块（发信服务配置表单）与首页邮件卡的摘要呈现同由 D4 细化 |

### 1.3 设计决策

| # | 决策 | 理由 |
|---|------|------|
| DA-1 | 存储为 `app_settings` 单例 `_id='mail_templates'`，`templates` 一个字段按 `type:language` 六键装自定义值；**未编辑的键不存在** | 沿 D-02 单文档模式与 P-05 DA-1 单例先例（D121/D127）；不存默认值副本，「默认」永远只在代码里 |
| DA-2 | 保存 = 对该键整体覆盖（`$set templates[key]`），恢复默认 = `$unset templates[key]` | 键值对象整体替换、不追加历史（P-06 PRD 第二部分值对象判定） |
| DA-3 | 校验次序：键集 → 主题 → 正文长度 → {{link}} 计数 → 净化；任一失败 400、**不写库不写审计** | D114「不合规存不进去」；净化失败同样拒绝保存（存脏内容比保存失败危险） |
| DA-4 | {{link}} 占位符与净化的共存用**哨兵地址往返**：净化前把每个 `{{link}}` 字面量临时替换为 `https://link-placeholder.invalid/x`（合法 https、服务端持有、不外发），净化后还原回字面量 | 占位符常被写在 `<a href>` 里，直接净化会被协议白名单剥掉（D126）；哨兵为定长字符串、往返精确无损 |
| DA-5 | 保存与渲染**两处**净化、同一份白名单（sanitize-html + htmlparser2 解析重建，不用正则） | D114 双净化；渲染侧再净化是纵深防御（防存储层被旁路写入） |
| DA-6 | 渲染失败回退默认模板：任一步（取模板/净化/派生）失败即放弃该份、用默认重走；默认模板代码内置、不产生审计事件 | D114「保证邮件发得出去」；回退是运行时保护而非内容变更 |
| DA-7 | 纯文本备用部分在渲染时由净化后 HTML 自动派生（去标签、链接元素转「引导语+URL」行），不单独存储、不单独编辑 | D127；默认模板派生文本与 R23 §8.2/§8.3 逐字一致（代码阶段校验基准） |
| DA-8 | 三个端点均 `requireAuth + requireAdmin`、**不入 `GATE_EXEMPT`**、无限流（【R24 追加】MAIL-TEST 例外：同一鉴权口径，但增 mailTest 限流——每次调用是一次真实 SMTP 外发，D161） | 管理面沿 D-01 A1~A8 惯例；门控沿 P-05 DA-4（`authGates.js:39-54` 默认全受控） |
| DA-9 | 错误包络 `{success:false, message}` **无 `code` 字段**；字段级错误用 message 区分 | 沿 admin 路由 DA-6 惯例（D-01 API §3.4），与 configurations 路由的带 code 包络不同 |
| DA-10 | MAIL-TPL-CURRENT 同时返回六份的**生效内容**与**默认全文**（`defaultSubject`/`defaultHtml`） | 恢复默认后编辑框需回填默认全文；六份一次取齐（约 50 KB 上限、管理面低频，D137），避免按份再取 |
| DA-11 | 恢复默认幂等：键本就不存在时成功返回默认全文、**不写审计事件** | 幂等重放不产生事件（P-04 §5.2 既有规则；沿 P-05 DA-7 撤下幂等先例） |
| DA-12 | 审计记概要（type/language/subjectLength/bodyLength），**不记主题与 HTML 正文全文** | 沿 P-04 §3.2 负面清单「不记录用户内容」与 P-05 DA-6（D132）；内容全貌以单例文档当前值与 14 天备份为准 |
| DA-13 | 进程内缓存单例文档整份；保存/恢复成功后整份失效；无多实例（单进程部署） | D121；architecture-choices §2.2 单实例缓存一致性成立 |
| DA-14 | 时间字段 epoch 毫秒数值、`updatedBy` 存管理员用户名字符串 | 沿 P-05 DA-10 数值时间戳（避开备份日期还原）与 D-02 注册开关 `updatedBy` 口径 |
| 【R25】DA-15 | 生效配置解析：有后台记录 → **整份**取自后台记录；没有 → **整份**取自服务器默认配置（环境变量）；**不逐项合并**。来源 `source` 是整份配置的属性（`admin` / `env`） | D174/D184；逐项合并会把服务器默认配置里的账号密码发往管理员另填的主机（PRD §5.9.3） |
| 【R25】DA-16 | 读取视图 = 来源 + 「已配置」+ 「对用户开放」+ 未配置原因类别 + `hasPassword` + 非保密字段；**密码与封套永不出现**。「未配置」不是来源、是状态（由 `configured:false` 表达）——来源恒为两值之一，回答「现在取的是哪一份」 | D192；PRD §5.9.5「后台接口另给第一级：通道状态、来源与未配置原因类别」；来源两值复用 EP-IDENT-04 |
| 【R25】DA-17 | 密码只写不读：HKDF-SHA-256 从 `TOTP_SECRET_KEY` 派生专用子密钥 + AES-256-GCM 封套 `{iv, passEnc, authTag}`（以记录标识作关联数据）；库中只有封套；明文只出现在保存处理过程、发信时与解析阶段的可解性探测三处，探测的明文即弃 | D181/D199；沿 `totpCrypto.js` 封套形态；Node 内置 `node:crypto`，不新增依赖 |
| 【R25】DA-18 | 保存：请求体封闭八键 → 逐项校验（固定次序）→ 读保存前生效配置 → 交叉规则（密码留空时主机与账号必须都没变）→ 主密钥检查 → 加密 → 整份覆盖。字段级 400 的包络在 `{success:false, message}` 上追加可选 `field`（不加 `code`，DA-9 不变） | D194；八个输入项要各自定位提示，只靠 message 区分不可靠；`field` 是输入键名，前端据此选三语文案并放到对应输入框下 |
| 【R25】DA-19 | 「内容没变不写事件」的比较基准是**保存前的后台记录**：此前没有后台记录（来源为服务器默认配置）时，首次保存一律写事件 | D195；否则「原样保存预填的服务器默认配置」会把服务器默认配置里的密码封套搬进库里而不留痕迹（PRD §5.9.4 就地注） |
| 【R25】DA-20 | 清除：删除后台记录 → 缓存失效 → 此前有记录才写审计 → 返回清除后的读取视图；幂等 | D169；沿 DA-11 恢复默认的幂等先例 |
| 【R25】DA-21 | 三个新端点均 `requireAuth + requireAdmin`、**不入 `GATE_EXEMPT`**、**不限流** | D196；管理面沿 A1~A8 与三个模板端点惯例——保存是一次单文档写入加一次对称加密、没有外部副作用（与 MAIL-TEST 的真实外发不同类），限流不减少任何威胁面 |
| 【R25】DA-22 | 既有端点：MAIL-TPL-CURRENT 的 `mailReady` 由 `mail` 状态对象取代；MAIL-TEST 的 503 判据改为第一级、投递取生效配置——路径、请求、响应结构（除前述一字段）、错误码与限流不变 | D197；PRD §7 / §8 |
| 【R25】DA-23 | 进程内：`isMailReady(appSettings)` 改为**异步**、语义改为第二级（对用户开放）；新增 `isMailConfigured(appSettings)`（第一级）与 `getMailStatus(appSettings)`；`sendResetMail` / `sendVerificationMail` / `sendTestMail` 签名不变，内部取 transport、`from` 与链接基址改为生效配置 | D198/D201/D202；S-01 的 HTTP 契约零变更，调用点只加 `await` 与集合句柄 |

**全局决策编号（接续自 D133，本文 DA 列为其模块落点）**：

| # | 决策 |
|---|------|
| D134 | 路径与资源模型：三段式 `/api/admin/mail-templates/<current\|save\|reset>`——资源 `mail-templates`（单例集，连字符沿 A8 `password-reset` 先例）；读操作 `current`（状态词，沿 `/api/privacy/notices/current` 与 P-05 `announcement/current` 先例）、写操作 `save`/`reset`（动词） |
| D135 | 错误包络无 `code`（DA-9 细化）；字段级 400 用 message 区分（主题/正文/占位符/未知键各自一句） |
| D136 | 净化落点：保存与渲染两处服务端执行、哨兵往返（DA-4/DA-5 细化 D126）；预览为前端沙箱 iframe（`sandbox` 不带 `allow-scripts`、`srcdoc` 注入、假地址占位），**无服务端预览接口** |
| D137 | MAIL-TPL-CURRENT 同时返回生效内容与默认全文（DA-10） |
| D138 | 审计接入：`mail_template_updated`/`mail_template_reset` 两事件入 P-04 白名单（EP-AUDIT-01 28→30），`FIELD_VALIDATORS` 扩 `type`（EP-MAIL-01 二值）/`language`（EP-I18N-01 三值）/`subjectLength`/`bodyLength`（非负整数）四校验器（DA-12 细化 D132） |
| D139 | 门控与限流落点：三端点 requireAuth+requireAdmin、不入 `GATE_EXEMPT`、无新增限流器（DA-8 细化；【R24 追加】MAIL-TEST 例外——同鉴权口径、增 mailTest 限流，D161） |
| D140 | 渲染为进程内函数 `renderMailMessage(type, language, link) → {subject, html, text}`（非 HTTP）；S-01 的 `sendVerificationMail`/`sendResetMail` 两处调用点改经渲染取主题与正文（令牌只在服务端替换进链接、不经模板存储；S-01 侧落点记其 D32） |
| D141 | 枚举：新增 EP-MAIL-01（mailTemplateType：`password_reset`/`email_verify`）；模板语言复用 EP-I18N-01（同语义三值，common-enums §2 复用优先）——均入 enum-pool.md v1.5 |
| 【R25】D191 | 路径与资源模型：三段式 `/api/admin/mail-settings/<current\|save\|clear>`——资源 `mail-settings`（单例，连字符与复数沿 `mail-templates` 先例）、读操作 `current`（沿 D134 的状态词先例）、写操作 `save` / `clear`（动词；「清除」用 `clear` 而非 `reset`——清除后回到服务器默认配置，不是恢复某个内置默认值）；接口编码 MAIL-SET-CURRENT / MAIL-SET-SAVE / MAIL-SET-CLEAR |
| 【R25】D192 | 读取视图与来源：`source` 取 EP-IDENT-04 两值（`admin` 后台配置 / `env` 服务器默认配置，复用不另设枚举）；「已配置」`configured`、「对用户开放」`userVisible`、未配置原因类别 `missing`（EP-MAIL-03）、`hasPassword`、非保密字段 `settings`——「未配置」是状态不是来源（需求原文「来源：后台配置 / 服务器默认 / 未配置」三种画面 = 来源两值 × 是否已配置） |
| 【R25】D193 | 枚举入池（enum-pool.md v1.7）：EP-MAIL-02 `mailSecurity`（`starttls` / `ssl`；D190 于 2026-12-21 确认为两项，不含「不加密」）、EP-MAIL-03 `mailSettingsIssue`（`host` / `from` / `link_base` / `password`）；界面下拉登记 select-pool.md SP-14 |
| 【R25】D194 | 保存校验次序与错误包络：封闭八键 → 主机 → 端口 → 加密方式 → 账号 → 密码 → 发件人显示名 → 发件人地址 → 站点链接基址 → 读保存前生效配置 → 密码留空的交叉规则 → 主密钥 → 加密 → 整份覆盖；任一步 400 不写库不写审计；字段级 400 追加可选 `field`，无 `code` |
| 【R25】D195 | 审计比较基准：「内容没变不写事件」与**保存前的后台记录**比较（非保密字段、`hasPassword`、密码留空三者皆同才不写）；此前没有后台记录时首次保存一律写 `mail_settings_updated` |
| 【R25】D196 | 限流：MAIL-SET-CURRENT / SAVE / CLEAR 不限流（EP-PROTECT-05 不新增）；MAIL-TEST 的 mailTest 限流不变 |
| 【R25】D197 | 既有端点契约变化：MAIL-TPL-CURRENT 响应去掉 `mailReady`、增 `mail` 状态对象（PRD §7「通道状态字段改为第一级判定」）；MAIL-TEST 第 1 步判据改 `isMailConfigured()`、第 4 步 transport 与 `from` 取生效配置——路径、请求、错误 message、限流不变 |
| 【R25】D198 | 进程内判定与投递入口：`isMailReady(appSettings)` 异步化并表第二级（`mailReady` 字段同名同义）；新增 `isMailConfigured(appSettings)`（第一级）与 `getMailStatus(appSettings)`；三个发信函数签名不变、内部改取生效配置——S-01 四处调用点加 `await` 与 `appSettings` 实参，HTTP 契约零变更 |
| 【R25】D199 | 可解性探测：解析生效配置时，对后台记录里的密码封套解密一次、明文即弃，结果（可解 / 不可解）进缓存——「发信服务已配置」的判据含「密码封套可解」（PRD §5.9.3 / §5.9.6 的主密钥更换场景）；明文短暂出现的第三处，只在判定模块内部 |
| 【R25】D200 | 审计接入：`mail_settings_updated`（detail `host` / `port` / `security` / `fromMasked` / `hasPassword`）与 `mail_settings_cleared`（无 detail）入 P-04 白名单，EP-AUDIT-01 31→33；`FIELD_VALIDATORS` 扩五键；均恒 success 类（P-04 API v1.5 D203 为其落点） |
| 【R25】D201 | 生效配置解析与缓存的进程内契约：`getMailSettingsView(appSettings)` / `getMailStatus(appSettings)` 读进程内缓存；SAVE / CLEAR 写库成功后 `invalidateMailSettingsCache()`；缓存项记录其依据的 `updatedAt`（后台配置）或环境变量键（服务器默认配置）；不新增轮询（单进程部署，PRD §5.9.6） |
| 【R26】D253 | 发信链接基址兜底链（行为注记，无契约变化）：来源为服务器默认配置时 `settings.linkBase` 的取值由 `publicLinkBase(env)`（只读 `PUBLIC_ORIGIN`）改为**生效站点对外地址**（P-08 `resolveSiteBranding()` 的 `settings.publicBaseUrl`——兜底链 `SITE_PUBLIC_URL`（新键）→ `PUBLIC_ORIGIN`（既有键，向后兼容）→ 无）；后台发信记录的 `linkBase` 整份语义不变（来源 admin 时整份取自记录，R25 D174 不动）；`missing` 的 `link_base` 类别判定随兜底链（链上无合法值才算缺）；请求 / 响应 / 路径 / 错误 / 限流零变更（§4.1.8 映射表【R26】注记） |
| 【R25】D202 | 邮件链接基址：来源为后台配置时取其 `linkBase`、调用方传入的 `origin` 不参与；来源为服务器默认配置时沿用调用方传入的 `origin`（`publicLinkBase()`，R23 M-4）；管理员签发链接（D-01 A8）的基址规则不变、不读后台配置——【R26 修订】本条第三分句自 v1.3 起改述：来源为服务器默认配置时的链接基址改取**生效站点对外地址**（`resolveSiteBranding()` 的 `settings.publicBaseUrl`，兜底链 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`；P-08 API v1.0 §4.1.5，D232/D253）；后台配置整份优先与签发链接规则两分句不变 |
| 【R26】DA-24 | 渲染的品牌字样替换（D238，P-06 PRD v1.3 §5.5 第 4½ 步）：`renderMailMessage` 在哨兵替换与净化之后、链接替换之前，对**默认模板与内置测试文案**的品牌字样以生效站点名称填充（正文替换值先 HTML 转义、主题纯文本直接替换；未配置时维持内置品牌「Debate Match Timer」）；已保存的自定义模板不做品牌替换（按存入文本原样渲染）；派生纯文本的表头跳过逻辑（`server/lib/mailTemplates.js:293` 的字面量比对）改为比对生效站点名称；名称取自 `resolveSiteBranding()`（P-08 API v1.0 §4.4.8，进程内缓存） |

### 1.4 领域对象总览

| 对象 | 分类 | 说明 |
|------|------|------|
| 邮件模板集 | 聚合根（单实例） | `app_settings` 文档 `_id='mail_templates'`，`templates` 六键对象；单文档即完整一致性边界（沿 P-05 公告判定） |
| 邮件模板（单份） | 域内对象·值对象 | 键 `type:language`；字段 subject/html/updatedAt/updatedBy；整体替换；未编辑即无记录 |
| 通道判定 | 机制 | 【R25 修订】两级可用性判定归本模块：`isMailConfigured()`（第一级——发信服务已配置）与 `isMailReady()`（第二级——邮件功能已对用户开放，本轮恒为否）；后台端点、投递路径与 S-01 STATUS 经进程内调用读取。R23~R24 的「`isMailReady()` 三键判定、本模块只读展示」口径自 v1.2 起作废 |
| 审计事件 | 关联领域对象 | 经 `recordAudit` 写入 `audit_logs`（P-04），模板文档不存审计字段 |
| 【R25】发信服务配置 | 聚合根（单实例） | `app_settings` 文档 `_id='mail_smtp'`：主机、端口、加密方式、账号、密码封套（或无）、发件人显示名与地址、站点链接基址、更新时间与人；与邮件模板集是两份互相独立的单例文档，无字段引用 |
| 【R25】密码封套 | 域内对象·值对象 | `{iv, passEnc, authTag}`（base64url）；只写不读，任何响应不返回 |
| 【R25】生效配置 | 域内对象·值对象（读取时派生，不落库） | 后台记录或服务器默认配置映射到统一字段后的那一份，带来源 `source`；进程内缓存 |

### 1.5 上下文映射

| 外部上下文 | 集成关系 | 映射模式 |
|-----------|---------|---------|
| S-01 账号与准入 | 发信方经 `renderMailMessage` 取主题与正文（D140）；发送时机/收件人/限流/审计触发属 S-01；【R25】S-01 的 STATUS 与三处邮件入口经 `isMailReady(appSettings)` 取第二级判定，两条邮件通道经 `sendResetMail` / `sendVerificationMail` 取生效配置发信（D198） | OHS（本模块向调用方提供渲染能力，不感知邮件业务规则） |
| P-04 审计日志 | SAVE/RESET 两个写端点在业务写入成功后调用 `recordAudit`；【R24 追加】MAIL-TEST 在 SMTP 返回后调用（result 可为 failure）；白名单扩三事件、校验器扩四键（§4.4.7）；【R25】MAIL-SET-SAVE / MAIL-SET-CLEAR 两个写入点在业务写入成功后调用；白名单再扩两事件、校验器扩五键 | 遵奉者 |
| D-02 系统配置 | 存储语义归 D-02（app_settings 单文档模式、备份随集合名单），内容校验归本模块；【R25】发信服务配置单例 `_id='mail_smtp'` 同此（D-02 PRD v1.3 FR-4） | 遵奉者 |
| D-01 权限与用户治理 | 四端点（三模板端点 + 【R24 追加】MAIL-TEST）挂 admin 路由（requireAuth+requireAdmin 整体拦截）；「邮件」区域呈现归属 D-01 治理面；【R25】发信服务配置三端点同挂 admin 路由（本模块共七端点）；后台首页邮件卡的摘要经 D-01 A10 的 `mail` 状态对象读取本模块的 `getMailStatus`（D-01 API v1.4） | 遵奉者 |
| S-01 登录后门控 | 挂载于门控中间件之后，无放行条目（DA-8）；【R25】三个新端点同——`server/lib/authGates.js:39-67` 的清单里没有任何 `/admin` 条目 | 遵奉者 |
| P-02 接口防护 | 三模板端点无新增限流器（DA-8）；【R24 追加】MAIL-TEST 增 mailTest 限流器（EP-PROTECT-05，per-账号 5/h）；【R25】发信服务配置三端点不新增限流器（DA-21） | 引用 |
| 备份脚本 | `app_settings` 已在 `COLLECTIONS`；数值时间戳无需日期复活；无孤儿清洗（不存账号 id——`updatedBy` 为用户名字符串，沿注册开关口径）；【R25】`_id='mail_smtp'` 随同一集合走——备份里密码是封套、主密钥不在备份里 | 遵奉者 |

## 2. 跨聚合根设计（裁剪：不适用）

单一聚合根（邮件模板集），无跨聚合根不变量或编排。【R25】起本模块有两个聚合根——邮件模板集与发信服务配置：两者是 `app_settings` 里两份互相独立的单例文档，没有字段级引用，也没有编排；唯一的跨聚合根约束是一条不变量——保存或清除发信服务配置不读写 `_id='mail_templates'`（PRD §5.9.4「只动发信服务配置」，由两组端点各自只操作自己的 `_id` 保证，§4.1.7 INV-11）。无跨聚合根编排，本章仍裁剪。

## 3. 应用/基础设施层设计

### 3.1 接口规范

| 项 | 规范 |
|----|------|
| 前缀与挂载 | `/api/admin`，七端点（三模板端点 + 【R24 追加】MAIL-TEST + 【R25】发信服务配置三端点）在 `server/routes/admin.js` 内、`router.use(requireAuth, requireAdmin)` 之后（与 A1~A8 同位） |
| 路径格式 | 三段式 `/api/admin/mail-templates/<操作>`（api-path-rules.md §2 第 2 条）；操作取 `current`（读）/`save`/`reset`（写），D134；【R24 追加】MAIL-TEST 为 `/api/admin/mail/test`（资源 `mail`、操作 `test`——测试验的是通道，不是某一份模板）；【R25】发信服务配置为 `/api/admin/mail-settings/<current\|save\|clear>`（资源 `mail-settings`、读操作 `current`、写操作 `save`/`clear`，D191） |
| HTTP 方法 | 读 GET，写 POST（沿 P-05 与 `/api/privacy/consent/accept` 先例；【R25】清除亦 POST——它是写操作） |
| 响应包络 | 成功 `{success:true, data}`；失败 `{success:false, message}`（无 `code`，DA-9）；`GATE_REQUIRED` 例外来自门控中间件自身；【R25】MAIL-SET-SAVE 的字段级 400 另带可选 `field`（输入键名，DA-18） |
| 时间戳 | epoch 毫秒整数（`updatedAt`/`updatedBy` 时间语义） |
| 标识 | 模板份的标识 = `type:language` 复合键（六键封闭集合）；单例文档 `_id` 固定、不外泄意义（响应不返回它）；【R25】发信服务配置为固定单例 `_id='mail_smtp'`，同样不出现在响应里 |

### 3.2 依赖与约束

| 依赖 | 类型 | 约束 |
|------|------|------|
| app_settings 集合（`_id='mail_templates'`） | 存储 | 无新增索引（单例文档，默认 `_id` 索引足够，§5.3）；集合已在备份名单 |
| `sanitize-html` | 库（新增依赖） | 白名单净化（§4.1.6）；`server/bun.lock` 安全公告保持 0 条为代码阶段门槛，回退方案 parse5 自行重建（D126） |
| `recordAudit` / `consentOf`（P-04） | 组件 | 白名单扩两事件、校验器扩四键（§4.4.7；【追加】+1 事件 `mail_test_sent`、`AUDIT_FAILURE_TYPES` 扩入）；写入失败则请求 500（P-04 PA-6） |
| mailer SMTP 传输与 `describeDeliveryError`（R23 既有） | 组件 | 【R24 追加】`sendTestMail` 复用既有传输与脱敏摘要纯函数；不新增依赖 |
| `requireAuth`、`requireAdmin` | 组件 | `createAuthMiddleware` 提供，`server/index.js` 注入同一实例 |
| 登录后门控中间件 | 组件 | 无放行条目（DA-8） |
| 常量 `MAIL_TPL_*` | 代码常量 | 不设环境变量（§4.1.6） |
| 【R25】app_settings 集合（`_id='mail_smtp'`） | 存储 | 无新增索引（单例文档，§5.3）；集合已在备份名单；与 `mail_templates` 是两份互相独立的文档 |
| 【R25】`server/lib/mailSettings.js`（新） | 组件 | 生效配置解析、两级判定、保存校验、封套加密与缓存（§4.1.8）；只用 Node 内置 `node:crypto`（`hkdfSync` / `createCipheriv` / `createDecipheriv` / `randomBytes`），**不新增依赖**；主密钥解析复用 `totpCrypto.parseTotpKey`（`server/lib/totpCrypto.js:22-35`） |
| 【R25】`isValidPublicOrigin` / `isValidAddress` / `normalizeAddress` / `maskEmail` | 组件 | 站点链接基址校验、地址校验与归一、审计脱敏地址——S-01 侧既有函数（`server/lib/resetTokens.js:42-69,77-101`） |
| 【R25】`recordAudit` / `consentOf`（P-04） | 组件 | 白名单扩两事件、校验器扩五键（§4.4.7）；写入失败则请求 500（P-04 PA-6） |

### 3.3 权限模型

| 角色 | MAIL-TPL-CURRENT | MAIL-TPL-SAVE / MAIL-TPL-RESET | 【R24 追加】MAIL-TEST | `renderMailMessage`（进程内） |
|------|------------------|--------------------------------|------------------------|-------------------------------|
| 管理员 | ✓（六份 + 默认全文 + 通道状态） | ✓ | ✓（per-账号 5 次/h 限流；通道未启用 503） | —（非 HTTP） |
| 注册用户 / 计时操作员 | ✗ 403 `Admin access required` | ✗ 403 | ✗ 403 | — |
| 访客 | ✗ 401 `Authentication required` | ✗ 401 | ✗ 401 | — |
| 会话仍有待办步骤 | ✗ 403 `GATE_REQUIRED`（不在放行清单，DA-8） | ✗ 403 | ✗ 403 | — |
| S-01 发信路径 | — | — | — | ✓（进程内调用，鉴权由调用方上下文保证） |

数据权限：六份固定模板、无行级归属；管理员之外无人可写。`updatedBy` 记录最后保存人，不做归属隔离。

【R25】发信服务配置三端点同口径：

| 角色 | MAIL-SET-CURRENT | MAIL-SET-SAVE | MAIL-SET-CLEAR |
|------|------------------|---------------|-----------------|
| 管理员 | ✓（读取视图：非保密字段 + 状态） | ✓ | ✓ |
| 注册用户 / 计时操作员 | ✗ 403 `Admin access required` | ✗ 403 | ✗ 403 |
| 访客 | ✗ 401 `Authentication required` | ✗ 401 | ✗ 401 |
| 会话仍有待办步骤 | ✗ 403 `GATE_REQUIRED`（不在放行清单，DA-21） | ✗ 403 | ✗ 403 |

数据权限：单例、无行级归属；管理员之外无人可读写；读取视图不含密码与封套（对管理员也不返回，DA-17）。

### 3.4 公共规范

**错误码语义表**（本模块全量；无 `code` 字段，DA-9）：

| HTTP | 触发 | message |
|------|------|---------|
| 400 | `type` 或 `language` 不在封闭集合内 | `Unknown mail template` |
| 400 | 主题缺失、空白或超 200 字符 | `Invalid template subject` |
| 400 | 正文缺失、空白、超 65,536 字符，或净化失败 | `Invalid template body` |
| 400 | 正文不含 `{{link}}` 占位符 | `Template must contain the {{link}} placeholder` |
| 【追加】400 | MAIL-TEST 收件地址缺失、格式不符或超 254 字符 | `Invalid test recipient address` |
| 401 | 匿名调用 | `Authentication required` |
| 403 | 非管理员 | `Admin access required` |
| 403 | 门控未过（全局中间件） | `Additional steps are required before continuing`（带 `code:'GATE_REQUIRED'` 与 `gates`，中间件自身行为） |
| 【追加】429 | MAIL-TEST 命中 per-账号限流（mailTest） | 限流器 JSON body（P-02 统一格式，含 Retry-After） |
| 【追加】503 | MAIL-TEST 时通道未启用（`isMailReady()` 为 false）——【R25 修订】判据改为 `isMailConfigured()` 为 false（第一级：发信服务未配置），message 不变 | `Email features are not available on this server`（沿既有 EMAIL_UNAVAILABLE 口径；P-06 包络无 code 字段） |
| 【R25】400 | MAIL-SET-SAVE 请求体含八个输入键之外的键（含 `pass` / `updatedAt` / `updatedBy` 等存储字段名） | `Unknown field` |
| 【R25】400 | `host` 缺失、超长或不是合法主机名 / IP 地址（`field:'host'`） | `Invalid SMTP host` |
| 【R25】400 | `port` 不是 1–65535 的整数（`field:'port'`） | `Port must be an integer between 1 and 65535` |
| 【R25】400 | `security` 不在 EP-MAIL-02 内（`field:'security'`） | `Unknown encryption method` |
| 【R25】400 | `user` 超 254 字符或含控制字符（`field:'user'`） | `Invalid account name` |
| 【R25】400 | `password` 超 1024 字符（`field:'password'`） | `Password is too long` |
| 【R25】400 | `fromName` 超 200 字符，或含 `<` `>` `,` `;` `"` `'` 与换行（`field:'fromName'`） | `Invalid sender name` |
| 【R25】400 | `fromAddress` 缺失或不是合法地址（`field:'fromAddress'`） | `Invalid sender address` |
| 【R25】400 | `linkBase` 缺失、不是合法来源，或带登录信息（`field:'linkBase'`） | `Invalid site address` |
| 【R25】400 | 密码留空而主机或账号变了（`field:'password'`） | `Password is required because the server or the account changed` |
| 【R25】400 | 未配置主密钥而本次要保存密码（填写或沿用），无 `field` | `Passwords cannot be saved on this server yet` |
| 500 | 数据库、净化运行时异常或审计写入失败 | error.message |

**枚举定义**（已登记入池 enum-pool.md v1.7，编号如下）：

| 枚举 | 池编号 | 值 |
|------|-----|------|
| mailTemplateType | EP-MAIL-01（新增） | `password_reset` / `email_verify` |
| 模板语言（复用） | EP-I18N-01 | `zh-Hans` / `en` / `fr-CA`（与界面语言同语义，common-enums §2 规则 2 复用） |
| auditEventType（扩值） | EP-AUDIT-01 | 增 `mail_template_updated` / `mail_template_reset`（28→30 值）；【R24 追加】再增 `mail_test_sent`（30→**31** 值，enum-pool.md v1.6 §3.7）；【R25】再增 `mail_settings_updated` / `mail_settings_cleared`（31→**33** 值，enum-pool.md v1.7 §3.7） |
| 【R25】mailSecurity | EP-MAIL-02（新增） | `starttls` / `ssl`（两项，不含「不加密」——D190 已于 2026-12-21 确认 / D193；enum-pool.md v1.7 §3.9） |
| 【R25】mailSettingsIssue | EP-MAIL-03（新增） | `host` / `from` / `link_base` / `password`（读取视图 `missing` 的元素；enum-pool.md v1.7 §3.9） |
| 【R25】配置来源（复用） | EP-IDENT-04 | `env` / `admin`（与注册开关同构：后台单例优先、环境变量兜底——common-enums §2 规则 2 复用优先） |

**配置项**：无环境变量；常量见 §4.1.6。【R25】发信服务配置的**内容**不新增环境变量——既有的 `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` / `PUBLIC_ORIGIN`（`server/.env.example:54-68`）自 v1.2 起退为兜底，键名与取值不变（PRD §3.2）；密码加密复用 `TOTP_SECRET_KEY`（不新增密钥）；常量见 §4.1.9。

## 4. 聚合根详细设计

### 4.1 领域模型

#### 4.1.1 表结构组合

**app_settings · `_id='mail_templates'`**（聚合根存储，单例文档，随集合已有文档并存）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `_id` | string | 恒为 `'mail_templates'` | 固定单例标识（D-02 DS-1：非 24-hex，备份往返存活） |
| `templates` | object | 键为 `<type>:<language>` 六键封闭集合 | 自定义模板集；**未编辑的键不存在**（DA-1） |
| `templates[key].subject` | string | 1–200 字符（trim 后） | 自定义主题（纯文本，邮件头） |
| `templates[key].html` | string | 1–65,536 字符；**已净化**内容；含 ≥1 个 `{{link}}` | 自定义 HTML 正文 |
| `templates[key].updatedAt` | number | epoch ms | 最近保存时间 |
| `templates[key].updatedBy` | string | 管理员用户名 | 最近保存人 |
| `updatedAt` | number | epoch ms | 单例文档整体最近写入时间 |

示例（两份已编辑、其余四份未编辑的存储形态）：

```json
{
  "_id": "mail_templates",
  "templates": {
    "password_reset:zh-Hans": { "subject": "重置你的 Debate Match Timer 密码", "html": "<p>有人请求重置…</p><a href=\"{{link}}\">设置新密码</a>", "updatedAt": 1766131200000, "updatedBy": "chief" },
    "email_verify:en": { "subject": "Confirm your Debate Match Timer email", "html": "<p>Someone requested…</p>", "updatedAt": 1766131300000, "updatedBy": "chief" }
  },
  "updatedAt": 1766131300000
}
```

#### 4.1.2 领域对象及角色

邮件模板集为聚合根；六份模板为域内值对象（键标识、整体替换、不追踪版本）。默认模板**不是数据**：任何键在无存储记录时的生效内容即代码内置默认（`server/lib/mailTemplates.js` 内置，文字基准 R23 §8.2/§8.3，HTML 排版版、不引外图），数据库不存默认值副本。

#### 4.1.3 不变量

| # | 不变量 | 强制点 |
|---|--------|--------|
| INV-1 | 单例文档 `_id === 'mail_templates'`，至多一条 | 所有写入走 `updateOne({_id}, …)`/`updateOne({_id}, …, {upsert})`，不存在其他写入路径 |
| INV-2 | `templates` 的键集 ⊆ 六键封闭集合；未知键在任何入口 400 | SAVE/RESET 键校验（§4.4.2）；渲染按白名单键取值 |
| INV-3 | 存储记录中的 `html` 必已按白名单净化且含 ≥1 个 `{{link}}` | SAVE 校验+净化（DA-3/DA-4）；渲染侧再净化兜底（DA-5） |
| INV-4 | 未编辑键不落库；`subject` 1–200、`html` 1–65,536（trim 后 `.length`） | SAVE 写入与校验 |
| INV-5 | 每键至多一条记录；保存为整体覆盖、恢复默认删除记录，无历史追加 | DA-2；`updatedAt`/`updatedBy` 随覆盖刷新 |
| INV-6 | 一次保存或恢复至多写一条审计事件；幂等恢复不写 | §4.4.5（DA-11） |

#### 4.1.4 渲染语义（P-06-02，进程内）

```js
// server/lib/mailTemplates.js（规划）
function renderMailMessage(type, language, link) → { subject, html, text }
// 步骤（DA-4~DA-7；【R26】增第 4½ 步 DA-24）：
// 1. 取模板：缓存 → 单例文档 templates[key]；无记录用默认（language 非法回退 'en'，沿 EP-I18N-01 既有回退）
// 2. 哨兵替换：html 中每个 '{{link}}' → SENTINEL_LINK
// 3. 再净化：§4.1.6 白名单
// 4. 链接替换：SENTINEL_LINK → 真实 link（出现几次替换几次；link 由 S-01 以生效链接基址生成——见 §4.1.8 D253 注记）
// 4½.【R26】品牌字样替换（DA-24，仅默认模板与内置测试文案）：品牌字样 → 生效站点名称
//    （resolveSiteBranding().settings.siteName；正文替换值先 HTML 转义——替换发生在净化之后不构成注入面；
//      主题为纯文本邮件头直接替换；未配置时维持内置品牌「Debate Match Timer」；自定义模板不做品牌替换）
// 5. 派生纯文本：去标签保留文字、链接元素转「引导语 + 原始 URL」行、压缩空行
//    （表头跳过：跳过「只是品牌名的段落」——比对生效站点名称，未配置时比对内置品牌；原字面量比对参数化，D238）
// 6. 任一步失败 → 用默认模板重走 1~5（DA-6）；默认模板渲染失败理论不可达（代码内置并经代码阶段校验），发生时抛错交 S-01 按其投递语义处理
// 令牌约束：link 由调用方组装（token 只在服务端进入 link），模板存储与审计不出现令牌（R23 既有约束不变）
```

#### 4.1.5 领域服务

| 服务 | 文件 | 职责 |
|------|------|------|
| `validateTemplateInput(body)` | `server/routes/admin.js`（或 `mailTemplates.js`） | §4.4.2 校验 |
| `sanitizeTemplateHtml(html)` | `server/lib/mailTemplates.js` | 哨兵往返 + sanitize-html 白名单（§4.1.6） |
| `renderMailMessage(type, language, link)` | 同上 | §4.1.4 渲染与回退 |
| `derivePlainText(html)` | 同上 | 纯文本派生（DA-7） |
| `getTemplateSet(db)` / 缓存失效 | 同上 | 单例读取 + 进程内缓存（DA-13） |
| `defaultTemplate(type, language)` | 同上 | 代码内置默认（R23 §8.2/§8.3 文案的 HTML 排版版） |

#### 4.1.6 业务常量

| 常量 | 值 | 说明 |
|------|-----|------|
| `MAIL_TEMPLATES_DOC_ID` | `'mail_templates'` | 单例文档 `_id` |
| `MAIL_TPL_TYPES` | `password_reset` / `email_verify` | EP-MAIL-01 |
| `MAIL_TPL_LANGUAGES` | `zh-Hans` / `en` / `fr-CA` | 复用 EP-I18N-01 |
| `MAIL_TPL_SUBJECT_MAX` | `200` | 主题长度上限（trim 后 `.length`） |
| `MAIL_TPL_HTML_MAX` | `65536` | 正文长度上限（安全上限，默认模板约 2–4 KB） |
| `SENTINEL_LINK` | `'https://link-placeholder.invalid/x'` | 净化往返哨兵（合法 https、服务端持有、不外发；不出现在落库内容与发出的邮件里——落库前还原回 `{{link}}`，发信时替换为真实链接） |
| `MAIL_TPL_CACHE` | 进程内 Map | 单例文档缓存；SAVE/RESET 成功后整份失效 |

sanitize-html 白名单（`sanitizeTemplateHtml` 配置，D126/PRD §5.4）：

```js
allowedTags: ['a','p','div','span','br','hr','h1','h2','h3','h4','h5','h6','strong','em','b','i','u','s',
  'small','sub','sup','ul','ol','li','blockquote','table','thead','tbody','tfoot','tr','td','th','caption','img','center'],
allowedAttributes: {
  '*': ['style','align','valign','width','height','border','cellpadding','cellspacing','bgcolor','dir','lang','title','role'],
  a: ['href','target','rel'], img: ['src','alt'], td: ['colspan','rowspan'], th: ['colspan','rowspan']
},
allowedSchemesByTag: { a: ['http','https','mailto'], img: ['https'] },   // href 三协议；img 仅 https；data: 不允许
allowedSchemes: ['http','https','mailto'],
allowProtocolRelative: false,   // 以 // 开头的协议相对地址一律拒绝（不在协议清单内，会静默继承打开环境的协议）
allowedStyles: { '*': {   // 22 项 style 属性（【2026-12-20 走查 W-2 更正】原记 20 项、实装 22 项——
                          // 多出 border-top（落款分隔线）与 padding-top（落款块上留白），默认模板骨架要用）
  'background': [/^.*$/i], 'background-color': [/^.*$/i], 'border': [/^.*$/i], 'border-radius': [/^.*$/i],
  'border-top': [/^.*$/i], 'color': [/^.*$/i], 'font-family': [/^.*$/i], 'font-size': [/^.*$/i],
  'font-weight': [/^.*$/i], 'font-style': [/^.*$/i], 'text-align': [/^.*$/i], 'text-decoration': [/^.*$/i],
  'line-height': [/^.*$/i], 'padding': [/^.*$/i], 'padding-top': [/^.*$/i], 'margin': [/^.*$/i],
  'width': [/^.*$/i], 'height': [/^.*$/i], 'max-width': [/^.*$/i], 'vertical-align': [/^.*$/i],
  'letter-spacing': [/^.*$/i], 'display': [/^.*$/i] } },
transformTags: { a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }) },
nonTextTags: ['script','style','noscript','textarea','option'],           // 连同内容一起丢弃
// 其余一切标签/属性/协议/on* 事件属性/注释按白名单制排除；id/class 不在白名单
```

#### 4.1.7 【R25】发信服务配置（第二个聚合根）：表结构、值对象、不变量

**app_settings · `_id='mail_smtp'`**（聚合根存储，单例文档；文档不存在 = 没有后台配置，回到服务器默认配置；与 `_id='mail_templates'` 是两份互相独立的文档）：

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `_id` | string | 恒为 `'mail_smtp'` | 固定单例标识（D-02 DS-1：非 24-hex，备份往返存活） |
| `host` | string | 1–253 字符；合法主机名或 IP 地址；去首尾空白、转小写 | SMTP 主机（§4.4.10 第 2 步） |
| `port` | number | 整数 1–65535 | SMTP 端口 |
| `security` | string | EP-MAIL-02 | 加密方式 |
| `user` | string | 空串或 ≤254 字符，不含控制字符 | 登录账号；空 = 发信时不带账号密码 |
| `pass` | object 或不存在 | 完整封套 `{iv, passEnc, authTag}`（base64url） | 密码封套；不存在 = 无密码；**任何读取路径都不返回** |
| `fromName` | string | 0–200 字符；不含 `<` `>` `,` `;` `"` `'` 与换行 | 发件人显示名（可空） |
| `fromAddress` | string | 合法地址，小写 | 发件人地址 |
| `linkBase` | string | 合法来源，按 `new URL(v).origin` 规范化、无结尾斜杠 | 站点链接基址（找回与验证邮件里的链接用） |
| `updatedAt` | number | epoch ms | 最近保存时间（数值时间戳，不入备份日期还原清单） |
| `updatedBy` | string | 管理员用户名 | 最近保存人 |

示例（已保存一份带密码的后台配置）：

```json
{
  "_id": "mail_smtp",
  "host": "smtp.example.com", "port": 587, "security": "starttls",
  "user": "noreply@example.com",
  "pass": { "iv": "…16 个 base64url 字符…", "passEnc": "…", "authTag": "…22 个 base64url 字符…" },
  "fromName": "Debate Match Timer", "fromAddress": "noreply@example.com",
  "linkBase": "https://debatetimer.example",
  "updatedAt": 1766131200000, "updatedBy": "chief"
}
```

**域内对象**：密码封套 `{iv, passEnc, authTag}` 是值对象——整体写入、整体复制（「留空沿用」时原样搬到新记录上），任何代码路径都不把它拆开解释。生效配置（EffectiveMailSettings）是读取时派生的值对象、不落库：`{source, host, port, security, user, fromName, fromAddress, linkBase, hasPassword, configured, missing, userVisible}`，另带一个只在来源为后台配置时存在的封套引用，供发信那一刻解密——它不进入任何响应。

**不变量**（续 INV-1~INV-6）：

| # | 不变量 | 强制点 |
|---|--------|--------|
| INV-7 | 单例文档 `_id === 'mail_smtp'`，至多一条 | 保存走 `replaceOne({_id}, doc, {upsert:true})`、清除走 `deleteOne({_id})`，没有其他写入路径 |
| INV-8 | 库中只有密码封套、没有明文；`pass` 要么不存在、要么是三件齐全的封套 | SAVE 加密后写入（DA-17）；主密钥缺失时带密码的保存被拒（§4.4.10 第 12 步） |
| INV-9 | 后台记录的 `host`、`fromAddress`、`linkBase` 恒齐备且合法 | SAVE 逐项校验不过即整份拒绝（§4.4.10） |
| INV-10 | 密码、密文、封套不进日志、审计、响应、回显 | 读取视图只派生 `hasPassword`（§4.1.8）；审计 detail 走白名单（§4.4.7）；服务端日志只记事件名与 `describeDeliveryError` 脱敏摘要 |
| INV-11 | 保存或清除发信服务配置不读写 `_id='mail_templates'`，模板端点不读写 `_id='mail_smtp'` | 两组端点各自只操作自己的 `_id`（§2） |
| INV-12 | 一次保存或清除至多写一条审计事件；内容没变的保存与没有后台记录的清除不写 | §4.4.10 第 15 步、§4.4.11（DA-19/DA-20） |

#### 4.1.8 【R25】生效配置解析与两级判定（P-06-03，进程内）

```js
// server/lib/mailSettings.js（规划）
export const MAIL_SETTINGS_DOC_ID = 'mail_smtp';
export const MAIL_USER_VISIBLE = false;   // 第二级的隐私说明条件。本轮是代码常量：隐私说明仍为 2026.11.1、不覆盖邮箱；
                                          // 新版隐私说明发布时改为读取该说明的标记（D3 已定为 server/lib/mailSettings.js 的常量 MAIL_USER_VISIBLE，界面无手动开关）
export async function getMailSettingsView(appSettings = null)  // → MailSettingsView（§4.4.9 响应的 data；读缓存）
export async function getMailStatus(appSettings = null)        // → MailStatus（上者的 configured / source / userVisible / missing）
export function invalidateMailSettingsCache()                  // SAVE / CLEAR 写库成功后调用
export function validateMailSettingsInput(body, previous)      // §4.4.10 第 1~12 步；通过 → 待写入记录（明文密码只在这个返回值里短暂存在）
export function encryptMailPassword(plaintext)                 // → 封套；主密钥缺失抛错
export function decryptMailPassword(envelope)                  // → 明文；只有发信那一刻与可解性探测调用
// server/lib/mailer.js 扩展
export async function isMailConfigured(appSettings = null)    // 第一级 = (await getMailStatus(appSettings)).configured
export async function isMailReady(appSettings = null)         // 第二级 = isMailConfigured() && MAIL_USER_VISIBLE
```

**解析次序**（固定，DA-15）：

1. `record = appSettings ? await appSettings.findOne({_id:'mail_smtp'}) : null`——句柄为空（测试、或调用方未传）视同没有后台记录，行为回到 v1.1 的纯环境变量口径。
2. 记录存在 → `source='admin'`，非保密字段取自记录；`hasPassword` = 记录有 `pass` **且封套可解**（可解性探测，D199：`decryptMailPassword` 一次、明文即弃，结果随缓存）。
3. 记录不存在 → `source='env'`，按下面的映射表取值。
4. `configured` = `host` 非空 **且** `fromAddress` 非空 **且** `linkBase` 非空 **且**（有封套时封套可解）。不成立时 `missing` 按 `host` → `from` → `link_base` → `password` 的固定顺序列出缺项（EP-MAIL-03）。
5. `userVisible = configured && MAIL_USER_VISIBLE`。
6. 结果进进程内缓存项 `{ appSettings, updatedAt|null, envKey, view }`（D201）。SAVE / CLEAR 写库成功后调 `invalidateMailSettingsCache()`；进程重启缓存重建；不轮询数据库（单进程部署，PRD §5.9.6）。

**服务器默认配置 → 统一字段的映射**（既有行为不变，`server/lib/mailer.js:136-146` 的 `createTransport`）：

| 统一字段 | 取自 | 说明 |
|---------|------|------|
| `host` | `SMTP_HOST`（去首尾空白并转小写） | 未设为空串 → `missing` 含 `host`；与保存校验同一规范化 |
| `port` | `Number(SMTP_PORT) \|\| 587` | 与 `createTransport` 同式 |
| `security` | `port === 465 ? 'ssl' : 'starttls'` | 按端口推导的派生值，不是配置项 |
| `user` | `SMTP_USER ?? ''` 去首尾空白 | |
| 密码 | `SMTP_PASS`——不进入视图；`hasPassword` = `SMTP_USER` 与 `SMTP_PASS` 都非空 | 与 `createTransport` 的 auth 条件一致（两者都有才带认证） |
| `fromName` / `fromAddress` | `SMTP_FROM`：形如「显示名 <地址>」时拆成两项；否则显示名为空、地址为归一化后的 `SMTP_FROM`（不是合法地址则地址为空串 → `missing` 含 `from`） | `server/.env.example:63` 的写法是 `Debate Match Timer <noreply@example.com>` |
| `linkBase` | 【R26】生效站点对外地址（P-08 `resolveSiteBranding()` 的 `settings.publicBaseUrl`——兜底链 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`，两者同一来源校验 `isValidPublicOrigin`、合法才算、去结尾斜杠），链上无合法值为空串 → `missing` 含 `link_base`（D232/D253；未设新键 `SITE_PUBLIC_URL` 的既有部署回落 `PUBLIC_ORIGIN`，行为逐字节不变） | R23 M-4 口径不变；R26 D253 |

- 交叉规则（§4.4.10 第 11 步）比较前对 `previous.settings.host` / `user` 按同一口径规范化（host 去首尾空白并转小写、user 去首尾空白）——服务器默认配置带大写主机或带首尾空白的账号时，管理员原样保存且密码留空不会被误判为「服务器或账号已变更」（Gate 2 第 2 轮复查 W-10 回写，2026-12-21，版本号不变）。

**两级判定**：

| 判定 | 回答的问题 | 判据 | 使用方 |
|------|-----------|------|--------|
| 第一级 `configured`（发信服务已配置） | 系统能不能把邮件发出去 | 第 4 步 | MAIL-SET-CURRENT / SAVE / CLEAR 的读取视图；MAIL-TPL-CURRENT 与 D-01 A10 的 `mail`；MAIL-TEST 的可用前提；实际投递 |
| 第二级 `userVisible`（邮件功能已对用户开放） | 面向用户的邮件界面与接口能不能出现 | `configured && MAIL_USER_VISIBLE` | S-01 STATUS 的 `mailReady` 与三处用户侧邮件入口（经 `mailer.isMailReady(appSettings)`，S-01 API v1.4） |

- **`isMailReady()` 由同步改为异步**：判定现在要读数据库里的后台记录。调用点必须 `await`——漏写会把返回的 Promise 当成真值，503 判据随之失效；代码阶段对 `isMailReady(` 逐一核对（S-01 `server/routes/auth.js:217,235,863,1032` 四处加 `await` 并传入 `appSettings`）。本轮它的返回值恒为 `false`（`MAIL_USER_VISIBLE`），与现网一致。
- **发信时才解密**（mailer.js 内部，三条发信路径共用）：来源为后台配置 → `{host, port, secure: security === 'ssl', requireTLS: security === 'starttls', auth: user && password ? {user, pass: password} : undefined}`（`requireTLS` 即「强制升级加密、对方不支持就失败」）；来源为服务器默认配置 → `createTransport(env)` 原样（`secure: port === 465`、两键齐备才带认证）——既有部署的行为逐项不变。`from`：后台配置为「显示名 <地址>」（显示名为空时只有地址），服务器默认配置为 `SMTP_FROM` 原样。填了密码而账号为空时密码入库但不参与认证（沿「两者都有才带认证」）。

#### 4.1.9 【R25】发信服务配置领域服务与业务常量

| 服务 | 文件 | 职责 |
|------|------|------|
| `getMailSettingsView(appSettings)` / `getMailStatus(appSettings)` / `invalidateMailSettingsCache()` | `server/lib/mailSettings.js` | §4.1.8 解析、判定与缓存 |
| `validateMailSettingsInput(body, previous)` | 同上 | §4.4.10 第 1~12 步（抛 `MailSettingsInputError`：`status` 400、`message`、`field?`） |
| `encryptMailPassword(plaintext)` / `decryptMailPassword(envelope)` | 同上 | HKDF-SHA-256 子密钥 + AES-256-GCM 封套（DA-17）；以记录标识作关联数据 |
| `isMailConfigured(appSettings)` / `isMailReady(appSettings)` | `server/lib/mailer.js` | 两级判定（§4.1.8） |
| 生效配置 → 传输选项（内部函数） | `server/lib/mailer.js` | §4.1.8「发信时才解密」 |

| 常量 | 值 | 说明 |
|------|-----|------|
| `MAIL_SETTINGS_DOC_ID` | `'mail_smtp'` | 单例文档 `_id` |
| `MAIL_SECURITY_VALUES` | `starttls` / `ssl` | EP-MAIL-02；定义并导出于 `server/lib/auditLog.js`，本模块引用（与审计校验器同一事实源，§4.4.7） |
| `MAIL_ISSUE_VALUES` | `host` / `from` / `link_base` / `password` | EP-MAIL-03；`missing` 的顺序即此 |
| `MAIL_USER_VISIBLE` | `false` | 第二级的隐私说明条件（本轮常量） |
| `MAIL_HOST_MAX` | `253` | 主机长度上限；点分各段 ≤63 字符 |
| `MAIL_USER_MAX` | `254` | 账号长度上限 |
| `MAIL_PASSWORD_MAX` | `1024` | 密码长度上限（**不去首尾空白**——口令可能以空白开头或结尾） |
| `MAIL_FROM_NAME_MAX` | `200` | 发件人显示名长度上限 |
| `MAIL_FROM_NAME_FORBIDDEN` | `<` `>` `,` `;` `"` `'`、CR、LF | 显示名禁用字符（防发件人邮件头注入） |
| `MAIL_KEY_INFO` | `'debate-timer:mail-smtp-password:v1'` | HKDF 信息串（域分离：不与两步验证共用派生上下文）；盐为空、输出 32 字节 |
| `MAIL_SETTINGS_CACHE` | 进程内单项缓存 | §4.1.8 第 6 步 |

### 4.2 状态模型

每份模板两态（PRD §6）：

```
默认（无存储记录，生效内容=代码内置默认模板）
   ──MAIL-TPL-SAVE（校验+净化通过）──→ 已自定义（templates[key] 覆盖生效内容）
已自定义 ──再次 SAVE──→ 已自定义（整体覆盖，updatedAt/updatedBy 刷新）
已自定义 ──MAIL-TPL-RESET──→ 默认（$unset templates[key]；写 mail_template_reset）
```

- 发信读取只看「有记录用之、无则默认」，与编辑态无关。
- 两态迁移均为整份替换，无部分更新、无版本历史。

【R25】发信服务配置（第二个聚合根）两态加一个异常态（PRD §6）：

```
未配置后台记录（来源 = 服务器默认配置；三项齐备则通道仍可用）
   ──MAIL-SET-SAVE（校验通过）──→ 已配置（后台记录存在，来源 = 后台配置；保存即生效）
已配置 ──再次 SAVE──→ 已配置（整份覆盖，updatedAt/updatedBy 刷新；内容没变不写事件）
已配置 ──MAIL-SET-CLEAR──→ 未配置后台记录（删除记录；回到服务器默认配置——齐备则仍已启用、来源变为服务器默认配置）
未配置后台记录 ──CLEAR──→ 未配置后台记录（幂等，不写事件）
已配置 ──主密钥更换后封套解不开──→ 已配置但不可用（读取视图 configured=false、missing 含 password；重新保存密码即恢复）
```

- 保存与清除都不改变「对用户开放」与否——那由第二级判定单独决定，本轮恒为否。

### 4.3 子流程设计（裁剪：不适用）

渲染与回退（§4.1.4）是发信路径上的纯函数式步骤，无独立生命周期、无跨请求状态；恢复默认是聚合根上的直接操作（PRD T3 不适用）。【R25】生效配置解析与两级判定（§4.1.8）同样无独立生命周期——它是读取时派生的值视图加一个进程内缓存；保存与清除是聚合根上的直接操作。

### 4.4 接口设计

#### 4.4.1 接口清单

| # | 编码 | 方法 | 路径 | 鉴权 | 用户类型 | 限流 | 说明 |
|---|------|------|------|------|---------|------|------|
| 1 | MAIL-TPL-CURRENT | GET | `/api/admin/mail-templates/current` | requireAuth + requireAdmin | 管理员 | 不限 | 六份模板全量读取（生效内容 + 默认全文 + 通道状态） |
| 2 | MAIL-TPL-SAVE | POST | `/api/admin/mail-templates/save` | requireAuth + requireAdmin | 管理员 | 不限 | 保存一份（校验 + 净化 + 审计） |
| 3 | MAIL-TPL-RESET | POST | `/api/admin/mail-templates/reset` | requireAuth + requireAdmin | 管理员 | 不限 | 恢复一份默认（幂等 + 审计） |
| 【R24 追加】4 | MAIL-TEST | POST | `/api/admin/mail/test` | requireAuth + requireAdmin | 管理员 | per-账号 5 次/3600s（EP-PROTECT-05 `mailTest`） | 发送测试邮件（同步等 SMTP 结果；D161） |
| 【R25】5 | MAIL-SET-CURRENT | GET | `/api/admin/mail-settings/current` | requireAuth + requireAdmin | 管理员 | 不限 | 读取发信服务配置视图（非保密字段 + 两级状态与来源；永不返回密码或封套） |
| 【R25】6 | MAIL-SET-SAVE | POST | `/api/admin/mail-settings/save` | requireAuth + requireAdmin | 管理员 | 不限 | 保存发信服务配置（校验 + 加密 + 整份覆盖 + 审计；D194） |
| 【R25】7 | MAIL-SET-CLEAR | POST | `/api/admin/mail-settings/clear` | requireAuth + requireAdmin | 管理员 | 不限 | 清除后台配置（幂等 + 审计；回到服务器默认配置） |

动作接口：save/reset/test/clear 即动作（test 挂在 `mail` 资源上——测试验的是通道，不是某一份模板；`clear` 挂在 `mail-settings` 资源上）。服务依赖清单：app_settings 集合、sanitize-html、`recordAudit`/`consentOf`、mailer 传输与 `describeDeliveryError`（§3.2）。工作流回调：无。MQ 事件：无。标签重建：无。

进程内（非 HTTP）：`renderMailMessage(type, language, link)`——S-01 发信路径调用（§4.1.4，D140）；`sendTestMail(to, lng)`——MAIL-TEST 调用（固定内置三语文案，不走模板存储，D160）；【R25】`getMailSettingsView` / `getMailStatus` / `isMailConfigured` / `isMailReady`——后台端点、D-01 A10、投递路径与 S-01 STATUS 调用（§4.1.8，D198/D201）。

#### 4.4.2 字段校验（SAVE 与 RESET 共用键校验）

| 字段 | 规则 | 违规 |
|------|------|------|
| `type` | EP-MAIL-01 取值 | 400 `Unknown mail template` |
| `language` | EP-I18N-01 取值 | 400 `Unknown mail template` |
| `subject`（SAVE 必填） | 字符串；`trim()` 后 1–200；存 trim 后的值 | 400 `Invalid template subject` |
| `html`（SAVE 必填） | 字符串；`trim()` 后 1–65,536；含 ≥1 个 `{{link}}`（对原始输入计数）；净化成功 | 400 `Invalid template body` / `Template must contain the {{link}} placeholder` |

净化执行次序（DA-3/DA-4）：`html` 长度校验 → `{{link}}` 计数（原始输入）→ 哨兵替换 → sanitize-html → 哨兵还原 →（还原后复含 ≥1 个 `{{link}}`，作为 INV-3 的落库前断言）。净化抛错按 400 `Invalid template body` 处理（拒绝保存优于存入脏内容）。

#### 4.4.3 MAIL-TPL-CURRENT — GET /api/admin/mail-templates/current

- 鉴权：requireAuth + requireAdmin（401、403）；门控同 §3.3。
- 处理：`getTemplateSet()`（缓存优先）→ 六键按固定顺序（`password_reset` × `zh-Hans`/`en`/`fr-CA`，然后 `email_verify` × 同序）逐键组装：有存储记录则 `edited:true` 并返回自定义值与 `updatedAt`/`updatedBy`，否则 `edited:false`、`updatedAt`/`updatedBy` 为 null、返回默认值；另附 `mailReady`（`isMailReady()` 结果，mailer 既有判定）——【R25 修订】该字段自 v1.2 起移除，改附 `mail` 状态对象（见下）。
- 响应 200：

```json
{
  "success": true,
  "data": {
    "mail": { "configured": false, "source": "env", "userVisible": false, "missing": ["host", "from", "link_base"] },
    "templates": [
      { "type": "password_reset", "language": "zh-Hans", "edited": false,
        "subject": "重置你的 Debate Match Timer 密码",
        "html": "<p>有人请求重置与这个邮箱关联的…</p>",
        "updatedAt": null, "updatedBy": null,
        "defaultSubject": "重置你的 Debate Match Timer 密码",
        "defaultHtml": "<p>…默认 HTML 全文…</p>" }
      // …共六份，顺序固定
    ]
  }
}
```

- `defaultSubject`/`defaultHtml` 恒返回（不论该键是否已编辑）——前端「恢复默认」预览与编辑框回填的数据源（DA-10）。
- 【R25 修订】`mail` 状态对象（MailStatus，四字段）取代 v1.1 的 `mailReady` 布尔（D197；PRD §7「通道状态字段改为第一级判定」）：`configured` = 发信服务已配置（第一级）、`source` = 配置来源（EP-IDENT-04：`admin` 后台配置 / `env` 服务器默认配置）、`userVisible` = 邮件功能已对用户开放（第二级，本轮恒为 false）、`missing` = 未配置原因类别（EP-MAIL-03，已配置时为空数组）——取自 `getMailStatus(appSettings)`（§4.1.8）。「邮件」区域的通道状态块据此显示发信服务「已启用 / 未启用」与配置来源，未启用时按 `missing` 说明缺的是哪一类并指向第一块的配置表单（PRD §5.8）。**面向用户的邮件功能是否开放只看 STATUS 的 `mailReady`**——`mail.userVisible` 是它的同值镜像，仅供后台展示「暂未对用户开放」这一事实。
- 错误：401；403；403 `GATE_REQUIRED`；500。无参数。

#### 4.4.4 MAIL-TPL-SAVE — POST /api/admin/mail-templates/save

- 鉴权：requireAuth + requireAdmin。
- 请求体：`{ "type": string, "language": string, "subject": string, "html": string }`（§4.4.2）。
- 处理：校验（§4.4.2 次序）→ `updateOne({_id:'mail_templates'}, { $set: { ['templates.'+key]: {subject, html: 净化后, updatedAt: now, updatedBy: 操作管理员用户名}, updatedAt: now }, }, { upsert: true })` → 缓存失效 → 审计 `mail_template_updated`（§4.4.7）→ 返回该份（生效内容即新值，`edited:true`）。
- 通道未启用时照常保存（先编辑后启用是支持场景，D114）。
- 响应 200：

```json
{ "success": true, "data": { "type": "password_reset", "language": "zh-Hans", "edited": true,
  "subject": "…", "html": "…净化后…", "updatedAt": 1766131200000, "updatedBy": "chief" } }
```

- 并发：两管理员同时保存同一键，后写胜出（单文档 `$set` 原子覆盖；不做乐观锁，PRD §9）。
- 错误：400（§3.4 四类）；401；403；403 `GATE_REQUIRED`；500（含审计失败）。

#### 4.4.5 MAIL-TPL-RESET — POST /api/admin/mail-templates/reset

> 【R24 追加需求 D161】MAIL-TEST 接口详情见 §4.4.6（RESET 之后新增；审计扩展节顺延为 §4.4.7、校验规则节顺延为 §4.4.8）。

- 鉴权：requireAuth + requireAdmin。
- 请求体：`{ "type": string, "language": string }`。
- 处理：键校验 → `updateOne({_id:'mail_templates'}, { $unset: { ['templates.'+key]: '' }, $set: { updatedAt: now } }, { upsert: true })` → 缓存失效 → **键本就存在时**写审计 `mail_template_reset`；键本就不存在（幂等重放）不写事件（DA-11）→ 返回默认全文。
- 响应 200：

```json
{ "success": true, "data": { "type": "password_reset", "language": "zh-Hans", "edited": false,
  "subject": "…默认主题…", "html": "…默认 HTML 全文…" } }
```

- 错误：400 `Unknown mail template`；401；403；403 `GATE_REQUIRED`；500。

#### 4.4.6 MAIL-TEST — POST /api/admin/mail/test（【R24 追加需求 D160~D163】）

- 鉴权：requireAuth + requireAdmin（401、403）；**不进登录后门控的放行清单**（GATE_EXEMPT 无条目——管理员会话欠待办步骤时 403 `GATE_REQUIRED`，沿 admin 面既有口径）。限流：per-账号 5 次/3600s（EP-PROTECT-05 `mailTest`，env `MAIL_TEST_RATE_WINDOW_MS`/`MAIL_TEST_RATE_MAX`——每次调用都是一次真实 SMTP 外发，账号键防误触连发且比 IP 键稳定，D161）。
- 请求体：`{ "address": string, "lng"?: string }`——`address` 必填，trim；格式校验复用 S-01 既有地址规则（含一个 @、域名含点），不符 400 `Invalid test recipient address`；长度 ≤254 字符（RFC 5321 现实上限），超限同 400。`lng` 可选（EP-I18N-01 三值，随管理员界面语言由客户端携带；缺失或非法按 `en` 归一、不报错——见处理顺序第 4 步）。
- 处理顺序：
  1. `isMailReady()` 为 false → 503（message `Email features are not available on this server`，沿既有 EMAIL_UNAVAILABLE 口径；不触 SMTP、不写审计）——【R25 修订】判据改为 `isMailConfigured()` 为 false（第一级：发信服务未配置，含密码封套解不开的情形），message 不变；
  2. 地址校验（400）→ 归一化；
  3. 限流（429 + Retry-After）；
  4. `sendTestMail(to, lng)`——**同步等 SMTP 结果再响应**（D161：本端点的目的就是当场看到结果，与 REGISTER/PASSWORD-RESET-REQUEST 的响应先行、投递后台相反；SMTP 同步调用秒级，管理员手动触发量级可接受）；邮件为**固定内置三语测试文案**（D160：不走六份模板的存储与编辑——模板写坏了反而测不出通道；验的是通道配置，模板样式由预览承担；正文含服务器发信时间，不含任何密钥/配置值/令牌；纯文本无 HTML 版；语言随管理员界面语言，缺失或非法回退 `en`）；
  5. 审计 `mail_test_sent`（result 随投递结果 success/failure——`AUDIT_FAILURE_TYPES` 扩入本事件；detail `{ maskedAddress }`，收件地址按既有脱敏口径；consent `consentOf(admin)`）；
  6. 响应。
- 响应 200（投递成功）：`{ "success": true, "data": { "sent": true } }`
- 响应 200（**投递失败——测试的预期输出之一，不是接口错误**）：`{ "success": true, "data": { "sent": false, "reason": "<可读失败原因>" } }`——`reason` 为 `describeDeliveryError(error)` 脱敏摘要（mailer.js 既有纯函数：message 中的地址/URL/64-hex 替换为 [address]/[link]/[token]，无 message 记类型名）；**绝不带出配置密钥、SMTP 口令、收件地址全文与邮件正文**；原始错误对象不进响应、不进日志。
- 【R25 修订】投递取**当前生效的配置**（后台配置优先、服务器默认配置兜底——传输选项与 `from` 见 §4.1.8「发信时才解密」）。路径、请求、响应、错误 message 与 mailTest 限流均不变（D197）。管理员刚在第一块保存配置后即可用本端点当场验证（用户裁定 D166）。
- 错误：400 `Invalid test recipient address`；401；403；403 `GATE_REQUIRED`；429（限流）；503（通道未启用）；500（数据库/审计写入失败——PA-6；测试结果已获知但因审计失败返回 500，界面提示重试）。无 `code` 字段（DA-9）。

#### 4.4.7 审计写入器扩展（P-04 白名单 +3 事件、+4 校验器；【R24 追加】+1 事件、+1 失败类；【R25】+2 事件、+5 校验器）

`server/lib/auditLog.js`（既有文件，本轮扩展）：

```js
// AUDIT_DETAIL_KEYS 增加（EP-AUDIT-01 由 28 值扩至 30 值；【追加】30→31 值）：
mail_template_updated: ['type', 'language', 'subjectLength', 'bodyLength'],
mail_template_reset:   ['type', 'language'],
mail_test_sent:        ['maskedAddress'],

// FIELD_VALIDATORS 增加：
type:          (v) => MAIL_TPL_TYPES.has(v),      // 'password_reset' | 'email_verify'
language:      (v) => MAIL_TPL_LANGUAGES.has(v),  // EP-I18N-01 三值
subjectLength: isCount,                            // 非负整数
bodyLength:    isCount,                            // 非负整数（净化后 html 的 .length）
// maskedAddress 校验器已由 R23 注册（脱敏格式），mail_test_sent 复用

// 【R25】AUDIT_DETAIL_KEYS 再增加（EP-AUDIT-01 由 31 值扩至 33 值）：
mail_settings_updated: ['host', 'port', 'security', 'fromMasked', 'hasPassword'],
mail_settings_cleared: [],

// 【R25】FIELD_VALIDATORS 增加：
host:        isSmtpHost,                                                 // 同 P-06 SAVE 第 2 步的主机规则（点分主机名 / IPv4，或方括号 IPv6 字面量）
port:        (v) => Number.isInteger(v) && v >= 1 && v <= 65535,
security:    (v) => MAIL_SECURITY_VALUES.has(v),                         // EP-MAIL-02
fromMasked:  (v) => typeof v === 'string' && MASKED_ADDRESS_RE.test(v),  // 与 maskedAddress 同一脱敏格式正则
hasPassword: (v) => typeof v === 'boolean',
```

【R25】值集合与主机规则的**事实源在 `server/lib/auditLog.js`**：`MAIL_SECURITY_VALUES` 与 `isSmtpHost` 在写入器里定义并导出，P-06 的 `mailSettings.js` 引用同一份（沿 `ANNOUNCE_LEVEL_VALUES`「一处定义、路由引用」的先例）——审计能记的值与配置能存的值不会各说各话。

事件源接入清单：

| 事件 | 调用点 | actor | subject | consent | detail |
|------|--------|-------|---------|---------|--------|
| `mail_template_updated` | MAIL-TPL-SAVE 写入成功后 | 管理员 | null | `consentOf(admin)` | `{type, language, subjectLength, bodyLength}`（bodyLength 按净化后 `.length`） |
| `mail_template_reset` | MAIL-TPL-RESET 且本次调用删除了存储记录 | 管理员 | null | `consentOf(admin)` | `{type, language}` |
| 【追加】`mail_test_sent` | MAIL-TEST（SMTP 调用返回后） | 管理员 | null | `consentOf(admin)` | `{ maskedAddress }`（收件地址按既有脱敏口径；不含 reason 与正文——失败摘要在服务端日志） |
| 【R25】`mail_settings_updated` | MAIL-SET-SAVE（写入成功后，且内容相对保存前的后台记录确有变化——DA-19） | 管理员 | null | `consentOf(admin)` | `{ host, port, security, fromMasked, hasPassword }`（保存后的值；`fromMasked` = `maskEmail(fromAddress)`）。不含账号（负面清单）、密码、显示名与链接基址 |
| 【R25】`mail_settings_cleared` | MAIL-SET-CLEAR 且本次调用删除了后台记录（没有后台记录的幂等重放不写） | 管理员 | null | `consentOf(admin)` | `{}` |

- `mail_template_*` 两事件均为 success 类；【追加】`mail_test_sent` **result 可为 success/failure**——`AUDIT_FAILURE_TYPES` 扩入本事件（首个由管理员主动触发、可能失败的治理触发事件：测试的意义就是暴露配置错误，成败都是排查事实）；`recordAudit` 失败即请求 500（P-04 PA-6）。
- 不记主题与 HTML 正文全文（DA-12）；保存失败不落库也不写事件（没有「成功之外的独立事实」）；测试发送的投递失败**写 failure 事件**（真实外发已发生，成败都是事实——与「保存失败不写」不同类）。
- IP 记录沿 P-04 API §4.1.4 既有策略（管理员操作，按操作者同意状态判定），本模块不新增规则。
- 【R25】`mail_settings_*` 两事件**均恒为 success 类**（result 只取 `success`）：校验不过的保存不落库也不写事件，清除没有后台记录是幂等重放——`AUDIT_FAILURE_TYPES` 不变。不记密码（明文、密文、封套）与登录账号；`AUDIT_SELF_TYPES` 八类不变（管理员触发、subject=null，不进本人视图）。枚举池登记与选择池回填见 P-04 API v1.5 §3.4 / D203、enum-pool.md v1.7 §3.7、select-pool.md SP-12/SP-13。

#### 4.4.8 校验规则汇总（跨接口）

| 规则 | 端点 | 结果 |
|------|------|------|
| `type`/`language` 在封闭集合内 | SAVE / RESET | 400 `Unknown mail template` |
| 主题 1–200、正文 1–65,536、含 `{{link}}`、净化通过 | SAVE | 400（§3.4 三类 message） |
| 保存失败（校验或净化）不写库不写审计 | SAVE | 400 |
| 恢复默认幂等：键不存在时成功且不写事件 | RESET | 200 默认全文、无事件 |
| 非管理员读写 | 七端点（含 MAIL-TEST 与【R25】MAIL-SET-* 三端点） | 403 |
| 门控未过 | 全局中间件 | 403 `GATE_REQUIRED` |
| 渲染失败回退默认、不写审计 | `renderMailMessage` | 进程内回退（§4.1.4） |
| 【R25】请求体封闭八键；逐项校验固定次序；任一步不过即整份拒绝、不写库不写审计 | MAIL-SET-SAVE | 400（字段级带 `field`，§3.4） |
| 【R25】密码留空时主机与账号必须都没变；未配置主密钥而本次要保存密码则拒绝 | MAIL-SET-SAVE | 400 |
| 【R25】保存为整份覆盖；内容相对保存前的后台记录没有变化、且密码留空 → 不写事件 | MAIL-SET-SAVE | 200，无事件 |
| 【R25】清除幂等：没有后台记录时同样成功、不写事件 | MAIL-SET-CLEAR | 200，无事件 |
| 【R25】密码与封套不进任何响应 | MAIL-SET-* 三端点、MAIL-TPL-CURRENT、D-01 A10 | — |
| 【R25】可用前提 = 第一级判定（发信服务已配置） | MAIL-TEST | 503 |

#### 4.4.9 【R25】MAIL-SET-CURRENT — GET /api/admin/mail-settings/current

- 鉴权：requireAuth + requireAdmin（401、403）；门控同 §3.3；无限流（DA-21）。
- 请求：无参数。只读——不写集合、不写审计。
- 处理：`getMailSettingsView(appSettings)`（§4.1.8，缓存优先）→ 原样返回视图。来源为服务器默认配置时，`settings` 里是生效的**非保密字段**（供表单预填，「保存一份即覆盖」）；密码框永远为空，界面只用 `hasPassword` 标注「已设置 / 未设置」。
- 响应 200（示例：没有后台记录、服务器默认配置三项齐备）：

```json
{
  "success": true,
  "data": {
    "configured": true,
    "source": "env",
    "userVisible": false,
    "missing": [],
    "hasPassword": true,
    "settings": {
      "host": "smtp.example.com", "port": 587, "security": "starttls",
      "user": "noreply@example.com", "fromName": "Debate Match Timer",
      "fromAddress": "noreply@example.com", "linkBase": "https://debatetimer.example"
    },
    "updatedAt": null,
    "updatedBy": null
  }
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `configured` | boolean | 第一级：发信服务已配置（§4.1.8 第 4 步） |
| `source` | EP-IDENT-04（`admin` / `env`） | 现在取的是哪一份：后台保存的配置，或服务器默认配置 |
| `userVisible` | boolean | 第二级：邮件功能已对用户开放。本轮恒为 `false` |
| `missing` | EP-MAIL-03 数组 | 未配置原因类别，顺序固定 `host` → `from` → `link_base` → `password`；`configured` 为 true 时恒为 `[]` |
| `hasPassword` | boolean | 当前生效的配置是否带有可用的密码（后台：封套存在且可解；服务器默认：`SMTP_USER` 与 `SMTP_PASS` 都非空）。**密码与封套本身永不返回** |
| `settings.host` | string | 来源为服务器默认配置且未设 `SMTP_HOST` 时为空串 |
| `settings.port` | number | |
| `settings.security` | EP-MAIL-02 | 服务器默认配置下为按端口推导的值 |
| `settings.user` | string | 空串 = 无账号 |
| `settings.fromName` / `settings.fromAddress` | string | 显示名可空；地址缺失时为空串 |
| `settings.linkBase` | string | 合法来源、无结尾斜杠；缺失时为空串 |
| `updatedAt` / `updatedBy` | number 或 null / string 或 null | 仅来源为后台配置时有值 |

- 「来源」与「未配置」的对应（D192）：需求原文列的三种画面 = 来源两值 × 是否已配置——

| 画面 | `source` | `configured` | `missing` |
|------|----------|--------------|-----------|
| 使用后台配置 | `admin` | `true` | `[]` |
| 使用服务器默认配置 | `env` | `true` | `[]` |
| 未配置（服务器默认配置不齐） | `env` | `false` | 列出缺项，如 `["host","from","link_base"]` |
| 后台配置的密码无法再用（主密钥更换） | `admin` | `false` | `["password"]` |

- 错误：401；403；403 `GATE_REQUIRED`；500。

#### 4.4.10 【R25】MAIL-SET-SAVE — POST /api/admin/mail-settings/save

- 鉴权：requireAuth + requireAdmin（401、403）；门控同 §3.3；无限流（DA-21）。
- 请求体（封闭八键；多余键一律 400——客户端永远不能直接提交 `pass`、`updatedAt`、`updatedBy` 等存储字段）：

```json
{
  "host": "smtp.example.com",
  "port": 587,
  "security": "starttls",
  "user": "noreply@example.com",
  "password": "",
  "fromName": "Debate Match Timer",
  "fromAddress": "noreply@example.com",
  "linkBase": "https://debatetimer.example"
}
```

| 键 | 必填 | 类型 | 说明 |
|----|------|------|------|
| `host` | 是 | string | SMTP 主机（只要服务器地址，不带协议与端口） |
| `port` | 是 | number | 整数；字符串 `"587"` 不接受 |
| `security` | 是 | EP-MAIL-02 | 下拉单选（select-pool.md SP-14） |
| `user` | 否（缺省 `""`） | string | 登录账号；留空 = 发信时不带账号密码 |
| `password` | 否（缺省 `""`） | string | **留空 = 不改密码**（沿用当前生效的密码）；只写不读 |
| `fromName` | 否（缺省 `""`） | string | 发件人显示名 |
| `fromAddress` | 是 | string | 发件人地址 |
| `linkBase` | 是 | string | 站点链接基址 |

- 处理顺序（每步失败即返回；1~12 任一步不过 → **不写库、不写审计、通道状态不变**，D194）：
  1. 请求体是普通对象，且键 ⊆ 上表八键；否则 400 `Unknown field`。
  2. `host`：字符串 → 去首尾空白 → 转小写 → 1–253 字符；形态为点分主机名 / IPv4（各段 1–63 字符、以字母数字起止），或方括号 IPv6 字面量。否则 400 `Invalid SMTP host`（`field:'host'`）。
  3. `port`：`Number.isInteger` 且 1–65535。否则 400 `Port must be an integer between 1 and 65535`（`field:'port'`）。
  4. `security` ∈ EP-MAIL-02。否则 400 `Unknown encryption method`（`field:'security'`）。
  5. `user`：缺省空串；去首尾空白；≤254 字符、不含控制字符。否则 400 `Invalid account name`（`field:'user'`）。
  6. `password`：缺省空串；字符串；**不去首尾空白**（口令可能以空白开头或结尾）；≤1024 字符。否则 400 `Password is too long`（`field:'password'`）。
  7. `fromName`：缺省空串；去首尾空白；≤200 字符；不含 `<` `>` `,` `;` `"` `'` 与换行。否则 400 `Invalid sender name`（`field:'fromName'`）。
  8. `fromAddress`：`normalizeAddress`（去首尾空白、转小写）后通过 `isValidAddress`（`server/lib/resetTokens.js:42-55`）。否则 400 `Invalid sender address`（`field:'fromAddress'`）。
  9. `linkBase`：去首尾空白 → 通过 `isValidPublicOrigin`（`resetTokens.js:77-101`）→ 另拒绝带登录信息的写法（`new URL(v).username` 或 `.password` 非空）→ 存 `new URL(v).origin`（规范化、无结尾斜杠）。否则 400 `Invalid site address`（`field:'linkBase'`）。
  10. 读保存前的生效配置 `previous = await getMailSettingsView(appSettings)`。
  11. **交叉规则**（`password` 为空串时）：`previous.hasPassword` 为 true 且（`host` 或 `user` 与 `previous.settings` 不同）→ 400 `Password is required because the server or the account changed`（`field:'password'`）——沿用的密码只跟着原来的服务器与账号走；主机与账号都没变 → 沿用（来源为后台配置时把库里现有的封套**原样搬到新记录**，不解密；来源为服务器默认配置时把 `SMTP_PASS` 加密后写入）。`previous.hasPassword` 为 false → 新记录不带密码。
  12. **主密钥**：本次结果需要加密一个密码（`password` 非空，或沿用服务器默认配置里的密码）且 `totpCrypto.totpKey()` 为 null → 400 `Passwords cannot be saved on this server yet`（无 `field`——是服务器状态，不是某个输入框的问题；界面说明可改存不带密码的配置）。
  13. 组装记录（§4.1.7）：`{_id:'mail_smtp', host, port, security, user, pass?: 封套, fromName, fromAddress, linkBase, updatedAt: now, updatedBy: 管理员用户名}` → `replaceOne({_id:'mail_smtp'}, doc, {upsert:true})`（整份覆盖，无版本、无草稿）。
  14. `invalidateMailSettingsCache()`。
  15. 审计（DA-19）：与**保存前的后台记录**比较——`previous.source !== 'admin'`（此前没有后台记录）→ 写；非保密字段任一不同、或 `hasPassword` 不同、或 `password` 非空 → 写；三者皆同且密码留空 → 不写。事件 `mail_settings_updated`，detail `{host, port, security, fromMasked, hasPassword}`（§4.4.7）。
  16. 响应：重新解析后的读取视图（同 MAIL-SET-CURRENT；`source` 为 `admin`，`updatedAt`/`updatedBy` 为本次）。**保存即生效**：不重启、不重新部署，下一次发信（含 MAIL-TEST）就用新配置（D166）。
- 响应 200：`data` 结构同 §4.4.9（来源为后台配置）。
- 并发：两管理员同时保存，后写胜出（单文档整体覆盖，无乐观锁，PRD §9）。
- 错误：400（§3.4 十一类，字段级带 `field`）；401；403；403 `GATE_REQUIRED`；500（数据库、加密运行时或审计写入失败——PA-6）。服务端日志只记路由名与 `describeDeliveryError` 脱敏摘要，**不记请求体**（请求体里有密码）。

#### 4.4.11 【R25】MAIL-SET-CLEAR — POST /api/admin/mail-settings/clear

- 鉴权：requireAuth + requireAdmin（401、403）；门控同 §3.3；无限流（DA-21）。
- 请求体：无（传了也忽略）。
- 处理：读当前视图（缓存优先）判断**是否有后台记录** → `deleteOne({_id:'mail_smtp'})` → `invalidateMailSettingsCache()` → **此前有后台记录才**写审计 `mail_settings_cleared`（无 detail）→ 响应：重新解析后的读取视图（回到服务器默认配置：三项齐备则 `configured` 仍为 true、`source` 变为 `env`；否则 `false` 并列出 `missing`）。
- 幂等：本来就没有后台记录时同样 200、不写事件（DA-20，沿模板恢复默认的幂等先例）。
- **只动发信服务配置**：邮件模板（`_id='mail_templates'`）与找回密码说明不受影响（INV-11）。
- 界面在执行前确认（用户裁定 D169；确认文案由 D4 定）。清除后若服务器默认配置不齐，发信服务变为未启用：MAIL-TEST 返回 503，已保存的模板原样保留，下次保存配置即恢复。
- 响应 200：`data` 结构同 §4.4.9。
- 错误：401；403；403 `GATE_REQUIRED`；500（数据库或审计写入失败）。

#### 4.4.12 【R25】前端显隐所依据的字段

| 界面 | 依据 | 数据来源 | 本轮表现 |
|------|------|---------|---------|
| 用户侧：注册页选填邮箱、设置页邮箱一栏与绑定引导提示、忘记密码页邮件表单 | STATUS 的 `mailReady` | S-01 `GET /api/auth/status` | **恒为 false**——用户侧邮件界面继续隐藏（`mailReady` = `isMailReady(appSettings)` = `isMailConfigured() && MAIL_USER_VISIBLE`，后一项本轮是常量 false；隐私说明不升版，用户裁定 D167） |
| 后台首页「邮件」卡摘要 | A10 的 `mail.configured` / `mail.source` / `mail.userVisible` | D-01 `GET /api/admin/overview/summary` | 保存配置后显示「已启用 · 使用后台配置」；「对用户开放」恒显示暂未（三语定稿文案见 admin-page PageSpec v3.0 §4.9 FX-40c） |
| 后台「邮件」区域发信服务状态块 | MAIL-SET-CURRENT 的读取视图（【R25 D4 就地注】原记为 MAIL-TPL-CURRENT 的 `mail`；D4 起状态块与配置表单共用同一次读取，保存 / 清除的响应直接回填两处——admin-page PageSpec v3.0 §4.10，设计决策 D211） | `GET /api/admin/mail-settings/current` | 同上；未启用时按 `missing` 说明缺的是哪一类并指向上方的配置表单。MAIL-TPL-CURRENT 响应里的 `mail` 状态对象契约不变（D197），本轮界面不读它 |
| 后台「邮件」区域发信服务配置表单 | MAIL-SET-CURRENT 的读取视图 | `GET /api/admin/mail-settings/current` | 预填非保密字段；密码框恒空、以 `hasPassword` 标注 |
| 「发送测试邮件」表单 | 发信服务状态块的 `configured`（同一次读取） | 同发信服务状态块 | 未配置时不渲染；直连调用 503 |

- 两个判定分工（PRD §5.9.5）：第一级（`configured`）只给后台用；第二级（`userVisible` = STATUS `mailReady`）是用户侧显隐与三处用户侧邮件入口的**唯一**判据。后台接口里的 `userVisible` 只是同值镜像，供界面说明「暂未对用户开放」，不得反向当作通道状态。
- 用户侧入口的 503 条件（S-01 PASSWORD-RESET-REQUEST / EMAIL-REQUEST-VERIFICATION 第 1 步与 REGISTER 的可选邮箱分支）自 v1.4 起表述为「邮件功能未对用户开放」，HTTP 契约零变更（S-01 API v1.4 D205）。
- 错误提示的三语文案、字段级提示的落位（按 `field`）与「保存成功但测试发送失败」的呈现由 D4 细化（PRD §5.9.8）——【R25 D4】已细化于 admin-page PageSpec v3.0 §5.4（FX-075 / FX-078）与 §4.10：字段级 400 的 `field` 在包络顶层，前端据此把与服务端同一套三语文案放到对应字段下；测试发送是保存之后的**独立动作**（保存不自动发测试邮件），所以没有「保存成功但测试发送失败」的合并态——保存结果与测试结果各在自己的位置反馈。

### 4.5 领域事件与集成

- 无 MQ、无 SSE、无推送：模板变更在下次发信时生效（缓存已失效）；管理界面即时回显。【R25】发信服务配置同理——保存或清除后缓存失效，下一次发信与下一次读取即见新状态。
- 仓储：app_settings 直访（与既有模块一致，无仓储抽象层）。
- 关联域调用：仅 P-04 `recordAudit`（§4.4.7）；不读写 `users`（`updatedBy` 为用户名字符串，不存账号 id——沿注册开关口径，无孤儿清洗需求）。【R25】向外的进程内调用：D-01 A10 与 MAIL-TPL-CURRENT 调 `getMailStatus`，MAIL-TEST 与投递路径调 `isMailConfigured`，S-01 STATUS 与三处用户侧邮件入口调 `isMailReady`（§4.1.8）；`validateMailSettingsInput` 引用 `resetTokens.js` 的地址与来源校验函数。
- 备份：`app_settings` 已在 `COLLECTIONS`（D-02 FR-1），邮件模板随集合走；数值时间戳无需日期复活（P-04 §5.6 还原名单不含 app_settings）。【R25】发信服务配置 `_id='mail_smtp'` 随同一集合走：备份里密码是封套、主密钥不在备份里；清除后旧副本随 14 天轮换消失；同一主密钥下还原回来的封套照常可解，主密钥更换过的按「已配置但不可用」处理（§4.2）。

## 5. 模块清单汇总

### 5.1 对外服务清单

| 服务 | 形态 | 消费方 |
|------|------|--------|
| MAIL-TPL-CURRENT / SAVE / RESET | HTTP | 后台「邮件」区域（admin-page PageSpec 增量，D4） |
| MAIL-TEST（【R24 追加】） | HTTP | 后台「邮件」区域通道状态块（admin-page v2.0 §4.10，D163） |
| `renderMailMessage(type, language, link)` | 进程内函数 | S-01 `sendVerificationMail` / `sendResetMail`（注册验证邮件、设置页绑定验证邮件、邮件自助重置邮件三处共用渲染路径） |
| 白名单净化（哨兵往返） | 进程内函数 | 本模块保存与渲染两处 |
| 【R25】MAIL-SET-CURRENT / SAVE / CLEAR | HTTP | 后台「邮件」区域第一块「发信服务配置」表单（admin-page PageSpec 的 R25 增量，D4）；MAIL-SET-CURRENT 的状态字段另供通道状态块使用 |
| 【R25】`getMailStatus(appSettings)` | 进程内函数 | D-01 A10 首页聚合的 `mail` 状态对象（D-01 API v1.4）；本模块 MAIL-TPL-CURRENT 的 `mail` |
| 【R25】`isMailConfigured(appSettings)` / `isMailReady(appSettings)` | 进程内函数 | 第一级：MAIL-TEST 与投递路径；第二级：S-01 STATUS 与三处用户侧邮件入口（S-01 API v1.4） |

### 5.2 集合操作清单

| 集合 | 操作 | 位置 |
|------|------|------|
| app_settings | `findOne({_id:'mail_templates'})` | MAIL-TPL-CURRENT、`renderMailMessage`（缓存未命中时） |
| app_settings | `updateOne({_id:'mail_templates'}, { $set: { 'templates.<key>': …, updatedAt } }, { upsert })` | MAIL-TPL-SAVE |
| app_settings | `updateOne({_id:'mail_templates'}, { $unset: { 'templates.<key>': '' }, $set: { updatedAt } }, { upsert })` | MAIL-TPL-RESET |
| audit_logs | `insertOne`（经 `recordAudit`） | SAVE、（删除记录时的）RESET 与 MAIL-TEST（【R24 追加】，成败均写） |
| 【R25】app_settings | `findOne({_id:'mail_smtp'})`（经 `getMailSettingsView`，缓存未命中时） | MAIL-SET-CURRENT / SAVE / CLEAR、MAIL-TPL-CURRENT 的 `mail`、D-01 A10（经 `getMailStatus`）、MAIL-TEST 与投递路径（经 `isMailConfigured`）、S-01 STATUS 与三处用户侧邮件入口（经 `isMailReady`） |
| 【R25】app_settings | `replaceOne({_id:'mail_smtp'}, doc, { upsert: true })` | MAIL-SET-SAVE（整份覆盖） |
| 【R25】app_settings | `deleteOne({_id:'mail_smtp'})` | MAIL-SET-CLEAR |
| 【R25】audit_logs | `insertOne`（经 `recordAudit`） | MAIL-SET-SAVE（内容有变化时）、MAIL-SET-CLEAR（删除了后台记录时） |

### 5.3 DDL / 索引

无新增集合、无新增索引：单例文档在 `app_settings` 上以 `_id` 定位（默认索引足够）；`templates` 为文档内对象键，不需要键级索引（六键全量读取、按键 `$set`/`$unset`）。【R25】发信服务配置单例 `_id='mail_smtp'` 同此——无新增集合与索引，以 `_id` 定位、整份读写。

## 6. 更新记录

**变更类型词汇表**：`initial` 为首次生成；`interface_added`、`field_added`、`enum_added`、`rule_added`、`event_added` 等按引擎分册。

**版本号规则**：`vMAJOR.MINOR`，接口不兼容变更升 MAJOR。

| 版本 | 日期 | 变更类型 | 变更说明 | 目标节 |
|------|------|---------|---------|--------|
| v1.3 | 2026-12-21 | rule_changed | 【R26】（设计稿、未实现；决策 D238/D253，接续自 D242）两处行为注记、契约零变更：① 渲染新增品牌字样替换（§4.1.4 第 4½ 步 DA-24——默认模板与内置测试文案的品牌字样以生效站点名称填充：正文替换值先 HTML 转义、替换在净化之后，主题纯文本直接替换；未配置时维持内置品牌「Debate Match Timer」零行为变化；已保存自定义模板不做品牌替换；派生纯文本表头跳过逻辑由字面量比对参数化为比对生效名称；名称取自 P-08 `resolveSiteBranding()` 进程内缓存）；② 发信链接基址兜底链（§1.3 D202【R26 修订】/D253、§4.1.8 映射表 linkBase 行——来源为服务器默认配置时改取生效站点对外地址：`SITE_PUBLIC_URL` → `PUBLIC_ORIGIN` 兜底链，未设新键的既有部署行为逐字节不变；后台发信记录 `linkBase` 整份语义不变；`missing` 的 `link_base` 判定随链）。接口路径、请求、响应结构、错误 message、限流、领域模型零变更；EP-AUDIT-01 不扩值（品牌审计事件归 P-04 API v1.6 的站点品牌两事件，写入点在 P-08） | §1.3、§4.1.4、§4.1.8 |
| v1.2 | 2026-12-21 | copy_changed | 【D190 已确认（负责人补充裁定 2026-12-21，就地，版本号不变）】EP-MAIL-02 加密方式确认为两项 `starttls` / `ssl`，不含「不加密」：§1.3 D193 行与 §3.4 枚举定义表的待确认注记改为已确认；取值集合、校验规则与行为零变更（仍为封闭两值，集合外 400 `Unknown encryption method`）。同轮 Gate 1 第 1 轮修订（就地，W-1 / W-7 / I-1）：§3.4 枚举定义表头的池版本引用 v1.6→v1.7；§4.1.8 代码注释补注 `MAIL_USER_VISIBLE` 落点已定（`server/lib/mailSettings.js` 常量）；M5 自检行改记 §6 v1.2 五行（2026-12-20 三行 + 2026-12-21 两条就地注行）；同轮 Gate 2 第 2 轮复查 W-10 回写（就地，版本号不变）：§4.1.8 映射表 host 去首尾空白并转小写、user 去首尾空白，并补交叉规则比较前同口径规范化说明——与实现 `server/lib/mailSettings.js:174-182,442-443` 一致，接口契约与行为零变更 | §1.3、§3.4、§4.1.8、M5 |
| v1.2 | 2026-12-21 | copy_changed | 【R25 D4 就地注，版本号不变】§4.4.12 按交互规格更正三处数据来源：后台邮件区域的发信服务状态块改读 MAIL-SET-CURRENT 的读取视图（与配置表单共用一次读取，保存 / 清除的响应直接回填两处——admin-page PageSpec v3.0 §4.10，设计决策 D211）；MAIL-TPL-CURRENT 响应里的 `mail` 状态对象契约不变（D197），本轮界面不读；「发送测试邮件」表单的依据随之改为同一读取视图的 `configured`。末条补注：三语文案与字段级提示落位已在 admin-page v3.0 §5.4 细化，测试发送是保存之后的独立动作。接口路径、请求、响应结构、错误 message 零变更 | §4.4.12 |
| v1.2 | 2026-12-20 | interface_added | 【R25】新增三个三段式管理端点（D191~D196）：MAIL-SET-CURRENT `GET /api/admin/mail-settings/current`（读取视图：来源两值 + 已配置 + 对用户开放 + 未配置原因类别 + `hasPassword` + 非保密字段；密码与封套永不返回）、MAIL-SET-SAVE `POST /api/admin/mail-settings/save`（封闭八键、固定校验次序、密码留空沿用仅当主机与账号都没变、未配置主密钥时拒绝带密码的保存、字段级 400 带 `field`、整份覆盖、内容没变不写事件）、MAIL-SET-CLEAR `POST /api/admin/mail-settings/clear`（幂等、只动发信服务配置）；均 requireAuth + requireAdmin、不入 `GATE_EXEMPT`、不限流 | §4.4.1、§4.4.9~§4.4.11、§3.1~§3.4 |
| v1.2 | 2026-12-20 | interface_changed | 【R25】既有端点：MAIL-TPL-CURRENT 响应**去掉 `mailReady`**、增 `mail` 状态对象 `{configured, source, userVisible, missing}`（通道状态字段改为第一级判定，D197）；MAIL-TEST 第 1 步判据改为 `isMailConfigured()`（message 不变）、第 4 步投递取生效配置。路径、请求、其余响应字段、错误 message 与限流不变 | §4.4.3、§4.4.6、§4.4.12 |
| v1.2 | 2026-12-20 | rule_added / enum_added / event_added | 【R25】设计决策 DA-15~DA-23（全局 D191~D202 的模块落点：生效配置解析、读取视图、密码只写不读与可解性探测、保存校验次序与错误包络、审计比较基准、限流、既有端点契约、进程内判定与投递入口、枚举入池、审计接入）；§4.1.7 发信服务配置文档与不变量 INV-7~INV-12；§4.1.8 生效配置解析与两级判定（`isMailReady` 改异步）；§4.1.9 服务与常量；§4.2 状态模型；§4.4.7 审计 +2 事件 +5 校验器（EP-AUDIT-01 31→33）；§4.4.8 规则 +7 行；§4.4.12 前端显隐依据。新枚举 EP-MAIL-02 / EP-MAIL-03 入池 enum-pool.md v1.7 §3.9，来源复用 EP-IDENT-04 | §1、§2、§3、§4.1、§4.2、§4.4.7、§4.4.8、§5 |
| v1.1 | 2026-12-20 | field_added / copy_changed | 【Gate2 走查 W-1/W-2 回写】① §4.4.5 MAIL-TPL-RESET 键集校验收紧：`type`+`language` 按与 SAVE 同一封闭集合（`isKnownTemplateKey`）在入口校验，集合外（未知 language 在内）一律 400 `Unknown mail template`、不写库不写审计——此前未知 language 经 `defaultTemplate` 回落 en 返回 200（实现侧 server/routes/admin.js，测试 adminMailRoutes.test.js 补一例）；② §4.1.6 SANITIZE_OPTIONS 配置块按实装更正：allowedStyles **原记 20 项、实装 22 项**（补 `border-top` 落款分隔线、`padding-top` 落款块上留白——默认模板骨架要用），补 `allowProtocolRelative: false`（以 `//` 开头的协议相对地址一律拒绝）。接口路径、成功响应、错误 message 零变更 | §4.4.3、§4.1.6 |
| v1.1 | 2026-12-20 | interface_added | 【R24 追加需求 D160~D163】新增第 4 个端点 MAIL-TEST `POST /api/admin/mail/test`（三段式）：管理员当场输入收件地址、同步等 SMTP 结果再响应（成功 `sent:true`；投递失败 **200** `sent:false` + `reason` 为 `describeDeliveryError` 脱敏摘要——测试的预期输出之一，不是接口错误；绝不带出密钥/口令/地址全文/正文）；固定内置三语测试文案**不走模板存储**（D160：验通道配置，模板样式由预览承担；正文含发信时间、无密钥）；503 沿 EMAIL_UNAVAILABLE 口径；per-账号 5 次/3600s 限流（EP-PROTECT-05 `mailTest`）；审计 `mail_test_sent`（EP-AUDIT-01 30→**31**，result 可为 failure——`AUDIT_FAILURE_TYPES` 扩入，detail 只记脱敏地址）；requireAuth+requireAdmin、不入 `GATE_EXEMPT`；不新增任何依赖 | §4.4.1、§4.4.6、§3.4、§4.4.7 |
| v1.0 | 2026-12-19 | initial | 【R24】新增模块（P-06 首份 API 文档）：三个三段式管理端点（`/api/admin/mail-templates/<current\|save\|reset>`）+ 进程内渲染入口 `renderMailMessage`；单例存储（`_id='mail_templates'`，未编辑键不落库）；{{link}} 必含校验与哨兵往返净化（sanitize-html，公告 0 条门槛）；渲染失败回退默认；纯文本由 HTML 派生；进程内缓存；审计两事件接入（EP-AUDIT-01 28→30）；枚举 EP-MAIL-01 入池、语言复用 EP-I18N-01 | — |

**【R25】变更摘要（v1.1 → v1.2；逐章对比另见 [changelog.md](changelog.md)）**

| 接口 / 契约 | v1.1 | v1.2 | 变化性质 |
|-------------|------|------|---------|
| MAIL-TPL-CURRENT | `data.mailReady`（布尔，`isMailReady()`） | `data.mail`（`{configured, source, userVisible, missing}`）；`mailReady` 移除 | 字段替换 |
| MAIL-TPL-SAVE / MAIL-TPL-RESET | — | 不变 | 无 |
| MAIL-TEST | 503 判据 `isMailReady()`；传输与 `from` 取环境变量 | 503 判据 `isMailConfigured()`；传输、`from` 取生效配置 | 行为修订（路径、请求、响应、错误 message、限流不变） |
| MAIL-SET-CURRENT / SAVE / CLEAR | — | 新增三个三段式端点 | 新增 |
| 进程内 `isMailReady()` | 同步；= 环境变量三键判定 | 异步、带 `appSettings` 实参；= 第二级（本轮恒 false） | 契约修订（调用点加 `await`；S-01 HTTP 契约不变） |
| 进程内 `isMailConfigured()` / `getMailStatus()` / `getMailSettingsView()` | — | 新增 | 新增 |
| 进程内 `sendResetMail` / `sendVerificationMail` / `sendTestMail` | 传输、`from`、链接基址取环境变量与调用方 `origin` | 签名不变；内部取生效配置（来源为后台配置时链接基址取其 `linkBase`，D202） | 行为修订（签名不变） |

**兼容性说明**：`mailReady` 从 MAIL-TPL-CURRENT 的响应里移除，属于响应结构的不兼容变化，按次版本登记——理由与 S-01 API v1.1 对 REGISTER 新增必填字段的处理相同：本端点的唯一消费方是同批发布的后台前端，发布窗口很短；旧前端在窗口内读到缺字段只会把通道状态显示为未知，不产生任何错误写入。不保留该字段是有意的：R25 起同名布尔在 STATUS 上表示「对用户开放」（本轮恒 false），留在本端点会让后台在发信服务已配置时仍显示「未启用」。

### 模板符合性自检记录（M1~M5）

| # | 项 | 结果 |
|---|----|------|
| M1 | 章节结构完整 | ✅ 1.x、2.x、3.x、4.x、5.x、6.x 齐全；第 2 章与 4.3 裁剪并标注；【R25】v1.2 新增 §4.1.7~§4.1.9 与 §4.4.9~§4.4.12，既有章节号未变 |
| M2 | 接口路径三段式 | ✅ 七端点：`/api/admin/mail-templates/<current\|save\|reset>`、`/api/admin/mail/test` 与【R25】`/api/admin/mail-settings/<current\|save\|clear>`（api-path-rules.md §2 第 2 条；资源连字符沿 A8 `password-reset` 先例、读操作状态词沿 `current` 先例） |
| M3 | 枚举引用有定义 | ✅ EP-MAIL-01 入池（enum-pool.md §3.9【R24】）、EP-I18N-01 复用（§3.6）、EP-AUDIT-01 扩值（§3.7；v1.1 追加后 31 值）；【R25】EP-MAIL-02 / EP-MAIL-03 新入池（v1.7 §3.9）、EP-IDENT-04 复用（v1.7 §3.1）、EP-AUDIT-01 扩至 **33** 值（v1.7 §3.7）；【R26】无新枚举引用（品牌字样替换不引枚举；P-08 的 EP-BRAND-01/02 在 P-08 API v1.0 落池）；无未定义引用 |
| M4 | 占位符残留 | ✅ 无 |
| M5 | 变更记录含本次更新行 | ✅ §6 v1.3 一行（2026-12-21【R26】设计稿）+ v1.2 五行（2026-12-20 三行 + 2026-12-21 两条就地注行）+ v1.1 两行 + v1.0 initial 行；结构化变更摘要见 changelog.md v1.3 |
