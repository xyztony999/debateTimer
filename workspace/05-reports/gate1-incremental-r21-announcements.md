# Gate 1 验证报告 — 设计→代码门控（增量轮 R21「站内公告」）

**模块**：P-05 站内公告（P-05-01 公告发布与管理、P-05-02 公告横幅展示）+ 受影响既有模块（P-04、SP-12、四个宿主页族）
**检查时间**：2026-12-19
**检查口径**：增量轮——只检查本轮新增或修订的内容（以 `git diff` + 未跟踪文件为准），历史文档中本轮未改动的部分不在检查范围
**检查项编号源**：`.claude/rules/engine-rules.md` §二（G1-01~G1-11），唯一编号源
**Profile 绑定**：debate-timer（react-vite-web）——读 `.claude/settings.json` 确认 `ACTIVE_PROFILE=debate-timer`、`ACTIVE_STACKS=react-vite-web`

## 检查范围（实测确认）

本轮改动的产物（`git diff --stat` 14 文件 + 未跟踪 4 路径，2026-12-19 实测）：

| 层 | 产物 | 变更 |
|----|------|------|
| D1 架构 | business-arch.md v1.2（零变更登记）、application-arch.md v1.3（§2.4.5 P-05 新增、架构树、更新记录）、function-list.md v1.3（3 个菜单项、3 处功能视图树、计数）、INDEX.md | 修改/新增 |
| D2 PRD | P-05-announcement.md v1.0（新增）、P-04-audit-log.md §3.3 注记 | 新增/1 处注记 |
| D3 接口 | api-P-05-announcement.md v1.0（新增）、P-04-audit/changelog.md v1.1（新建）、api-P-04-audit.md v1.1（§3.4/§4.1.6/§6）、enum-pool.md v1.3（§3.7 扩值、§3.8 新增、§4、§5）、common-enums.md v1.2、select-pool.md v1.2（SP-12） | 新增/扩值 |
| D4 交互 | announcement-banner.md v1.0（新增，新分组 global/）、admin-page.md v1.2（§4.7 公告管理卡等）、timer-console.md v1.2（§2.5）、S-02-configurations.md v1.2（§5.13）、S-04-matchlogs.md v1.1（§4.0） | 新增/登记挂载位 |

R20 设计说明的状态行回填（已发版事实）不在本轮产物清单内，未作检查项。

## 执行的检查与命令（全部本会话实际运行）

| # | 检查 | 命令 / 方法 | 结果 |
|---|------|------------|------|
| 1 | 增量范围确认 | `git diff --stat -- workspace/00-architecture/ workspace/01-solution/ workspace/02-detailed/ workspace/INDEX.md`；`git status --porcelain -- workspace/ \| grep "^??"` | 14 文件改动 + 4 未跟踪路径，与产物清单一致 |
| 2 | UOMDC 定位表述扫描 | `grep -rn "UOMDC" <13 份产物文件>` | 命中 4 处均为既有行（FL「UOMDC/BP/奥瑞冈」预置样例列举、select-pool `uomdc-standard.json`）或 INDEX 自检记录本身；本轮新增内容零「遵循/按 UOMDC 赛制」类表述 |
| 3 | EP-AUDIT-01 取值计数 | `awk '/#### EP-AUDIT-01/,/#### EP-AUDIT-02/' enum-pool.md \| grep -cE '^\| \`[a-z_]+\`'` | **23** ✅（与五份文档声明的 20→23 一致） |
| 4 | AA 模块/子模块计数 | `grep -cE "^#### 2\.[0-9]+\.[0-9]+ "` / `grep -cE "^##### 2\.[0-9]+\.[0-9]+\.[0-9]+" application-arch.md` | **13 / 27** ✅（与 AA/FL/INDEX 声明一致） |
| 5 | FL 菜单计数 | 第 2 部分菜单行按第三列模块编码计数 | **28** ✅（与「25→28」声明一致） |
| 6 | admin.announce* 词条计数 | `grep -oE '\`admin\.announce[A-Za-z]*\`' admin-page.md \| sort -u \| wc -l` | **26**（INDEX 更新记录称 27——W-5） |
| 7 | authGates.js 锚点 | `grep -n GATE_EXEMPT server/lib/authGates.js` + `sed -n '37,54p'` | `GATE_EXEMPT` 定义于 **39** 行，数组至 54 行；PRD 引用 39-54 准确，API DA-4 引用 37-54 多含 2 行注释（W-6）；公告接口不在豁免清单内 ✅ |
| 8 | auditLog.js 锚点 | `grep -n` + `sed -n '44,70p'`、`sed -n '237,245p'` | `FIELD_VALIDATORS`=44、`AUDIT_DETAIL_KEYS`=73、`recordAudit`=237 ✅（PRD §5.6 三处引用准确）；既有校验器含 `isCount`（recoveryCodeCount/remaining/deleted/anonymized），P-05 API §4.4.8 `textLength: isCount` 引用成立 ✅ |
| 9 | 前端先例锚点 | `sed -n '23,33p' src/components/PwaBits.jsx`；`sed -n '20,30p' src/App.jsx`；`sed -n '18,32p' src/services/apiClient.js` | PwaBits.jsx:23-33 OfflineBanner 定义、28 行 `role="status"` ✅；App.jsx:26 `<OfflineBanner />` 挂载于 `<div className="App">` 内 Routes 之前 ✅；apiClient.js:21 响应拦截器 ✅ |
| 10 | AppBar 渲染归属 | `grep -rn "AppBar" src/TimerControlPage.jsx src/DebateSetting.jsx src/RecordsPage.jsx src/RecordDetailPage.jsx src/AdminPage.jsx src/App.jsx` | 四页族 AppBar 均为**页面组件内部**渲染（TimerControlPage.jsx:388、DebateSetting.jsx:656、RecordsPage.jsx:74、AdminPage.jsx:165）；App.jsx 不渲染 AppBar → App 根单实例横幅 DOM 必在 AppBar 之上（W-1 证据） |
| 11 | 路径规范核对 | 通读 api-path-rules.md（v1.0）全文 | 五接口 `/api/announce/announcement/<op>` 三段式 ✅（见 I-1 口径注记） |
| 12 | PRD §6 残留检查 | `grep -n "新 _id\|更换 _id\|'current'" P-05-announcement.md` | §6 两处残留 D3 修订前「新 _id」表述（W-2 证据；修订同步清单确实未含 §6） |

## 逐项结论（G1-01~G1-11）

