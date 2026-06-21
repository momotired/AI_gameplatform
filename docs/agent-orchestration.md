# Agent 编排、失败恢复与可观测性

本文说明游戏生成链路的 Agent 编排选择、失败恢复策略和可观测性设计。当前实现以 `lib/agent/`、`lib/platform/generation.ts`、`GenerationTask.logs` 和任务页展示为主。

## Agent 编排

当前使用 **LangGraph.js + 自研薄封装**。没有接入 OpenClaw、Hermes、Pi Agent 或其他外部 Agent 平台。

- `AgentCoordinator`：平台入口，记录开始/结束事件，并调用 LangGraph 工作流。
- `StateGraph`：负责节点顺序、条件分支和失败重试路由。
- `NodeRunner`：包裹每个节点，记录输入摘要、输出摘要、耗时、状态、错误和产物。
- `AgentRunTrace`：把节点级 trace 写入任务日志，供任务页展示 Agent Timeline。

选择 LangGraph 的原因：

- 生成链路天然是有状态流程，需要在文件、错误、尝试次数、runtime report、对象 key 之间传递上下文。
- 节点失败后需要回到 `fixFiles`，再重新进入写文件、静态检查和 runtime probe，图式路由比单个长函数更清晰。
- 角色拆分仍在同一代码边界内，便于保持平台安全约束，不引入外部 Agent 平台的部署和权限复杂度。

当前节点按职责拆分：

```text
brainstormNode
→ analyzeAssets
→ designGameSpecNode
→ generateCodeNode / loadExistingVersion
→ writeTempFiles
→ safetyCheckNode
→ testRuntimeNode
→ fixFiles
→ packageArtifactNode
→ verifyPublishedArtifactNode
→ markFailed
```

角色映射不是独立进程，而是逻辑角色：Brainstorm Agent、Asset Agent、Game Designer Agent、Code Agent、Test Agent、Fixer Agent、Publisher Agent。这样能在 MVP 阶段保留多 Agent 可观测性，同时避免多服务调度成本。

## 失败恢复

失败恢复分为自动修复、用户重试和人工诊断三层。

### 模型输出不稳定

LLM 输出经过 `artifact-normalizer` 规范化，补齐 `manifest.json`、`gameSpec.json` 和 `editSpec.json`。如果模型返回非法 JSON、缺文件、协议不完整或违反安全规则，错误会进入 `fixFiles`，最多自动修复 2 次。

未配置 `OPENAI_API_KEY` 时使用受控模板兜底；配置 API key 后默认不静默兜底。只有设置 `ALLOW_TEMPLATE_FALLBACK="true"` 时，模型失败才会进入模板兜底，避免线上所有异常都退化成同一个模板游戏。

### 构建或静态检查失败

当前生成目标是静态 HTML / CSS / JavaScript / Canvas，没有 npm build。静态检查包括：

- 必备文件检查。
- manifest、GameSpec、EditSpec 协议校验。
- 文件路径白名单。
- 禁止网络、cookie、storage、eval、iframe、`window.top` 等能力。
- `node --check main.js` 语法检查。

失败会反馈给 `fixFiles`，修复后重新写入临时目录并再次检查。超过尝试次数后任务进入 `failed`，写入 `errorMessage`、`errorCategory`、`failedNode` 和 `retryAvailable`。

### 上传或打包失败

素材上传失败时，任务会在 `uploadAssets` 阶段失败，分类为 `storage_error`，并保留 Retry 入口。生成产物上传失败时，`packageArtifactNode` 会失败，错误经 `buildFailureRecovery()` 分类为 `storage_error` 或 `artifact_error`。

打包成功后不会直接信任返回 URL。`verifyPublishedArtifactNode` 会用 `StorageService.getObject()` 从对象存储读回 `index.html`、`main.js`、`style.css`、`manifest.json`、`gameSpec.json`、`editSpec.json`，再次运行静态检查和浏览器 runtime probe，防止“本地通过但远端黑屏”。

### 发布失败

发布是独立 API：`POST /api/games/[gameId]/publish`。它只做权限检查并把 `Game.status` 更新为 `published`、写入 `publishedAt`。如果发布接口失败，生成产物和 draft 游戏仍保留，用户可在 Preview 或 My Games 再次发布。

取消发布通过 `POST /api/games/[gameId]/unpublish` 将状态改回 `draft` 并清空 `publishedAt`，不删除对象存储产物。

### 加载失败

