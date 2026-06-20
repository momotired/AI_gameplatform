import path from "node:path";
import type { Prisma } from "@prisma/client";
import { normalizeGeneratedPath } from "@/lib/agent/checker";
import { OpenAICompatibleClient } from "@/lib/agent/llm-client";
import type { AgentAssetMetadata, GeneratedGameFile, TaskPayload } from "@/lib/agent/types";
import { analyzeTaskAssets } from "@/lib/assets";
import { AgentCoordinator } from "@/lib/creation";
import type { GenerationResult, TaskLogEvent } from "@/lib/creation";
import type { TaskLogger, TaskProgressUpdate } from "@/lib/creation/ports";
import { prisma } from "@/lib/db";
import { sandboxService } from "@/lib/sandbox";
import { storageService } from "@/lib/storage";
import { artifactDisplayUrl } from "@/lib/storage/public-url";
import { createTaskLog, inferLogLevel, parseTaskLogs } from "@/lib/task-logs";
import { safeStorageName } from "@/lib/utils";

export async function startGeneration(taskId: string) {
  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      userId: true,
      prompt: true,
      logs: true,
    },
  });

  if (!task) {
    return;
  }

  const logger = new PrismaTaskLogger(task.id, parseTaskLogs(task.logs));
  const payload = parseTaskPayload(task.prompt);

  try {
    await logger.progress({
      status: "planning",
      currentStep: "prepareRequest",
      progress: 3,
      startedAt: new Date(),
      errorMessage: null,
    }, "Preparing GenerationRequest in platform layer.");

    const request = await buildGenerationRequest(task.id, task.userId, payload, logger);
    const result = await AgentCoordinator.run(request, {
      storage: storageService,
      llm: new OpenAICompatibleClient(),
      sandbox: sandboxService,
      logger,
      allowTemplateFallback: process.env.ALLOW_TEMPLATE_FALLBACK === "true" || !process.env.OPENAI_API_KEY,
    });

    if (!result.success || !result.bundleUrl || !result.manifestUrl || !result.gameSpecUrl || !result.editSpecUrl || !result.bundleKey || !result.manifestKey || !result.gameSpecKey || !result.editSpecKey) {
      await markTaskFailed(task.id, logger, result.errorMessage ?? "Generation failed.", {
        errorCategory: result.errorCategory,
        failedNode: result.failedNode,
        fixAttempts: result.fixAttempts,
        retryAvailable: result.retryAvailable,
      });
      return;
    }

    const persisted = await persistGenerationResult(task.id, task.userId, payload, result);
    const displayUrls = displayArtifactUrls(result);
    await logger.progress({
      status: "success",
      currentStep: "success",
      progress: 100,
      gameId: persisted.gameId,
      versionId: persisted.versionId,
      bundleUrl: displayUrls.bundleUrl,
      bundleKey: result.bundleKey,
      manifestUrl: displayUrls.manifestUrl,
      manifestKey: result.manifestKey,
      gameSpecUrl: displayUrls.gameSpecUrl,
      gameSpecKey: result.gameSpecKey,
      editSpecUrl: displayUrls.editSpecUrl,
      editSpecKey: result.editSpecKey,
      storageProvider: result.storageProvider,
      errorMessage: null,
      errorCategory: null,
      failedNode: null,
      retryAvailable: false,
      finishedAt: new Date(),
    }, payload.taskType === "edit" ? "Edit succeeded. New version is ready for preview." : "Generation succeeded. Draft game is ready for preview.");
  } catch (error) {
    await markTaskFailed(task.id, logger, error instanceof Error ? error.message : "Generation failed.");
  }
}

async function buildGenerationRequest(
  taskId: string,
  userId: string,
  payload: TaskPayload,
  logger: TaskLogger,
) {
  const assets = await prepareTaskAssets(taskId, logger);
  const existingFiles = payload.taskType === "edit" ? await readExistingFiles(payload, userId, logger) : undefined;

  return {
    taskId,
    userId,
    spec: {
      title: payload.title,
      prompt: payload.taskType === "edit"
        ? `${payload.prompt}\n\nModification request: ${payload.instruction ?? payload.prompt}`
        : payload.prompt,
      genre: payload.genre,
      style: payload.style,
      taskType: payload.taskType === "edit" ? "edit" as const : "create" as const,
      gameId: payload.gameId,
      versionId: payload.versionId,
      existingFiles,
      assets,
    },
  };
}