| 编号 | 检查项 | 结论 | 依据（本轮增量内容） |
|------|--------|------|---------------------|
| G1-01 | 架构文档与模块设计一致 | ✅ 过 | AA v1.3 §2.4.5 P-05（2.4.5.1 仅管理员写侧、2.4.5.2 三类登录用户读侧）与 PRD 属性表/角色表、API 头部、PageSpec 模块编码（P-05-02）互指一致；FL 三章（2.1.3.1/2.2.2.2/2.3.3.2）与 PRD §3.3 对照表、banner §5 挂载登记一致；AA 13/27、FL 28 实测吻合；架构树同步；BA v1.2 零变更登记理由充分（系统级内容机制不入业务架构，沿 R20 P-04 先例，D68/D69） |
| G1-02 | PRD 覆盖所有业务场景和角色 | ✅ 过 | 五类用户全覆盖：管理员（发布/修改/撤下/自动下线）、计时操作员/注册用户（查看/关闭）、访客/大屏观众（显式排除，§2/§5.4）；功能范围做什么（§3.1 九项）/不做什么（§3.2 十条）；异常降级 §9 六场景（含两管理员并发、localStorage 不可用、读取失败静默）；PRD 第三部分自检 G1~G5 5/5、T1/T1a/T2/T8/T9 全过、T3~T7 声明不适用，与正文核实相符 |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | ✅ 过 | 五接口（ANN-CURRENT/DETAIL/PUBLISH/UPDATE/WITHDRAW）均有方法/路径/鉴权/用户类型（§4.4.1）；请求体、字段校验（§4.4.2）、逐接口响应示例与错误（§4.4.3~§4.4.7）；错误码语义表全量 11 行（§3.4，含 400/401/403/404/409/500 与 GATE_REQUIRED）；不变量 INV-1~7；M4 自检无占位符 |
| G1-04 | 交互设计覆盖所有页面类型 | ✅ 过（含 W-1/W-3） | 本轮新增形态为全局组件（非路由页），banner §1.4/§9 裁剪声明 + §8.0 七项替代确认表完整；admin-page 新增卡内表单（四字段+校验+busy 禁用+三态）与动作按钮；无新增列表/详情/审批页，相关声明不适用；四个宿主页族挂载点登记齐备并与各宿主页册互指一致。横幅位置规格内部矛盾记 W-1，发布按钮可见性表述含糊记 W-3 |
| G1-05 | API 字段与交互规格字段对齐 | ✅ 过（含 W-3/W-4） | 表单四字段 text/link/level/offlineAt 与 API §4.4.2 校验规则逐条一致（admin-page M5 自检亦声明并经对读核实）；展示区字段 status/level/text/link/publishedAt/updatedAt/offlineAt/autoOfflinePassed 与 ANN-DETAIL 响应一一对应；banner §6 消费字段 revision/text/link/level/publishedAt 与 ANN-CURRENT 响应投影（§4.4.3 明确不返回 updatedAt/status/withdrawnAt/offlineAt）一致；PRD §7「用户端不返回」清单与之一致。词条键与字段语义一致（announceStatusLive=active 等） |
| G1-06 | 状态机定义完整 | ✅ 过（含 W-2） | 状态二值（active/withdrawn，EP-ANN-02 入池）+ 读取时派生的「已自动下线」（PRD §5.2 与 API §4.1.4 两处定位一致：不落库）；流转（发布替换/撤下/无重新上线）与触发条件齐备；API INV-5（withdrawn ↔ withdrawnAt 非 null）、INV-2（revision 单调）补强。PRD §6 状态图残留旧「新 _id」表述记 W-2 |
| G1-07 | 枚举统一无冲突 | ✅ 过 | EP-ANN-01（normal/important）、EP-ANN-02（active/withdrawn）入池 enum-pool §3.8【R21】，API §3.4 引用不重定义；EP-AUDIT-01 扩值 23（实测 §3.7 计数吻合，announce_* 三行），P-04 API §3.4/§4.1.6、P-04 changelog、common-enums §3/§4、select-pool SP-12 announce 分组五处一致；`announce.dismissedRevision` 登记于 enum-pool §4 常量池；common-enums 明确 EP-ANN-01/02 为单模块枚举不入 §3（消费矩阵 P-05 行对应）；无重复定义、无未登记引用 |
| G1-08 | 接口路径规范 | ✅ 过（含 I-1） | 五接口均为三段式 `/api/announce/announcement/<current\|detail\|publish\|update\|withdraw>`，符合 api-path-rules.md §2 第 2 条（新增接口三段式）；状态词 current 沿 `/api/privacy/notices/current` 现网先例（authGates.js:42 实证该先例存在）；既有路径零变更。I-1 为存量口径注记，非本轮引入 |
| G1-09 | 设计文档 changelog 已填写 | ✅ 过 | 12 份改动文档更新记录全部含本轮行（BA/AA/FL、P-05 PRD 双行含 D3 就地修订行、P-05 API §6、P-04 API §6 v1.1 行、P-04 PRD、enum-pool/common-enums/select-pool、admin-page/timer-console/S-02/S-04/banner）；P-04-audit/changelog.md 新建为结构化变更摘要（版本行、逐章对比、衔接表、变更类型词汇表、版本号规则） |
| G1-10 | 状态索引模块状态已更新 | ✅ 过（含 W-5） | INDEX 阶段状态注记（R21 D1~D4 概述）、阶段状态表四行产物版本、文档清单 18 项版本逐一与文件头比对吻合（BA v1.2/AA v1.3/FL v1.3/P-05 PRD v1.0/P-04 PRD v1.0/P-04 API v1.1/P-04 changelog v1.1/P-05 API v1.0/enum-pool v1.3/common-enums v1.2/select-pool v1.2/admin-page v1.2/timer-console v1.2/S-02 v1.2/S-04 v1.1/banner v1.0/R20 v1.3）、架构速览决策编号序列 D66~D82 无断号、D2/D3/D4 计数（13+1、13 模块 17 文档、10 篇）实测相符；本轮更新记录有一条词条计数偏差（W-5）；gate1 R21 行由本次检查补录 |
| G1-11 | 跨阶段模型一致性 | ✅ 过（含 W-1/W-2） | API 领域对象总览（公告聚合根/关闭记录/审计事件）↔ PRD 第二部分领域模型一致（聚合根判定 A1~A4 有据）；PRD §8 I/O 表 ↔ API §4.4 逐接口一致（404/409/幂等 withdrawn:false/派生 autoOfflinePassed）；PageSpec Action ↔ API 接口：admin-page 四 Action（getAnnouncement/publishAnnouncement/updateAnnouncement/withdrawAnnouncement）↔ ANN-DETAIL/PUBLISH/UPDATE/WITHDRAW，banner B01 ↔ ANN-CURRENT、B02 无接口已声明，FX-137/M2 自检同步；横幅挂载位置跨文档矛盾记 W-1，PRD §6 旧表述记 W-2 |

## WARN 明细（非阻断，待用户确认后进入代码阶段）

