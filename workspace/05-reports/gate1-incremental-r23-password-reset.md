# Gate 1 验证报告 — 设计→代码门控（增量轮 R23「忘记密码」）

| 属性 | 值 |
|------|-----|
| 检查时间 | 2026-12-19 |
| 检查执行 | validation（引擎流水线门控检查员），编号源 `.claude/rules/engine-rules.md` G1-01~G1-11（本报告经 `C:/Users/zhang/.zcode/cli/plugins/cache/ai-project-engine-market/ai-project-engine/1.0.4/payload/rules/engine-rules.md` 对照，编号一致） |
| 检查口径 | **增量口径**：只查本轮新增/修订内容；同一批文件里并行流水线（R21 站内公告、R22 官网三语）的未提交改动不在本轮检查范围；历史文档本轮未改动的部分不在检查范围 |
| 判定 | **WARN（无 CRITICAL，无阻断项；待确认 4 项 W-1~W-4，均为表述级）** |

## 检查范围（实测确认）

本轮产物清单与检查读过的文件一一对应：

| 组 | 文件 | 本轮形态 |
|----|------|---------|
| 架构 | 00-architecture/business-arch.md（v1.3）、application-arch.md（v1.4）、function-list.md（v1.4）、INDEX.md | 修订 |
| PRD | prd/S-01-账号与准入.md（v1.2）、D-01-user-governance.md（v1.2）、P-04-audit-log.md（v1.1）、INDEX.md | 修订 |
| 接口 | api/S-01-auth/api-S-01-auth.md（v1.2）+ changelog.md（v1.2）、api/D-01-admin/api-D-01-admin.md（v1.2）、api/P-04-audit/api-P-04-audit.md（v1.2）+ changelog.md（v1.2）、common-spec/enum-pool.md（v1.4）、common-enums.md（v1.3）、select-pool.md（v1.3）、prd/S-01、INDEX.md | 修订/新建（P-04 changelog 为 R21 建档、R23 增 v1.2 行） |
| 交互 | interaction/guest/password-recovery/password-recovery.md（v1.0 **新建**）、guest/login/login.md（v1.2）、registered-user/S-01-account/S-01-account.md（v1.1）、admin/admin-page/admin-page.md（v1.3）、api 两册、prd/S-01、INDEX.md | 新建/修订 |
| 横切 | prd/R23-忘记密码设计说明.md（v1.0 **新建**）、INDEX.md | 新建/修订 |

17 份文档头的版本号经 `grep '^| 版本 |'` 逐一读取，与 INDEX 文档清单行的版本全部吻合（实测）。

范围界定说明：`server/`、`src/`、`site/` 的未提交改动属并行流水线（R21/R22），本轮设计产物（含 R23 设计说明 §12 交接事项）声明设计阶段未触碰它们，本报告不检查代码；`profiles/debate-timer/doc-center.json` 与 `.zcode/`、`.claude/` 按约束未检查、未触碰（应用域模块清单变化 +P-06 与领域模型三个值对象的领域视图再生成属主会话事项，R23 设计说明 §12 第 2 项已登记）。实测：`git diff --stat -- server/lib/privacyNotices.js` 零输出（该文件无任何未提交改动，与 R23 §12 第 4 项「未改动」声明一致）。

## 执行的检查与命令（全部本会话实际运行）

1. 规则与技能加载：`ai-project-engine:validation` skill（Gate 1 节）+ engine-rules.md G1-01~G1-11 全文读毕。
2. 全量阅读 17 份产物文件（Read 全文，非抽样）；R23 需求澄清摘要的用户裁定以 R23 设计说明 §2.1（D83~D87，标注「有约束力，2026-12-19」）为准逐条对照落点。
3. 词条计数：`grep -c '^| \`recovery\.' password-recovery.md` → **23**；`grep -c '^| \`account\.email\.' S-01-account.md` → **24**；admin 册 resetPassword 组（含列头 `admin.email`）→ **9**；`audit.login.*` 三新键 → **3**；`audit.event` 五新值 → **5**、`audit.eventGroup.recovery` → **1**。
4. 变更记录行数：`awk '/^\| v1\.2 \|/ {n++} END {print n}' changelog.md` → **12**；api-S-01-auth.md §6 v1.2 行 → **9**、v1.1 行 → **9**。
5. 枚举：`awk '/^#### EP-AUDIT-01/,/^#### EP-AUDIT-02/' enum-pool.md | grep -c '^\| \`'` → **28**。
6. 架构计数：AA `#### 2.x.y` → **14** 模块、`##### 2.x.y.z` → **29** 子模块；FL 菜单行 → **31**；API 文档 `find` → **13 模块 17 文件**（4 份 changelog）。
7. 路径规范：grep 五条新路径全部三段式（`/api/auth/password/request-reset`、`/api/auth/password/reset`、`/api/auth/email/request-verification`、`/api/auth/email/verify`、`/api/admin/password-reset/issue`）。
8. 决策编号连续性：`grep -o "D8[3-9]|D9[0-9]|D10[0-9]|D11[0-2]"` 在 R23 设计说明实测 **D83~D112 无断号**。
9. 禁用语扫描：`grep -rn "遵循 UOMDC|按 UOMDC 赛制…"` 与 `grep -rn "已合规|确保合规|符合 PIPL/GDPR/PIPEDA…"` 对本轮 17 份文件全部 **零命中**（两条 grep 退出码 1）。
10. 占位符检查：三份 API 文档 `grep -n "{{"` 零命中（M4 自检复核成立）；R23 设计说明 §7 的 `{{VERSION}}` 等为**设计内的待填占位符**（隐私说明草案，§7.2 有填写责任表与安全缺省），不属残留。
11. 代码锚点抽核：`git diff --stat -- server/lib/privacyNotices.js` 零输出。

## 逐项结论（G1-01~G1-11）

