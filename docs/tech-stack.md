# 技术栈

## 1. 前端

- 框架：Next.js App Router。
- 语言：TypeScript。
- UI：React、Tailwind CSS。
- 组件：`components/` 下维护 `Navbar`、`GameFrame`、`GameCard`、任务状态面板、表单组件等。
- 运行页：`/play/[gameId]` 和 `/preview/[gameId]` 通过 sandbox iframe 加载游戏 bundle；前端优先用 `bundleKey` 生成 `/api/storage/{key}`，缺少 key 时兼容历史 `bundleUrl`。桌面端右侧游戏框架固定，左侧信息栏独立滚动。
- 国际化：轻量字典 `lib/i18n-shared.ts` + `gameforge_locale` cookie，当前支持 `en` / `zh`。
- 本地端口：`npm run dev` 默认运行在 `http://localhost:7300`。

## 2. 后端

- API：Next.js Route Handlers，位于 `app/api/`。
- 认证：bcryptjs 密码哈希 + 数据库 Session + httpOnly cookie；cookie 保存原始随机 token，数据库保存 token hash。
- OAuth：GitHub OAuth 已接入；Google 登录入口和 route 已占位但未接入真实授权。
- 权限：`UserRole` 使用 `USER` / `ADMIN`；Player / Creator 是业务行为，不是互斥账号类型。
- 主要服务：认证、游戏列表与详情、发布/取消发布、删除、playCount、任务创建、任务查询、任务事件流和重试。

## 3. 数据库

- 本地数据库：SQLite。
- ORM：Prisma。
- Schema：`prisma/schema.prisma`。
- 迁移目录：`prisma/migrations/`。
- Seed：`prisma/seed.ts`，包含 demo 用户、admin 用户和 demo 游戏。
- 生产建议：SQLite 仅用于本地 MVP，线上建议迁移到 PostgreSQL 或 MySQL。

## 4. 对象存储

- 抽象层：`lib/storage/StorageService`。
- 默认本地实现：MinIO / S3-compatible API。
- SDK：AWS S3 SDK compatible client。
- 支持 provider：`minio`、`s3`、`oss`、`local`。
- 关键字段：`bundleUrl`、`bundleKey`、`manifestUrl`、`manifestKey`、`storageProvider`。
- 浏览器访问：`lib/storage/public-url.ts` 使用 key-first 规则生成 `/api/storage/{key}`；`app/api/storage/[...key]/route.ts` 通过 `StorageService.getObject()` 代理读取对象。
- 本地环境变量：

```env
STORAGE_PROVIDER="minio"
STORAGE_ENDPOINT="http://localhost:19000"
STORAGE_BUCKET="gameforge"
STORAGE_ACCESS_KEY_ID="minioadmin"
STORAGE_SECRET_ACCESS_KEY="minioadmin"
STORAGE_FORCE_PATH_STYLE="true"
STORAGE_PUBLIC_BASE_URL="http://localhost:19000/gameforge"
```

线上迁移时保持业务代码不变，只替换 endpoint、bucket 和凭据。公开访问域名或 CDN 可用于加速，但不是 iframe 运行的强依赖。

## 5. Agent 框架

- 编排框架：LangGraph.js。
- 核心流程：`brainstormNode -> analyzeAssets -> designGameSpecNode -> generateCodeNode/loadExistingVersion -> writeTempFiles -> safetyCheckNode -> testRuntimeNode -> fixFiles -> packageArtifactNode -> verifyPublishedArtifactNode/markFailed`。
- 生成目标：静态 HTML / CSS / JavaScript / Canvas 游戏。
- 输出文件：`index.html`、`main.js`、`style.css`、`manifest.json`、`gameSpec.json`、`editSpec.json`、`assets/*`。
- Artifact 协议：`artifact-normalizer` 会补齐 manifest、GameSpec、EditSpec，并写入 runtime lifecycle 要求。
- 自动修复：检查失败后最多自动修复 2 次。
- 沙箱：当前使用本地静态检查和 Playwright runtime probe；发布后还会从 StorageService 读回对象并再次验证，预留 Docker / E2B 扩展。

## 6. 模型服务

- 协议：OpenAI-compatible Chat Completions。
- 封装：`lib/agent/llm-client.ts`。
- 配置：

```env
OPENAI_BASE_URL="https://api.openai.com/v1"
OPENAI_API_KEY=""
OPENAI_MODEL="gpt-4.1-mini"
OPENAI_TIMEOUT_MS="180000"
ALLOW_TEMPLATE_FALLBACK="false"
```

业务逻辑不绑定具体模型厂商。Genre / Style 不再由前端强制选择，模型会从标题、prompt 和素材分析中推断自由文本元数据并写入 GameSpec。未配置 API key 时可使用受控模板生成器进行本地演示；配置 API key 后默认不静默兜底，便于发现模型调用问题。仅当 `ALLOW_TEMPLATE_FALLBACK="true"` 时，模型失败后才按提示词关键字匹配模板兜底。

## 7. 部署方式

本地开发：

```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run seed
npm run dev
```

生产构建：

```bash
npm run build
npm run start
```

部署依赖：

- Node.js 运行环境。
- 可访问的数据库。
- S3-compatible 对象存储或云厂商 OSS。
- Next.js 服务端可访问对象存储；iframe 默认可通过 `/api/storage/{key}` 代理加载静态游戏。
- 对象公开读域名或 CDN，可选，用于加速静态资源。
- OpenAI-compatible 模型服务配置。
- GitHub OAuth App 配置，若需要测试 GitHub 登录。

生产注意事项：

- 替换 `SESSION_SECRET` 为强随机值。
- 不提交 `.env` 和任何 API key。
- 配置正确的 `APP_URL`、OAuth callback URL 和对象存储连接参数。
- 为对象存储 bucket 配置最小权限和静态产物只读访问。
- 生产数据库需执行 Prisma migration。