| # | 编号归属 | 发现 | 证据 | 建议处置 |
|---|---------|------|------|---------|
| W-1 | G1-04/G1-11 | 横幅挂载位置规格**内部矛盾**：banner §4.1 写「各白名单页面内容区顶部（AppBar 之下、页面第一个区块之上）」，§5 的 S-02 行「AppBar 之下」、S-04 行「AppBar 之下」、admin 行「页面级提示条之下」；而 §5 的 timer-console 行「AppBar 之上」与 timer-console §2.5「AppBar 区域之上」相反。且实现形态上 App 根单实例挂载（AB-3，`App.jsx:26` OfflineBanner 同位）的横幅 DOM 必在所有页面 AppBar **之上**——四页族 AppBar 均为页面组件内部渲染（TimerControlPage.jsx:388、DebateSetting.jsx:656、RecordsPage.jsx:74、AdminPage.jsx:165），App.jsx 不渲染 AppBar | banner §4.1/§5、timer-console §2.5；App.jsx:20-30 与各页 AppBar grep 实证 | 统一为「App 根挂载、白名单页面 AppBar 之上」或改为宿主页留槽；修 banner §4.1 与 §5 三行（S-02/S-04/admin）的位置描述，timer-console 行可保留 |
| W-2 | G1-06/G1-11 | P-05 PRD §6 状态图残留 D3 就地修订前的旧机制表述：状态图尾注「生效中(新 _id)」（PRD:157）与流转说明「需要再上就发新公告（同时更换 `_id`，语义正确）」（PRD:162），与 §5.1/§7 固定 `_id='current'` + revision 计数（PRD:82、171）矛盾；PRD 更新记录的 D3 修订同步清单（§3.1/§4/§5.1/§5.3/§7/§8/§9/§13）确实未含 §6 | PRD:157、162、82、171、309（修订行） | 就地修订 §6 两处：状态图尾注改「生效中(revision+1)」、流转说明去「更换 _id」；同步清单补 §6 |
| W-3 | G1-04/G1-05 | admin-page §4.7「发布公告」按钮可见性表述含糊且自相矛盾：按钮行写「当前无公告，或状态为已撤下/已自动下线以外场景不存在——即「无公告」时唯一动作」，但同节状态行写「界面在已撤下态本就只给『发布公告』」（支持已撤下可见），而已自动下线公告 `status==='active'` 时「保存修改」亦可见（与「唯一动作」冲突）。接口语义（ANN-UPDATE 对已撤下返回 409、需走发布）要求已撤下态必须能发布 | admin-page §4.7 动作按钮表与状态表；API §4.4.6/§4.4.7 | 明确可见性矩阵：无公告→仅发布；已撤下→仅发布；active（含已自动下线）→保存修改+撤下（是否同时给发布由设计定夺并写清） |
| W-4 | G1-05 | admin-page §4.7 时间行词条 `admin.announceTimes` 为固定三段句式「发布于 {{published}} · 修改于 {{updated}} · 自动下线 {{offline}}」，但同节声明「最后修改与发布同时则省略、无自动下线则省略」——固定三段句无法表达段省略，缺少省略态的词条或拼接规则 | admin-page §4.7 展示区时间行 + 词条表 | 补省略态词条（或声明前端按段拼接、词条只存段文案），实现前定稿 |
| W-5 | G1-10 | INDEX 更新记录（行 122）称「admin.announce* 三语词条 27 键」，admin-page §4.7 词条表实测 `admin.announce*` 前缀 **26** 键（另有 audit.event.announce_* 3 键、audit.eventGroup.announce 1 键） | `grep -oE ... \| sort -u \| wc -l` = 26；INDEX:122 | INDEX 记录改 26（或注明口径） |
| W-6 | G1-05（轻） | `authGates.js` 行号引用两处口径不一：PRD §5.7 引 `server/lib/authGates.js:39-54`（实测准确），P-05 API DA-4 引 `:37-54`（多含 2 行前置注释）。语义同指 | authGates.js:37-54 实测；PRD:148、API:37 | API DA-4 统一为 39-54 |

## INFO（不判级，仅注记）

- **I-1**（G1-08）：api-path-rules.md §2 第 2 条字面为「操作用动词」，而 `current` 为状态词——该字面差是 R20 遗留口径（`/api/privacy/notices/current` 已上线并过 R20 门控），R21 沿先例不引入新问题；规则文件本轮未修订，不在本轮范围。
- **I-2**：doc-center 领域视图本轮按约束未再生成、未触碰 `doc-center.json`（AA 更新记录与 INDEX 已注明需主会话处理）；本次检查亦未运行 engine-cli doccenter。
- **I-3**：约束项核对——未改 `server/lib/privacyNotices.js`（git status 未列）；公告不新增个人数据（D73：不关联账号、关闭只记本机、审计记概要不抄正文与链接值，PRD §3.2/§5.6 实读核实）；产物用户可见文案直白无感叹号/emoji（admin-page §4.7 与 banner §7 词条表逐条目验）。

## 汇总

| 检查块 | 结果 |
|--------|------|
| PRD 就绪（对应 G1-02，含 G1~G5/T/N 自检复核） | PASS |
| API 文档完整性（对应 G1-03/G1-07/G1-08，M1~M5 抽验） | PASS |
| 前后端契约一致性（对应 G1-05/G1-11，含 PageSpec Action ↔ 接口对读） | PASS（W-1/W-3/W-4 为表述级） |
| 架构一致与索引（G1-01/G1-10） | PASS（W-5 为记录级） |
| changelog（G1-09） | PASS |

**判定**：**WARN**（无 CRITICAL 阻断项）

- G1-01~G1-11 核心检查全部通过；6 项 WARN（W-1~W-6）均为表述/规格澄清级，不涉及接口契约、枚举、路径或数据边界。
- 按门控判定语义：WARN → 列出待确认项，用户确认后可继续进入代码阶段；确认记录写入本报告附录。
- 上一轮对照：R20 Gate 1 为 WARN→已处置（2026-11-24）；R14 计时延迟轮为 PASS。

## 用户确认记录（2026-12-19）

用户裁定：**Gate 1 的 6 条 WARN 全部修订后再进入代码阶段；其中 W-3 采用「发布始终可见」规则。** 逐条修订已于同日完成，落点如下（各文档更新记录均已登记；六份文档均为未实现设计稿，按各文档现有写法就地修订、版本号不变）：