| 编号 | 检查项 | 结论 | 依据（本轮增量部分） |
|------|--------|------|---------------------|
| G1-01 | 架构文档与模块设计一致 | ✅ PASS | BA v1.3 §2.1.1.6/§2.1.1.7 两业务活动 + 架构树（:205-206）+ 术语表两条（一次性重置链接 :263、已验证邮箱 :264）；AA v1.4 §2.2.1.6/§2.2.1.7、§2.4.6 P-06、分层表（:47）、2.4 概述（:342）、架构树（:423-424,440,450）、D-01 功能说明（:330）、概述 BA 版本引用 v1.3（:11，与 BA 头一致）；FL v1.4 三新菜单（访客「忘记密码」:276、注册用户「邮箱绑定与验证」:135、管理员「密码重置链接签发」:207）+ 三视图同步（:340,:370-371,:394）+ 用户治理邮箱脱敏注记（:225）；实测 AA 14/29、FL 31。PRD/API/PageSpec 的模块编码、上游依据引用均与 AA/FL 对读一致 |
| G1-02 | PRD 覆盖业务场景与角色 | ✅ PASS | S-01 PRD §1/§2/§3 覆盖访客（找回、注册）、注册用户（绑定/换绑、引导提示）、管理员（签发、不能对自己）、平台机制（P-06 通道、限流、审计）；§5.10~§5.13、§6 第 5/6 项、§9 异常表覆盖两通道全场景与 SMTP 降级、投递异常、换绑冲突、备份恢复日期类型；D-01 PRD FR-8/FR-9 + 验收 10/11；P-04 PRD §3.3 #21~#25（逐条必要性）+ §5.1 两新情境 + §5.5 扩围；R23 设计说明 A1~A12 对照表逐条给落点与验证方式 |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | ✅ PASS | 五新端点（S-01 四个 + D-01 A8）各自含路径、方法、请求体、逐步处理顺序、响应 JSON、错误码、限流、鉴权/门控、审计写入点、锚点与规划落点；错误码表扩 `EMAIL_FORMAT`/`LINK_INVALID`/`EMAIL_TAKEN`/`EMAIL_UNAVAILABLE`/`PASSWORD_REQUIRED`(复用)/投递失败 500（S-01 API §3.4 :187-195）；非 HTTP 的 A9 脚本单独成节；STATUS 就地修订 `mailReady`（D110）含消费方与选型理由 |
| G1-04 | 交互设计覆盖页面类型 | ✅ PASS | password-recovery v1.0 九章节结构完整，列表/详情两章整章裁剪且标注（无列表/详情区块）；login §4/§6 裁剪标注；S-01-account 含列表（登录记录卡）+ 表单（邮箱卡、绑定面板）+ 路由；admin-page 含两台账列表 + 行操作 + §4.8 签发弹窗 + 表单；审批类页面本系统不存在（无审批流，各册如实标注「无 hybrid/code 覆盖」） |
| G1-05 | API 字段与交互规格字段对齐 | ✅ PASS | 逐字段对读：A1 `emailMasked`（string 或 null）↔ admin-page FX-025「邮箱」列（原样显示、null 为「—」）；ME `email`/`emailPending`（{address,requestedAt}，令牌不在其中）↔ S-01-account 邮箱卡三态与 `pendingSince` 插值；A8 响应 `resetLink`/`expiresIn` ↔ admin-page FX-32 结果弹窗与 `resetLinkDesc` 24 小时语义；PASSWORD-RESET-REQUEST `{address,lng}` ↔ password-recovery A02；PASSWORD-RESET-COMPLETE `{token,password}` ↔ A03；EMAIL-VERIFY 响应 `{email,action}` ↔ FX-20e `{{address}}` 取 `email`；错误码 `EMAIL_FORMAT`/`LINK_INVALID`/`EMAIL_TAKEN`/`PASSWORD_REQUIRED`/429/503 与三册错误分支一一对应（password-recovery FX 核查行、S-01-account FX 核查行、admin-page M2 对读记录在案） |
| G1-06 | 状态机定义完整 | ✅ PASS | 重置令牌状态（无令牌→活动→清除/再签发覆盖/到期惰性无效）与邮箱绑定状态（未绑定→验证中→已验证、换绑窗口旧地址持续有效、重新发起覆盖、到期或口令重置回退）两组流转齐备：状态、触发条件、伴随动作（口令更新、销毁全部会话、清除 emailPending、候选保留）俱全（S-01 PRD §6 第 5、6 项 = S-01 API §4.2 同图两份一致；触发点在接口处理顺序中逐步对应） |
| G1-07 | 枚举统一且无冲突 | ✅ PASS | EP-IDENT-10（admin/email/script，注明子文档只取前两值）、EP-IDENT-11（bind/change）入池 enum-pool v1.4，与 EP-IDENT-06 的语义分立有明确注记（pool :125「两套语义，不复用编号」；P-04 API §4.4.2 `channel` 校验器取值域 EP-IDENT-06 ∪ EP-IDENT-10 且按 type 收窄）；EP-AUDIT-01 实测 28 值（20+3 公告+5 找回邮箱），在 R21 三事件之后追加、顺序与 admin-page 词条表一致；SP-12 增 recovery 分组、common-enums v1.3 消费矩阵更新 S-01/D-01/P-02/P-04；API 引用的枚举全部在池有定义，无重复登记 |
| G1-08 | 接口路径规范 | ✅ PASS | 五条新路径全部三段式（实测 grep，见上）；既有两段式路径未改动（api-path-rules「既有路径豁免」）；A9 非 HTTP 不涉路径；`GATE_EXEMPT` 放行清单 +2 为既有清单格式 |
| G1-09 | 设计文档 changelog 已填写 | ✅ PASS（计数漂移记 W-2） | 所有修订文档更新记录含本轮行：BA/AA/FL v1.3/v1.4/v1.4 行、S-01 PRD v1.2 两行（含 D106 就地修订行）、D-01 PRD v1.2、P-04 PRD v1.1、S-01 API §6 v1.2 九行 + changelog v1.2 十二行 + 逐章对比表、P-04 API §6 v1.2 两行 + changelog v1.2 两行 + 逐章对比表、D-01 API §6 v1.2 三行、三册选择/枚举池 v1.4/v1.3/v1.3、四册 PageSpec §9 行、R23 设计说明 v1.0 行、INDEX 四条 D1~D4 记录。**计数声明与实测有漂移（D110 就地修订加行后未同步），见 W-2** |
| G1-10 | 状态索引（INDEX）模块状态已更新 | ✅ PASS | 阶段状态 D1~D4 四行均含 R23 增量记录；文档清单 17 处相关行版本与状态更新（实测逐一吻合）；架构速览决策索引补 D83~D112 分段指引；门控记录 gates 表待本轮追加（本报告归档后由本轮追加一行，不改其他行） |
| G1-11 | 跨阶段模型一致性 | ✅ PASS | BA 业务活动 ↔ AA 子模块 ↔ FL 菜单 ↔ PRD 规则 ↔ API 接口 ↔ PageSpec 页面链条对读成立；三个新领域对象（email/emailPending/passwordReset 值对象，D2 不建新集合、D92 部分唯一索引）在 S-01 PRD 第二部分与 S-01 API §1.4/§4.1 两处分类与字段一致；PageSpec Action ↔ API 接口逐条对应（password-recovery A01~A04、S-01-account C01~C05、admin-page issuePasswordResetLink，各册 M2 自检与本报告 G1-05 对读一致）；D-01 PRD FR-8 的临时路径名 `users/:id/password-reset-link` 已由 D3 按规范定为 `password-reset/issue`（PRD 明示「路径名由 D3 按 API 规范最终确定」，属约定移交，不判不一致） |

