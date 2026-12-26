# 在宝塔上部署 DebateTimer API

前端仍由 **GitHub Pages** 发布（推送 `deploy/production`，见 `.github/workflows/deploy.yml`）。  
宝塔只跑 **Node API + MongoDB**。脚本不会构建前端，也**不会**改 `server/.env` 或数据库里的数据。

| 位置 | 作用 |
|------|------|
| `debatetimer.tonyxyz.com` | 前端（GitHub Pages） |
| `/www/wwwroot/api.debatetimer.tonyxyz.com` | 宝塔反代站点（Nginx 指到 `127.0.0.1:3001`，不是 Node 源码） |
| `/www/wwwroot/debatetimer-api/server` | Node API 进程 |
| 宝塔 MongoDB | 用户、会话、模板 |

推送 `deploy/production` 时：Pages 发前端，GitHub Actions SSH（可选）在宝塔上跑 `deploy.sh --api-only`。

## 一次性准备

在宝塔里：

1. **软件商店**安装：Nginx、MongoDB、Node.js 版本管理器（装 20.19 以上的版本，接口依赖的 MongoDB 驱动 7.x 要求如此）、PM2。
2. **数据库 → MongoDB**：库名 `debatetimer`，给该库建用户，密码记下来。
3. **网站** `api.debatetimer.tonyxyz.com` 根目录为 `/www/wwwroot/api.debatetimer.tonyxyz.com`，开 SSL，反向代理到 `http://127.0.0.1:3001`（Node 在 `/www/wwwroot/debatetimer-api/server`）。把 [`nginx/api.snippet.conf`](nginx/api.snippet.conf) 贴进配置（登录 cookie 和 SSE 需要）。

当前 `/www/wwwroot/debatetimer-api` **只有 `server/`、不是 git 仓库**。第一次把完整仓库放进去（会备份旧目录和 `.env`）：

```bash
git clone -b deploy/production https://github.com/xyztony999/debateTimer.git /tmp/debatetimer-setup
bash /tmp/debatetimer-setup/deploy/baota/setup.sh
```

`setup.sh` 会：暂停 PM2（若有）→ 备份 `server/.env` → 把旧目录改名为 `debatetimer-api.bak-时间戳` → clone 整个仓库到 `/www/wwwroot/debatetimer-api` → 写回 `.env`。Node 路径仍是 `/www/wwwroot/debatetimer-api/server`，反代目录不用动。

若该路径已经是 git 仓库，改跟发版分支即可：

```bash
cd /www/wwwroot/debatetimer-api
git fetch origin
git checkout deploy/production
```

编辑：

- `/www/wwwroot/debatetimer-api/server/.env`
  - MongoDB 用户密码
  - `ALLOWED_ORIGINS=https://debatetimer.tonyxyz.com`（GitHub Pages 域名）
  - `COOKIE_SECURE=true`
- `/www/wwwroot/debatetimer-api/deploy/baota/deploy.env`
  - `APP_DIR=/www/wwwroot/debatetimer-api`、`GIT_BRANCH=deploy/production`、`DEPLOY_TARGET=api`

若宝塔「网站 → Node 项目」里**已经在跑** API，不必再用下面的 `pm2 start` 登记一份，否则会和宝塔抢 3001 端口。`deploy.sh` 会自己找到宝塔那份进程并重启。

若你要自己用 PM2 托管，注意：系统里的 `/usr/bin/pm2` 经常 `pm2 list` 为空，真正管宝塔 Node 项目的是 `/www/server/nodejs/<版本>/bin/pm2`：

```bash
ls /www/server/nodejs/*/bin/pm2
/www/server/nodejs/<版本>/bin/pm2 list
```

或用 systemd：见 `debatetimer-api.service`。

第一次发 API：

```bash
bash /www/wwwroot/debatetimer-api/deploy/baota/deploy.sh --api-only
```

打开 GitHub Pages 网站，**用你自己的用户名注册第一个账号**（自动成为管理员，旧模板会挂到这个账号下）。

## 以后怎么更新

推送 `deploy/production`：

1. GitHub Pages 自动更新前端。
2. 配好下面的 Actions 后，同一推送会 SSH 到宝塔只更新 API。

在服务器上手动：

```bash
bash /www/wwwroot/debatetimer-api/deploy/baota/deploy.sh --api-only
```