| # | 裁定与修订 | 修订落点 |
|---|-----------|---------|
| W-1 | 横幅位置统一为「App 根单实例挂载、白名单页面 AppBar 之上」 | banner §4.1（改写并补 AppBar 渲染归属依据：`TimerControlPage.jsx:388`、`DebateSetting.jsx:656`、`RecordsPage.jsx:74`、`AdminPage.jsx:165`，`App.jsx` 不渲染 AppBar）、§5 挂载登记表 S-02/S-04/admin 三行、AB-3；宿主页册 S-02 §5.13、S-04 §4.0 位置句同步；timer-console 行本为「AppBar 之上」，未动 |
| W-2 | PRD §6 同步 revision 机制 | P-05 PRD §6：状态图尾注「生效中(新 _id)」→「生效中(revision+1)」、流转说明去「同时更换 `_id`」（发布替换后仍是同一条记录、`revision` 加 1）；D3 就地修订同步清单补 §6 |
| W-3 | 后台按钮可见性两条规则（「发布始终可见」） | admin-page §4.7：规则一「发布公告」恒显（发布即替换当前公告）；规则二「保存修改/撤下」仅在公告正在展示时（`status === 'active'` 且 `autoOfflinePassed !== true`）；已自动下线态接口仍可修改（ANN-UPDATE 语义不变，对已撤下仍 409）但界面不提供入口，重新上线用发布；状态表、§8.0、自检记录同步 |
| W-4 | 时间行按段拼接 | admin-page §4.7：`admin.announceTimes` 固定三段句删除，改为三键 `admin.announceTimePublished` / `admin.announceTimeUpdated` / `admin.announceTimeOffline`；省略段不出（`updatedAt === publishedAt` 不出修改段、`offlineAt` 空不出自动下线段）、两段以上以「 · 」连接 |
| W-5 | 词条计数实测更正 | 修订后实测：`admin.announce*` 词条表 **28** 键（修订前 26，本轮 +3 时间键 −1 `announceTimes`）；`audit.event.announce_*` 3 键与 `audit.eventGroup.announce` 1 键为另一口径，分别记账。INDEX 更新记录与 D4 概述已按 28 更正 |
| W-6 | DA-4 引用行号统一 | P-05 API §1.3 DA-4：`authGates.js:37-54` → `39-54`（37-38 为注释，GATE_EXEMPT 定义在 39-54；与 PRD §5.7 口径一致） |

修订涉及的文档：announcement-banner v1.0、admin-page v1.2、S-02-configurations v1.2、S-04-matchlogs v1.1（以上就地修订）、P-05 PRD v1.0（就地修订）、P-05 API v1.0（就地修订）、INDEX.md（文档清单注记、词条计数更正、更新记录新增本条）。

---

# 复查（第 2 轮）— 设计产物修订后的完整复查

**复查时间**：2026-12-19
**复查口径**：完整复查——六条 WARN 修订落点逐项核验 + G1-01~G1-11 在增量范围内全部重跑（历史文档中本轮未改动的部分仍不在范围）
**Profile 绑定**：debate-timer（react-vite-web）——复查会话重读 `.claude/settings.json` 确认 `ACTIVE_PROFILE=debate-timer`、`ACTIVE_STACKS=react-vite-web`

## 一、六条 WARN 修订落点核验（全部落实）

| # | 裁定 | 核验结论 | 证据（本会话实读/实测） |
|---|------|---------|----------------------|
| W-1 | 横幅位置统一「App 根单实例挂载、白名单页面 AppBar 之上」 | ✅ 落实 | banner §4.1（banner:65，改写并补四页族 AppBar 渲染归属依据）、§5 挂载登记表四行全部「AppBar 之上」（banner:77-80，S-02/S-04/admin 三行已改、timer-console 行保持）、AB-3 补依据（banner:123）；宿主页册同步：S-02 §5.13、S-04 §4.0 位置句均改「AppBar 之上（App 根单实例挂载，Gate 1 W-1 统一…）」（git diff 实测变更行），timer-console §2.5「AppBar 区域之上」（timer-console:125）本就一致；`git diff` 证实三册除文档头/登记节/更新记录外零变更 |
| W-2 | PRD §6 同步 revision 机制 | ✅ 落实 | PRD:157 状态图尾注已改「生效中(revision+1)」；PRD:162 流转说明已无「更换 _id」，改「发布替换后仍是同一条记录（`_id='current'` 不变），`revision` 加 1」；PRD:309 D3 就地修订同步清单已补 §6（现为 §3.1/§4/§5.1/§5.3/§6/§7/§8/§9/§13）；更新记录 PRD:310 登记本条 |
| W-3 | 按钮可见性两条规则（「发布始终可见」） | ✅ 落实 | admin-page §4.7 规则一「发布公告」恒显（admin-page:272、277）、规则二「保存修改/撤下」仅 `status === 'active'` 且 `autoOfflinePassed !== true`（admin-page:273、278-279）；入口裁定说明已自动下线接口可改但界面无入口（admin-page:281）；状态表「修改已撤下公告」行同步（admin-page:290）；§8.0 确认项 4 同步（admin-page:390）；自检记录同步（admin-page:442）；更新记录登记（admin-page:428）。与 API 语义对读一致（ANN-UPDATE 对已撤下 409：API:332、335；ANN-PUBLISH 发布即替换：API:322-323） |
| W-4 | 时间行改按段拼接三键 | ✅ 落实 | admin-page:259 时间行改为三键 `admin.announceTimePublished/Updated/Offline`（省略段不出、多段「 · 」连接），词条表三行齐（admin-page:325-327）；`grep -n announceTimes` 实测 `admin.announceTimes` 在正文词条表中已不存在，仅存于更新记录描述删除动作的行（admin-page:428）——符合预期 |
| W-5 | 词条计数实测更正为 28 | ✅ 落实 | 本会话重跑 `grep -oE '`admin\.announce[A-Za-z]*`' admin-page.md \| sort -u \| wc -l` = **29**，其中 `admin.announceTimes` 为更新记录里的历史引用，词条表（§4.7，admin-page:300-327）实测 **28** 键，与 INDEX 更正后的口径一致（INDEX:123「修订后 **28**」、INDEX:125 D4 行同步）；`audit.event.announce_*` 3 键、`audit.eventGroup.announce` 1 键分列记账未混入 |
| W-6 | DA-4 行号统一 39-54 | ✅ 落实 | API:37 DA-4 已引 `server/lib/authGates.js:39-54`；本会话 `sed -n '37,56p' server/lib/authGates.js` 实测 37-38 为注释、`GATE_EXEMPT` 定义于 39、数组至 54 行，引用准确；API 更新记录登记（API:425） |

六份修订文档（banner/admin-page/S-02/S-04/P-05 PRD/P-05 API）的更新记录均含本轮修订行，版本号保持不变，与「六份均为未实现设计稿就地修订」的处置声明一致。

## 二、G1-01~G1-11 完整重跑（增量口径，全部本会话实测）