**11 项核心检查全过，无 CRITICAL 违规。**

## 用户裁定落实核对（D83~D87，ask 指定逐条）

| 裁定 | 落实情况 | 落点 |
|------|---------|------|
| D83 两种找回方式都做 | ✅ 落实 | 通道一管理员签发：BA §2.1.1.7、AA §2.2.1.7、FL 管理员菜单、D-01 PRD FR-8、D-01 API A8、admin-page §4.8；通道二邮件自助：S-01 PRD §5.11 通道二、S-01 API PASSWORD-RESET-REQUEST/COMPLETE、password-recovery §5.1/§5.2；两通道共用完成接口且完成事件带 channel |
| D84 隐私说明升版本（已有用户下次登录重新确认） | ✅ 落实 | R23 设计说明 §7（三语全文、逐节改动对照、沿用既有 privacy_consent 门控机制零新增）；S-01 PRD §5.6 注记；A10 行给验证方式；升版触发重确认走既有门控（S-01 API §3.5，机制零新增） |
| D85 占位符（通用 SMTP、服务商/所在地/发件地址留空待填） | ✅ 落实 | R23 §7.2 占位符清单五项（{{VERSION}}、{{EFFECTIVE_DATE}}、{{MAIL_PROVIDER}}、{{MAIL_PROVIDER_LOCATION_ZH/EN/FR}}、{{MAIL_FROM_ADDRESS}}）逐项注明填写人与时点 + 安全缺省（任一未填不配 SMTP）；§10.2 填写步骤；S-01 API §3.4 SMTP_* 配置项表与 `isMailReady()` 降级；不做单一服务商对接（S-01 PRD §3.2） |
| D86 邮箱在设置页绑定 | ✅ 落实 | S-01 PRD §5.10（绑定/换绑、口令证明、唯一性、新用户一次引导）；S-01-account §5.4 邮箱卡三态 + 引导卡（关闭只记本机 `email.promptDismissed`，D97）；注册页不动（S-01 PRD §3.2）；AA §2.2.1.6；FL 注册用户菜单备注 |
| D87 后台脱敏显示 | ✅ 落实 | D-01 API DA-12 `emailMasked`（读出时 `maskEmail`、不落库、任何管理接口不返回完整地址、验证中候选不进管理面）；admin-page FX-025 邮箱列；S-01 PRD §7 `publicUser` 三字段不变、完整地址仅本人 /me；D-01 PRD FR-2 增量与验收第 11 条 |

## 专项要求核对（ask 指定）

| 要求 | 结论 | 依据 |
|------|------|------|
| 只有验证过的邮箱才能用于重置 | ✅ PASS | `email` 子文档存在 ⇔ 已验证（S-01 API §4.1 I15，无「未验证地址挂在账号上」状态）；PASSWORD-RESET-REQUEST 按 `email.address` 等值查号且明确「`emailPending` 的候选地址不参与查找——候选未确认前不属于账号」（S-01 API :827）；R23 设计说明 A6；隐私说明第五节「已验证邮箱收到的重置邮件」口径一致 |
| 防账号枚举与限流 | ✅ PASS | 统一口径：邮件自助请求对未命中/命中/投递异常一律同一句成功响应（D94/D19，S-01 API :831-837「响应差异只允许来自格式/可用性/限流，三者都与账号是否存在无关」）；完成接口对无效/过期/已用统一 400 `LINK_INVALID` 单句（D106 就地修订已同步 PRD §5.11 与 PageSpec FX-25）；双键限流 per-IP 10/h（EP-PROTECT-01 passwordResetRequest 行）+ per-归一化邮箱 5/h（EP-PROTECT-05，未命中也计数防探测）+ 发送验证邮件 per-账号 5/h；完成类接口与 A8 不限流（高熵令牌 256 位、只存哈希、单次）；已知探测面（换绑 409 `EMAIL_TAKEN`）如实单列待负责人定（S-01 PRD §13 G-1、R23 §9 第 2 项）——只列事实不给结论，符合口径 |
| 审计事件登记且不记令牌和邮箱全文 | ✅ PASS | 五新事件入 EP-AUDIT-01（23→28，实测）与 P-04 PRD §3.3 #21~#25（逐条必要性 + detail 白名单）；负面清单修订：重置/验证令牌（明文或哈希）入禁止清单、邮箱全文只允许脱敏形式（P-04 PRD §3.4）；写入器结构保障：`maskedAddress` 格式校验器 + `action` 校验器 + `channel` 取值域收窄（P-04 API §4.4.2、D107）；I19（S-01 API）与 A8/A9「明文链接只在签发响应出现一次、服务端不落日志」（D-01 API）；失败链接尝试不写事件（高熵无暴力面，D98，S-01 PRD §5.9 同句）；本人视图 5→8 类且 `password_reset_issued` 的 IP 按操作者非本人规则脱敏（P-04 PRD §5.5、P-04 API §4.4.4） |
| 三语齐全 | ✅ PASS（计数漂移记 W-1） | 四册 PageSpec 新增词条均给 zh-Hans/en/fr-CA 三列全文（password-recovery 23、S-01-account 24+3、admin-page 9+5+1、login 1——实测 grep）；R23 设计说明 §7 隐私说明修订稿三语全文 + §8 两封邮件 × 三语（主题+正文）；管理员手册验证步骤含三语验证点（§10.3 第 7 步语言与界面一致） |
| 无合规结论式措辞 | ✅ PASS | 「遵循/按 UOMDC 赛制」与「已合规/确保合规/符合 PIPL/GDPR/PIPEDA」两类禁用语对本轮 17 份文件 grep 零命中（退出码 1）；相关表述均为事实陈述 + 「不作也不暗示合规结论」「供负责人审定」（R23 §0/§7.1、P-04 PRD §1、S-01 PRD §5.13「技术事实，非法律意见」） |

