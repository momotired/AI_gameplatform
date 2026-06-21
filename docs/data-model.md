# 数据模型

本文说明当前 Prisma 数据模型如何表达用户、游戏、版本、素材、生成任务、Agent 日志和发布状态。权威定义位于 `prisma/schema.prisma`。

## 总览

```mermaid
erDiagram
  User ||--o{ Session : owns
  User ||--o{ OAuthAccount : links
  User ||--o{ Game : creates
  User ||--o{ GenerationTask : starts
  User ||--o{ Asset : uploads
  Game ||--o{ GameVersion : has
  Game ||--o{ GenerationTask : produced_by
  Game ||--o{ Asset : uses
  GenerationTask ||--o{ Asset : receives
  GenerationTask }o--|| GameVersion : writes
  Asset ||--o| AssetAnalysis : analyzed_as
```

核心关系是：用户创建任务，任务调用 Agent 生成静态产物，产物写入对象存储，数据库保存对象 key / URL，并创建或更新游戏与版本记录。

## 用户与认证

`User` 表保存账号主体，包含 `email`、`passwordHash`、`nickname` 和 `role`。`role` 使用 `USER` / `ADMIN` 两级权限；Player / Creator 是业务行为，不是独立账号类型。

`Session` 保存登录态。浏览器 cookie 只保存原始随机 token，数据库保存 `tokenHash` 和 `expiresAt`。`OAuthAccount` 保存第三方账号绑定，目前用于 GitHub OAuth，按 `provider + providerAccountId` 唯一。

## 游戏与发布状态

`Game` 是当前可展示和可管理的游戏主表。关键字段包括：

- `creatorId`：游戏作者。
- `title`、`description`、`prompt`、`genre`、`style`、`tags`：展示与检索元数据；生成游戏的 `genre` / `style` 由 Agent 从提示词推断。
- `status`：发布状态，当前使用字符串值 `draft` / `published`。
- `publishedAt`：发布时间；取消发布时置空。
- `currentVersionId`：当前运行版本。
- `bundleKey`、`manifestKey`、`gameSpecKey`、`editSpecKey`：对象存储中的权威产物位置。
- `bundleUrl`、`manifestUrl`、`gameSpecUrl`、`editSpecUrl`：兼容历史记录和调试展示的 URL。
- `sourceType`：来源标记，例如 `seed`、`generated`、`remix`。

发布接口将 `status` 设为 `published` 并写入 `publishedAt`；取消发布将 `status` 改回 `draft` 并清空 `publishedAt`。公开 Play 只允许访问 `published` 游戏，draft 仅作者或 ADMIN 可预览和管理。

## 版本

`GameVersion` 记录每次生成或编辑后的静态产物版本。`gameId + version` 唯一，`Game.currentVersionId` 指向当前版本。

版本表重复保存 `title`、`prompt`、产物 key / URL、`storageProvider`、`sourceType` 和 `notes`。这样即使 `Game` 主表更新，历史版本仍能追踪当次生成输出。当前 UI 默认使用最新版本，后续可基于该表扩展回滚和版本切换。

## 素材与素材分析

`Asset` 表记录用户上传或任务关联的素材。素材可以先关联 `taskId`，生成成功后再关联 `gameId`。关键字段包括 `type`、`url`、`storageKey`、`storageProvider`、`filename`、`mimeType`、`size`、`status` 和 `metadata`。

`AssetAnalysis` 与 `Asset` 一对一，用于保存分析结果：

- `kind`：分析类型，例如 image、audio、video。
- `summary`：给 Agent 使用的摘要。
- `tags`：JSON 字符串数组。
- `metadata`：尺寸、时长、格式等结构化信息。
- `semantic`：模型或本地分析得到的语义信息。
- `rawOutput`：可选的原始模型输出。

Agent 只能把素材复制到生成 bundle 的 `assets/` 目录并通过相对路径引用，不能在游戏运行时 fetch 上传素材 URL。

## 生成任务