async function prepareTaskAssets(taskId: string, logger: TaskLogger) {
  const assetCount = await prisma.asset.count({ where: { taskId } });
  if (assetCount > 0) {
    await logger.progress({
      status: "planning",
      currentStep: "analyzeAssets",
      progress: 12,
    }, `Analyzing ${assetCount} uploaded asset(s).`);
    await analyzeTaskAssets(taskId);
    await logger.event("analyzeAssets", `Asset analysis completed for ${assetCount} asset(s).`);
  }
  return getTaskAssetsForAgent(taskId);
}

async function readExistingFiles(payload: TaskPayload, userId: string, logger: TaskLogger): Promise<GeneratedGameFile[]> {
  if (!payload.gameId) {
    throw new Error("Edit task requires gameId.");
  }

  const game = await prisma.game.findUnique({
    where: { id: payload.gameId },
    select: {
      id: true,
      creatorId: true,
      bundleKey: true,
      bundleUrl: true,
    },
  });

  if (!game || game.creatorId !== userId || (!game.bundleKey && !game.bundleUrl)) {
    throw new Error("Existing game version could not be loaded.");
  }

  await logger.event("loadExistingVersion", "Loading existing bundle for edit task.");
  return readStoredBundleFiles(game.bundleKey, game.bundleUrl);
}

async function persistGenerationResult(
  taskId: string,
  userId: string,
  payload: TaskPayload,
  result: GenerationResult,
) {
  if (payload.taskType === "edit" && payload.gameId) {
    return persistEditedVersion(taskId, userId, payload, result);
  }

  return persistCreatedGame(taskId, userId, payload, result);
}

async function persistCreatedGame(
  taskId: string,
  userId: string,
  payload: TaskPayload,
  result: GenerationResult,
) {
  const displayUrls = displayArtifactUrls(result);
  const metadata = inferredGameMetadata(payload, result);
  const game = await prisma.game.create({
    data: {
      creatorId: userId,
      title: payload.title,
      description: result.description || `${payload.title} generated from prompt.`,
      prompt: payload.prompt,
      genre: metadata.genre,
      style: metadata.style,
      status: "draft",
      sourceType: "generated",
      tags: JSON.stringify(["generated", metadata.genre, metadata.style]),
      bundleUrl: displayUrls.bundleUrl,
      manifestUrl: displayUrls.manifestUrl,
      gameSpecUrl: displayUrls.gameSpecUrl,
      editSpecUrl: displayUrls.editSpecUrl,
      bundleKey: result.bundleKey,
      manifestKey: result.manifestKey,
      gameSpecKey: result.gameSpecKey,
      editSpecKey: result.editSpecKey,
      storageProvider: result.storageProvider ?? storageService.getProvider(),
    },
  });

  const version = await prisma.gameVersion.create({
    data: {
      gameId: game.id,
      version: 1,
      title: game.title,
      prompt: game.prompt,
      bundleUrl: displayUrls.bundleUrl,
      manifestUrl: displayUrls.manifestUrl,
      gameSpecUrl: displayUrls.gameSpecUrl,
      editSpecUrl: displayUrls.editSpecUrl,
      bundleKey: result.bundleKey,
      manifestKey: result.manifestKey,
      gameSpecKey: result.gameSpecKey,
      editSpecKey: result.editSpecKey,
      storageProvider: result.storageProvider ?? storageService.getProvider(),
      sourceType: "generated",
      notes: "Initial LangGraph-generated version.",
    },
  });

  await prisma.game.update({
    where: { id: game.id },
    data: { currentVersionId: version.id },
  });

  await prisma.asset.updateMany({
    where: { taskId, userId },
    data: { gameId: game.id },
  });

  return { gameId: game.id, versionId: version.id };
}