## WARN 明细（非阻断，待用户确认后进入代码阶段）

| # | 发现 | 位置 | 影响 |
|---|------|------|------|
| W-1 | 词条计数漂移：password-recovery §5.3 词条表实测 **23** 键（`recovery.*`），其 §9 更新记录与 INDEX D4 记录均写 **22**；INDEX「三语词条共 63 条」按各组实测加总为 **66**（23+24+9+1+5+1+3） | password-recovery.md §9 v1.0 行；INDEX.md 阶段状态 D4 行 | 纯计数声明误差（`recovery.emailUnavailable` 疑为后来补入未同步计数）；词条本体三语齐全无缺漏，不涉及任何规格语义。建议按实测改两处数字（沿 R21 W-5 同一处置口径） |
| W-2 | 变更记录行数计数漂移：INDEX 文档清单与 D3 记录称 S-01 changelog「v1.2 共 11 行」，实测 **12** 行（D4 就地修订 D110 各增一行后未同步）；api-S-01-auth.md M5 自检称「§6 v1.2 共 8 行；v1.1 共 8 行」，实测分别 **9** 与 **9**；changelog 逐章对比表「§6 … v1.2 十一行」同类漂移 | INDEX.md 文档清单 S-01 变更摘要行；api-S-01-auth.md 模板符合性自检 M5；S-01 changelog 逐章对比表 | 同因（D110 加行）造成的计数陈旧；行本体齐全、逐章对比内容与实测一致。建议按实测更正三处数字 |
| W-3 | 悬空引用与草稿腔：S-01 API §3.4 错误码表「密码证明不正确」行的锚点写「计入按账号限流？否——见 §4.4 EMAIL-REQUEST-VERIFICATION **第 4 步注**」，但 §4.4 处理顺序没有该注（限流在第 5 步、口令证明在第 3 步，先于限流——「口令错误不消耗限额」的语义只能靠步骤顺序推断） | api-S-01-auth.md :192 | 语义可推断、无契约歧义，但引用落空且「？否——」为草稿句式。建议在 §4.4 第 3 或第 5 步补一句明注并改写该单元格 |
| W-4 | 行标签笔误：P-04 PRD §5.1【R23】新增情境行写作「**邮箱验证完成**经邮件链接（`password_reset_completed` channel=email 的操作者侧）」——所涉事件是口令重置完成而非邮箱验证（括注中的事件名与 IP 处理规则本身正确，P-04 API §4.1.4 同情境行标签正确） | P-04-audit-log.md §5.1 第二条【R23】行 | 表述级笔误，不改变 IP 策略本身。建议行首改为「经邮件链接完成重置（`password_reset_completed` channel=email 的操作者侧）」 |

四条均为表述/计数级，不涉及接口契约、路径、枚举、状态机、数据边界或用户裁定落实；修复均为点验个别行的文字级改动，无需重跑全量复查。

## INFO（不判级，仅注记）

| # | 注记 |
|---|------|
| I-1 | INDEX「11 篇交互文档」为**排除并行流水线产物 `guest/site-home/` 的计数口径**（R23 设计说明 §12 第 5 项已注明）；磁盘实有 12 份交互文档。口径已文档化，不判错；后续轮如并账需统一 |
| I-2 | S-01 PRD 文档头【R23】规划落点写 `src/ForgotPasswordPage.jsx`，D4 password-recovery 规划为 `src/PasswordRecoveryPage.jsx`/`src/ResetPasswordPage.jsx`（或单组件分支）——PRD 明示「前端路由与深链形态待 D4 定」，D4 为准；进入代码阶段以 password-recovery PageSpec 为准即可，PRD 文件名不必回改 |
| I-3 | `?token=` 经根路径 404 跳转的保真度在 password-recovery §5.2/§7 与 R23 设计说明 §9 第 9 项一致标注「实现前实测」——已按既定注记登记，无遗漏 |
| I-4 | P-04 PRD 文档头「上游依据 AA v1.2」等历史引用未随 AA v1.4 更新——属本轮未改动的历史部分，按 ask 口径不在检查范围，仅记录 |
| I-5 | doc-center 领域视图（应用域模块清单 +P-06、领域模型三个值对象）按约束本轮未再生成，需主会话处理——R23 设计说明 §12 第 2 项与 INDEX 各行均已登记，本报告确认该事项仍开放 |