脚本会：切到 `deploy/production` → `git pull` → 安装 `server` 依赖 → 重启 API → 检查 `/health`。

### GitHub Actions SSH（推荐）

仓库 Settings → Secrets and variables → Actions：

| Secret | 含义 |
|--------|------|
| `BAOTA_SSH_HOST` | 服务器 IP 或域名 |
| `BAOTA_SSH_USER` | 一般是 `root` |
| `BAOTA_SSH_KEY` | 该用户的**私钥**全文 |
| `BAOTA_SSH_PORT` | 可选，默认 `22` |

Settings → Variables 增加 `BAOTA_DEPLOY=true`，否则 API 这条 workflow 不会跑。

服务器 `~/.ssh/authorized_keys` 放对应公钥。

### 宝塔计划任务（可选备份）

```bash
bash /www/wwwroot/debatetimer-api/deploy/baota/deploy.sh --api-only
```

### GitHub Webhook + PHP（可选）

`webhook.php` 默认只接受 `deploy/production` 的 push。PHP 用户必须能执行 `deploy.sh`；权限不够时用 Actions SSH。

## 两步验证的主密钥（`TOTP_SECRET_KEY`）

登录用的两步验证（验证器 App 里的动态口令）需要一个主密钥，用来加密保存每个账号的验证器密钥。**不配置时两步验证整体不生效**：启动日志里有一条报错，管理员账号的强制绑定暂不执行，后台页面顶部有一条提示。服务本身照常可用。

在服务器上生成一个，写进 `server/.env`（Base64，解码后必须正好 32 字节）：

```bash
cd /www/wwwroot/debatetimer-api/server
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
# 把输出写进 .env 的一行：TOTP_SECRET_KEY=<上面打印的那一串>
```

- 改完 `.env` 要重启 API 才生效：用下面「立刻手动重启」的命令，或等下一次 `deploy.sh` 发布。
- 生成后**离线另存一份**。这个值丢了，已绑定的账号就无法再通过两步验证，只能逐个重置。
- 它不进 Git、不进备份、不写进文档或工单。
- 服务器上 `node` 不在 PATH 时用完整路径：`/www/server/nodejs/v24.16.0/bin/node`。

### 有人丢了验证器

还有恢复码：在登录页选「使用恢复码」，每个只能用一次。

恢复码也用完了：管理员在后台用户表里点「重置两步验证」。若是管理员本人（后台不能重置自己），在服务器上执行：

```bash
cd /www/wwwroot/debatetimer-api/server
node scripts/reset-totp.js --username <用户名>
```

按提示再输入一遍用户名确认。该账号会在所有设备上下线，下次登录时重新绑定验证器。

## 忘记密码与邮箱的 SMTP 配置（可选）

「忘记密码」有两条通道：管理员在后台签发一次性重置链接（不需要任何配置，装好就能用），以及已验证邮箱的自助重置邮件。第二条通道走通用 SMTP。

**R25 起，发信服务（SMTP）在后台「邮件」区域的第一块直接配置**：主机、端口、加密方式（STARTTLS / SSL）、账号、密码、发件人、站点链接基址，保存即生效，可用「发送测试邮件」当场验证；密码以主密钥加密保存、不回显（更换或解不开密码时需要重新输入）。**加密前置**：服务器 `server/.env` 里要有 `TOTP_SECRET_KEY`（与两步验证共用同一把主密钥）才能保存密码——没有主密钥时只能保存不带账号密码的配置。

**服务器环境变量仍作兜底**：后台没有保存配置时，读下面的 `SMTP_*` 与 `PUBLIC_ORIGIN`（后台保存一份即整份覆盖，界面会注明来源是服务器默认配置）。三个键（`SMTP_HOST`、`SMTP_FROM`、`PUBLIC_ORIGIN`）齐备且合法才算服务器默认配置可用，缺一按未配置处理——后台显示未配置，发送测试邮件返回 503。

**用户侧邮件界面尚未开放**：面向用户的邮件功能（设置页绑定邮箱、注册页选填邮箱、忘记密码页的邮件表单）要等新版隐私说明（含邮箱收集条款）发布后才开放（代码里 `MAIL_USER_VISIBLE` 常量，本轮为 false）：`GET /api/auth/status` 的 `mailReady` 仍为 false，这些界面不出现；后台的模板编辑、发信服务配置与发送测试邮件照常可用，找回仍可走管理员通道。

