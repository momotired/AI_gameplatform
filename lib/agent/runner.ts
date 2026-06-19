import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { checkGeneratedFiles, normalizeGeneratedPath } from "@/lib/agent/checker";
import { OpenAICompatibleClient } from "@/lib/agent/llm-client";
import { generateTemplateBundle } from "@/lib/agent/template-agent";
import type { AgentAssetMetadata, AgentGameInput, GeneratedGameBundle, GeneratedGameFile, RuntimeReport, TaskPayload } from "@/lib/agent/types";
import { analyzeTaskAssets } from "@/lib/assets";
import { prisma } from "@/lib/db";
import { sandboxService } from "@/lib/sandbox";
import { storageService } from "@/lib/storage";
import { createTaskLog, inferLogLevel, parseTaskLogs, type TaskLogEntry } from "@/lib/task-logs";
import { safeStorageName } from "@/lib/utils";

const maxAttempts = 2;

const AgentState = Annotation.Root({
  taskId: Annotation<string>,
  userId: Annotation<string>,
  payload: Annotation<TaskPayload>,
  input: Annotation<AgentGameInput | null>({
    value: (_left, right) => right,
    default: () => null,
  }),
  files: Annotation<GeneratedGameFile[]>({
    value: (_left, right) => right,
    default: () => [],
  }),
  description: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  logs: Annotation<TaskLogEntry[]>({
    value: (left, right) => [...left, ...right],
    default: () => [],
  }),
  errors: Annotation<string[]>({
    value: (_left, right) => right,
    default: () => [],
  }),
  attempt: Annotation<number>({
    value: (_left, right) => right,
    default: () => 0,
  }),
  tempDir: Annotation<string>,
  bundleUrl: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  manifestUrl: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  gameId: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  versionId: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  failed: Annotation<boolean>({
    value: (_left, right) => right,
    default: () => false,
  }),
});

type AgentGraphState = typeof AgentState.State;

export async function runGenerationTask(taskId: string) {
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

  const payload = parseTaskPayload(task.prompt);
  const logs = parseLogs(task.logs);
  const tempDir = path.join(tmpdir(), `gameforge-agent-${task.id}`);

  try {
    await updateTask(task.id, logs, {
      status: "planning",
      currentStep: "plan",
      progress: 5,
      startedAt: new Date(),
      errorMessage: null,
    }, "LangGraph task started.");

    const graph = createAgentGraph();
    await graph.invoke({
      taskId: task.id,
      userId: task.userId,
      payload,
      tempDir,
      logs: [],
    });
  } catch (error) {
    const nextLogs = await getTaskLogs(task.id);
    await updateTask(task.id, nextLogs, {
      status: "failed",
      currentStep: "markFailed",
      progress: 100,
      errorMessage: error instanceof Error ? error.message : "Generation failed.",
      finishedAt: new Date(),
    }, "LangGraph task failed.");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

function createAgentGraph() {
  return new StateGraph(AgentState)
    .addNode("plan", planNode)
    .addNode("analyzeAssets", analyzeAssetsNode)
    .addNode("generateFiles", generateFilesNode)
    .addNode("loadExistingVersion", loadExistingVersionNode)
    .addNode("writeTempFiles", writeTempFilesNode)
    .addNode("safetyCheck", safetyCheckNode)
    .addNode("sandboxTest", sandboxTestNode)
    .addNode("fixFiles", fixFilesNode)
    .addNode("packageBundle", packageBundleNode)
    .addNode("markFailed", markFailedNode)
    .addEdge(START, "plan")
    .addEdge("plan", "analyzeAssets")
    .addConditionalEdges("analyzeAssets", (state) => (state.payload.taskType === "edit" ? "loadExistingVersion" : "generateFiles"))
    .addEdge("loadExistingVersion", "generateFiles")
    .addEdge("generateFiles", "writeTempFiles")
    .addEdge("writeTempFiles", "safetyCheck")
    .addConditionalEdges("safetyCheck", routeAfterSafetyCheck)
    .addConditionalEdges("sandboxTest", routeAfterSandboxTest)
    .addEdge("fixFiles", "writeTempFiles")
    .addEdge("packageBundle", END)
    .addEdge("markFailed", END)
    .compile();
}

async function planNode(state: AgentGraphState) {
  const assets = await getTaskAssetsForAgent(state.taskId);

  const input: AgentGameInput = {
    taskId: state.taskId,
    userId: state.userId,
    title: state.payload.title,
    prompt: state.payload.instruction || state.payload.prompt,
    genre: state.payload.genre,
    style: state.payload.style,
    taskType: state.payload.taskType ?? "create",
    gameId: state.payload.gameId,
    versionId: state.payload.versionId,
    assets,
  };

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "planning",
    currentStep: "plan",
    progress: 10,
  }, `Planning ${input.taskType} request with ${assets.length} uploaded asset(s).`);

  return { input };
}