## 汇总

**判定：WARN（无 CRITICAL，无阻断项）——G1-01~G1-11 增量口径全过；用户裁定 D83~D87 与五项专项要求全部落实；待确认 4 项 W-1~W-4 均为计数/表述级，用户确认或裁定修订后即可进入代码阶段。**

- 通过：11 项核心检查 + 5 项用户裁定 + 5 项专项要求
- CRITICAL 违规：0 项
- WARN：4 项（W-1 词条计数 22→23 与总数 63→66；W-2 变更记录行数三处 11/8→12/9；W-3 错误码表悬空引用「第 4 步注」；W-4 P-04 PRD §5.1 行标签「邮箱验证完成」应为「完成重置」）
- INFO：5 条（I-1~I-5）
- 约束复核：未提交、未推送；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`（`git diff` 零输出）；doc-center 领域视图未再生成（待主会话）；未访问线上站点。

## 用户确认记录

**2026-12-19 用户裁定（经复查意见传达）**：W-1~W-4 四条按「计数与表述级的问题全部修订」的口径处理（沿用站内公告轮 R21 Gate 1 的裁定先例），逐条修订后进入下一阶段；复查结果由复查员追加。

逐条处置落点：

| # | 修订 | 落点 |
|---|------|------|
| W-1 | 词条计数按实测更正：password-recovery §5.3 实测 23 键，其 §9 更新记录与 INDEX D4 记录、文档清单行的「22 条」改为 23；INDEX「三语词条共 63 条」按各组实测（recovery.* 23 + account.email.* 24 + admin.resetPassword.* 9（含列头 admin.email）+ auth.forgotPassword 1 + audit.event 5 + eventGroup.recovery 1 + audit.login 3）改为 66 | password-recovery PageSpec §9（就地修订行）；INDEX D4 顶注与文档清单 password-recovery 行 |
| W-2 | 变更记录行数按实测更正：S-01 changelog 结构化表 v1.2 实测 12 行（INDEX D3 顶注、D3 更新记录、文档清单三处「11 行」改为 12）；api-S-01-auth.md M5 自检改为「v1.2 共 10 行（含本修订行 W-2/W-3）；v1.1 共 9 行（含代码阶段修订 2 行）」；S-01 changelog 逐章对比 §6 行改「v1.1 九行 / v1.2 十行」 | api-S-01-auth.md §6/M5；S-01 changelog 逐章对比；INDEX 三处 |
| W-3 | 悬空引用消除：api-S-01-auth.md §4.4 EMAIL-REQUEST-VERIFICATION 第 3 步补明注（口令证明先于第 5 步限流执行、口令错误不消耗该账号的发送限额——以文档既有步骤顺序为准）；§3.4「密码证明不正确」行的落点注改为正常表述并指向第 3 步注，去掉「？否——」草稿句式 | api-S-01-auth.md §3.4、§4.4 |
| W-4 | 行标签更正：P-04 PRD §5.1【R23】行「邮箱验证完成经邮件链接」改为「经邮件链接完成重置」（该行讲 `password_reset_completed` channel=email） | P-04-audit-log.md §5.1 |

四条均为计数与表述级，修订不涉及接口契约、路径、枚举取值、状态机或数据边界；各修订文档的更新记录已同步登记（就地修订，版本号不变）。修订后未重跑全量复查——按裁定口径点验个别行即可，复查结果由复查员追加。

---

# 复查（第 2 轮）— W-1~W-4 修订后的完整复查

| 属性 | 值 |
|------|-----|
| 检查时间 | 2026-12-19 |
| 触发 | 用户裁定「计数与表述级的问题全部修订」后，复查员按 ask 约定**完整复查**（非只查 diff）：20 份本轮产物全文重读 + W-1~W-4 修订落点逐项核验 + G1-01~G1-11 增量口径全部重跑 |
| 判定 | **PASS——W-1~W-4 修订落点逐项核验全部落实；G1-01~G1-11 重跑全过；用户裁定 D83~D87 与五项专项要求复读维持全部落实；无 CRITICAL、无新增待确认项（新增 INFO 4 条，不判级）。R23 设计门控通过，可进入代码阶段**（沿 R21 Gate 1 第 3 轮终验同一口径） |

## R2-1 修订核验（W-1~W-4，逐条落点 + 本轮实测）

| # | 修订落点核验 | 本轮实测证据 |
|---|------------|-------------|
| W-1 | ✅ 全部落实 | password-recovery.md §9 :181 就地修订行在案（「Gate 1 复查修订（W-1，就地，版本号不变）：§5.3 词条表实测 23 键……按实测更正为 23」），initial 行 :182 同步改「23 条三语词条」；INDEX D4 顶注 :12 改「三语词条共 66 条（recovery.* 23、account.email.* 24、admin.resetPassword.* 9、auth.forgotPassword 1、audit.event 五新值 + eventGroup.recovery、audit.login 三新键；Gate 1 复查 W-1 按实测更正，原记 63/22）」；INDEX 文档清单 password-recovery 行 :91 改「23 条三语词条（Gate 1 复查 W-1 按实测更正）」。本轮重测七组词条：`recovery.*` **23**（grep）、`account.email.*` **24**（grep）、admin 册 resetPassword 组**9**（含列头 `admin.email`，全文读核对）、`auth.forgotPassword` **1**、`audit.event` 五新值 **5**、`audit.eventGroup.recovery` **1**、`audit.login` 三新键 **3**（grep）——加总 **66**，与顶注口径一致。残留注记见 I-6 |
| W-2 | ✅ 全部落实 | INDEX 三处「12 行」实测确认：:14（D3 顶注「v1.2 共 12 行；Gate 1 复查 W-2 按实测更正，原记 11」）、:67（文档清单 S-01 changelog 行「v1.2 共 12 行与逐章对比——行数经 Gate 1 复查 W-2 按实测更正」）、:139（更新记录 D3 行「v1.2 十二行（Gate 1 复查 W-2 按实测更正，原记十一行）」）。S-01 changelog 结构化表 v1.2 行数重测 = **12**（`grep -c '^| v1\.2 '`）；api-S-01-auth.md M5 自检 :1011 改「§6 v1.2 共 10 行（含复查修订 W-2/W-3 一行）；v1.1 共 9 行（含代码阶段修订 2 行）」，与 §6 重测（v1.2 = **10**、v1.1 = **9**）吻合；S-01 changelog 逐章对比 §6 行 :64 改「v1.1 九行（含代码阶段修订 2 行）｜v1.2 十行（含复查修订 W-2/W-3 一行）+ M 自检更新」，与实测一致 |
| W-3 | ✅ 全部落实 | api-S-01-auth.md §3.4 :192「密码证明不正确」行已改为正常表述——「EMAIL-REQUEST-VERIFICATION（口令证明先于限流执行，口令错误不消耗该账号的发送限额，见 §4.4 EMAIL-REQUEST-VERIFICATION 第 3 步注）」，全文 grep 无「？否——」残留；§4.4 :868 第 3 步明注在案：「【R23 复查注（W-3）】本步先于第 5 步的每账号限流执行：口令不正确在第 3 步即返回，不计入该账号的发送限额（限额只对走到第 5 步的请求计数）」；§6 :982 登记修订行在案。附带核对：设置页 `account.email.wrongPassword` 词条分支有已实现的分类先例承接——`src/utils/authFlow.js:174` 将裸 400 口令拒绝分类为 `kind:'wrongPassword'`（单测 `authFlow.test.js:194-198` 锁死 bare 400 → wrongPassword），`Password is incorrect` 无 code 与「按 code 分支」口径的衔接由该既有机制承接，无需服务端新增 code |
| W-4 | ✅ 全部落实 | P-04 PRD §5.1 :134 行标签已改「【R23】经邮件链接完成重置（`password_reset_completed` channel=email 的操作者侧）」；§6 :320 登记修订行在案（「【R23 复查修订（W-4，就地，版本号不变）】……」）；P-04 API §4.1.4 同情境行标签本就正确，无需改动 |

## R2-2 G1-01~G1-11 重跑结果（增量口径，全过）

机械重测（本会话实际运行的命令）：

1. **文档头版本**：19 份文件逐一提取（`grep -m1 '^| 版本 |'`，changelog 两册取「文档」行）——BA v1.3 / AA v1.4 / FL v1.4 / S-01 PRD v1.2 / D-01 PRD v1.2 / P-04 PRD v1.1 / R23 说明 v1.0 / S-01 API v1.2 / S-01 changelog v1.2 / D-01 API v1.2 / P-04 API v1.2 / P-04 changelog v1.2 / enum-pool v1.4 / common-enums v1.3 / select-pool v1.3 / password-recovery v1.0 / login v1.2 / S-01-account v1.1 / admin-page v1.4——与 INDEX 文档清单逐一吻合（admin-page v1.4 行由并行流水线在会话中同步，其 v1.4 段属 R21-W3 增量，不在本轮检查范围，见 I-9）。
2. **架构计数**：AA `#### 2.x.y` = **14** 模块、`##### 2.x.y.z` = **29** 子模块；FL 菜单行 = **31**（awk 第三列模块编码口径）——与 FL 首段「14/29、菜单 31」声明一致。
3. **EP-AUDIT-01 值行**：awk 区间行数 41，其中表值行 **28**（逐行目检：R20 20 值 + R21 公告 3 值 + R23 找回与邮箱 5 值，R23 五值在公告三值之后追加，顺序与 admin-page §4.8 词条表一致）。**口径更正注记**：第 1 轮报告引用的 `grep -c '^\| \`'` 命令存在 BRE 转义缺陷（GNU grep 把 `\|` 解释为「或」，模式退化为匹配一切行），本会话复跑该命令得 41（=区间总行数）而非值行数；本轮以「区间行数 + 值行数」两个口径重测并逐行目检确认 **28**，第 1 轮记录的结论（28 值）不变，仅其引用的命令文本有缺陷。
4. **五条新路径**：`/api/auth/password/request-reset`、`/api/auth/password/reset`、`/api/auth/email/request-verification`、`/api/auth/email/verify`、`/api/admin/password-reset/issue`——grep 实测全部三段式（S-01 §4.4 清单 :524-527 与 D-01 §4.4.1 :160）。
5. **决策编号**：R23 设计说明 `grep -o 'D8[3-9]|D9[0-9]|D10[0-9]|D11[0-2]'` sort -u 实测 **D83~D112 全集连续无断号**。
6. **禁令措辞**：严格禁令（遵循 UOMDC／按 UOMDC 赛制／已合规／确保合规／符合 PIPL／符合 GDPR／符合 PIPEDA／确保符合）对本轮文件目录级 grep **零命中（exit=1）**；「合规结论」字样仅命中三处**否定式免责声明**（P-04 PRD :23「不作也不暗示任何合规结论」、P-04 API :21「本文不作合规结论」、R23 §9 :598「不给合规结论」），属要求的措辞本身而非合规结论。
7. **占位符**：五份 API 侧文档（S-01 API、D-01 API、P-04 API、两 changelog）`{{` 计数全 **0**（M4 自检复核成立；R23 设计说明 §7 的 `{{VERSION}}` 等为设计内待填占位符，有填写责任表与安全缺省，不属残留）。
8. **代码锚点**：`git diff --stat -- server/lib/privacyNotices.js` 零输出 + `git status --porcelain` 该文件零输出——R23 §12 第 4 项「未改动」声明成立。

