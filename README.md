# GameForge AI

GameForge AI 是一个 AI Native 互动游戏平台 Web MVP，产品形态参考 Astrocade 一类的 AI 游戏创作与游玩流程。

当前版本完成平台前后端基础框架、静态游戏包托管、sandbox iframe 运行，以及受控 Agent 静态游戏生成闭环。当前生成目标是 HTML / CSS / JavaScript / Canvas 静态小游戏。

## 技术栈

- Next.js App Router
- TypeScript
- Tailwind CSS
- Prisma
- SQLite
- bcryptjs
- 数据库 Session + httpOnly cookie
- 原生 HTML / CSS / JavaScript / Canvas 静态游戏

## 文档索引

- [系统设计文档](docs/system-design.md)：总体架构、核心页面/API、Agent 工作流、远端产物协议和安全方案。
- [技术栈](docs/tech-stack.md)：前端、后端、数据库、对象存储、Agent 框架、模型服务和部署方式。
- [数据模型](docs/data-model.md)：用户、游戏、版本、素材、生成任务、Agent 日志、发布状态、远端产物协议和安全隔离。
- [Agent 编排、失败恢复与可观测性](docs/agent-orchestration.md)：LangGraph 编排选择、失败恢复策略、任务日志、runtime 证据和当前限制。
- [工程进度](docs/engineering-progress.md)：当前必要交付、Admin 预留情况和未来一周开发计划。

## 本地启动

```bash
npm install
cp .env.example .env
docker compose up -d
npx prisma migrate dev
npm run seed
npm run dev
```

`docker compose up -d` 只启动本地开发依赖资源，目前是 MinIO 对象存储和 bucket 初始化；Next.js 主应用仍在宿主机通过 `npm run dev` 运行，方便开发热更新。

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
APP_URL="http://localhost:7300"
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
GITHUB_CALLBACK_URL="http://localhost:7300/api/auth/github/callback"
OPENAI_BASE_URL="https://api.openai.com/v1"
OPENAI_API_KEY=""
OPENAI_MODEL="gpt-4.1-mini"
OPENAI_VISION_MODEL=""
OPENAI_TIMEOUT_MS="180000"
ALLOW_TEMPLATE_FALLBACK="false"
STORAGE_PROVIDER="minio"
STORAGE_ENDPOINT="http://localhost:19000"
STORAGE_REGION="us-east-1"
STORAGE_BUCKET="gameforge"
STORAGE_ACCESS_KEY_ID="minioadmin"
STORAGE_SECRET_ACCESS_KEY="minioadmin"
STORAGE_FORCE_PATH_STYLE="true"
STORAGE_PUBLIC_BASE_URL="http://localhost:19000/gameforge"
STORAGE_LOCAL_ROOT="public/storage"
```

说明：

- `DATABASE_URL`：SQLite 数据库地址。
- `SESSION_SECRET`：兼容预留项；当前登录态使用数据库 Session + 随机 token hash，不依赖签名 userId cookie。
- `APP_URL`：应用公开地址，用于 OAuth 和占位登录回跳。
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` / `GITHUB_CALLBACK_URL`：GitHub OAuth 配置。
- `OPENAI_BASE_URL`：OpenAI-compatible Chat Completions endpoint。
- `OPENAI_API_KEY`：OpenAI 或兼容服务的 API Key。
- `OPENAI_MODEL`：OpenAI-compatible chat completions 模型名。
- `OPENAI_VISION_MODEL`：可选视觉模型名，用于图片和视频关键帧语义分析；为空时使用本地 metadata fallback。
- `OPENAI_TIMEOUT_MS`：模型请求超时时间，默认 180 秒。
- `ALLOW_TEMPLATE_FALLBACK`：是否允许模型失败后使用内置模板兜底，默认 `false`。
- `STORAGE_PROVIDER`：对象存储 adapter，默认 `minio`，也支持 `s3`、`oss`、`local`。
- `STORAGE_ENDPOINT`：S3-compatible endpoint，本地 Docker Compose MinIO 默认 `http://localhost:19000`。
- `STORAGE_BUCKET`：对象存储 bucket。
- `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY`：对象存储访问凭据。
- `STORAGE_FORCE_PATH_STYLE`：MinIO 通常使用 `true`。
- `STORAGE_PUBLIC_BASE_URL`：对象公开访问 URL 前缀，本地 Docker Compose MinIO 默认 `http://localhost:19000/gameforge`。运行页优先使用 `/api/storage/{key}` 代理，公开 CDN 域名是可选优化。
- `STORAGE_LOCAL_ROOT`：仅 `STORAGE_PROVIDER=local` 时使用，测试兜底目录。

