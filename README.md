# app.nonsc.com — Android APK 作品集

一个部署在 **Cloudflare Workers** 上的 Android 应用作品集与分发站点，具备：

- 精致的作品集首页 + 详情页（支持 Markdown 介绍、历史版本、更新日志、中英双语、深色模式）
- 管理后台：上传 APK、维护多版本、编辑介绍、上传图标、统计下载次数
- **零信任管理员认证**：由 Cloudflare Access 保护 `/admin` 与 `/api/admin/`*
- **下载防护**：Cloudflare Turnstile 人机验证 + 基于 KV 的速率限制 + 签名短时下载链接
- 存储：R2（APK/图标）+ D1（元数据/下载统计）+ KV（限流）
- 全部运行在 Cloudflare 边缘，无需传统后端

## 目录结构

```
.
├── wrangler.jsonc           # Worker 配置（bindings / routes / vars）
├── schema.sql               # D1 初始化 SQL
├── src/                     # React 前端（Vite + Tailwind）
│   ├── pages/ Home | AppDetail | Admin
│   └── components/ ...
├── worker/                  # Cloudflare Worker（Hono）
│   ├── index.ts             # 入口
│   ├── routes/public.ts     # 公共 API
│   ├── routes/admin.ts      # 管理员 API（Access 保护）
│   └── lib/                 # access / turnstile / sign / ratelimit / db / util
└── public/                  # 静态资产（favicon 等）
```

## 首次部署清单（一次搞定）

> 以下命令假定你已登录 `wrangler login`，且 `app.nonsc.com` 已托管在 Cloudflare。

### 1. 安装依赖

```bash
npm install
```

### 2. 创建 Cloudflare 资源

```bash
# D1 数据库
npx wrangler d1 create appweb-db
# -> 复制返回的 database_id，填入 wrangler.jsonc 的 d1_databases[0].database_id

# R2 存储桶（APK / 图标）
npx wrangler r2 bucket create appweb-apks

# KV 命名空间（速率限制）
npx wrangler kv namespace create KV
# -> 复制 id，填入 wrangler.jsonc 的 kv_namespaces[0].id
```

编辑 `wrangler.jsonc`，把 `REPLACE_WITH_REAL_ID` 替换为实际 ID。

### 3. 初始化数据库

```bash
# 远程
npm run db:init:remote
# 本地（用于 wrangler dev）
npm run db:init:local
```

### 4. 配置 Turnstile

1. Cloudflare Dashboard → Turnstile → Add Site，域名填 `app.nonsc.com`，Widget Mode 选 **Managed**。
2. 拿到 **Site Key** 和 **Secret Key**。
3. 把 Site Key 写入 `wrangler.jsonc` 的 `vars.TURNSTILE_SITE_KEY`。
4. 把 Secret Key 写入 Workers Secret：

```bash
echo "0xXXXXSECRETKEYXXXX" | npx wrangler secret put TURNSTILE_SECRET_KEY
```

### 5. 配置下载签名密钥

```bash
# 生成随机密钥并写入 Secret
openssl rand -hex 32 | npx wrangler secret put DOWNLOAD_SIGNING_KEY
```

### 6. 配置 Cloudflare Access（保护管理员）

1. Dashboard → Zero Trust → Access → Applications → Add an application → Self-hosted。
2. Application domain：`app.nonsc.com`，Path：`/admin`（再加一条同域下 `/api/admin`）。也可直接把 Application domain 设为 `app.nonsc.com`，然后添加两条 Include paths：`/admin*`、`/api/admin/*`。
3. Identity providers：添加 Google 或 GitHub。
4. Policies：Allow，Rule 设为「Emails → 你的邮箱」。
5. 创建完成后：
  - 复制 **Application AUD** 与 **Team domain**（如 `yourteam.cloudflareaccess.com`）。
  - 写入环境变量：

```bash
npx wrangler secret put ACCESS_TEAM_DOMAIN   # 输入 yourteam.cloudflareaccess.com
npx wrangler secret put ACCESS_AUD           # 输入 Application AUD tag
```

> 也可以写在 `wrangler.jsonc` 的 `vars` 里（非密钥，明文也没问题）；为防误配，推荐统一走 secret。

### 7. 部署

```bash
npm run deploy
```

`wrangler` 会自动构建前端（`vite build`）并部署 Worker + Static Assets。