async function analyzeAssetsNode(state: AgentGraphState) {
  const existingInput = state.input;
  if (!existingInput) {
    return { errors: ["Agent input is missing."], failed: true };
  }

  const assetCount = await prisma.asset.count({ where: { taskId: state.taskId } });
  if (assetCount === 0) {
    return { input: existingInput };
  }

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "planning",
    currentStep: "analyzeAssets",
    progress: 16,
  }, `Analyzing ${assetCount} uploaded asset(s).`);

  await analyzeTaskAssets(state.taskId);
  const assets = await getTaskAssetsForAgent(state.taskId);

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    currentStep: "analyzeAssets",
    progress: 22,
  }, `Asset analysis completed for ${assets.length} asset(s).`);

  return {
    input: {
      ...existingInput,
      assets,
    },
  };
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

async function loadExistingVersionNode(state: AgentGraphState) {
  if (!state.payload.gameId) {
    return { errors: ["Edit task requires gameId."], failed: true };
  }

  const game = await prisma.game.findUnique({
    where: { id: state.payload.gameId },
    select: {
      id: true,
      creatorId: true,
      title: true,
      description: true,
      prompt: true,
      genre: true,
      style: true,
      bundleUrl: true,
      bundleKey: true,
      manifestUrl: true,
      manifestKey: true,
    },
  });

  if (!game || game.creatorId !== state.userId || (!game.bundleKey && !game.bundleUrl)) {
    return { errors: ["Existing game version could not be loaded."], failed: true };
  }

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "planning",
    currentStep: "loadExistingVersion",
    progress: 18,
    gameId: game.id,
  }, "Loading existing bundle for edit task.");

  const files = await readStoredBundleFiles(game.bundleKey, game.bundleUrl);
  const input: AgentGameInput = {
    ...(state.input as AgentGameInput),
    title: game.title,
    prompt: `${game.prompt ?? game.description}\n\nModification request: ${state.payload.instruction ?? state.payload.prompt}`,
    genre: game.genre,
    style: game.style,
    existingFiles: files,
    gameId: game.id,
  };

  return { files, input, gameId: game.id };
}