| 编号 | 检查项 | 结论 | 依据（本会话实测） |
|------|--------|------|------------------|
| G1-01 | 架构文档与模块设计一致 | ✅ 过 | AA §2.4.5（AA:351-369，写侧 2.4.5.1 仅管理员/读侧 2.4.5.2 三类登录用户）↔ PRD §2/§3.3、API 头部、admin-page FX-001、banner 头部模块编码互指一致；`grep -cE` 实测 AA 模块 **13**/子模块 **27**，与 FL 首段（FL:11）、INDEX（INDEX:18）声明一致；架构树 P-05 两子模块同步（AA:418-420）；BA v1.2 零变更登记（BA 更新记录，D69 沿 R20 P-04 先例）理由充分。INFO 注记 I-5：AA:11 仍引「business-arch.md v1.1」，BA 现为 v1.2（零变更，内容相同，无事实错误） |
| G1-02 | PRD 覆盖所有业务场景和角色 | ✅ 过 | PRD 全文重读：五类角色（§2，访客/大屏观众显式排除）、做什么九项（§3.1）/不做什么十条（§3.2）、异常降级六场景（§9）、T1/T1a/T2/T8/T9 适用、T3~T7 声明不适用（§12）——本轮修订未触及这些结构 |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | ✅ 过 | API 全文重读：五接口（§4.4.1）方法/路径/鉴权/用户类型齐；校验规则（§4.4.2）、逐接口响应与错误（§4.4.3~§4.4.7）、错误码语义表全量 11 行（§3.4）；不变量 INV-1~7（§4.1.3）；M4 无占位符 |
| G1-04 | 交互设计覆盖所有页面类型 | ✅ 过 | 本轮新增为全局组件形态（非路由页），banner §1.4/§9 裁剪声明 + §8.0 七项替代确认表完整；admin §4.7 卡内表单四字段+校验+busy 禁用+三态；四个宿主页族挂载登记齐备且 W-1 修订后位置表述四方一致（banner §4.1/§5 ↔ timer-console §2.5 ↔ S-02 §5.13 ↔ S-04 §4.0）。INFO 注记 I-4：admin-page:294 称「位置注记在 §4.7 头部」，实际位置注记在文档头属性表（admin-page:10），§4.7 节首无显式位置句——交叉引用小偏差，无歧义 |
| G1-05 | API 字段与交互规格字段对齐 | ✅ 过 | 表单四字段 text/link/level/offlineAt 与 API §4.4.2 逐条一致（trim/`.length`≤500/http(s)/未来时刻/显式 null 清除，admin-page:265-268）；展示区字段与 ANN-DETAIL（API:296-313）一致；banner §6 消费字段 revision/text/link/level/publishedAt 与 ANN-CURRENT 投影（API:268-284，明确不返回 updatedAt/status/withdrawnAt/offlineAt）一致；时间行三键省略规则（admin-page:259）与 API 字段语义（发布时 updatedAt=publishedAt：API:155）可表达 |
| G1-06 | 状态机定义完整 | ✅ 过（含 W-7/W-8 新发现） | 状态二值（EP-ANN-02）+ 派生「已自动下线」（PRD §5.2/API §4.1.4 两处定位一致：不落库）；流转与触发齐备（PRD §6 修订后/API §4.2）；INV-5（withdrawn ↔ withdrawnAt 非 null）、INV-2（revision 单调）补强。**新发现两处 D3 修订残留见 W-7/W-8**（表述级） |
| G1-07 | 枚举统一无冲突 | ✅ 过 | `awk '/#### EP-AUDIT-01/,/#### EP-AUDIT-02/' enum-pool.md \| grep -cE` 实测 **23** 值 ✅；EP-ANN-01（normal/important）、EP-ANN-02（active/withdrawn）入池 §3.8（enum-pool:510-527），API §3.4（API:133-135）引用不重定义；announce_* 三行（enum-pool:486-488）+ detail 白名单注记（:492）；`announce.dismissedRevision` 登记 §4（enum-pool:538）；§5 覆盖对照增 P-05 行（:556）；common-enums v1.2（EP-AUDIT-01 23 值 + P-05 消费方 :42、矩阵 P-05 行 :61、EP-ANN-01/02 不入 §3 的口径声明 :73）；select-pool SP-12 增 announce 分组三选项（:129）；五份文档取值零冲突、无未登记引用 |
| G1-08 | 接口路径规范 | ✅ 过（含 I-1 沿袭） | 五接口实测三段式 `/api/announce/announcement/<current\|detail\|publish\|update\|withdraw>`（API:248-252）；`current` 状态词沿现网先例（authGates.js:41 `/privacy/notices/current` 实证存在）；既有路径零变更；公告路径不在 `GATE_EXEMPT`（authGates.js:39-54 实读确认，D72/DA-4 成立）。I-1 存量口径注记不变（api-path-rules.md 本轮未修订，不在范围） |
| G1-09 | 设计文档 changelog 已填写 | ✅ 过 | 16 份涉及文档（12 改 + 4 新/注记）更新记录全部含本轮行，且六份 W 修订文档的修订行均已登记：BA v1.2 零变更登记、AA v1.3、FL v1.3、P-05 PRD 三行（含 W-2 行 :310）、P-05 API 两行（含 W-6 行 :425）、P-04 API v1.1 行（:501）、P-04 changelog v1.1（新建，结构化）、P-04 PRD 修订行（:313）、enum-pool v1.3（:562）、common-enums v1.2（:73）、select-pool v1.2（:156）、admin-page 两行（含 W-3/W-4 行 :428）、timer-console v1.2（:326）、S-02 两行（含 W-1 行）、S-04 两行（含 W-1 行）、banner 两行（含 W-1 行 :156） |
| G1-10 | 状态索引模块状态已更新 | ✅ 过（W-5 已闭合） | INDEX 文档清单 R21 相关 16 项版本逐一与文件头比对吻合（BA v1.2/AA v1.3/FL v1.3/P-04 PRD v1.0/P-05 PRD v1.0/P-04 API v1.1/P-04 changelog v1.1/P-05 API v1.0/enum-pool v1.3/common-enums v1.2/select-pool v1.2/timer-console v1.2/S-02 v1.2/S-04 v1.1/admin-page v1.2/banner v1.0，BA 头版本 `sed -n '1,8p'` 实测 v1.2）；`find` 实测 API 文档 **17** 篇、交互文档 **10** 篇，与 INDEX D3「13 模块 17 文档」、D4「10 篇」一致；决策编号 D66~D71/D72~D77/D78~D82 三段连续无断号（AA:431、PRD §13、API:47-53 实读）；W-5 更正后的 28 键实测吻合；gate1 行「复查结果待复查员追加」由本次复查回填 |
| G1-11 | 跨阶段模型一致性 | ✅ 过（含 W-7/W-8 新发现） | API 领域对象总览（API:55-61）↔ PRD 第二部分领域模型一致（公告聚合根 `_id='current'`、关闭记录存 revision、审计事件关联）；PRD §8 I/O 表 ↔ API §4.4 逐接口一致（404/409/幂等 `withdrawn:false`/派生 autoOfflinePassed）；PageSpec Action ↔ API：admin-page 四 Action（admin-page:49-52）↔ ANN-DETAIL/PUBLISH/UPDATE/WITHDRAW、banner B01 ↔ ANN-CURRENT（API §4.4.1 编码在册）、B02 无接口已声明（banner:34）；banner §3.1 判定式 ↔ API §4.4.3 客户端约定（API:287）一致；横幅位置四方一致（W-1 闭合）。PRD 两处 D3 修订残留（W-7/W-8）为本项新增待确认项，均表述级、不涉及接口契约 |