如果未配置 `OPENAI_API_KEY`，本地会使用受控模板生成器兜底，方便离线开发和验收。配置了 API key 时，默认不再静默兜底，避免模型失败时所有提示词都生成同一个默认游戏；如需离线演示可显式设置 `ALLOW_TEMPLATE_FALLBACK="true"`。

常用检查命令：

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run agent:test
npm run platform:smoke
npm run repair:artifact-urls
```

- `agent:test`：运行 Agent 失败注入和修复链路测试。
- `platform:smoke`：创建一条生成任务并验证平台生成闭环。
- `repair:artifact-urls`：检查历史记录中的外部对象 URL，默认 dry-run，确认后传入 `-- --write` 才会写库。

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
- `AI Neon Shooter`，published，`sourceType=generated`

首页默认显示至少三个 published 游戏。登录 demo 账号后，可以在 My Games 中看到 seed 游戏。seed 游戏都绑定了静态 bundle：

- `/generated-games/space-dodge/index.html`
- `/generated-games/coin-collector/index.html`
- `/generated-games/neon-shooter/index.html`

## 页面说明

- `/`：首页，展示平台 Hero 和所有 published 游戏，支持搜索和标签 / genre / style 筛选。
- `/games/[gameId]`：游戏详情页，展示封面、元信息、标签、玩法说明、manifest 摘要和 Play 入口；作者或 ADMIN 可上传封面。
- `/register`：注册新用户，注册成功后自动登录。
- `/login`：邮箱密码登录、GitHub OAuth 登录、Google 登录占位提示。
- `/create`：受保护页面，未登录会跳转 `/login`，提交标题、自由 prompt 和可选素材后创建生成任务。
- `/tasks/[taskId]`：受保护页面，展示生成状态、进度、日志、失败原因、Retry 和成功后的 Preview 入口。
- `/my-games`：受保护页面，展示当前用户创建的游戏，支持封面上传、发布、取消发布和删除自己的游戏。
- `/preview/[gameId]`：受保护页面，只有作者可以访问，使用 sandbox iframe 加载游戏 bundle。
- `/play/[gameId]`：游戏运行页，published 游戏公开访问，优先通过数据库中的 `bundleKey` 生成 `/api/storage/{key}` 代理 URL 加载游戏，并展示 Runtime Source 面板。

## API 说明

认证：

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/github`
- `GET /api/auth/github/callback`
- `GET /api/auth/google`，占位接口，返回登录页并提示 Google 登录暂未开发

国际化：

- `POST /api/i18n/locale`：设置 `gameforge_locale` cookie，支持 `en` / `zh`

游戏：

- `GET /api/games`，支持 `q`、`tag`、`genre`、`style`
- `GET /api/games/[gameId]`
- `POST /api/games/[gameId]/cover`
- `POST /api/games/[gameId]/publish`
- `POST /api/games/[gameId]/unpublish`
- `DELETE /api/games/[gameId]`
- `POST /api/games/[gameId]/play`
- `POST /api/games/[gameId]/like`，预留 stub
- `DELETE /api/games/[gameId]/like`，预留 stub
- `POST /api/games/[gameId]/favorite`，预留 stub
- `DELETE /api/games/[gameId]/favorite`，预留 stub
- `GET /api/my/games`

任务：

- `POST /api/tasks`
- `GET /api/tasks/[taskId]`
- `POST /api/tasks/[taskId]/retry`
- `GET /api/tasks/[taskId]/events`

## 验收功能对照表

