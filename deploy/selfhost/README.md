# 自部署（Self-hosting）

在自己服务器上跑一套完整的 DebateTimer：前端页面 + API + MongoDB。
不需要 GitHub Pages，也不需要宝塔面板——任意 Linux 服务器（Ubuntu/Debian/CentOS）均可。

## 两种拓扑

| | 拓扑 1：全栈一体化（推荐起步） | 拓扑 2：Nginx 静态 + API 反代 |
|---|---|---|
| 形态 | 一个 Node 进程同时提供页面与 API | Nginx 托管 `build/` 静态文件，`/api` 反代 Node |
| 域名 | 一个（如 `http://IP:3001`） | 页面域名 + API 域名（或同域名路径分流） |
| 依赖 | Node ≥ 20.19 + MongoDB（+ git） | 另需 Nginx |
| 适用 | 内网、快速起步、小规模自用 | 已有 Nginx/HTTPS、前端要独立扩缩的场景 |

拓扑 1 中前端与 API 同源，天然没有 CORS 与跨站 cookie 问题；
拓扑 2 需要把页面域名加进 `server/.env` 的 `ALLOWED_ORIGINS`。

## 拓扑 1：一键安装

```bash
# MongoDB 尚未安装？Docker 一行起步（已有实例可跳过）：
docker run -d --name dt-mongo -p 27017:27017 mongo:7

curl -fsSL https://raw.githubusercontent.com/xyztony999/debateTimer/master/deploy/selfhost/setup.sh -o /tmp/dt-setup.sh
bash /tmp/dt-setup.sh            # 默认装到 /opt/debatetimer，监听 0.0.0.0:3001
```

脚本会：克隆仓库 → 生成 `server/.env` → 构建前端 → 安装依赖 →
启动（自动选择 systemd / pm2 / nohup）→ 探活 `/health`。

成功后访问 `http://<服务器IP>:3001/`，注册的第一个账号自动成为管理员。

自定义安装位置/端口/分支：

```bash
APP_DIR=/srv/dt PORT=8080 GIT_BRANCH=master bash /tmp/dt-setup.sh
```

### 升级

重跑一次安装脚本即可（幂等：`git pull` → 重新构建 → 重启；不会覆盖已有的 `server/.env`）：

```bash
bash /opt/debatetimer/deploy/selfhost/setup.sh
```

## 拓扑 2：Nginx 静态 + API 反代

1. 先按拓扑 1 跑起来（或至少完成构建），但把 `server/.env` 里的
   `HOST` 保持默认 `127.0.0.1`（不直接对外），删掉 `STATIC_DIR`。
2. Nginx 页面站点直接引用现成配置片段 [`deploy/baota/nginx/frontend.snippet.conf`](../baota/nginx/frontend.snippet.conf)
   （`root` 指向仓库 `build/`，SPA 回退 `try_files ... /index.html`）。
3. API 站点反代 `127.0.0.1:3001`，参考 [`deploy/baota/nginx/api.snippet.conf`](../baota/nginx/api.snippet.conf)
   （注意 SSE 需要 `proxy_buffering off`，该片段已含）。
4. `ALLOWED_ORIGINS` 加上页面域名，如 `https://dt.example.com`。

## HTTPS / 登录 cookie

- 默认（HTTP 起步）登录 cookie 不带 `Secure`，直接可用。
- 套上 HTTPS 反代（Nginx + 证书）后，在 `server/.env` 打开
  `COOKIE_SECURE=true` 再重启。
- 反过来注意：**HTTPS 生产环境不要保持无 `COOKIE_SECURE`**；而
  纯 HTTP 环境绝不能开它（浏览器会拒收 cookie，表现为"登录成功但刷新就掉线"）。
- 若沿用 `deploy/baota/debatetimer-api.service`（内含
  `NODE_ENV=production`），纯 HTTP 下必须显式 `COOKIE_SECURE=false`。

## 两步验证、隐私说明与审计日志

- **两步验证**：在 `server/.env` 里配置主密钥 `TOTP_SECRET_KEY` 才会启用，之后管理员账号必须绑定验证器。生成命令与保管要求见
  [`deploy/baota/README.md`](../baota/README.md) 的「两步验证的主密钥」一节。不配置时该功能整体停用，其余照常可用。