## 三、复查新发现（WARN，非阻断）

| # | 编号归属 | 发现 | 证据 | 建议处置 |
|---|---------|------|------|---------|
| W-7 | G1-06/G1-11 | P-05 PRD §7 字段表 `withdrawnAt` 行残留 D3 修订前旧机制表述：「撤下时写入，**发布新文档时自然消失（随旧文档移除）**」——「发布新文档/随旧文档移除」与修订后机制（固定 `_id='current'`、`replaceOne` 替换同一条记录，PRD §5.1:82、§6:162）措辞相抵；API §4.1.1 同字段行无此表述（API:158），发布处理为 `withdrawnAt: null`（API:322）。PRD:309 同步清单虽含 §7，该单元格漏改 | PRD:180；对读 PRD:82、162，API:158、322 | 就地改写为发布替换后随新文档重置（如「发布替换后重置为 null/不随替换文档保留」），并把该单元格补入修订说明 |
| W-8 | G1-06/G1-11 | P-05 PRD 第二部分·过程数据分类表首行残留 D3 修订前机制：「横幅显隐判定（本机已关闭 **id 与当前公告 `_id` 比对**）」——与 §5.3 revision 比对（PRD:95-96）、banner §3.1（banner:43-44）、API DA-2（API:35）/§4.4.3（API:287，本机存 revision）直接矛盾。第二部分领域模型的领域对象清单已同步（PRD:267-268 为 `_id='current'`/revision），但过程数据分类表不在 D3 同步清单内、漏改 | PRD:287；对读 PRD:95-96、267-268，banner:43-44，API:35、287 | 该行改为「本机已关闭 revision 与当前公告 `revision` 比对」；D3 同步清单补第二部分过程数据分类表 |

两项均为表述/规格澄清级（与原 W-2 同类）：不涉及接口契约、枚举、路径或数据边界；判定式与接口行为的权威定义（banner §3.1、API DA-2/§4.4.2/§4.4.3）本身是自洽且正确的，PRD 残留句不会误导实现方向（实现以 API/banner 为准），但按门控口径应列出待用户确认。

## 四、INFO（不判级，仅注记）

- **I-4**（G1-04）：admin-page:294「位置注记在 §4.7 头部」的内部交叉引用实际指向文档头属性表（admin-page:10），§4.7 节首无显式位置句。语义无歧义（属性表明确「页面顶部另有全局公告横幅…规格在 announcement-banner PageSpec」），实现前顺手校正引用即可。
- **I-5**（G1-01）：AA:11 仍引「《业务架构》（business-arch.md v1.1）」而 BA 已零变更登记为 v1.2。零变更登记内容相同，无事实错误；下轮触碰 AA 时顺带更新版本引用。
- **I-6**（约束项复核）：本会话 `git status` 实测 `server/lib/privacyNotices.js` 不在改动清单（未触碰）；`.claude/*` 与 `doc-center.json` 的工作区改动在本会话开始前的快照中已存在，本次复查未触碰；UOMDC 扫描（13 份产物 `grep -rn "遵循 UOMDC\|按 UOMDC\|UOMDC 赛制"`）零命中，既有命中仅为 FL/select-pool 的预置样例列举与 INDEX 自检记录行；「全代码库零公告业务代码」声明复核成立（grep 命中均为既有 TTS 语音播报 voice announcement 功能；`server/routes/`、`server/lib/` 无 announcements 文件）；公告不新增个人数据（D73，PRD §3.2/§5.3 实读）；banner §7 四键与 admin §4.7 词条表三语齐备、文案直白无感叹号/emoji（逐行目验）。
- **I-2 沿袭**：doc-center 领域视图本轮复查亦未生成、未触碰 `doc-center.json`（按约束，需主会话处理）；本次复查未运行 engine-cli doccenter。

## 五、复查判定

**判定**：**WARN**（W-1~W-6 全部闭合；新增 W-7/W-8 两项表述级待确认）

- 六条 WARN 修订全部按用户裁定落实，无遗漏、无回归；G1-01~G1-11 在增量口径下全部重跑通过，计数类检查（AA 13/27、FL 菜单 28、EP-AUDIT-01 23 值、API 17 篇、交互 10 篇、词条 28 键）全部实测吻合。
- 新增 W-7/W-8 为 P-05 PRD 两处 D3 就地修订的漏改残留（§7 withdrawnAt 单元格、第二部分过程数据分类表），与原 W-2 同类：表述级、不涉及接口契约/枚举/路径/数据边界。按门控判定语义列出待用户确认；用户确认（或直接裁定就地修订）后即可进入代码阶段，无需重跑全量复查（建议对两处落点做点验即可）。

### 复查补充（2026-12-19，同日复查新发现，按同一用户裁定就地修订）

复查新发现两处同类残留与两处注记，均已按「表述级待确认项全部修订后再进入代码阶段」的同一裁定就地修订：

| # | 发现 | 修订落点 |
|---|------|---------|
| W-7 | P-05 PRD §7 `withdrawnAt` 说明残留旧机制措辞「发布新文档时自然消失（随旧文档移除）」（与 §5.1/§6 固定记录原子替换相抵） | PRD §7 改为「撤下时写入，发布替换时重置为 null」（与 api-P-05-announcement.md §4.1.1 字段说明、§4.4.5 发布处理一致） |
| W-8 | P-05 PRD 第二部分·过程数据分类表首行残留「本机已关闭 id 与当前公告 `_id` 比对」 | 改为「本机已关闭 revision 与当前公告 revision 比对」（与 §5.3、banner §3.1、api DA-2/§4.4.3 一致）；D3 就地修订同步清单补「第二部分·过程数据分类表」 |
| I-4 | admin-page §4.7「与横幅的关系」的引用「位置注记在 §4.7 头部」实际指向文档头属性表「覆盖页面」行 | 引用改为「本册的位置注记在文档头属性表『覆盖页面』行」 |
| I-5 | AA 文档概述首段引「business-arch.md v1.1」，BA 现登记为 v1.2 | 版本引用改为 v1.2 |

修订后 P-05 PRD 全文复扫「新 _id/更换 _id/随旧文档/_id 比对」类旧机制说法：零残留（更新记录中的历史引用除外）。

---

# 复查（第 3 轮）— W-7/W-8/I-4/I-5 修订后的完整复查（终验）

