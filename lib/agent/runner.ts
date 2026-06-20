import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { checkGeneratedFiles, normalizeGeneratedPath } from "@/lib/agent/checker";
import { generateTemplateBundle } from "@/lib/agent/template-agent";
import type { AgentAssetMetadata, AgentGameInput, GeneratedGameBundle, GeneratedGameFile, RuntimeReport } from "@/lib/agent/types";
import type { GameManifest, GenerationDependencies, GenerationRequest, GenerationResult } from "@/lib/creation";
import { inferLogLevel, type TaskLogEntry } from "@/lib/task-logs";

const maxAttempts = 2;

type GenerationContext = GenerationDependencies & {
  request: GenerationRequest;
};

const AgentState = Annotation.Root({
  taskId: Annotation<string>,
  userId: Annotation<string>,
  context: Annotation<GenerationContext>,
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
  bundleKey: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  manifestKey: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  storageProvider: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  runtimeReport: Annotation<RuntimeReport | null>({
    value: (_left, right) => right,
    default: () => null,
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

export async function runGeneration(
  request: GenerationRequest,
  dependencies: GenerationDependencies,
): Promise<GenerationResult> {
  const tempDir = path.join(tmpdir(), `gameforge-agent-${request.taskId}`);

  try {
    await dependencies.logger.progress({
      status: "planning",
      currentStep: "plan",
      progress: 5,
      startedAt: new Date(),
      errorMessage: null,
    }, "LangGraph task started.");

    const graph = createAgentGraph();
    const finalState = await graph.invoke({
      taskId: request.taskId,
      userId: request.userId,
      context: {
        ...dependencies,
        request,
      },
      tempDir,
      logs: [],
    });

    const entries = await dependencies.logger.entries();
    return {
      success: !finalState.failed && Boolean(finalState.bundleUrl && finalState.manifestUrl),
      description: finalState.description,
      bundleUrl: finalState.bundleUrl || undefined,
      bundleKey: finalState.bundleKey || undefined,
      manifestUrl: finalState.manifestUrl || undefined,
      manifestKey: finalState.manifestKey || undefined,
      storageProvider: finalState.storageProvider || undefined,
      manifest: parseGameManifest(finalState.files),
      runtimeReport: finalState.runtimeReport ?? undefined,
      logs: entries,
      generatedFiles: finalState.files,
      errorMessage: finalState.errors.join("\n") || undefined,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed.";
    await dependencies.logger.progress({
      status: "failed",
      currentStep: "markFailed",
      progress: 100,
      errorMessage: message,
      finishedAt: new Date(),
    }, "LangGraph task failed.");
    return {
      success: false,
      description: "",
      logs: await dependencies.logger.entries(),
      generatedFiles: [],
      errorMessage: message,
    };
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
    .addConditionalEdges("analyzeAssets", (state) => (state.context.request.spec.taskType === "edit" ? "loadExistingVersion" : "generateFiles"))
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
  const spec = state.context.request.spec;

  const input: AgentGameInput = {
    taskId: state.taskId,
    userId: state.userId,
    title: spec.title,
    prompt: spec.prompt,
    genre: spec.genre,
    style: spec.style,
    taskType: spec.taskType,
    gameId: spec.gameId,
    versionId: spec.versionId,
    existingFiles: spec.existingFiles,
    assets: spec.assets,
  };

  await state.context.logger.progress({
    status: "planning",
    currentStep: "plan",
    progress: 10,
  }, `Planning ${input.taskType} request with ${input.assets?.length ?? 0} uploaded asset(s).`);

  return { input };
}

async function analyzeAssetsNode(state: AgentGraphState) {
  const existingInput = state.input;
  if (!existingInput) {
    return { errors: ["Agent input is missing."], failed: true };
  }

  const assetCount = existingInput.assets?.length ?? 0;
  if (assetCount === 0) {
    return { input: existingInput };
  }

  await state.context.logger.progress({
    status: "planning",
    currentStep: "analyzeAssets",
    progress: 16,
  }, `Using ${assetCount} analyzed uploaded asset(s).`);

  await state.context.logger.progress({
    currentStep: "analyzeAssets",
    progress: 22,
  }, "Asset analysis is attached to GenerationRequest.");

  return { input: existingInput };
}

async function loadExistingVersionNode(state: AgentGraphState) {
  const spec = state.context.request.spec;
  if (!spec.gameId) {
    return { errors: ["Edit task requires gameId."], failed: true };
  }
  if (!spec.existingFiles?.length) {
    return { errors: ["Existing game version could not be loaded."], failed: true };
  }

  await state.context.logger.progress({
    status: "planning",
    currentStep: "loadExistingVersion",
    progress: 18,
  }, "Loading existing bundle for edit task.");

  const input: AgentGameInput = {
    ...(state.input as AgentGameInput),
    title: spec.title,
    prompt: spec.prompt,
    genre: spec.genre,
    style: spec.style,
    existingFiles: spec.existingFiles,
    gameId: spec.gameId,
  };

  return { files: spec.existingFiles, input, gameId: spec.gameId };
}

async function generateFilesNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    return { errors: ["Agent input is missing."], failed: true };
  }

  await state.context.logger.progress({
    status: "generating",
    currentStep: "generateFiles",
    progress: input.taskType === "edit" ? 30 : 25,
  }, input.taskType === "edit" ? "Applying edit instruction with LangGraph." : "Generating static game files with LangGraph.");

  let bundle: GeneratedGameBundle;
  try {
    bundle = await generateBundle(state.context, input, state.errors.join("\n"));
  } catch (error) {
    await state.context.logger.progress(
      {},
      `LLM generation failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    throw error;
  }
  for (const log of bundle.logs) {
    await state.context.logger.event("generateFiles", log);
  }
  await state.context.logger.event("generateFiles", "Generated file set received.");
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

  await state.context.logger.progress({
    currentStep: "writeTempFiles",
    progress: 45,
  }, "Wrote generated files to temporary workspace.");

  return {};
}

async function safetyCheckNode(state: AgentGraphState) {
  await state.context.logger.progress({
    status: "checking",
    currentStep: "safetyCheck",
    progress: 58,
    attemptCount: state.attempt,
  }, "Running safety checks.");

  const result = await checkGeneratedFiles(state.files);
  if (!result.ok) {
    await state.context.logger.event("safetyCheck", `Safety check failed: ${result.errors.join("; ")}`);
    return { errors: result.errors };
  }

  await state.context.logger.event("safetyCheck", "Safety check passed: required files, manifest, script references, path whitelist, forbidden patterns, and node --check are valid.");
  return { errors: [] };
}

async function sandboxTestNode(state: AgentGraphState) {
  await state.context.logger.progress({
    status: "testing",
    currentStep: "sandboxTest",
    progress: 70,
  }, "Running local sandbox checks.");

  const result = await state.context.sandbox.test(state.files, state.tempDir);
  if (result.runtimeReport) {
    await state.context.logger.event("sandboxTest", "RuntimeReport", "info", {
      runtimeReport: summarizeRuntimeReport(result.runtimeReport),
    });
  }
  if (!result.ok) {
    await state.context.logger.event("sandboxTest", `Sandbox test failed: ${result.errors.join("; ")}`);
    return {
      errors: [
        ...result.errors,
        result.runtimeReport ? `RuntimeReport JSON: ${JSON.stringify(summarizeRuntimeReport(result.runtimeReport))}` : "",
      ].filter(Boolean),
      runtimeReport: result.runtimeReport ?? null,
    };
  }

  await state.context.logger.event("sandboxTest", "Sandbox test passed: LocalSandboxService completed static and browser runtime checks.");
  return { errors: [], runtimeReport: result.runtimeReport ?? null };
}

async function fixFilesNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    return { failed: true, errors: ["Cannot fix files without input."] };
  }

  const nextAttempt = state.attempt + 1;
  await state.context.logger.progress({
    status: "fixing",
    currentStep: "fixFiles",
    progress: 72 + nextAttempt * 5,
    attemptCount: nextAttempt,
    retryCount: nextAttempt,
  }, `Attempting automatic fix ${nextAttempt}/${maxAttempts}.`);

  let bundle: GeneratedGameBundle;
  if (state.context.llm.isConfigured()) {
    try {
      bundle = await state.context.llm.fixGame(input, state.files, state.errors);
    } catch (error) {
      if (!allowTemplateFallback(state.context)) {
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

  for (const log of bundle.logs) {
    await state.context.logger.event("fixFiles", log, inferLogLevel(log));
  }
  await state.context.logger.event("fixFiles", "Fix file set received.");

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

  await state.context.logger.progress({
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
  const storageProvider = state.context.storage.getProvider();

  for (const file of state.files) {
    const normalizedPath = normalizeGeneratedPath(file.path);
    const stored = await state.context.storage.putObject({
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

  const assetCopyLogs = await copyBoundAssetsToBundle(state.context, state.files, input.assets ?? [], baseKey);
  if (assetCopyLogs.length > 0) {
    for (const log of assetCopyLogs) {
      await state.context.logger.event("packageBundle", log);
    }
    await state.context.logger.event("packageBundle", "Copied bound uploaded assets into game bundle.");
  }

  if (!bundleUrl || !manifestUrl || !bundleKey || !manifestKey) {
    throw new Error("Bundle or manifest URL was not created.");
  }

  await state.context.logger.progress({
    status: "packaging",
    currentStep: "packageBundle",
    progress: 92,
    bundleUrl,
    bundleKey,
    manifestUrl,
    manifestKey,
    storageProvider,
  }, "Generation artifact packaged. Platform will persist game records.");

  return {
    bundleUrl,
    bundleKey,
    manifestUrl,
    manifestKey,
    storageProvider,
  };
}

async function markFailedNode(state: AgentGraphState) {
  await state.context.logger.progress({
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

async function generateBundle(
  context: GenerationContext,
  input: AgentGameInput,
  feedback: string,
) {
  if (context.llm.isConfigured()) {
    try {
      return await context.llm.generateGame(input, feedback || undefined);
    } catch (error) {
      if (!allowTemplateFallback(context)) {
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

function allowTemplateFallback(context: GenerationContext) {
  return context.allowTemplateFallback ?? !context.llm.isConfigured();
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

async function copyBoundAssetsToBundle(context: GenerationContext, files: GeneratedGameFile[], assets: AgentAssetMetadata[], baseKey: string) {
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

    const content = await context.storage.getObject(asset.storageKey);
    await context.storage.putObject({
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

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled-game";
}

function parseGameManifest(files: GeneratedGameFile[]): GameManifest | undefined {
  const manifestFile = files.find((file) => normalizeGeneratedPath(file.path) === "manifest.json");
  if (!manifestFile) {
    return undefined;
  }
  try {
    return JSON.parse(manifestFile.content) as GameManifest;
  } catch {
    return undefined;
  }
}