async function persistEditedVersion(
  taskId: string,
  userId: string,
  payload: TaskPayload,
  result: GenerationResult,
) {
  const displayUrls = displayArtifactUrls(result);
  const metadata = inferredGameMetadata(payload, result);
  const existingCount = await prisma.gameVersion.count({
    where: { gameId: payload.gameId },
  });

  const version = await prisma.gameVersion.create({
    data: {
      gameId: payload.gameId as string,
      version: existingCount + 1,
      title: payload.title,
      prompt: payload.prompt,
      bundleUrl: displayUrls.bundleUrl,
      manifestUrl: displayUrls.manifestUrl,
      gameSpecUrl: displayUrls.gameSpecUrl,
      editSpecUrl: displayUrls.editSpecUrl,
      bundleKey: result.bundleKey,
      manifestKey: result.manifestKey,
      gameSpecKey: result.gameSpecKey,
      editSpecKey: result.editSpecKey,
      storageProvider: result.storageProvider ?? storageService.getProvider(),
      sourceType: "generated",
      notes: "LangGraph edit version.",
    },
  });

  await prisma.game.update({
    where: { id: payload.gameId },
    data: {
      bundleUrl: displayUrls.bundleUrl,
      manifestUrl: displayUrls.manifestUrl,
      gameSpecUrl: displayUrls.gameSpecUrl,
      editSpecUrl: displayUrls.editSpecUrl,
      bundleKey: result.bundleKey,
      manifestKey: result.manifestKey,
      gameSpecKey: result.gameSpecKey,
      editSpecKey: result.editSpecKey,
      storageProvider: result.storageProvider ?? storageService.getProvider(),
      currentVersionId: version.id,
      description: result.description || undefined,
      genre: metadata.genre,
      style: metadata.style,
    },
  });

  await prisma.asset.updateMany({
    where: { taskId, userId },
    data: { gameId: payload.gameId },
  });

  return { gameId: payload.gameId as string, versionId: version.id };
}

function displayArtifactUrls(result: GenerationResult) {
  return {
    bundleUrl: artifactDisplayUrl({ key: result.bundleKey, url: result.bundleUrl }),
    manifestUrl: artifactDisplayUrl({ key: result.manifestKey, url: result.manifestUrl }),
    gameSpecUrl: artifactDisplayUrl({ key: result.gameSpecKey, url: result.gameSpecUrl }),
    editSpecUrl: artifactDisplayUrl({ key: result.editSpecKey, url: result.editSpecUrl }),
  };
}

function inferredGameMetadata(payload: TaskPayload, result: GenerationResult) {
  return {
    genre: cleanMetadata(result.plannedSpec?.genre) ?? cleanMetadata(payload.genre) ?? "custom",
    style: cleanMetadata(result.plannedSpec?.style) ?? cleanMetadata(payload.style) ?? "auto",
  };
}

function cleanMetadata(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "auto") {
    return undefined;
  }
  return trimmed.slice(0, 80);
}

type FailureUpdate = {
  errorCategory?: string;
  failedNode?: string;
  fixAttempts?: number;
  retryAvailable?: boolean;
};

async function markTaskFailed(taskId: string, logger: TaskLogger, message: string, failure?: FailureUpdate) {
  await logger.progress({
    status: "failed",
    currentStep: "markFailed",
    progress: 100,
    errorMessage: message,
    errorCategory: failure?.errorCategory ?? "unknown_error",
    failedNode: failure?.failedNode ?? "unknown",
    attemptCount: failure?.fixAttempts,
    retryCount: failure?.fixAttempts,
    retryAvailable: failure?.retryAvailable ?? true,
    finishedAt: new Date(),
  }, "Task failed.");

  await prisma.generationTask.update({
    where: { id: taskId },
    data: {
      status: "failed",
      currentStep: "markFailed",
      progress: 100,
      errorMessage: message,
      errorCategory: failure?.errorCategory ?? "unknown_error",
      failedNode: failure?.failedNode ?? "unknown",
      attemptCount: failure?.fixAttempts,
      retryCount: failure?.fixAttempts,
      retryAvailable: failure?.retryAvailable ?? true,
      finishedAt: new Date(),
    },
  });
}