| 验收项 | 当前实现 |
| --- | --- |
| 注册 / 登录 / 退出 / session | httpOnly cookie session，Navbar 通过 `/api/auth/me` 展示状态 |
| GitHub OAuth | 自定义 Auth 系统内接入 GitHub OAuth，复用数据库 Session 和 `OAuthAccount` |
| Google OAuth | 前端入口和 `/api/auth/google` 占位已预留，点击后返回登录页提示未开发 |
| 中英文切换 | Navbar 语言按钮可双向切换 en / zh，主要页面文案随 cookie 刷新 |
| 受保护页面访问控制 | `/create`、`/my-games`、`/tasks/[taskId]`、`/preview/[gameId]` 登录保护 |
| Home 至少 3 个 published 游戏 | seed 默认发布 `Space Dodge`、`Coin Collector`、`AI Neon Shooter` |
| 至少 1 个来自 Create/Prompt | seed 保留 `sourceType=generated` 示例；真实 Create 成功后也会创建 `sourceType=generated` draft，发布后出现在首页 |
| Home 卡片信息 | cover、标题、简介、作者、tags、genre、style、publishedAt、playCount、sourceType |
| Home 搜索筛选 | `/` 和 `GET /api/games` 支持 q、tag、genre、style 过滤 published 游戏 |
| 游戏详情页 | `/games/[gameId]` 展示元信息、玩法说明、manifest 摘要和 Play |
| 封面上传 | 作者或 ADMIN 可上传 16:9 封面，前端裁剪，后端校验、压缩并保存到 StorageService |
| Play 动态加载证据 | Runtime Source 面板展示 DB 中的 `bundleKey`、`bundleUrl`、`manifestKey`、`manifestUrl`、`sourceType`、版本和 storage provider；iframe 优先加载 `/api/storage/{key}` |
| Create 多模态输入 | 表单支持自由文字创意和 image/video/audio/zip/other files 上传，genre / style 由模型在 GameSpec 中推断，图片/音频/视频会生成 AssetAnalysis |
| Task 报告页 | 展示 status、progress、currentStep、logs、error、gameId、versionId、bundleUrl、manifestUrl、sourceType、assets、检查结果和 attempts |
| 生成结果闭环 | 成功后可 Preview、Publish、View Manifest，发布后 Home 可见，Play iframe 运行 |

## Home 与封面上传

首页只展示 `status=published` 的游戏。卡片展示封面、标题、作者、简介、标签、发布时间、游玩次数、genre、style、Details 和 Play。没有 `coverUrl` 时使用默认 16:9 占位图。

Home 查询通过服务层封装，不在页面中直接拼接 Prisma 查询。支持轻量筛选：

```text
/?q=space&tag=arcade&genre=dodge&style=pixel
GET /api/games?q=space&tag=arcade&genre=dodge&style=pixel
```

封面上传入口在 `/my-games` 和作者视角的 `/games/[gameId]`。上传规则：

- 只有作者或 ADMIN 可以上传或更换封面。
- 前端使用固定 16:9 裁剪框，支持拖拽和缩放。
- 裁剪结果低于 `800x450` 会被拒绝。
- 后端再次校验 `image/*`、最大 5MB、实际分辨率至少 `800x450`。
- 后端使用 `sharp` 输出 `1280x720` webp，quality 80。
- 最终封面通过 `StorageService` 保存到 `covers/{gameId}/cover.webp`，并更新 `Game.coverUrl`。

## Create 多模态输入说明

Create 表单使用 `multipart/form-data` 提交：

- `title`、`prompt`
- `assets[]`：支持 image、video、audio、zip 和其他文件

上传文件会写入 `StorageService`，对象 key 形如：

```text
assets/tasks/<taskId>/<filename>
```

每个文件会创建 `Asset` 记录，包含 `userId`、`taskId`、可选 `gameId`、`filename`、`mimeType`、`size`、`type`、`url`、`storageKey`、`storageProvider`、`status` 和 `metadata`。

任务运行时会生成 `AssetAnalysis`：

- 图片：使用 `sharp` 提取尺寸、格式、透明度和主色；如果配置 `OPENAI_VISION_MODEL`，会额外调用视觉模型生成 summary、objects、style 和 possibleUsage。
- 音频：使用 `ffprobe` 获取 duration、format、sampleRate、channels，并按时长判断 `background_music` 或 `sound_effect`。
- 视频：使用 `ffprobe` 获取 duration、width、height、fps，并用 `ffmpeg` 抽取 3 到 5 张关键帧；关键帧上传到 StorageService 后复用图片分析，最后合成为视频摘要。
- zip / other：保留基础 metadata fallback，不影响主流程。