| 编号 | 检查项 | 结论 | 依据（本轮复读确认） |
|------|--------|------|---------------------|
| G1-01 | 架构文档与模块设计一致 | ✅ PASS | BA v1.3 §2.1.1.6/§2.1.1.7 + 架构树 :205-206 + 术语表 :263-264；AA v1.4 §2.2.1.6/§2.2.1.7、§2.4.6 P-06、分层表 :47、2.4 概述 :342、架构树 :423-424/440/450、D-01 功能说明 :330、概述 BA v1.3 引用 :11；FL v1.4 三新菜单（注册用户「邮箱绑定与验证」:135、管理员「密码重置链接签发」:207、访客「忘记密码」:276）+ 三视图 :340/:370-371/:394 + 用户治理邮箱脱敏注记 :225；实测 14/29/31 |
| G1-02 | PRD 覆盖业务场景与角色 | ✅ PASS | S-01 PRD §1/§2/§3（含 §3.1 四个【R23】功能点、§3.2 不做清单）/§5.10~§5.13/§6 第 5、6 项/§9 异常表/§13 缺口；D-01 PRD FR-8/FR-9/FR-7 两行/验收 10、11；P-04 PRD §3.3 #21~#25/§3.4/§5.1 两行/§5.5 扩围；R23 设计说明 §3.1 A1~A12 与 §9 九项 |
| G1-03 | API 设计完整 | ✅ PASS | 五端点 + STATUS `mailReady` 就地修订各自含路径、方法、请求体、逐步处理顺序、响应 JSON、错误码、限流、鉴权/门控、审计写入点、锚点与规划落点；错误码表扩 `EMAIL_FORMAT`/`LINK_INVALID`/`EMAIL_TAKEN`/`EMAIL_UNAVAILABLE`/`PASSWORD_REQUIRED`（复用）/投递失败 500（api-S-01-auth §3.4 :187-195）；A9 非 HTTP 单独成节（D-01 API :286-290）；`isMailReady()` 降级语义齐备（D110/D21） |
| G1-04 | 交互设计覆盖页面类型 | ✅ PASS | password-recovery v1.0 九章节结构完整（列表/详情两章整章裁剪且标注）；login §5.8 入口登记；S-01-account 含列表（登录记录卡）+ 表单（邮箱卡三态、引导卡、验证落地页）+ 路由（FX-186a/186b）；admin-page 含两台账列表 + 行操作 + §4.8 签发弹窗表单；无审批类页面（各册如实标注） |
| G1-05 | API 字段与交互规格字段对齐 | ✅ PASS | 逐字段对读维持成立：A1 `emailMasked` ↔ admin-page FX-025；ME `email`/`emailPending` ↔ S-01-account 邮箱卡三态与 `pendingSince`/`verifiedAt` 插值；A8 `resetLink`/`expiresIn` ↔ FX-32 结果弹窗；PASSWORD-RESET-REQUEST `{address,lng}` ↔ A02；PASSWORD-RESET-COMPLETE `{token,password}` ↔ A03；EMAIL-VERIFY 响应 `{email,action}` ↔ FX-20e `{{address}}`；错误码 `EMAIL_FORMAT`/`LINK_INVALID`/`EMAIL_TAKEN`/`PASSWORD_REQUIRED`/429/503/500 与三册错误分支一一对应；`wrongPassword` 分支沿 `authFlow.js:174` 已实现分类器（R2-1 W-3 附核） |
| G1-06 | 状态机定义完整 | ✅ PASS | 重置令牌与邮箱绑定两组状态图（S-01 PRD §6 第 5、6 项 = S-01 API §4.2）逐边一致；状态、触发条件、伴随动作（口令更新、销毁全部会话、清除 emailPending、候选保留、旧地址持续有效）在接口处理顺序中逐步对应 |
| G1-07 | 枚举统一且无冲突 | ✅ PASS | EP-IDENT-10/11 入池 enum-pool v1.4（:116-134）且注明与 EP-IDENT-06 的语义分立（:125「两套语义，不复用编号」）；EP-AUDIT-01 实测 28 值；SP-12 recovery 分组顺序与池一致（select-pool :129）；common-enums v1.3 消费矩阵 S-01/D-01/P-02/P-04 更新；API 引用枚举全部在池有定义，无重复登记 |
| G1-08 | 接口路径规范 | ✅ PASS | 五条新路径全部三段式（实测见上）；既有两段式路径豁免不变（api-path-rules）；`GATE_EXEMPT` 放行清单 +2 沿既有格式（S-01 API §3.5 :256-258） |
| G1-09 | 设计文档 changelog 已填写 | ✅ PASS | 全部修订文档更新记录含本轮行；W-1/W-2 修订后三处计数声明与实测一致（§6 v1.2=10/v1.1=9、changelog 结构化表 12、词条 23/66）；四条就地修订行（password-recovery §9、api-S-01-auth §6 :982、P-04 PRD §6 :320）与 S-01 PRD §5.11 D106 行均在案 |
| G1-10 | 状态索引（INDEX）模块状态已更新 | ✅ PASS | 阶段状态 D1~D4 四行均含 R23 增量记录；文档清单 19 项相关行版本实测吻合（含并行流水线同步行，见 I-9）；架构速览决策索引补 D83~D112 分段指引（:100）；门控记录 R23 行由本轮追加终验结果 |
| G1-11 | 跨阶段模型一致性 | ✅ PASS | BA 业务活动 ↔ AA 子模块 ↔ FL 菜单 ↔ PRD 规则 ↔ API 接口 ↔ PageSpec 页面链条对读成立；三个新领域对象（email/emailPending/passwordReset）在 S-01 PRD §7+第二部分与 S-01 API §4.1 两处分类与字段一致；PageSpec Action ↔ API 接口逐条对应（password-recovery A01~A04、S-01-account C01~C05、admin-page issuePasswordResetLink）；D-01 PRD FR-8 临时路径名 `users/:id/password-reset-link` 按约定移交 D3 已定为 `password-reset/issue`（维持第 1 轮口径） |

