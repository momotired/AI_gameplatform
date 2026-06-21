# 系统设计文档

## 1. 系统概览

GameForge AI 是一个 AI Native 静态 Web 小游戏平台。当前版本支持用户登录、游戏创建任务、LangGraph Agent 生成静态游戏 bundle、对象存储托管、发布后产物验证、Preview、Publish 和 Play iframe 运行闭环。

```mermaid
flowchart LR
  U[用户浏览器] --> NX[Next.js App Router]
  U --> I18N[Locale Cookie en/zh]
  NX --> API[Route Handlers API]
  API --> DB[(SQLite + Prisma)]
  API --> GH[GitHub OAuth]
  API --> AG[LangGraph Code Agent]
  AG --> LLM[OpenAI-compatible Model API]
  AG --> SB[Local Sandbox Check]
  AG --> ST[StorageService]
  ST --> OSS[(MinIO / S3-compatible OSS)]
  NX --> PX[/api/storage key proxy]
  DB --> NX
  PX --> OSS
  NX --> IF[Sandbox iframe Runtime]
  PX --> IF
```

## 2. 核心页面与流程

- `/`：展示 published 游戏列表。
- `/create`：登录用户输入标题、自由 prompt 和可选素材，创建 `GenerationTask`；genre / style 由模型在 GameSpec 中推断。
- `/tasks/[taskId]`：展示状态、进度、日志、检查结果、bundleUrl、manifestUrl、gameId、versionId，并提供 Preview / Publish / Retry。
- `/preview/[gameId]`：作者或 ADMIN 预览 draft / published 游戏，支持发起修改任务。
- `/play/[gameId]`：公开运行 published 游戏，优先根据数据库 `bundleKey` 生成 `/api/storage/{key}` iframe URL；桌面端右侧固定游戏运行框架，左侧信息栏独立滚动；移动端上下排列。
- `/games/[gameId]`：展示游戏元信息、玩法说明、manifest 摘要和 Play 入口。
- 登录页：支持邮箱密码、GitHub OAuth、Google 登录占位。
- Navbar：支持 `en` / `zh` 双向切换，主要页面文案从 locale cookie 读取。

## 3. 核心接口

认证接口：

- `POST /api/auth/register`：注册并写入 httpOnly session。
- `POST /api/auth/login`：登录并写入 httpOnly session。
- `POST /api/auth/logout`：清除 session。
- `GET /api/auth/me`：返回当前用户、`role` 和当前 locale。
- `GET /api/auth/github`：发起 GitHub OAuth，写入 state cookie。
- `GET /api/auth/github/callback`：校验 state，用 code 换 token，绑定或创建用户并写入 session。
- `GET /api/auth/google`：Google 登录占位，返回登录页并提示暂未开发。

国际化接口：

- `POST /api/i18n/locale`：设置 `gameforge_locale` cookie，支持 `en` / `zh`。

游戏接口：

- `GET /api/games`：返回 published 游戏列表。
- `GET /api/games/[gameId]`：返回游戏详情；draft 仅作者或 ADMIN 可访问。
- `POST /api/games/[gameId]/publish`：作者或 ADMIN 发布游戏。
- `POST /api/games/[gameId]/unpublish`：作者或 ADMIN 取消发布。
- `DELETE /api/games/[gameId]`：作者或 ADMIN 删除游戏及相关产物。
- `POST /api/games/[gameId]/play`：published 游戏 `playCount + 1`。
- `POST /api/games/[gameId]/edit`：基于当前版本创建修改任务。

任务接口：

- `POST /api/tasks`：创建生成任务，关联上传素材；`genre` / `style` 为可选兼容字段，不再要求前端选择。
- `GET /api/tasks/[taskId]`：查询任务详情。
- `GET /api/tasks/[taskId]/events`：任务进度事件流。
- `POST /api/tasks/[taskId]/retry`：失败任务重试。

## 4. 数据模型

主要模型位于 `prisma/schema.prisma`：

- `User`：账号、密码哈希、昵称、`role USER/ADMIN`。
- `Session`：数据库 session，cookie 保存原始随机 token，数据库保存 SHA-256 token hash 和过期时间。
- `OAuthAccount`：第三方登录账号绑定；当前 GitHub 已接入，Google 仍为占位。
- `Game`：游戏主表，包含状态、作者、元信息、`bundleUrl`、`bundleKey`、`manifestUrl`、`manifestKey`、`storageProvider`、`sourceType`、`tags`、`currentVersionId`。
- `GenerationTask`：生成任务，包含状态、进度、当前步骤、日志、错误、尝试次数、任务类型、产物 URL/key/provider、关联 game/version。
- `GameVersion`：游戏版本，支持重新生成、修改和回滚预留。
- `Asset`：上传素材，包含文件名、mimeType、size、url、storageKey、storageProvider、taskId/gameId 和分析状态。
- `AssetAnalysis`：素材结构化分析结果，记录 summary、tags、metadata、semantic 和 rawOutput。
- `GameLike` / `GameFavorite`：社区互动能力预留。

## 5. Agent 工作流

Agent 使用 LangGraph.js 编排，所有写入先进入临时目录，检查通过后再上传到 StorageService，并在上传后从 StorageService 读回产物做二次验证。