浏览器访问 [https://app.nonsc.com](https://app.nonsc.com) 验证。管理后台入口：[https://app.nonsc.com/admin](https://app.nonsc.com/admin)（Access 会先引导登录）。

---

## 本地开发

```bash
# 一键本地全栈开发
npm run dev             # 启动 wrangler dev（含 Worker + 本地 D1/R2/KV 模拟 + 本地静态资产）

# 如果需要 Vite HMR 前端热更新，并让前端通过代理访问 Worker：
npm run dev:web         # 5173: Vite Dev Server（/api/* 代理到 127.0.0.1:8787）
# 同时在另一个终端：
npm run dev             # 8787: wrangler dev
```

本地调试 Admin 时，在 `.dev.vars` 中添加 `DEV_BYPASS_AUTH=true` 以绕过 Access：

```
# .dev.vars （本文件默认在 .gitignore 中）
DEV_BYPASS_AUTH=true
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA  # Turnstile 官方 always-passing 测试 Secret
DOWNLOAD_SIGNING_KEY=dev-dev-dev
```

Turnstile 前端的「总是通过」测试 Site Key：`1x00000000000000000000AA`，可在 `wrangler.jsonc` 的 `vars.TURNSTILE_SITE_KEY` 临时填入。

---

## API 速览

公共接口（任何访客可用）：


| 方法   | 路径                             | 说明                                                |
| ---- | ------------------------------ | ------------------------------------------------- |
| GET  | `/api/config`                  | 前端配置（Turnstile site key 等）                        |
| GET  | `/api/apps`                    | 列出所有已发布应用                                         |
| GET  | `/api/apps/:slug`              | 单个应用详情 + 所有版本                                     |
| GET  | `/api/icons/:key`              | 读取图标（R2 → CDN）                                    |
| POST | `/api/download-ticket`         | 传入 `{ version_id, turnstile_token }`，返回短时签名下载 URL |
| GET  | `/api/download/:versionId?t=…` | 凭签名票据流式下载 APK，自动记录下载                              |


管理员接口（Access 保护）：


| 方法     | 路径                               | 说明                                                |
| ------ | -------------------------------- | ------------------------------------------------- |
| GET    | `/api/admin/apps`                | 列出全部（含草稿）                                         |
| POST   | `/api/admin/apps`                | 新建应用                                              |
| PUT    | `/api/admin/apps/:id`            | 更新应用元数据                                           |
| DELETE | `/api/admin/apps/:id`            | 删除应用（连带移除 R2 中的 APK/图标）                           |
| POST   | `/api/admin/apps/:id/icon`       | body = 图标二进制，`Content-Type: image/png             |
| POST   | `/api/admin/apps/:id/versions`   | body = APK 原始字节，header `x-apk-meta: base64(JSON)` |
| POST   | `/api/admin/versions/:id/latest` | 将该版本标记为 latest                                    |
| DELETE | `/api/admin/versions/:id`        | 删除版本（从 R2 移除 APK）                                 |


---

## 安全加固要点

站点运行在 Cloudflare 之上，许多防护能力可以"声明式"启用，建议逐项打开：

1. **Access 零信任**（已接入）
  - `/admin`* 和 `/api/admin/`* 必须经过 Access；Worker 端再校验 JWT 签名与 AUD，双重防御。
  - Access 策略只允许白名单邮箱/组织身份。
2. **Turnstile 人机验证**（已接入）
  - 下载前必须拿到 token；Worker 再次调 `/siteverify` 验证，避免客户端伪造。
3. **下载链接签名 + 过期**（已接入）
  - 票据 HMAC-SHA256 签名，2 分钟有效，单次使用后被 CDN 缓存也不会被滥用。
4. **速率限制**（已接入）
  - 每 IP 每 10 分钟默认 10 次签发（`DOWNLOAD_RATE_LIMIT` / `DOWNLOAD_RATE_WINDOW` 可调）。
5. **Cloudflare WAF 建议规则**（Dashboard 手动启用）
  - 启用 **Managed Ruleset** 与 **OWASP** 预设。
  - `Rate limiting rules`：对 `/api/download/`* 按 IP 限制 30 req/min。
  - `Custom rules`：阻止 `http.request.uri.path contains "/.env"` 等探测路径。
6. **Bot Fight Mode**：Security → Bots，开启 Super Bot Fight Mode。
7. **Browser Integrity / Security Level**：设为 High。
8. **Always Use HTTPS / HSTS**：SSL/TLS → Edge Certificates 打开 HSTS（含子域、preload）。
9. **DDoS**：默认开启，L7 DDoS 自动缓解即可。
10. **TLS 模式**：SSL/TLS → Overview 设为 **Full (strict)**。
11. **R2 桶保持私有**（当前实现即为私有）：所有对象仅通过 Worker 访问，不暴露直链。
12. **D1 / KV / R2 bindings 只在 Worker 内访问**，杜绝凭证下放到客户端。
13. **密钥仅通过 `wrangler secret` 注入**，源码与仓库中无任何密钥明文。
14. **依赖锁定**：提交 `package-lock.json`；定期 `npm audit`。

---

## 常见运维操作

```bash
# 查看日志
npx wrangler tail

# 重新生成 Env 类型
npm run cf-typegen

# 从管理后台删除了应用但想恢复图标/APK —— R2 已删除，需要备份策略
# 建议启用 R2 生命周期规则，把删除对象先转入 "deleted-archive" 前缀（可选）

# 导出下载统计
npx wrangler d1 execute appweb-db --remote \
  --command "SELECT app_id, DATE(created_at/1000, 'unixepoch') AS day, COUNT(*) FROM downloads GROUP BY app_id, day"
```

---

## 可扩展点

当前实现专注于"稳、快、安全"。如有进一步需求可以叠加：

- 应用截图画廊：`screenshots` 表已预留，前端加一个简单 gallery 即可
- 版本渠道（beta / stable）：在 `versions` 表加 `channel` 列并在 Admin 中切换
- 自动解析 APK 的 `AndroidManifest.xml`（包名/versionCode/minSdk）：集成 `apk-parser`（体积较大，需谨慎）
- RSS / Sitemap：渲染一份 `/rss.xml` 供第三方订阅更新

祝玩得开心。 — nonsc