async function getTaskAssetsForAgent(taskId: string): Promise<AgentAssetMetadata[]> {
  const assets = await prisma.asset.findMany({
    where: { taskId },
    select: {
      id: true,
      filename: true,
      mimeType: true,
      size: true,
      type: true,
      url: true,
      storageKey: true,
      storageProvider: true,
      status: true,
      analysis: {
        select: {
          summary: true,
          tags: true,
          metadata: true,
          semantic: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return assets.map((asset) => {
    const possibleUsage = possibleUsageFromAnalysis(asset.analysis?.semantic);
    return {
      id: asset.id,
      filename: asset.filename,
      mimeType: asset.mimeType,
      size: asset.size,
      type: asset.type,
      url: asset.url,
      storageKey: asset.storageKey,
      storageProvider: asset.storageProvider,
      status: asset.status,
      bundlePath: bundlePathForAsset(asset.id, asset.filename, asset.mimeType, asset.type),
      analysis: asset.analysis
        ? {
            summary: asset.analysis.summary,
            tags: parseJsonArray(asset.analysis.tags),
            metadata: parseJsonObject(asset.analysis.metadata),
            semantic: parseJsonObject(asset.analysis.semantic),
            possibleUsage,
          }
        : null,
    };
  });
}

async function readStoredBundleFiles(bundleKey?: string | null, bundleUrl?: string | null): Promise<GeneratedGameFile[]> {
  const entryKey = bundleKey ?? keyFromStorageUrl(bundleUrl);
  if (!entryKey) {
    throw new Error("Only object-storage bundles can be edited in this milestone.");
  }

  const bundleDir = path.posix.dirname(entryKey);
  const fileNames = ["index.html", "main.js", "style.css", "manifest.json", "gameSpec.json", "editSpec.json"];
  const files: GeneratedGameFile[] = [];

  for (const fileName of fileNames) {
    files.push({
      path: fileName,
      content: (await storageService.getObject(`${bundleDir}/${fileName}`)).toString("utf8"),
    });
  }

  return files;
}

class PrismaTaskLogger implements TaskLogger {
  private logs: TaskLogEvent[];

  constructor(private readonly taskId: string, initialLogs: TaskLogEvent[]) {
    this.logs = initialLogs;
  }

  async progress(update: TaskProgressUpdate, message?: string, data?: unknown) {
    if (message) {
      this.logs.push(createTaskLog(typeof update.currentStep === "string" ? update.currentStep : "agent", message, inferLogLevel(message), data));
    }
    const updateData: Prisma.GenerationTaskUncheckedUpdateInput = {
      logs: JSON.stringify(this.logs.slice(-300)),
    };
    assignIfDefined(updateData, "status", update.status);
    assignIfDefined(updateData, "currentStep", update.currentStep);
    assignIfDefined(updateData, "progress", update.progress);
    assignIfDefined(updateData, "errorMessage", update.errorMessage);
    assignIfDefined(updateData, "errorCategory", update.errorCategory);
    assignIfDefined(updateData, "failedNode", update.failedNode);
    if (typeof update.retryAvailable === "boolean") {
      updateData.retryAvailable = update.retryAvailable;
    }
    assignIfDefined(updateData, "attemptCount", update.attemptCount);
    assignIfDefined(updateData, "retryCount", update.retryCount);
    assignIfDefined(updateData, "bundleUrl", update.bundleUrl);
    assignIfDefined(updateData, "bundleKey", update.bundleKey);
    assignIfDefined(updateData, "manifestUrl", update.manifestUrl);
    assignIfDefined(updateData, "manifestKey", update.manifestKey);
    assignIfDefined(updateData, "gameSpecUrl", update.gameSpecUrl);
    assignIfDefined(updateData, "gameSpecKey", update.gameSpecKey);
    assignIfDefined(updateData, "editSpecUrl", update.editSpecUrl);
    assignIfDefined(updateData, "editSpecKey", update.editSpecKey);
    if (update.storageProvider !== undefined && update.storageProvider !== null) {
      updateData.storageProvider = update.storageProvider;
    }
    assignIfDefined(updateData, "gameId", update.gameId);
    assignIfDefined(updateData, "versionId", update.versionId);
    assignIfDefined(updateData, "startedAt", update.startedAt);
    assignIfDefined(updateData, "finishedAt", update.finishedAt);
    await prisma.generationTask.update({
      where: { id: this.taskId },
      data: updateData,
    });
  }

  async event(stage: string, message: string, level: TaskLogEvent["level"] = inferLogLevel(message), data?: unknown) {
    this.logs.push(createTaskLog(stage, message, level, data));
    await prisma.generationTask.update({
      where: { id: this.taskId },
      data: {
        logs: JSON.stringify(this.logs.slice(-300)),
      },
    });
  }

  async entries() {
    return this.logs;
  }
}

function assignIfDefined<T extends object, K extends keyof T>(target: T, key: K, value: T[K] | undefined) {
  if (value !== undefined) {
    target[key] = value;
  }
}

function keyFromStorageUrl(url?: string | null) {
  const marker = "/storage/";
  if (!url?.includes(marker)) {
    return null;
  }
  return url.slice(url.indexOf(marker) + marker.length);
}

function parseTaskPayload(value: string): TaskPayload {
  try {
    const parsed = JSON.parse(value) as Partial<TaskPayload>;
    return {
      title: parsed.title || "Untitled Game",
      prompt: parsed.prompt || parsed.instruction || value,
      genre: typeof parsed.genre === "string" && parsed.genre.trim() ? parsed.genre.trim() : undefined,
      style: typeof parsed.style === "string" && parsed.style.trim() ? parsed.style.trim() : undefined,
      taskType: parsed.taskType === "edit" ? "edit" : "create",
      gameId: parsed.gameId,
      versionId: parsed.versionId,
      instruction: parsed.instruction,
      assetIds: Array.isArray(parsed.assetIds) ? parsed.assetIds.map(String) : [],
      assets: Array.isArray(parsed.assets) ? parsed.assets : [],
    };
  } catch {
    return {
      title: "Untitled Game",
      prompt: value,
      genre: undefined,
      style: undefined,
      taskType: "create",
    };
  }
}

function parseJsonArray(value?: string | null) {
  if (!value) {
    return [];
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseJsonObject(value?: string | null): Record<string, unknown> {
  if (!value) {
    return {};
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function possibleUsageFromAnalysis(semantic?: string | null) {
  const parsed = parseJsonObject(semantic);
  const possibleUsage = parsed.possibleUsage;
  return Array.isArray(possibleUsage) ? possibleUsage.map(String) : [];
}

function bundlePathForAsset(assetId: string, filename: string | null, mimeType: string | null, type: string) {
  if (!isRuntimeAssetType(type, mimeType, filename)) {
    return null;
  }
  return `assets/${assetId}-${safeStorageName(filename ?? `asset.${extensionForMimeType(mimeType)}`)}`;
}

function isRuntimeAssetType(type: string, mimeType: string | null, filename: string | null) {
  if (type === "image" || type === "audio" || type === "video") {
    return true;
  }
  return /\.(png|jpe?g|gif|webp|svg|mp3|wav|ogg|m4a|mp4|webm)$/i.test(filename ?? "") || Boolean(mimeType?.match(/^(image|audio|video)\//));
}

function extensionForMimeType(mimeType: string | null) {
  if (!mimeType) return "bin";
  const subtype = mimeType.split("/")[1]?.split(";")[0];
  return subtype || "bin";
}

export function normalizeGeneratedFiles(files: GeneratedGameFile[]) {
  return files.map((file) => ({
    ...file,
    path: normalizeGeneratedPath(file.path),
  }));
}