## R2-3 用户裁定 D83~D87 与五项专项要求重核

全文复读后维持第 1 轮结论，全部落实：

- **D83 两通道**：BA §2.1.1.7 / AA §2.2.1.7 / FL :207+:276 / D-01 FR-8 + A8/A9 / S-01 PRD §5.11 / password-recovery §5.1/§5.2 / admin-page §4.8——通道与完成侧跨模块衔接一致。
- **D84 隐私说明升版本**：R23 §7 三语修订稿 + §7.1 版本占位与既有门控复用；S-01 PRD §5.6 注记。
- **D85 占位符**：R23 §7.2 五项占位符含填写责任与时点 + 安全缺省（任一未填不配 SMTP）；§10.2 填写步骤；S-01 API §3.4 SMTP_* 配置表与降级行为。
- **D86 设置页绑定**：S-01 PRD §5.10；S-01-account §5.4 三态卡 + 引导卡（关闭只记本机 `email.promptDismissed`，enum-pool §4 :577）；注册页不动。
- **D87 后台脱敏**：D-01 API DA-12 + A1 语义注（:180「emailMasked 为 null 表示未绑定；有值表示已验证」）；admin-page FX-025；S-01 PRD §7 `publicUser` 不变。
- **仅验证邮箱可重置**：S-01 API I15（:318「子文档存在 ⇔ 已验证」）+ PASSWORD-RESET-REQUEST 第 5 步 :826「`emailPending` 的候选地址不参与查找」。
- **防枚举与限流**：统一成功响应 :831-837（「响应差异只允许来自格式/可用性/限流，三者都与账号是否存在无关」）；统一 400 `LINK_INVALID`（D106 合一口径在三处一致）；per-IP 10/h + per-邮箱 5/h + per-账号 5/h 入池（EP-PROTECT-01 :411、EP-PROTECT-05 :461-470，未命中也计数 :465）；探测面 G-1 如实单列待负责人定（S-01 PRD §13、R23 §9 第 2 项）。
- **审计不记令牌与邮箱全文**：五事件 detail 白名单（P-04 PRD §3.3 #21~#25）；负面清单 :105/:107（令牌入禁、邮箱全文只允许脱敏形式）；写入器校验器 `maskedAddress` 格式 + `action` EP-IDENT-11 + `channel` 取值域收窄（P-04 API §4.4.2 :322）；本人视图 8 类与 `password_reset_issued` IP 脱敏例外（§4.4.4 :411-412）。
- **三语齐全**：七组词条实测加总 66（R2-1 W-1）；R23 §7 隐私稿三语全文 + §8 两封邮件 × 三语（主题+正文）；页面词条表三列全文逐条在案。
- **无合规结论式措辞**：严格禁令零命中（R2-2 第 6 项）；相关表述均为事实陈述 + 负责人审定口径（R23 §0/§7.1、S-01 PRD §5.13「技术事实，非法律意见」）。