Play / Preview 优先用 `bundleKey` 生成 `/api/storage/{key}`，避免浏览器直接访问服务端本地 MinIO URL。`GameFrame` 会展示 iframe URL，并在 5 秒内没有收到 `GAME_*` runtime events 时显示诊断信息。

加载失败的排查证据包括：

- Runtime Source 面板中的 `bundleKey`、`bundleUrl`、`manifestKey`、`manifestUrl` 和 provider。
- GameFrame 的 frame loaded 状态和 runtime events。
- 任务日志中的 Browser Runtime Probe、缺失事件、console error、pageerror、404 和黑屏/白屏像素检查。
- `verifyPublishedArtifactNode` 的 packaged runtime report。

用户可点击 Retry 重新执行失败任务。Retry 会把任务重置为 `pending`、`queued`，清空错误和开始/结束时间，并重新调用 `startGeneration()`。

## 可观测性

当前可观测性以数据库任务日志和前端任务页为中心。

### 生成过程

`GenerationTask` 保存：

- `status`、`progress`、`currentStep`
- `attemptCount`、`retryCount`
- `errorMessage`、`errorCategory`、`failedNode`、`retryAvailable`
- `bundleKey`、`manifestKey`、`gameSpecKey`、`editSpecKey`
- `gameId`、`versionId`
- `startedAt`、`finishedAt`
- `logs`

任务页通过 `GET /api/tasks/[taskId]` 和 `GET /api/tasks/[taskId]/events` 展示进度。SSE 中断时前端仍可轮询任务详情。

### Agent 输入输出

节点级输入输出由 `NodeRunner` 写入 `agent:node` 日志：

- `inputSummary`：taskId、taskType、标题、尝试次数、文件数量、错误摘要、是否已有 GameSpec、产物 URL 等。
- `outputSummary`：输出 key、文件列表、错误列表、bundleUrl、manifestUrl 等。
- `durationMs`：节点耗时。
- `artifacts`：bundle、manifest、runtime-report 等摘要。
- `error`：异常 message 和 stack。

为了避免泄露密钥和大体积内容，日志保存摘要，不保存完整 `.env`、凭据或完整生成文件正文。完整产物通过对象存储 key 定位。

### 用户操作

当前持久化的用户操作主要体现在业务状态变化中：

- Create：创建 `GenerationTask`，写入初始 queued 日志。
- Retry：追加 `retry` 日志并重置任务状态。
- Publish / Unpublish：更新 `Game.status` 和 `publishedAt`。
- Play：`POST /api/games/[gameId]/play` 增加 `playCount`。
- 上传素材：创建 `Asset` 和 `AssetAnalysis`。

目前没有独立 UserEvent 表。若需要审计级用户行为记录，应增加事件表记录 actor、action、resource、requestId、IP、UA 和结果。

### 错误日志

错误会分层记录：

- 路由异常：API 返回 HTTP 错误，部分服务端异常写入 `console.error`。
- 任务错误：写入 `GenerationTask.errorMessage`、`errorCategory`、`failedNode`。
- Agent 节点错误：写入 `agent:node` trace。
- Runtime 错误：写入 runtime report，包括 console、pageerror、failed requests、missing events 和像素检查。

`lib/agent/recovery.ts` 会从错误文本和失败节点推断分类：`llm_error`、`gamespec_error`、`artifact_error`、`safety_error`、`runtime_error`、`storage_error`、`publish_error`、`unknown_error`。

### 演示证据

用于演示和验收的证据包括：

- Task 页面：Agent Timeline、日志、检查结果、runtime probe、产物 URL/key、Preview/Publish 入口。
- Preview 页面：draft 游戏 iframe 运行和修改入口。
- Play 页面：公开运行 iframe、Runtime Source、runtime events。
- `npm run agent:test`：失败注入测试，覆盖模型、运行时和存储失败场景。
- `npm run platform:smoke`：平台级生成闭环 smoke test。
- `scripts/agent-dry-run.ts`：可输出 trace 和 runtime report 到本地目录用于离线分析。

## 当前限制与后续改进

- 未使用 OpenClaw、Hermes、Pi Agent；后续若引入，应先明确它们承担模型路由、工具调用、沙箱执行还是多 Agent 调度职责。
- Agent 日志目前内嵌在 `GenerationTask.logs` JSON 中，最多保留最近 300 条；生产审计应拆分独立表。
- 用户操作没有独立审计表。
- API requestId、分布式 tracing、结构化服务端日志和指标系统尚未接入。
- Runtime probe 有截图路径和摘要，但当前任务页主要展示摘要，后续可把截图也上传到对象存储作为可点击证据。