async function generateFilesNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    return { errors: ["Agent input is missing."], failed: true };
  }

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "generating",
    currentStep: "generateFiles",
    progress: input.taskType === "edit" ? 30 : 25,
  }, input.taskType === "edit" ? "Applying edit instruction with LangGraph." : "Generating static game files with LangGraph.");

  let bundle: GeneratedGameBundle;
  try {
    bundle = await generateBundle(new OpenAICompatibleClient(), input, state.errors.join("\n"));
  } catch (error) {
    await updateTask(
      state.taskId,
      await getTaskLogs(state.taskId),
      {},
      `LLM generation failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    throw error;
  }
  const taskLogs = await getTaskLogs(state.taskId);
  for (const log of bundle.logs) {
    taskLogs.push(createLogEntry("info", "generateFiles", log));
  }
  await updateTask(state.taskId, taskLogs, {}, "Generated file set received.");
  return {
    files: bundle.files,
    description: bundle.description,
    logs: bundle.logs,
  };
}

async function writeTempFilesNode(state: AgentGraphState) {
  await writeTempFiles(state.tempDir, {
    description: state.description,
    files: state.files,
    logs: [],
  });

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    currentStep: "writeTempFiles",
    progress: 45,
  }, "Wrote generated files to temporary workspace.");

  return {};
}

async function safetyCheckNode(state: AgentGraphState) {
  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "checking",
    currentStep: "safetyCheck",
    progress: 58,
    attemptCount: state.attempt,
  }, "Running safety checks.");

  const result = await checkGeneratedFiles(state.files);
  if (!result.ok) {
    await updateTask(state.taskId, await getTaskLogs(state.taskId), {}, `Safety check failed: ${result.errors.join("; ")}`);
    return { errors: result.errors };
  }

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {}, "Safety check passed: required files, manifest, script references, path whitelist, forbidden patterns, and node --check are valid.");
  return { errors: [] };
}

async function sandboxTestNode(state: AgentGraphState) {
  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "testing",
    currentStep: "sandboxTest",
    progress: 70,
  }, "Running local sandbox checks.");

  const result = await sandboxService.test(state.files, state.tempDir);
  if (result.runtimeReport) {
    await updateTask(state.taskId, await getTaskLogs(state.taskId), {}, "RuntimeReport", {
      runtimeReport: summarizeRuntimeReport(result.runtimeReport),
    });
  }
  if (!result.ok) {
    await updateTask(state.taskId, await getTaskLogs(state.taskId), {}, `Sandbox test failed: ${result.errors.join("; ")}`);
    return {
      errors: [
        ...result.errors,
        result.runtimeReport ? `RuntimeReport JSON: ${JSON.stringify(summarizeRuntimeReport(result.runtimeReport))}` : "",
      ].filter(Boolean),
    };
  }

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {}, "Sandbox test passed: LocalSandboxService completed static and browser runtime checks.");
  return { errors: [] };
}

async function fixFilesNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    return { failed: true, errors: ["Cannot fix files without input."] };
  }

  const nextAttempt = state.attempt + 1;
  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "fixing",
    currentStep: "fixFiles",
    progress: 72 + nextAttempt * 5,
    attemptCount: nextAttempt,
    retryCount: nextAttempt,
  }, `Attempting automatic fix ${nextAttempt}/${maxAttempts}.`);

  let bundle: GeneratedGameBundle;
  const llm = new OpenAICompatibleClient();
  if (llm.isConfigured()) {
    try {
      bundle = await llm.fixGame(input, state.files, state.errors);
    } catch (error) {
      if (!allowTemplateFallback()) {
        throw error;
      }
      bundle = {
        ...generateTemplateBundle(input, state.errors.join("\n")),
        logs: [
          `LLM fix failed: ${error instanceof Error ? error.message : "unknown error"}`,
          "Using controlled template fallback for fix.",
        ],
      };
    }
  } else {
    bundle = {
      ...generateTemplateBundle(input, state.errors.join("\n")),
      logs: [
        "OPENAI_API_KEY is not configured in the running process.",
        "Using controlled template fallback for fix.",
      ],
    };
  }

  const taskLogs = await getTaskLogs(state.taskId);
  for (const log of bundle.logs) {
    taskLogs.push(createLogEntry(inferLogLevel(log), "fixFiles", log));
  }
  await updateTask(state.taskId, taskLogs, {}, "Fix file set received.");

  return {
    attempt: nextAttempt,
    files: bundle.files,
    description: bundle.description,
    logs: bundle.logs,
    errors: [],
  };
}

async function packageBundleNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    throw new Error("Cannot package without input.");
  }

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "packaging",
    currentStep: "packageBundle",
    progress: 86,
  }, "Packaging bundle into StorageService.");

  const slug = slugify(input.title);
  const baseKey = `games/generated/${state.taskId}-${slug}`;
  let bundleUrl = "";
  let manifestUrl = "";
  let bundleKey = "";
  let manifestKey = "";
  const storageProvider = storageService.getProvider();

  for (const file of state.files) {
    const normalizedPath = normalizeGeneratedPath(file.path);
    const stored = await storageService.putObject({
      key: `${baseKey}/${normalizedPath}`,
      content: file.content,
    });
    if (normalizedPath === "index.html") {
      bundleUrl = stored.url;
      bundleKey = stored.key;
    }
    if (normalizedPath === "manifest.json") {
      manifestUrl = stored.url;
      manifestKey = stored.key;
    }
  }

  const assetCopyLogs = await copyBoundAssetsToBundle(state.files, input.assets ?? [], baseKey);
  if (assetCopyLogs.length > 0) {
    const taskLogs = await getTaskLogs(state.taskId);
    for (const log of assetCopyLogs) {
      taskLogs.push(createLogEntry("info", "packageBundle", log));
    }
    await updateTask(state.taskId, taskLogs, {}, "Copied bound uploaded assets into game bundle.");
  }

  if (!bundleUrl || !manifestUrl || !bundleKey || !manifestKey) {
    throw new Error("Bundle or manifest URL was not created.");
  }

  const result = input.taskType === "edit" && input.gameId
    ? await packageEditedVersion(state, input, bundleUrl, manifestUrl, bundleKey, manifestKey, storageProvider)
    : await packageCreatedGame(state, input, bundleUrl, manifestUrl, bundleKey, manifestKey, storageProvider);

  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "success",
    currentStep: "success",
    progress: 100,
    gameId: result.gameId,
    versionId: result.versionId,
    bundleUrl,
    bundleKey,
    manifestUrl,
    manifestKey,
    storageProvider,
    errorMessage: null,
    finishedAt: new Date(),
  }, input.taskType === "edit" ? "Edit succeeded. New version is ready for preview." : "Generation succeeded. Draft game is ready for preview.");

  return {
    bundleUrl,
    manifestUrl,
    gameId: result.gameId,
    versionId: result.versionId,
  };
}

async function markFailedNode(state: AgentGraphState) {
  await updateTask(state.taskId, await getTaskLogs(state.taskId), {
    status: "failed",
    currentStep: "markFailed",
    progress: 100,
    errorMessage: state.errors.join("\n") || "Generation failed.",
    finishedAt: new Date(),
  }, "Task failed after maximum automatic fixes.");

  return {};
}

function routeAfterSafetyCheck(state: AgentGraphState) {
  if (state.errors.length === 0) {
    return "sandboxTest";
  }

  if (state.attempt < maxAttempts) {
    return "fixFiles";
  }

  return "markFailed";
}

function routeAfterSandboxTest(state: AgentGraphState) {
  if (state.errors.length === 0) {
    return "packageBundle";
  }

  if (state.attempt < maxAttempts) {
    return "fixFiles";
  }

  return "markFailed";
}

async function packageCreatedGame(
  state: AgentGraphState,
  input: AgentGameInput,
  bundleUrl: string,
  manifestUrl: string,
  bundleKey: string,
  manifestKey: string,
  storageProvider: string,
) {
  const game = await prisma.game.create({
    data: {
      creatorId: input.userId,
      title: input.title,
      description: state.description || `${input.title} generated from prompt.`,
      prompt: input.prompt,
      genre: input.genre,
      style: input.style,
      status: "draft",
      sourceType: "generated",
      tags: JSON.stringify(["generated", input.genre, input.style]),
      bundleUrl,
      manifestUrl,
      bundleKey,
      manifestKey,
      storageProvider,
    },
  });

  const version = await prisma.gameVersion.create({
    data: {
      gameId: game.id,
      version: 1,
      title: game.title,
      prompt: game.prompt,
      bundleUrl,
      manifestUrl,
      bundleKey,
      manifestKey,
      storageProvider,
      sourceType: "generated",
      notes: "Initial LangGraph-generated version.",
    },
  });

  await prisma.game.update({
    where: { id: game.id },
    data: { currentVersionId: version.id },
  });

  await prisma.asset.updateMany({
    where: { taskId: state.taskId, userId: input.userId },
    data: { gameId: game.id },
  });

  return { gameId: game.id, versionId: version.id };
}

async function packageEditedVersion(
  state: AgentGraphState,
  input: AgentGameInput,
  bundleUrl: string,
  manifestUrl: string,
  bundleKey: string,
  manifestKey: string,
  storageProvider: string,
) {
  const existingCount = await prisma.gameVersion.count({
    where: { gameId: input.gameId },
  });
  const version = await prisma.gameVersion.create({
    data: {
      gameId: input.gameId as string,
      version: existingCount + 1,
      title: input.title,
      prompt: input.prompt,
      bundleUrl,
      manifestUrl,
      bundleKey,
      manifestKey,
      storageProvider,
      sourceType: "generated",
      notes: "LangGraph edit version.",
    },
  });

  await prisma.game.update({
    where: { id: input.gameId },
    data: {
      bundleUrl,
      manifestUrl,
      bundleKey,
      manifestKey,
      storageProvider,
      currentVersionId: version.id,
      description: state.description || undefined,
    },
  });

  await prisma.asset.updateMany({
    where: { taskId: state.taskId, userId: input.userId },
    data: { gameId: input.gameId },
  });

  return { gameId: input.gameId as string, versionId: version.id };
}

async function generateBundle(
  llm: OpenAICompatibleClient,
  input: AgentGameInput,
  feedback: string,
) {
  if (llm.isConfigured()) {
    try {
      return await llm.generateGame(input, feedback || undefined);
    } catch (error) {
      if (!allowTemplateFallback()) {
        throw error;
      }
      return {
        ...generateTemplateBundle(input, feedback || "LLM generation failed; using template fallback."),
        logs: [
          `LLM generation failed: ${error instanceof Error ? error.message : "unknown error"}`,
          "Using controlled template fallback.",
        ],
      };
    }
  }

  return {
    ...generateTemplateBundle(input, feedback || undefined),
    logs: [
      "OPENAI_API_KEY is not configured in the running process.",
      "Using controlled template fallback.",
    ],
  };
}

function allowTemplateFallback() {
  return process.env.ALLOW_TEMPLATE_FALLBACK === "true" || !process.env.OPENAI_API_KEY;
}

async function writeTempFiles(tempDir: string, bundle: GeneratedGameBundle) {
  await rm(tempDir, { recursive: true, force: true });
  await mkdir(tempDir, { recursive: true });

  for (const file of bundle.files) {
    const normalizedPath = normalizeGeneratedPath(file.path);
    const fullPath = path.join(tempDir, normalizedPath);
    if (!fullPath.startsWith(tempDir)) {
      throw new Error(`Unsafe temp path: ${file.path}`);
    }
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, file.content);
  }
}

async function readStoredBundleFiles(bundleKey?: string | null, bundleUrl?: string | null): Promise<GeneratedGameFile[]> {
  const entryKey = bundleKey ?? keyFromStorageUrl(bundleUrl);
  if (!entryKey) {
    throw new Error("Only object-storage bundles can be edited in this milestone.");
  }

  const bundleDir = path.posix.dirname(entryKey);
  const fileNames = ["index.html", "main.js", "style.css", "manifest.json"];
  const files: GeneratedGameFile[] = [];

  for (const fileName of fileNames) {
    files.push({
      path: fileName,
      content: (await storageService.getObject(`${bundleDir}/${fileName}`)).toString("utf8"),
    });
  }

  return files;
}

async function copyBoundAssetsToBundle(files: GeneratedGameFile[], assets: AgentAssetMetadata[], baseKey: string) {
  const manifestFile = files.find((file) => normalizeGeneratedPath(file.path) === "manifest.json");
  if (!manifestFile) {
    return [];
  }

  const bindings = parseManifestAssetBindings(manifestFile.content);
  if (bindings.length === 0) {
    return [];
  }

  const logs: string[] = [];
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));

  for (const binding of bindings) {
    const sourceAssetId = typeof binding.sourceAssetId === "string" ? binding.sourceAssetId : "";
    const assetPath = typeof binding.path === "string" ? binding.path : "";
    const normalizedPath = normalizeGeneratedPath(assetPath);
    const asset = assetMap.get(sourceAssetId);

    if (!asset) {
      throw new Error(`Manifest references an unknown asset: ${sourceAssetId}`);
    }
    if (!normalizedPath.startsWith("assets/") || assetPath.includes("..") || path.isAbsolute(assetPath)) {
      throw new Error(`Manifest asset path is not allowed: ${assetPath}`);
    }
    if (!asset.storageKey) {
      throw new Error(`Asset ${sourceAssetId} does not have a storage key.`);
    }
    if (!isBundleCopyAllowed(asset)) {
      throw new Error(`Asset ${sourceAssetId} type is not allowed in game bundle.`);
    }

    const content = await storageService.getObject(asset.storageKey);
    await storageService.putObject({
      key: `${baseKey}/${normalizedPath}`,
      content,
      contentType: asset.mimeType ?? undefined,
    });
    logs.push(`Copied uploaded asset ${asset.filename ?? asset.id} to ${normalizedPath}.`);
  }

  return logs;
}

function parseManifestAssetBindings(content: string) {
  try {
    const parsed = JSON.parse(content) as { assets?: unknown };
    if (!Array.isArray(parsed.assets)) {
      return [];
    }
    return parsed.assets.filter((value): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value)));
  } catch {
    return [];
  }
}

function isBundleCopyAllowed(asset: AgentAssetMetadata) {
  const mimeType = asset.mimeType ?? "";
  return (
    mimeType.startsWith("image/") ||
    mimeType.startsWith("audio/") ||
    mimeType.startsWith("video/") ||
    /\.(png|jpe?g|gif|webp|svg|mp3|wav|ogg|m4a|mp4|webm)$/i.test(asset.filename ?? "")
  );
}

function keyFromStorageUrl(url?: string | null) {
  const marker = "/storage/";
  if (!url?.includes(marker)) {
    return null;
  }
  return url.slice(url.indexOf(marker) + marker.length);
}

async function updateTask(
  taskId: string,
  logs: TaskLogEntry[],
  data: Parameters<typeof prisma.generationTask.update>[0]["data"],
  log?: string,
  logData?: unknown,
) {
  if (log) {
    logs.push(createTaskLog(typeof data.currentStep === "string" ? data.currentStep : "agent", log, inferLogLevel(log), logData));
  }
  await prisma.generationTask.update({
    where: { id: taskId },
    data: {
      ...data,
      logs: JSON.stringify(logs.slice(-300)),
    },
  });
}

async function getTaskLogs(taskId: string) {
  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: { logs: true },
  });
  return parseLogs(task?.logs ?? "[]");
}

function parseLogs(value: string) {
  return parseTaskLogs(value);
}

function createLogEntry(level: TaskLogEntry["level"], stage: string, message: string, data?: unknown): TaskLogEntry {
  return createTaskLog(stage, message, level, data);
}

function summarizeRuntimeReport(report: RuntimeReport) {
  return {
    ok: report.ok,
    events: report.events,
    console: report.console.slice(-20),
    pageErrors: report.pageErrors,
    failedRequests: report.failedRequests,
    missingEvents: report.missingEvents,
    pixelSample: report.pixelSample,
    screenshotDataUrl: report.screenshotDataUrl?.slice(0, 240_000),
    errors: report.errors,
  };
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

function parseTaskPayload(value: string): TaskPayload {
  try {
    const parsed = JSON.parse(value) as Partial<TaskPayload>;
    return {
      title: parsed.title || "Untitled Game",
      prompt: parsed.prompt || parsed.instruction || value,
      genre: parsed.genre || "dodge",
      style: parsed.style || "pixel",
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
      genre: "dodge",
      style: "pixel",
      taskType: "create",
    };
  }
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled-game";
}