## R2-4 本轮新增 INFO 注记（不判级，不阻断）

| # | 注记 |
|---|------|
| I-6 | INDEX 历史行残留修订前计数：阶段状态 D4 行处置列（:29）仍含「22 词条」、更新记录 D4 完成行（:137）仍含「三语共 63 条新词条」。按既定处置口径，W-1 的修订点清单为「password-recovery §9 + INDEX D4 顶注 + 文档清单行」三处，均已修订；这两处属追加式历史记录行，沿 R21 W-5 同一惯例保留发现原文，更正值与「原记 63/22」注记在同文件顶注/处置记录/文档清单可查。后续轮如并账可顺手对齐，非本轮义务，不判 W |
| I-7 | P-04 API §4.4.4 :411 脱敏例外行内引「（D107）」——该规则的裁定出处是 **D98**（D107 为写入器校验器与 `maskEmail` 助手决策）；规则本体在 P-04 PRD §5.5、R23 §6 与本文件 §6 变更行（:521）均正确归属 D98。引用级误差，不影响规则语义与契约 |
| I-8 | password-recovery A01（页面挂载 `GET /api/auth/status`）与 D110 选 STATUS 的理由「AuthContext 启动时本就拉取」存在机制表述二义——页面自行拉取与 context 复用消费同一端点同一字段、结果一致（STATUS 不限流）；S-01-account C01 明确走 context 复用。实现时二选一即可，非契约问题 |
| I-9 | 共享文件并发编辑提示：本复查会话期间 INDEX 被并行流水线（R21）再次写入——实测：会话前段 grep 到文档清单 admin-page 行为 v1.3，全量复读时该行已是 v1.4 并含【R21-W3】段，P-05 PRD/API 两行同步升 v1.1，R21 gate1/gate2 行更新为终验结果。admin-page v1.4 段与 P-05 v1.1 增量属 R21 流水线产物，按 ask 口径不在本轮检查范围；本轮对 INDEX 只追加 R23 相关行，未触碰并行流水线内容 |

## R2-5 汇总

**判定：PASS——第 1 轮 W-1~W-4 全部修订并核验落实；G1-01~G1-11 增量口径重跑全过；用户裁定 D83~D87 与五项专项要求全部维持落实；新增仅 4 条 INFO（I-6~I-9），无待确认项。R23「忘记密码」设计门控通过，可进入代码阶段。**

- 修订核验：4/4 落实（W-1~W-4）
- 核心检查重跑：11/11 通过（G1-01~G1-11）
- 用户裁定：5/5 落实；专项要求：5/5 通过
- CRITICAL 违规：0 项；新增 WARN：0 项；新增 INFO：4 条（I-6~I-9）
- 约束复核：未提交、未推送；未触碰 `.claude/`、`.zcode/`、`site/`、`profiles/debate-timer/doc-center.json`、`server/lib/privacyNotices.js`（`git diff` 零输出）、`src/` 与 `server/`；未访问线上站点；doc-center 领域视图未再生成（第 1 轮 I-5 事项仍开放，待主会话处理）
- 方法论更正注记：第 1 轮 EP-AUDIT-01 计数命令的 BRE 转义缺陷已在本轮 R2-2 第 3 项说明并修正口径，结论（28 值）不变