`GenerationTask` 是异步生成流程的状态表。`taskType` 当前主要为 `create` 或 `edit`。任务创建时写入 `prompt` JSON，包含标题、提示词、可选历史兼容的 genre/style、素材 ID 和素材摘要。

关键状态字段：

- `status`：任务状态，例如 `pending`、`planning`、`generating`、`checking`、`testing`、`fixing`、`packaging`、`success`、`failed`。
- `progress`：0 到 100 的进度值。
- `currentStep`：当前 Agent 节点或平台步骤，例如 `designGameSpecNode`、`testRuntimeNode`、`verifyPublishedArtifactNode`。
- `attemptCount`：Agent 自动修复尝试次数。
- `retryCount`：用户点击 Retry 的次数。
- `errorMessage`、`errorCategory`、`failedNode`、`retryAvailable`：失败分类和重试控制。
- `gameId`、`versionId`：成功后关联创建或更新的游戏和版本。
- 产物字段：`bundleKey`、`manifestKey`、`gameSpecKey`、`editSpecKey` 及对应 URL。

任务页和 SSE 接口读取这些字段展示进度、错误、产物地址和预览入口。

## Agent 日志

当前没有独立的 AgentLog 表。Agent 日志以内嵌 JSON 数组保存在 `GenerationTask.logs` 字符串字段中，由 `lib/task-logs.ts` 统一创建和解析。

日志结构为：

```ts
{
  timestamp: string
  level: "info" | "warn" | "error"
  stage: string
  message: string
  data?: unknown
}
```

`stage` 通常对应平台步骤或 LangGraph 节点，`data` 可保存 runtime report、检查结果、错误摘要等调试信息。该设计便于当前 MVP 快速展示完整任务日志；如果后续需要按节点查询、分页、检索或审计，可拆分为独立 `AgentLog` 表。

## 对象存储字段

游戏、版本和任务都会保存对象存储信息。`*Key` 是权威定位字段，运行时优先通过 `/api/storage/{key}` 代理读取；`*Url` 用于兼容历史数据和调试展示。

常见 key：

```text
games/generated/<taskId>-<slug>/index.html
games/generated/<taskId>-<slug>/main.js
games/generated/<taskId>-<slug>/style.css
games/generated/<taskId>-<slug>/manifest.json
games/generated/<taskId>-<slug>/gameSpec.json
games/generated/<taskId>-<slug>/editSpec.json
assets/tasks/<taskId>/<filename>
```

## 远端产物协议

Agent 生成的游戏以静态 bundle 形式交付给 Play / Preview。bundle 上传到对象存储后，数据库保存入口 key，前端不会拼接对象存储公网地址，而是用 `/api/storage/{key}` 代理读取。

标准文件结构：

```text
games/generated/<taskId>-<slug>/
  index.html
  main.js
  style.css
  manifest.json
  gameSpec.json
  editSpec.json
  assets/
    <copied-uploaded-assets>
```

`index.html` 是 iframe 入口，必须引用 `./style.css` 和 `./main.js`。`main.js` 是游戏逻辑，必须发送 `GAME_BOOT`、`GAME_READY`、`GAME_LOOP_STARTED`、`GAME_FIRST_RENDER` 生命周期事件，供 `GameFrame` 和任务页判断是否真正运行。

`manifest.json` 是 Play 侧和验收侧的产物索引，包含入口文件、脚本样式路径、素材绑定、标签、控制说明、runtime protocol、`gameSpecPath` 和 `editSpecPath`。如果使用上传素材，`manifest.assets[]` 必须写明：

```json
{
  "role": "player_sprite",
  "path": "assets/player.png",
  "sourceAssetId": "asset_123"
}
```

打包阶段会验证 `sourceAssetId` 属于当前任务，`path` 位于 bundle 内部 `assets/`，并通过 `StorageService.getObject()` 从上传素材 key 读取内容后复制到游戏 bundle。游戏运行时只能引用 `./assets/...`，不能访问原始上传 URL。