任务页会展示素材状态 `uploaded / analyzing / ready / failed`、分析摘要、tags 和建议用途。

## Asset / Storage 设计

`Asset` 用于记录用户上传素材和后续游戏素材。生成任务创建时资产先关联 `taskId`，生成成功后会同步关联到新建或编辑后的 `gameId`。

`StorageService` 负责所有对象读写：

```text
lib/storage/types.ts
lib/storage/local-storage.ts
lib/storage/index.ts
```

当前默认使用 S3-compatible adapter，可直接连接本地 MinIO。`LocalObjectStorageService` 仅作为测试兜底；业务层只使用对象 key，不直接拼接或读取 `public/storage`。线上接 OSS / S3 / R2 时保持 key 结构不变并替换 endpoint、bucket 和凭据即可；如提供 CDN URL，可作为对象公开访问优化。

## 动态加载机制

- `Game.bundleKey` / `GameVersion.bundleKey` 是对象存储中的游戏入口 key。
- `Game.manifestKey` / `GameVersion.manifestKey` 是对象存储中的 manifest key。
- `Game.bundleUrl` 是兼容历史记录和调试展示的运行入口；有 `bundleKey` 时会转换为 `/api/storage/{key}`。
- `Game.manifestUrl` 是兼容历史记录和调试展示的 manifest 入口；有 `manifestKey` 时会转换为 `/api/storage/{key}`。
- `storageProvider` 记录对象来源，本地默认为 `minio`。
- `Game.sourceType` 区分 `seed`、`generated`、`remix`。
- `Game.currentVersionId` 指向当前版本。
- Play / Preview 页面只读取数据库中的这些字段，不硬编码 React 游戏组件。浏览器侧使用 `artifactDisplayUrl()` 的 key-first 规则，避免把 `localhost:19000` 这类服务端对象存储地址直接暴露给远端用户。

证明方式：

1. 打开 `/tasks/[taskId]` 查看 `bundleKey`、`manifestKey`、`bundleUrl`、`manifestUrl`、`gameId`、`versionId` 和检查结果。
2. 点击 Preview 确认 draft 可在 sandbox iframe 运行。
3. 点击 Publish 后回到首页，卡片显示 `Created from prompt` 或 `Generated by AI`。
4. 打开 `/play/[gameId]`，Runtime Source 面板会显示 DB URL、对象 key 和实际 iframe URL。

## LangGraph Agent 生成流程

当前版本使用 LangGraph.js 实现受控 Code Agent 静态游戏生成流程：

```text
Create 输入创意
→ 创建 GenerationTask
→ analyzeAssets 生成 AssetAnalysis
→ LangGraph brainstorm
→ designGameSpec 推断 genre / style、玩法和运行协议
→ generateCode / loadExistingVersion
→ 写入临时目录
→ safetyCheck
→ browser runtime probe / sandboxTest
→ 失败则最多自动修复 2 次
→ artifact-normalizer 补齐 manifest / gameSpec / editSpec
→ 通过后复制被 manifest 绑定的素材到 bundle/assets 并写入 StorageService
→ verifyPublishedArtifact 从 StorageService 读回打包产物并再次运行静态检查和浏览器探针
→ 创建 draft Game 或新 GameVersion
→ Preview
→ Publish
→ Home / Play
```

生成器优先使用 OpenAI-compatible API：

```text
OPENAI_BASE_URL
OPENAI_API_KEY
OPENAI_MODEL
```

业务逻辑不绑定具体模型厂商。生成链路优先让模型根据标题、prompt 和素材分析自由设计 GameSpec，不依赖 Genre / Style 模板选择。没有配置 API key 时，会使用内置受控模板兜底。配置了 API key 时，模型超时或调用失败会让任务失败并写入日志；只有显式设置 `ALLOW_TEMPLATE_FALLBACK="true"` 才会在失败后按关键字匹配模板兜底。

Agent 只允许生成静态 bundle 文件：

```text
index.html
main.js
style.css
manifest.json
gameSpec.json
editSpec.json
assets/*
```

Agent 不会修改平台页面、后端 API、数据库 schema、配置文件、`.env`、`package.json` 或项目根目录业务代码。