- **忘记密码 / 邮箱的 SMTP（可选）**：管理员签发一次性重置链接不需要任何配置。发信服务（SMTP）在后台「邮件」区域直接配置（主机、端口、加密方式、账号、密码、发件人、站点链接基址；保存密码要求服务器配了 `TOTP_SECRET_KEY` 主密钥），也可用 `server/.env` 的 `SMTP_HOST` / `SMTP_FROM` / `PUBLIC_ORIGIN` 等键作服务器默认兜底（后台没有配置时才用，三者齐备且合法才算可用）。面向用户的邮件功能（注册选填邮箱、设置页绑定邮箱、忘记密码邮件表单）在隐私说明更新后开放，在那之前这些界面不出现、`mailReady` 为 false。完整的键说明与验证步骤见
  [`deploy/baota/README.md`](../baota/README.md) 的「忘记密码与邮箱的 SMTP 配置」一节。
- **站点品牌（可选）**：后台「站点设置」区域可定制站点名称 / Logo / 品牌主色 / 站点对外地址（保存即生效、随时恢复默认，标签页 / 应用内品牌区 / PWA 安装名 / 邮件文案与页头 Logo 跟随）。服务器默认兜底键 `SITE_NAME` / `SITE_PRIMARY_COLOR`（#RRGGBB）/ `SITE_PUBLIC_URL`（未配回落 `PUBLIC_ORIGIN`）——都不配置时保持默认外观；Logo 只能在后台上传。
- **通行密钥（可选）**：适用域与来源由生效站点对外地址派生（后台「站点设置」登记的站点对外地址优先，否则 `SITE_PUBLIC_URL` → `PUBLIC_ORIGIN`）：适用域 = 主机名，来源 = 该地址本身。地址须是 `https://` 域名（本机可用 `http://localhost`）；IP 地址或域名上的纯 HTTP 下通行密钥停用。本机开发页面在 `http://localhost:3000` 时，在 `server/.env` 写 `PASSKEY_RP_ID=localhost` 与 `PASSKEY_ORIGIN=http://localhost:3000`（两个覆盖键须成对合法才生效，不设则回落站点对外地址）。**换域名后**旧域名下添加的通行密钥不再可用、需在新域名下重新添加；旧凭据保留在账号列表里可删除，不自动清除。隐私说明版本号或生效日期仍是占位符、或站点对外地址不可用时，通行密钥整体停用（启动日志一条告警、接口 503、登录页无入口），密码登录与两步验证照常可用。
- **隐私说明**：注册页和登录后展示的隐私说明写在 `server/lib/privacyNotices.js`，默认内容描述的是本项目线上服务的运营者、联系邮箱与托管安排。自部署前请改成你自己的信息，并修改其中的版本号（版本变了，已有用户需要重新确认一次）。
- **审计日志**：注册、登录、两步验证、账号与管理操作会记录事件类型、时间、涉及的账号和来源 IP，保存在 MongoDB 的 `audit_logs` 集合里，184 天后自动删除；管理员可在后台查看。这个集合包含在 `server/scripts/backup.js` 的备份范围内。

## 常见问题

| 症状 | 原因与处理 |
|---|---|
| 启动报 MongoDB 连接失败 | `server/.env` 的 `MONGODB_*` 与实际实例不符；有认证时改用完整 `MONGODB_URI`（密码含特殊字符要 URL 编码） |
| 登录成功但刷新掉线 | HTTP 下开了 `COOKIE_SECURE`，或 HTTPS 下没开（见上一节） |
| 访问页面 404 / 白屏 | `build/` 不存在（先完成构建）；或 `STATIC_DIR` 路径相对 `server/` 工作目录解析不对（默认 `../build`） |
| 端口被占用 | 改 `PORT` 后重启；`ss -ltnp \| grep 3001` 查占用 |
| 想换绑到仅本机 | `HOST=127.0.0.1`，由 Nginx 反代对外 |

## 数据与备份

- 全部业务数据在 MongoDB（默认库名 `debatetimer`）。
- 备份/恢复工具：`server/scripts/backup.js`（NDJSON 导出/导入），示例见根
  [README.md](../../README.md) 的备份一节。

## 与宝塔部署（deploy/baota/）的关系

`deploy/baota/` 面向作者的宝塔生产环境（GitHub Actions SSH 自动部署）；
本目录面向社区自部署，两者共用同一套 server 代码与 systemd/PM2 配置模板。