`gameSpec.json` 保存模型规划出的玩法、genre、style、实体、规则、素材绑定和运行要求。`editSpec.json` 保存后续可安全修改的字段及影响范围。`artifact-normalizer` 会补齐这三个协议文件，`verifyPublishedArtifactNode` 会从对象存储读回上传后的文件并再次运行静态检查和浏览器探针。

## 安全隔离

### 上传素材

上传素材先写入 `assets/tasks/<taskId>/...`，并创建 `Asset` 记录。文件名通过 `safeStorageName()` 规范化，业务侧按 `storageKey` 读取，不信任用户提供的路径。图片、音频、视频会进入 `AssetAnalysis`；分析失败时写入 fallback metadata，不阻断主流程。

Agent 不直接获得服务端文件路径或密钥，只获得素材 ID、类型、文件名、大小、分析摘要和可选 `bundlePath`。只有图片、音频、视频等允许运行时使用的素材会生成 bundlePath；zip / other 默认只作为参考元数据，不直接复制到游戏运行包。

### Prompt Injection

用户 prompt 和素材分析都视为不可信输入。LLM 提示词明确限制输出范围：只能生成静态 HTML / CSS / JavaScript / Canvas 游戏文件，不能请求平台代码、环境变量、后端接口或外部资源。平台不把 `.env`、数据库连接、session token、OSS 凭据传入 Agent 输入。

Prompt Injection 的主要防线不依赖模型自觉遵守，而是后置校验：生成文件必须通过路径白名单、协议校验、禁止能力扫描、`node --check` 和浏览器 runtime probe。违反规则会进入 `fixFiles` 自动修复；超过尝试次数后任务失败。

### 任意生成代码执行

生成代码不会作为平台代码导入或执行，也不会写入应用源码目录。Agent 产物先写入临时工作区，只允许以下路径：

```text
index.html
main.js
style.css
manifest.json
gameSpec.json
editSpec.json
assets/*
```

静态检查禁止 `fetch`、`XMLHttpRequest`、`WebSocket`、`localStorage`、`sessionStorage`、`document.cookie`、`eval`、`new Function`、外部 script、`iframe` 和 `window.top`。`main.js` 只做 `node --check` 语法检查；浏览器执行发生在 Playwright probe 或最终 sandbox iframe 中。

Play / Preview 统一使用：

```html
<iframe sandbox="allow-scripts">
```

不启用 `allow-same-origin`、表单、弹窗或顶层跳转。游戏 iframe 与主站登录态隔离，父页面只接受 `GAME_*` 生命周期事件用于诊断，不把用户 token、cookie 或 session 注入 iframe。

### 密钥保护

OpenAI、OAuth、对象存储和 session 相关密钥只存在服务端环境变量中。浏览器侧只能看到任务状态、产物 key / URL、日志摘要和 iframe URL。对象读取通过 `/api/storage/{key}` 代理完成，生产环境不要求 bucket 对公网公开。

生成 bundle 不能读取 `process.env`，也不能访问后端 API。安全扫描会阻止网络请求和 cookie / storage 访问，降低游戏代码外传数据的风险。

### 资源限制

当前资源限制属于 MVP 级别：

- 模型调用使用 `OPENAI_TIMEOUT_MS` 超时控制。
- Browser runtime probe 使用有限等待窗口检查生命周期事件、console error、页面错误、资源加载失败和黑屏 / 白屏像素。
- 自动修复最多执行 2 次，避免任务无限循环。
- 产物只能是静态文件，不能引入 npm 包、CDN 或服务端代码。
- 运行时素材复制只允许图片、音频、视频常见格式。

尚未接入 Docker / E2B 等强隔离执行环境，也没有细粒度 CPU、内存、总上传大小或总 bundle 大小配额。生产化时应补充上传大小限制、bundle 大小限制、对象生命周期清理、沙箱进程级资源限制和独立 Agent 日志审计表。