`manifest.json` 描述入口、文件、素材绑定和 runtime events；`gameSpec.json` 保存模型设计出的玩法、genre、style、规则和实体；`editSpec.json` 描述后续安全修改字段。Agent 输入中的素材结构包含 `assetId`、`url`、`filename`、`type`、`bundlePath` 和 `analysis`。模型只能引用服务端提供的 `./assets/...` 相对路径，不能在游戏运行时 fetch 上传素材 URL。

如果 Agent 使用素材，`manifest.json` 必须记录绑定关系：

```json
{
  "assets": [
    {
      "role": "player_sprite",
      "path": "assets/cat.png",
      "sourceAssetId": "asset_123"
    }
  ]
}
```

打包阶段会校验 `sourceAssetId` 属于当前任务、`path` 位于 `assets/` 下、文件类型在白名单内，然后通过 `StorageService.getObject()` 读取上传素材并复制到游戏 bundle 的 `assets/` 目录。

生成游戏还必须发送运行时生命周期事件：

```js
window.parent.postMessage({ type: "GAME_BOOT" }, "*")
window.parent.postMessage({ type: "GAME_READY" }, "*")
window.parent.postMessage({ type: "GAME_LOOP_STARTED" }, "*")
window.parent.postMessage({ type: "GAME_FIRST_RENDER" }, "*")
```

Preview 页面会监听 iframe `postMessage` 并显示这些 runtime events，便于排查黑屏、未启动 game loop 或首帧未渲染的问题。

## 实时进度机制

任务状态写入 `GenerationTask`：

- `status`
- `progress`
- `currentStep`
- `attemptCount`
- `logs`
- `errorMessage`
- `gameId`
- `versionId`
- `bundleUrl`
- `bundleKey`
- `manifestUrl`
- `manifestKey`

任务页优先使用 SSE：

```text
GET /api/tasks/[taskId]/events
```

浏览器不支持 SSE 或连接中断时，页面仍保留轮询刷新。

`GenerationTask.logs` 使用结构化事件：

```ts
{
  timestamp: string
  level: "info" | "warn" | "error"
  stage: string
  message: string
  data?: unknown
}
```

任务详情页会展示 Agent 步骤日志、检查结果、runtime console、失败请求、缺失 lifecycle events 和截图证据。

## 自我修正与安全检查

生成文件发布前必须通过检查：

- `index.html`、`main.js`、`style.css`、`manifest.json` 必须存在。
- `manifest.json` 必须可解析，且 `entry` 为 `index.html`。
- `gameSpec.json` 和 `editSpec.json` 会由 artifact normalizer 补齐并随 bundle 上传。
- `index.html` 必须引用 `./style.css` 和 `./main.js`。
- `main.js` 必须通过 `node --check`。
- 文件路径必须位于允许列表内，防止 `../` 路径穿越。
- `manifest.json.assets[]` 只能声明 bundle 内部 `assets/` 相对路径，并且必须包含 `role` 和 `sourceAssetId`。

安全检查会拒绝以下能力：

- `fetch`
- `XMLHttpRequest`
- `WebSocket`
- `localStorage`
- `sessionStorage`
- `document.cookie`
- `eval`
- `new Function`
- 外部 script
- `iframe`
- `window.top`

`window.parent.postMessage` 仅允许用于发送 `GAME_*` 生命周期事件，不允许传递登录态、token 或访问父页面 DOM。

如果检查失败，错误会写入任务日志并反馈给 LangGraph 的 `fixFiles` 节点，最多自动修复 2 次。超过次数后任务标记为 `failed`，错误写入 `GenerationTask.errorMessage`，用户可在任务页点击 Retry。

## Browser Runtime Probe 与沙箱测试

当前实现 `SandboxService` 抽象，并提供 `LocalSandboxService`：

- 复用安全扫描。
- 校验 HTML / manifest。
- 使用 `node --check main.js` 做语法检查。
- 使用 Playwright Chromium 打开临时目录里的 `index.html`。
- 捕获 `console.log/warn/error`、`pageerror` 和资源加载失败。
- 等待并校验 `GAME_BOOT`、`GAME_READY`、`GAME_LOOP_STARTED`、`GAME_FIRST_RENDER`。
- 截图并采样 canvas / page 像素，识别黑屏、白屏和空白画面。
- 输出 `RuntimeReport` 到任务日志；失败时把 console/pageerror/404/缺失事件/像素结果反馈给 fixer。