**复查时间**：2026-12-19
**复查口径**：完整复查——第 2 轮新增的 W-7/W-8 与注记 I-4/I-5 修订落点逐项核验 + G1-01~G1-11 在增量范围内全部重跑（历史文档中本轮未改动的部分仍不在范围）
**Profile 绑定**：debate-timer（react-vite-web）——本会话重读 `.claude/settings.json` 确认 `ACTIVE_PROFILE=debate-timer`、`ACTIVE_STACKS=react-vite-web`
**增量范围复核**：`git status --porcelain -- workspace/` 实测 14 改动文件 + 未跟踪 `workspace/02-detailed/api/P-04-audit/changelog.md`、`workspace/02-detailed/api/P-05-announcement/`、`workspace/02-detailed/interaction/global/`、`workspace/02-detailed/prd/P-05-announcement.md`（另有本报告自身），与第 1 轮确认的范围一致，修订未扩散到范围外文档

## 一、四处修订落点核验（全部落实）

| # | 修订 | 核验结论 | 证据（本会话实读/实测） |
|---|------|---------|----------------------|
| W-7 | PRD §7 `withdrawnAt` 改「发布替换时重置为 null」 | ✅ 落实 | PRD:180 现文「手动撤下时刻；撤下时写入，发布替换时重置为 null（同一条记录原子替换，api-P-05-announcement.md §4.4.5）」——与 §5.1:82（`replaceOne` 固定 `_id`）、API §4.1.1（API:158）/§4.4.5（API:322 `withdrawnAt: null`）一致；更新记录 PRD:310 登记本条 |
| W-8 | 过程数据分类表改 revision 比对 | ✅ 落实 | PRD:287 现文「横幅显隐判定（本机已关闭 revision 与当前公告 revision 比对）」——与 §5.3:95-96、banner §3.1（banner:43-44）、API DA-2（API:35）/§4.4.3（API:287）一致；D3 就地修订同步清单（PRD:309）已含「第二部分领域模型（含过程数据分类表）」；更新记录 PRD:310 登记本条 |
| I-4 | admin-page 横幅引用改指文档头属性表 | ✅ 落实 | admin-page:294 现文「本册的位置注记在文档头属性表「覆盖页面」行」——属性表该行在 admin-page:10（「【R21】页面顶部另有全局公告横幅…本册 §4.7 只记挂载位置」）；更新记录 admin-page:428 登记本条 |
| I-5 | AA 概述 BA 版本引用改 v1.2 | ✅ 落实 | AA:11 现文「《业务架构》（business-arch.md v1.2）」；BA 文档头属性表实测 v1.2（BA:5）；更新记录 AA:431 登记本条 |

PRD 全文复扫旧机制说法（本会话重跑 `grep -n "新 _id\|更换 _id\|随旧文档\|_id 比对\|新文档\|旧文档"`）：正文零命中，唯一命中为 §5.1 的 D3 修订历史注记（PRD:82）与更新记录三行（PRD:309-311）——均为对修订本身的真实记录，非残留。第 2 轮「复查补充」声明的复扫结论经本轮独立复核成立。

## 二、G1-01~G1-11 完整重跑（增量口径，全部本会话实测）

| 编号 | 检查项 | 结论 | 依据（本会话实测） |
|------|--------|------|------------------|
| G1-01 | 架构文档与模块设计一致 | ✅ 过 | `grep -cE` 实测 AA 模块 **13**/子模块 **27**（AA:11 引 FL 计数一致）；AA §2.4.5（AA:351-369）写侧 2.4.5.1 仅管理员、读侧 2.4.5.2 三类登录用户 ↔ PRD §2、API §1.2 用户类型、admin FX-001（【R21】= P-05-01）、banner 头部模块编码互指一致；FL 三章 §2.1.3.1/§2.2.2.2/§2.3.3.2（FL:100/172/235）与功能视图树三处 P-05（FL:309/337/363）齐备；BA v1.2 零变更登记（BA:258，D69 沿先例）且 I-5 修订后 AA:11 版本引用一致 |
| G1-02 | PRD 覆盖所有业务场景和角色 | ✅ 过 | PRD 全文重读（311 行）：五类角色（§2，访客/大屏观众显式排除）、做什么九项（§3.1）/不做什么十条（§3.2）、异常降级六场景（§9）、T1/T1a/T2/T8/T9 适用与 T3~T7 不适用（§12）与正文相符；本轮修订仅动 §7 单元格与第二部分一行，未触及覆盖结构 |
| G1-03 | API 设计完整（路径/请求/响应/错误码） | ✅ 过 | API 全文重读（436 行）：五接口（API:248-252）方法/路径/鉴权/用户类型齐；校验规则（§4.4.2）、逐接口响应与错误（§4.4.3~§4.4.7）、错误码语义表全量 11 行（§3.4，API:115-127）；不变量 INV-1~7（§4.1.3）；M4 无占位符 |
| G1-04 | 交互设计覆盖所有页面类型 | ✅ 过 | 全局组件裁剪声明（banner §1.4/§9）+ §8.0 七项替代确认表完整；admin §4.7 卡内表单四字段+校验+busy 禁用+三态（admin-page:283-290）；四个宿主页族挂载登记齐备，位置表述四方一致：banner §4.1（banner:65）/§5 四行（banner:77-80）↔ timer-console §2.5（timer-console:125）↔ S-02 §5.13（S-02:166）↔ S-04 §4.0（S-04:61），全部「AppBar 之上」 |
| G1-05 | API 字段与交互规格字段对齐 | ✅ 过 | 表单四字段 text/link/level/offlineAt 与 API §4.4.2 逐条一致（trim/`.length`≤500/http(s)/未来时刻/显式 null 清除，admin-page:265-268）；展示区状态/级别/正文/链接/时间行字段与 ANN-DETAIL 响应（API:296-313）对应；banner §6 消费字段 revision/text/link/level/publishedAt 与 ANN-CURRENT 投影（API:268-286，不返回 updatedAt/status/withdrawnAt/offlineAt）一致；PRD §7:184 不返回清单与 API:268 语义一致（API 另显式列 offlineAt，因已自动下线对用户端等价无公告，两者无冲突）；W-4 修订后时间行三键（admin-page:259、325-327）可完整表达 API 字段语义 |
| G1-06 | 状态机定义完整 | ✅ 过 | 状态二值（EP-ANN-02）+ 派生「已自动下线」两处定位一致（PRD §5.2:91 / API §4.1.4:200-203，均明确不落库）；流转（PRD §6:157-162 / API §4.2:229-236）修订后自洽；INV-5（withdrawn ↔ withdrawnAt 非 null）、INV-2（revision 单调）补强；W-7/W-8 闭合后 PRD 全文无旧机制残留（本节一复核） |
| G1-07 | 枚举统一无冲突 | ✅ 过 | EP-AUDIT-01 实测 **23** 值（`awk '/#### EP-AUDIT-01/,/#### EP-AUDIT-02/' enum-pool.md \| grep -cE '^\| \`[a-z_]+\`'` = 23）；EP-ANN-01（normal/important，enum-pool:512）、EP-ANN-02（active/withdrawn，enum-pool:519）入池 §3.8；`announce.dismissedRevision` 登记 §4（enum-pool:538）；§5 覆盖对照 P-05 行（enum-pool:556）；common-enums v1.2 三处（:42 EP-AUDIT-01 23 值 + P-05 消费方、:61 矩阵 P-05 行、:73 EP-ANN-01/02 单模块不入 §3 口径）；select-pool SP-12 announce 分组三值（:129）与更新记录（:156）；五份文档取值零冲突、API §3.4 引用不重定义 |
| G1-08 | 接口路径规范 | ✅ 过 | 五接口三段式 `/api/announce/announcement/<current\|detail\|publish\|update\|withdraw>`（API:248-252 实读）；`current` 状态词沿现网先例——`sed -n '37,56p' server/lib/authGates.js` 实测 `/privacy/notices/current` 在 GATE_EXEMPT（41 行）；公告路径不在豁免清单（39-54 数组逐行实读，无 announce 条目，DA-4/D72 成立）；既有路径零变更 |
| G1-09 | 设计文档 changelog 已填写 | ✅ 过 | 16 份涉及文档更新记录全部含 R21 行且修订行在册（本会话逐条 grep 实证）：BA:258、AA:431-432（含 I-5 行）、FL:395、P-05 PRD:309-312（含 W-7/W-8/W-2 行）、P-05 API:425-426（含 W-6 行）、P-04 API:501、P-04 changelog v1.1 结构化变更摘要（变更记录/逐章对比/衔接表）、P-04 PRD:313、enum-pool:562、common-enums:73、select-pool:156、admin-page:428-430（含 I-4/W-3/W-4 行）、timer-console:326、S-02:230-231（含 W-1 行）、S-04:165-166（含 W-1 行）、banner:156-157（含 W-1 行） |
| G1-10 | 状态索引模块状态已更新 | ✅ 过 | INDEX 文档清单 R21 相关 16 项版本与文件头逐一比对吻合（本会话循环 `grep -m1` 实测 16 个文件头版本：BA v1.2/AA v1.3/FL v1.3/P-05 PRD v1.0/P-04 PRD v1.0/P-05 API v1.0/P-04 API v1.1/P-04 changelog v1.1/enum-pool v1.3/common-enums v1.2/select-pool v1.2/banner v1.0/admin-page v1.2/timer-console v1.2/S-02 v1.2/S-04 v1.1）；`find` 实测 API 文档 **17** 篇、交互文档 **10** 篇 ↔ INDEX D3「13 模块 17 文档」、D4「10 篇」；决策编号 D66~D71（AA:432）、D72~D77（PRD §13）、D78~D82（API §1.3）三段连续无断号；`admin.announce*` 词条实测 **29** 个唯一引用 = 词条表 28 键 + 更新记录历史引用 1（`announceTimes`），与 W-5 更正口径一致；gates 表 gate1 行由本次复查更新终验结果 |
| G1-11 | 跨阶段模型一致性 | ✅ 过 | API 领域对象总览（API:55-61）↔ PRD 第二部分领域模型（PRD:263-270，聚合根判定 A1~A4）一致；PRD §8 I/O 表（PRD:190-196）↔ API §4.4 逐接口一致（404/409/幂等 `withdrawn:false`/派生 autoOfflinePassed）；PageSpec Action ↔ API：admin-page 四 Action（admin-page:49-52）↔ ANN-DETAIL/PUBLISH/UPDATE/WITHDRAW、banner B01 ↔ ANN-CURRENT、B02 无接口已声明（banner:34）、admin FX-137（admin-page:410）同步登记；banner §3.1 判定式（banner:43-44）↔ API §4.4.3 客户端约定（API:287）一致；代码锚点实测：`authGates.js` GATE_EXEMPT 定义于 39、数组至 54（37-38 注释，W-6 修订后引用准确）、`auditLog.js` FIELD_VALIDATORS=44/AUDIT_DETAIL_KEYS=73/recordAudit=237、`App.jsx:26` OfflineBanner 挂载于 `<div className="App">` 内 Routes 之前 |