以下环境变量只作**服务器默认配置兜底**（后台没有保存配置时才用）：

```ini
SMTP_HOST=smtp.example.com                    # 服务商的 SMTP 服务器地址
SMTP_PORT=587                                 # 缺省 587（STARTTLS）；可按服务商说明改 465
SMTP_USER=用于登录 SMTP 的账号                 # 无鉴权内网中继可留空
SMTP_PASS=用于登录 SMTP 的密码                 # 建议用服务商的「应用专用密码」
SMTP_FROM="Debate Match Timer <noreply@example.com>"
```

- `SMTP_PASS`（环境变量）只存 `server/.env`：不进 Git、不进备份、不写进文档或工单；在后台保存的密码则是用主密钥加密的封套，存于 `app_settings`、随备份走（没有主密钥解不开）。泄露时到服务商侧作废重发即可。
- `PUBLIC_ORIGIN=https://debatetimer.tonyxyz.com`：重置与验证邮件里链接的基址（后台配置里的对应字段是「站点链接基址」）。**启用邮件通道必填**——邮件里的链接只认这个配置，不认请求的 Host 头（伪造的 Host 会把链接指到别处，收件人一点令牌就交出去）；格式非法（没写协议、带路径等）按未配置处理，发信服务显示未启用（缺站点链接基址）。管理员签发的链接不需要它：后台签发时未配置就用请求的 Host 头，签发人看到的就是自己这次请求的地址。
- 找回与邮箱限流可用 `AUTH_PASSWORD_RESET_RATE_*`（每 IP，1 小时 10 次）、`AUTH_PASSWORD_RESET_EMAIL_RATE_*`（每邮箱，1 小时 5 次）、`EMAIL_BIND_RATE_*`（每账号，1 小时 5 次）调整，默认值即可。R24 起另有两个可选键：`AUTH_REGISTER_EMAIL_RATE_*`（注册带邮箱时按归一化邮箱限流，每邮箱 1 小时 5 次）与 `MAIL_TEST_RATE_*`（后台发送测试邮件，每管理员账号 1 小时 5 次）——均为可选，默认值即可。
- 配好后的验证方法：在后台「邮件」区域点「发送测试邮件」，成功即投递链路通，失败会显示脱敏后的原因；收不到时先查服务商的发件日志与域名的 SPF/DKIM 配置。用户侧邮件功能开放后，也可在设置页绑定邮箱用验证邮件确认。
- 服务器上的 `node scripts/reset-password.js --username <用户名>` 是管理员本人忘记口令时的自救通道（后台不能对自己签发链接）：按提示交互输入新口令（不回显、不进命令行参数），执行后该账号在所有设备上下线。自动化用法：加 `--yes` 并从标准输入管道喂两行（第一行新口令、第二行再输一遍），例如 `printf '%s\n%s\n' "$NEW_PASS" "$NEW_PASS" | node scripts/reset-password.js --username <用户名> --yes`——退出码为 0 才表示口令已重置；账号不存在、两次输入不一致、口令不合要求、确认没通过或输入行数不够，都以非零退出码结束且不做任何修改。

### 站点品牌（可选，全部可不配）

站点名称 / Logo / 品牌主色 / 站点对外地址在后台「站点设置」区域定制：保存即生效、随时恢复默认，浏览器标签页 / 应用内品牌区 / PWA 安装名 / 邮件文案与页头 Logo 会跟随。服务器默认配置兜底键（后台没有保存配置时才用）：

```ini
SITE_NAME=你的站点名称              # 1–100 字符
SITE_PRIMARY_COLOR=#7B1FA2          # 品牌主色（#RRGGBB）
SITE_PUBLIC_URL=https://your.domain # 站点对外地址（未配回落 PUBLIC_ORIGIN）
```

三个键都不配置时保持内置品牌；Logo 与根路径占据形态没有环境变量兜底（Logo 只能在后台上传；当前版本根路径形态开关只完成保存与展示，布局切换是后续版本功能）。

### 通行密钥（可选，六个键全部可不配）

