# GameForge AI

GameForge AI 是一个 AI Native 互动游戏平台 Web MVP，产品形态参考 Astrocade 一类的 AI 游戏创作与游玩流程。

当前版本只完成平台前后端基础框架。AI 生成游戏、异步任务、游戏包生成、iframe 游戏运行会在后续里程碑实现。

## 当前里程碑范围

- 用户注册、登录、退出和登录状态保持
- 首页展示已发布游戏
- 游戏详情 / Play 占位页
- Create 页面占位
- My Games 页面
- 游戏发布 / 取消发布
- 已发布游戏的 `playCount` 统计
- Prisma 数据模型和 SQLite 数据库
- Demo seed 数据
- 基础 Tailwind UI 组件

## 暂未实现

- AI 生成游戏
- 异步任务队列
- 任务进度页
- 游戏代码生成
- 文件上传或对象存储
- WebSocket 或 SSE
- 评论、完整点赞/收藏交互、排行榜、支付
- 复杂游戏编辑器
- 真实 iframe 或 canvas 游戏运行

## 技术栈

- Next.js App Router
- TypeScript
- Tailwind CSS
- Prisma
- SQLite
- bcryptjs
- httpOnly cookie session

## 本地启动

```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run seed
npm run dev
```

打开：

```text
http://localhost:7300
```

默认前端开发端口是 `7300`，对应脚本：

```bash
npm run dev
```

## 环境变量

本地环境模板在 `.env.example`：

```text
DATABASE_URL="file:./dev.db"
SESSION_SECRET="development-session-secret-change-me"
OPENAI_BASE_URL="https://api.openai.com/v1"
OPENAI_API_KEY=""
```

说明：

- `DATABASE_URL`：SQLite 数据库地址。
- `SESSION_SECRET`：session cookie 签名密钥，生产环境必须替换为强随机值。
- `OPENAI_BASE_URL`：预留给后续 AI 调用，使用 OpenAI 兼容格式。
- `OPENAI_API_KEY`：预留给后续 AI 调用，填写 OpenAI 或兼容服务的 API Key。

当前里程碑不会调用 AI API，只预留 `base_url + api_key` 配置格式。

## 数据库初始化

SQLite 通过 Prisma 配置，schema 位于 `prisma/schema.prisma`。

执行迁移：

```bash
npx prisma migrate dev
```

写入 seed 数据：

```bash
npm run seed
```

## 角色与默认账号

平台有三类业务角色：Player、Creator、Admin / Maintainer。

- 未登录用户也是 Player，可以浏览和游玩 published 游戏。
- 登录普通用户默认既是 Player，也是 Creator，可以创建和管理自己的游戏。
- Admin 是特殊权限用户，用于后续管理全平台内容。

数据库中不使用 `PLAYER / CREATOR / ADMIN` 三种互斥角色，只使用：

```prisma
enum UserRole {
  USER
  ADMIN
}
```

Seed 创建一个普通创作者账号：

```text
email: demo@example.com
password: 123456
nickname: Demo Creator
role: USER
```

Seed 也创建一个管理员账号：

```text
email: admin@example.com
password: 123456
nickname: Platform Admin
role: ADMIN
```

当前阶段 admin 用户没有专门后台页面，但 API 权限判断和 `/api/auth/me` 已经返回并预留 `role`。

Seed 游戏：

- `Space Dodge`，published
- `Coin Collector`，published
- `Neon Shooter`，draft

首页默认只显示两个 published 游戏。登录 demo 账号后，可以在 My Games 中看到三个游戏。

## 页面说明

- `/`：首页，展示平台 Hero 和所有 published 游戏。
- `/register`：注册新用户，注册成功后自动登录。
- `/login`：登录已有用户。
- `/create`：受保护页面，未登录会跳转 `/login`，当前只展示生成占位表单。
- `/my-games`：受保护页面，展示当前用户创建的游戏，支持发布和取消发布。
- `/preview/[gameId]`：受保护页面，只有作者或 ADMIN 可以访问，当前只展示预览占位。
- `/play/[gameId]`：游戏详情 / 游玩占位页。

## API 说明

认证：

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

游戏：

- `GET /api/games`
- `GET /api/games/[gameId]`
- `POST /api/games/[gameId]/publish`
- `POST /api/games/[gameId]/unpublish`
- `POST /api/games/[gameId]/play`
- `POST /api/games/[gameId]/like`，预留 stub
- `DELETE /api/games/[gameId]/like`，预留 stub
- `POST /api/games/[gameId]/favorite`，预留 stub
- `DELETE /api/games/[gameId]/favorite`，预留 stub
- `GET /api/my/games`

## 扩展预留设计

当前阶段主线仍然是 Create → Task → Bundle → Preview → Publish → Home → Play 的闭环。以下能力只做浅预留，不影响当前 MVP 使用。

- OAuth：已新增 `OAuthAccount` 数据模型和 `lib/auth/providers/` 目录结构，暂未接入 Google / GitHub 登录。
- StorageService：已新增 `lib/storage/` 抽象，当前 `LocalStorageService` 使用 `public/storage` 模拟 OSS，后续可替换为 S3、R2、OSS 等服务。
- Generator：已新增 `lib/generator/` 抽象，当前 `TemplateGameGenerator` 只生成占位 bundle 和 manifest，后续可替换为 `AiAgentGameGenerator` 或 Multi-Agent 生成器。
- GenerationTask：已预留任务状态、进度、日志、错误信息、失败重试次数、bundle/manifest URL、开始和结束时间字段。
- GameVersion：已预留版本管理、重新生成、回滚和 Remix 能力，seed 数据会为每个 demo 游戏创建一条初始 version。
- Asset：已预留多模态素材上传的数据模型，当前不做上传 UI。
- Like/Favorite：已预留 `GameLike` 和 `GameFavorite` 数据模型，并提供登录保护的 API stub，当前不做完整前端交互。
- Admin role：已预留 ADMIN 平台维护权限，当前不实现完整 `/admin` 后台。

## Session 说明

应用使用签名 session token，并通过 httpOnly cookie 保存登录状态。

前端不会读取或存储 `passwordHash`。API 返回用户信息时只返回 `id`、`email`、`nickname`。

## 后续里程碑规划

- 基于 prompt 的 AI 游戏生成
- 异步生成任务和进度 UI
- 游戏版本和资源管理
- iframe 或 canvas 游戏运行时
- 更多社区发现功能