已预留 `DockerSandboxService` 和 `E2BSandboxService` 类型，后续可以把临时目录检查迁移到 Docker / E2B。

## 多轮修改流程

Preview 页面提供 `Modify this game` 输入框。提交后：

```text
读取当前 bundle 文件
→ 创建 taskType=edit 的 GenerationTask
→ LangGraph loadExistingVersion
→ apply edit instruction
→ safetyCheck / sandboxTest / fixFiles
→ 创建新的 GameVersion
→ 更新 Game.currentVersionId / bundleUrl / bundleKey / manifestUrl / manifestKey
→ Preview 新版本
```

当前不提供复杂版本切换 UI，只保存新版本并让当前游戏指向最新版本。

## 本地 MinIO 模拟 OSS

生成成功后，文件通过 `StorageService` 写入对象 key：

```text
games/generated/<taskId-slug>/index.html
games/generated/<taskId-slug>/main.js
games/generated/<taskId-slug>/style.css
games/generated/<taskId-slug>/manifest.json
games/generated/<taskId-slug>/gameSpec.json
games/generated/<taskId-slug>/editSpec.json
```

本地推荐用 Docker Compose 启动 MinIO 模拟线上 OSS。Compose 只负责资源依赖，不打包或运行 Next.js 应用：

```bash
docker compose up -d
```

`docker-compose.yml` 会启动：

- `minio`：对象存储服务，API 端口 `19000`，控制台 `19001`。
- `minio-init`：自动创建 `gameforge` bucket 并设置公开下载。

本地账号：

```text
username: minioadmin
password: minioadmin
console: http://localhost:19001
```

启动后，`STORAGE_PROVIDER=minio` 即可让游戏包和素材通过 S3-compatible API 上传。业务层不依赖本地路径；读取旧 bundle、manifest、aspect ratio 和发布后验证都通过 `StorageService.getObject()` 完成。线上迁移时保持 key 结构不变，替换为真实 OSS endpoint 和凭据；CDN URL 可选，iframe 默认可通过 Next.js `/api/storage/{key}` 代理访问。

## 当前限制

- 只生成静态 HTML / CSS / JavaScript / Canvas 游戏。
- 不引入 npm 包，不依赖外部 CDN。
- 不生成图片或音频素材。
- 不做真实 Docker / E2B 沙箱隔离。
- 不做复杂多 Agent 并行协作或外部工具生态。
- 不做排行榜、评论、点赞、收藏完整交互。

后续可以把临时目录执行与检查迁移到 Docker / E2B 沙箱，以获得更强的运行隔离。


## iframe 安全说明

所有游戏都通过 iframe 加载，并且 iframe 固定使用：

```html
sandbox="allow-scripts"
```

不会添加 `allow-same-origin`、`allow-forms`、`allow-popups` 或 `allow-top-navigation`。

游戏运行在 sandbox iframe 中，与主站登录态隔离。当前版本只允许加载静态游戏文件，不执行服务端代码，也不会把用户 token、cookie 或 session 信息传入 iframe。

Play 和 Preview 页面使用统一的 `GameFrame`：

- iframe 始终使用 `sandbox="allow-scripts"`。
- 游戏文档在虚拟视口中完整排版，再按容器尺寸等比缩放，避免只显示局部画面。
- 桌面端 Play / Preview 使用右侧固定运行框架，左侧信息栏独立滚动。
- 移动端保持上下排列，避免固定高度影响小屏使用。

## 扩展预留设计

当前阶段主线仍然是 Create → Task → Bundle → Preview → Publish → Home → Play 的闭环。以下能力只做浅预留，不影响当前 MVP 使用。