```mermaid
flowchart TD
  A[brainstormNode] --> B[analyzeAssets]
  B --> C[designGameSpecNode]
  C --> D{taskType}
  D -->|create| E[generateCodeNode]
  D -->|edit| F[loadExistingVersion]
  F --> E
  E --> G[writeTempFiles]
  G --> H[safetyCheckNode]
  H -->|pass| I[testRuntimeNode]
  H -->|fail and attempts < 2| J[fixFiles]
  I -->|pass| K[packageArtifactNode]
  I -->|fail and attempts < 2| J
  K -->|packaged| L[verifyPublishedArtifactNode]
  L -->|pass| M[done]
  L -->|fail and attempts < 2| J
  J --> G
  H -->|failed finally| N[markFailed]
  I -->|failed finally| N
  L -->|failed finally| N
```

`designGameSpecNode` 负责从标题、prompt 和素材分析中推断 genre、style、核心循环、实体、规则和 runtime 要求。`artifact-normalizer` 会补齐协议文件，确保产物包含 `manifest.json`、`gameSpec.json` 和 `editSpec.json`。

Agent 只允许输出 `index.html`、`main.js`、`style.css`、`manifest.json`、`gameSpec.json`、`editSpec.json` 和 `assets/*`。生成成功后创建 draft `Game` 和 `GameVersion`；修改成功后创建新的 `GameVersion` 并更新 `Game.currentVersionId`。

## 6. 远端产物协议

业务代码通过 `StorageService` 读写对象，不直接写 `public/storage`。

对象存储接口：

- `putObject({ key, content, contentType })`
- `getObject(key)`
- `deleteObject(key)`
- `deletePrefix(prefix)`
- `getPublicUrl(key)`
- `getProvider()`

推荐 key 规范：

- 游戏 bundle：`games/generated/<taskId>-<slug>/index.html`
- 游戏脚本：`games/generated/<taskId>-<slug>/main.js`
- 游戏样式：`games/generated/<taskId>-<slug>/style.css`
- manifest：`games/generated/<taskId>-<slug>/manifest.json`
- GameSpec：`games/generated/<taskId>-<slug>/gameSpec.json`
- EditSpec：`games/generated/<taskId>-<slug>/editSpec.json`
- 上传素材：`assets/tasks/<taskId>/<filename>`

数据库同时保存公开 URL、对象 key 和 provider。`bundleKey` / `manifestKey` 是权威定位字段；Play / Preview 页面通过 `artifactDisplayUrl()` 优先生成 `/api/storage/{key}`，只在缺少 key 时兼容历史 `bundleUrl`。默认本地 provider 为 MinIO / S3-compatible，线上可切换真实 OSS；CDN 或公开读域名是可选优化，不是 iframe 运行的硬依赖。

## 7. 安全方案

- 登录态使用数据库 Session + httpOnly cookie，不暴露给前端脚本；退出登录删除当前 Session。
- GitHub OAuth 使用 state cookie 做 CSRF 防护；如果 GitHub 用户没有公开邮箱，会读取 primary verified email。
- Google OAuth 目前只有入口和占位 route，尚未进入真实授权。
- 语言偏好使用 `gameforge_locale` cookie，仅保存 `en` / `zh`，不参与权限判断。
- 权限模型使用 `USER` / `ADMIN`，普通用户只能管理自己的游戏，ADMIN 权限已预留。
- draft 游戏仅作者或 ADMIN 可访问，published 游戏公开访问。
- 游戏运行统一使用 `<iframe sandbox="allow-scripts">`，不传入 cookie、token 或 session。
- `GameFrame` 使用虚拟视口和等比缩放保证游戏整页可见；桌面端右侧运行框架固定，左侧元信息独立滚动。
- Agent 安全检查要求必备文件存在、manifest 可解析、HTML 引用本地脚本和样式、`main.js` 通过 `node --check`。
- 禁止生成内容包含 `fetch`、`XMLHttpRequest`、`WebSocket`、`localStorage`、`sessionStorage`、`document.cookie`、`eval`、`new Function`、外部 script、iframe、`window.top`。
- `window.parent.postMessage` 仅允许用于发送 `GAME_*` 生命周期事件，不允许访问父页面 DOM 或传递登录态。
- 路径通过白名单和 normalize 防止 `../` 路径穿越。
- 对象存储不要求 bucket 对公网公开；只要 Next.js 服务端能通过 `StorageService.getObject()` 读取对象，iframe 就可通过 `/api/storage/{key}` 代理加载。生产环境可额外配置 CDN 只读公开访问。

## 8. 已知问题

- 当前沙箱测试已包含本地 Playwright runtime probe，但尚未接入 Docker / E2B 强隔离运行环境。
- 上传图片、音频、视频已有基础 AssetAnalysis 和可选 VLM 接口；生产级视觉/音频/视频理解仍需加强。
- Google OAuth 真实 provider 流程尚未实现，目前点击后返回登录页提示未开发。
- 国际化当前覆盖主要平台页面，任务详情、游戏详情和运行页仍有部分英文文案。
- ADMIN 后台、排行榜、评论、完整点赞收藏交互尚未实现。
- SQLite 适合本地开发，生产环境应迁移到 PostgreSQL 或 MySQL。
- MinIO bucket 需要本地或部署环境准备；公开读策略仅在直接使用对象公开 URL 或 CDN 时需要。
- 游戏 iframe 暂未接入 postMessage 分数上报和防作弊协议。
