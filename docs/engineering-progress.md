# 工程进度

更新日期：2026-06-21

本文记录当前工程交付状态、已预留但未完成的 Admin 能力，以及未来一周的开发计划。

## 1. 已完成的必要交付

当前版本已经完成 AI 游戏平台 MVP 的核心闭环：

- 用户系统：支持邮箱注册、登录、退出、数据库 Session、httpOnly cookie 和 GitHub OAuth。
- 游戏浏览：支持首页 published 游戏列表、搜索筛选、游戏详情页、Play 页面和游玩次数统计。
- 创作者流程：支持 Create 创建生成任务、My Games 管理、封面上传、Preview、Publish、Unpublish 和 Delete。
- 生成任务：`GenerationTask` 已记录状态、进度、日志、失败原因、重试信息、产物 key / URL、gameId 和 versionId。
- Agent 生成：基于 LangGraph.js 编排静态 HTML / CSS / JavaScript / Canvas 游戏生成，支持 GameSpec 设计、代码生成、安全检查、runtime probe、自动修复、打包和发布后验证。
- 自由提示词：Create 不再强制用户选择 Genre / Style，模型会从标题、prompt 和素材分析中推断元数据。
- 多模态素材基础能力：支持图片、视频、音频、zip 和其他文件上传；图片、音频、视频会生成基础 AssetAnalysis，VLM 接口已预留。
- 对象存储：通过 `StorageService` 抽象接入 MinIO / S3-compatible / OSS / local，运行页优先使用 `/api/storage/{key}` 代理加载，避免破坏线上 OSS 迁移可行性。
- 运行隔离：生成游戏统一通过 sandbox iframe 运行，限制为静态产物，不向 iframe 注入 token、cookie 或 session。
- 可观测性：任务页展示 Agent Timeline、日志、runtime report、产物地址、Preview / Publish 入口；Play / Preview 可显示 runtime events 和 iframe URL。
- 验收脚本：已提供 `agent:test`、`platform:smoke`、`repair:artifact-urls` 等辅助验证命令。

这些能力已经覆盖“输入提示词 → Agent 编排 → 生成游戏 → 校验修复 → 上传产物 → 预览发布 → 在线游玩”的必要交付链路。

## 2. Admin 未完成但已预留接口

Admin 后台页面尚未实现，但权限、数据和 API 侧已经做了基础预留：

- 数据模型：`UserRole` 已包含 `USER` / `ADMIN`。
- Seed 数据：默认创建 `admin@example.com` 管理员账号。
- 权限判断：`canManageGame()` 允许作者或 ADMIN 管理游戏；`canPreviewGame()` 允许 ADMIN 访问 draft 预览。
- API 权限：任务详情、任务事件、任务重试、游戏发布/取消发布、删除等接口已包含 ADMIN 权限判断。
- 登录态返回：`/api/auth/me` 已返回用户 `role`，前端可据此显示管理员入口。
- 社区能力预留：`GameLike`、`GameFavorite`、发布状态、sourceType、playCount 等字段可支撑后续后台审核与运营视图。

当前缺口：

- 没有 `/admin` 后台页面。
- 没有管理员专用导航入口。
- 没有内容审核、用户管理、任务管理、素材管理、运行日志检索等后台 UI。
- 没有独立 UserEvent / AuditLog 表记录管理员操作。

## 3. 接下来一周计划

未来一周重点是把 MVP 闭环拆成更贴近真实业务的模块边界，并提升生成质量、移动端体验和运营能力。

### 模块解耦

- 拆分 Web 平台层、游戏运行层和 Agent 生成层。
- 明确 `web` 负责页面与业务操作，`runtime` 负责 iframe、资源代理和运行诊断，`agent` 负责生成、校验、修复和打包。
- 收敛跨模块依赖，减少页面组件直接理解 Agent 或对象存储细节。

### Agent 编排升级

- 重新设计 Agent 编排边界，明确 Planner、Asset Understanding、Game Designer、Code Generator、Tester、Fixer、Publisher 的输入输出协议。
- 评估当前 LangGraph 流程是否继续保留，或抽象成可替换 orchestrator 接口。
- 强化失败恢复策略，把模型输出错误、runtime 黑屏、对象存储失败、发布失败分成可独立处理的恢复路径。

### 多模态理解增强

- 提升图片、音频、视频分析质量。
- 增强素材到游戏元素的绑定能力，例如角色、背景、道具、音效、BGM。
- 让 Agent 更稳定地根据素材生成可玩机制，而不是只把素材当作普通参考。

### 手机游玩支持

- 优化移动端 Play / Preview 运行框架。
- 支持触控控制、横竖屏适配和更明确的虚拟视口策略。
- 让生成协议能声明移动端控制方式，例如 touch、swipe、tap、virtual joystick。

### 前后端重构

- 梳理业务真实场景，把前端展示、后端服务、生成任务、对象存储和运行代理进一步分离。
- 将 Create、Task、Preview、Publish、Play 的状态流整理为更清晰的业务服务边界。
- 为后续独立部署前端、后端 API、Agent worker 或运行时服务保留接口。

### 登录与后台

- 接入真实 Google OAuth。
- 增加管理员界面，优先实现游戏列表、用户列表、生成任务列表、失败任务查看、发布状态管理和基础审核操作。
- 后续补充管理员操作审计和更细粒度权限。