- OAuth：已接入 GitHub 登录，并复用 `OAuthAccount`、数据库 Session 和现有权限系统；Google 已有前端入口和占位 route，真实 provider 流程待后续接入。
- StorageService：已新增对象存储抽象，默认使用 S3-compatible adapter 连接本地 MinIO；线上可切换为 S3、R2、OSS 等服务。
- Agent：当前生成主线位于 `lib/agent/` 和 `lib/platform/generation.ts`，由 LangGraph 节点完成 GameSpec 设计、代码生成、静态检查、浏览器探针、产物打包和发布后验证；模板生成只作为无 API key 或显式允许时的兜底。
- GenerationTask：已预留任务状态、进度、日志、错误信息、失败重试次数、bundle/manifest URL、开始和结束时间字段。
- GameVersion：已预留版本管理、重新生成、回滚和 Remix 能力，seed 数据会为每个 demo 游戏创建一条初始 version。
- Asset：已实现 Create 上传入口、任务/游戏关联和 AssetAnalysis；当前可做图片基础视觉分析、音频/视频元信息分析和视频关键帧摘要，后续可接更强 VLM / 音频理解模型。
- Like/Favorite：已预留 `GameLike` 和 `GameFavorite` 数据模型，并提供登录保护的 API stub，当前不做完整前端交互。
- Admin role：已预留 ADMIN 平台维护权限，当前不实现完整 `/admin` 后台。

## Session 说明

应用使用数据库 Session 保存登录状态。登录或注册成功后，服务端生成随机 session token，原始 token 只写入 `httpOnly` cookie；数据库 `Session` 表只保存 token 的 SHA-256 hash、用户 ID 和过期时间。退出登录会删除当前数据库 Session 并清空 cookie。

前端不会读取或存储 `passwordHash`。API 返回用户信息时只返回 `id`、`email`、`nickname`、`role`。

权限判断集中在 `lib/auth.ts`：

- `getCurrentUser`：根据 cookie token hash 查找当前用户。
- `requireUser`：用于必须登录的服务端流程。
- `canManageGame`：作者或 ADMIN 可以管理游戏。
- `canPreviewGame`：published 游戏公开可访问，draft 游戏仅作者或 ADMIN 可访问。

## GitHub OAuth 登录

当前版本已在自定义 Auth 系统内接入 GitHub OAuth，没有使用 NextAuth。登录页提供 `Continue with GitHub` 按钮，请求范围仅为 `read:user user:email`。

本地 `.env` 需要配置：

```env
APP_URL="http://localhost:7300"
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
GITHUB_CALLBACK_URL="http://localhost:7300/api/auth/github/callback"
```

GitHub OAuth App 建议配置：

```text
Homepage URL: http://localhost:7300
Authorization callback URL: http://localhost:7300/api/auth/github/callback
```

OAuth 流程：

1. `GET /api/auth/github` 生成 GitHub 授权地址，并写入 httpOnly `state` cookie。
2. `GET /api/auth/github/callback` 校验 `state`，防止 CSRF。
3. 使用 `code` 换取 GitHub `access_token`。
4. 调用 `/user` 获取 GitHub 账号；如果没有公开邮箱，再调用 `/user/emails` 获取 primary verified email。
5. 使用 GitHub `user.id` 作为 `providerAccountId` 查找 `OAuthAccount`。
6. 已绑定则直接登录；未绑定但邮箱已存在则绑定已有 `User`；邮箱不存在则创建新 `User`，默认 `role = USER`。
7. 登录态复用 `createSession`，写入同一套数据库 Session 和 httpOnly cookie。

Google 登录当前是产品占位：登录页显示 `Continue with Google`，点击 `GET /api/auth/google` 后回到 `/login?error=google_not_implemented` 并展示“Google 登录暂未开发”。后续接入 Google 等 provider 时，应继续复用 `OAuthAccount`、`createSession`、`/api/auth/me` 和 `lib/auth.ts` 的权限封装，避免把 auth service 写死为 password provider。

## 中英文切换

平台主要文案通过轻量 i18n 字典管理：

- 共享字典：`lib/i18n-shared.ts`
- 服务端 cookie 读取：`lib/i18n.ts`
- 切换接口：`POST /api/i18n/locale`
- 切换组件：`components/LanguageToggle.tsx`

语言状态保存在 `gameforge_locale` cookie 中，支持：

```text
en
zh
```

Navbar 的语言按钮可在中英文之间双向切换。当前已覆盖 Navbar、首页、登录、注册、Create、My Games 页面标题、首页筛选和游戏卡片主要操作文案；任务页、游戏详情页、Preview/Play 细节面板仍有部分英文文案，后续可以继续收敛到同一字典。