通行密钥（Passkey）的适用域与来源默认由**生效站点对外地址**派生（后台「站点设置」登记的站点对外地址优先，否则 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`）：适用域 = 该地址的主机名，来源 = 该地址本身。地址必须是 `https://` 域名（本地开发可用 `http://localhost`）；IP 地址或域名上的纯 HTTP 不能用作通行密钥，这样的地址下通行密钥停用。线上通常只需在后台登记站点对外地址（或配好 `SITE_PUBLIC_URL` / `PUBLIC_ORIGIN`），不必设下面两个覆盖键；本地开发（页面 `http://localhost:3000`、接口 3001）在 `server/.env` 写 `PASSKEY_RP_ID=localhost` 与 `PASSKEY_ORIGIN=http://localhost:3000`。两个覆盖键须成对且都合法才生效，只设其一或任一不合法视同未设（回落站点对外地址派生）。

**换域名的后果**：生效站点对外地址的主机名一旦变更，旧域名下添加的通行密钥不再可用（凭据在协议上绑定添加时的域名），需在新域名下重新添加；旧凭据留在账号的列表里、可删除，服务器不自动清除、不迁移。需要让管理员立刻重新绑定时，用后台「重置两步验证」或 `node scripts/reset-totp.js --username <用户名>`——两者都会清空口令验证器与通行密钥并让该账号全部下线。

隐私说明的版本号或生效日期仍是占位符、或生效站点对外地址不可用时，通行密钥整体停用：启动日志一条告警（不阻断启动），九个通行密钥接口返回 503，登录页不显示入口，已添加的凭据保留；密码登录、动态口令与恢复码不受影响。可选限流键：`AUTH_PASSKEY_RATE_*`（四个匿名通行密钥端点共用的按 IP 限额，默认 15 分钟 60 次）与 `PASSKEY_ATTEMPT_RATE_*`（按账号的验证失败计数，默认 15 分钟 5 次，与两步验证计数独立）。

### api 域名保持「仅 DNS」

审计日志记录的来源 IP，以及按 IP 的限流，都依赖请求直接到达这台服务器。`api.debatetimer.tonyxyz.com` 在 Cloudflare 里要保持灰云（仅 DNS）。如果改成橙云（代理），要同时在 Nginx 里配置 Cloudflare 的 realip，否则记录到的会是 Cloudflare 的地址。

## 检查

```bash
bash /www/wwwroot/debatetimer-api/deploy/baota/status.sh
curl -sS http://127.0.0.1:3001/health
```

日志：`/www/wwwlogs/debatetimer-deploy.log`。

### `pm2 list` 为空

生产上 **两份 pm2 都是空的**（`/usr/bin/pm2` 和 `/www/server/nodejs/v24.16.0/bin/pm2`）。宝塔「网站 → Node 项目」实际用的是：

| 路径 | 作用 |
|------|------|
| `/www/server/nodejs/vhost/scripts/debatetimer-api-server.sh` | 启动：`cd …/server && nohup npm run start` |
| `/www/server/nodejs/vhost/pids/debatetimer-api-server.pid` | npm 的 pid（`$!`，不是 node） |
| `/www/wwwlogs/nodejs/debatetimer-api-server.log` | 标准输出 |

不要再跑一遍启动脚本而不先停进程，会 `EADDRINUSE`。`deploy.sh` 会先按 pid 文件杀掉 npm 及其子进程（node），再停掉仍占 3001 的本仓库进程，然后执行该脚本。

立刻手动重启：

```bash
pidfile=/www/server/nodejs/vhost/pids/debatetimer-api-server.pid
[[ -f $pidfile ]] && kill "$(cat $pidfile)" || true
ss -lntp | grep 3001   # 若 node 还在，再 kill 那个 pid
bash /www/server/nodejs/vhost/scripts/debatetimer-api-server.sh
curl -sS http://127.0.0.1:3001/health
```

## 注意

- 不要把 `server/.env`、`deploy/baota/deploy.env` 提交进 Git。
- `COOKIE_SECURE=true` 必须配 API 站点的 HTTPS。
- 前端构建里的 `VITE_API_BASE_URL` 由 GitHub Pages workflow 写成 `https://api.debatetimer.tonyxyz.com`。
- 若 API 起不来，先看 MongoDB 用户的 `authSource` 是 `debatetimer` 还是 `admin`。