## 三、本轮新发现

**无新增 WARN。** 唯一新增 INFO 注记（不判级）：

- **I-7**（G1-09，排版级）：timer-console §2.5 标题与正文使用半角括号/逗号（「(页面顶部,全局组件)」「(AppBar 区域之上)」等，timer-console:123-126），而其余 R21 登记节与各册惯例为全角标点。纯排版差异、零语义影响，代码阶段触碰该册时顺手统一即可，不要求单独修订。

## 四、约束项复核（全部本会话实测）

- **UOMDC 定位表述**：`grep -rn "遵循 UOMDC\|按 UOMDC\|UOMDC 赛制"` 对全部产物目录（00-architecture/01-solution/02-detailed/INDEX.md）零命中；P-05 相关新增文档（PRD/API/banner/global 目录/P-04 PRD）`grep -rln "UOMDC"` 零命中 ✅
- **privacyNotices.js 未触碰**：`git status --porcelain server/lib/privacyNotices.js` 输出为空 ✅
- **零公告业务代码**：`grep -rln "announce" server/routes/ server/lib/ src/components/` 仅命中既有 TTS 语音播报（`src/components/SoundSettingsPanel.jsx`），`server/routes/`、`server/lib/` 零命中——与 PRD/API/banner 头部「全代码库零公告业务代码，2026-12-19 复核」声明一致 ✅
- **三语词条**：banner §7 四键（banner:94-99）、admin §4.7 `admin.announce*` 28 键 + `audit.event.announce_*` 3 键 + `audit.eventGroup.announce` 1 键（admin-page:298-331）三语列逐行非空；文案直白、无感叹号/emoji 堆砌（逐行目验，含撤下确认弹窗问句）✅
- **doc-center**：按约束本轮复查未再生成领域视图、未触碰 `doc-center.json`、未运行 engine-cli doccenter（I-2 沿袭）

## 五、终验判定

**判定**：**PASS**

- W-1~W-6（第 1 轮）经第 2 轮核验闭合，W-7/W-8（第 2 轮）与 I-4/I-5 经本轮核验闭合——**八项发现与两处注记全部处置完毕并逐项验证**，无遗漏、无回归。
- G1-01~G1-11 在增量口径下完整重跑全部通过；计数类检查全部实测吻合（AA 13/27、FL 菜单 28、EP-AUDIT-01 23 值、API 17 篇、交互 10 篇、`admin.announce*` 词条表 28 键、决策编号 D66~D82 无断号、INDEX 16 项版本吻合）。
- 按门控判定语义（engine-rules §四）：PASS → 继续。**R21「站内公告」设计阶段（D1~D4）门控通过，可进入代码阶段**；唯一遗留为 INFO 级排版注记 I-7，不判级、不阻断。
- 本轮复查为终验轮：如后续代码阶段对设计文档再作修订，按增量口径另起检查，无需重跑本报告全量。
