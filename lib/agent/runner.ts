import path from "node:path";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { NodeRunner } from "@/lib/agent/node-runner";
import { normalizeGeneratedPath } from "@/lib/agent/checker";
import { buildFailureRecovery } from "@/lib/agent/recovery";
import { generateTemplateBundle } from "@/lib/agent/template-agent";
import type { AgentAssetMetadata, AgentGameInput, GeneratedGameBundle, GeneratedGameFile, PlannedGameSpec, RuntimeReport } from "@/lib/agent/types";
import { AgentRunTrace } from "@/lib/agent/trace";
import { AgentWorkspace, agentWorkspaceRoot } from "@/lib/agent/workspace";
import type { GameManifest, GenerationDependencies, GenerationRequest, GenerationResult } from "@/lib/creation";
import { inferLogLevel, type TaskLogEntry } from "@/lib/task-logs";

const maxAttempts = 2;

const nodeRoles: Record<string, string> = {
  brainstormNode: "Brainstorm Agent",
  analyzeAssets: "Asset Agent",
  designGameSpecNode: "Game Designer Agent",
  loadExistingVersion: "Game Designer Agent",
  generateCodeNode: "Code Agent",
  writeTempFiles: "Code Agent",
  safetyCheckNode: "Test Agent",
  testRuntimeNode: "Test Agent",
  fixFiles: "Fixer Agent",
  packageArtifactNode: "Publisher Agent",
  verifyPublishedArtifactNode: "Test Agent",
  markFailed: "Publisher Agent",
};

type GenerationContext = GenerationDependencies & {
  request: GenerationRequest;
  trace: AgentRunTrace;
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
  plannedSpec: Annotation<PlannedGameSpec | null>({
    value: (_left, right) => right,
    default: () => null,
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
  gameSpecUrl: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  gameSpecKey: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  editSpecUrl: Annotation<string>({
    value: (_left, right) => right,
    default: () => "",
  }),
  editSpecKey: Annotation<string>({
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
  const tempDir = agentWorkspaceRoot(request.taskId);
  const trace = new AgentRunTrace(request.taskId);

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
        trace,
      },
      tempDir,
      logs: [],
    });

    const entries = await dependencies.logger.entries();
    trace.finish(!finalState.failed && Boolean(finalState.bundleUrl && finalState.manifestUrl) ? "success" : "failed");
    const errorMessage = finalState.errors.join("\n") || undefined;
    const recovery = errorMessage ? buildFailureRecovery(errorMessage, entries, maxAttempts) : undefined;
    return {
      success: !finalState.failed && Boolean(finalState.bundleUrl && finalState.manifestUrl),
      description: finalState.description,
      bundleUrl: finalState.bundleUrl || undefined,
      bundleKey: finalState.bundleKey || undefined,
      manifestUrl: finalState.manifestUrl || undefined,
      manifestKey: finalState.manifestKey || undefined,
      gameSpecUrl: finalState.gameSpecUrl || undefined,
      gameSpecKey: finalState.gameSpecKey || undefined,
      editSpecUrl: finalState.editSpecUrl || undefined,
      editSpecKey: finalState.editSpecKey || undefined,
      storageProvider: finalState.storageProvider || undefined,
      manifest: parseGameManifest(finalState.files),
      plannedSpec: finalState.plannedSpec ?? undefined,
      runtimeReport: finalState.runtimeReport ?? undefined,
      logs: entries,
      generatedFiles: finalState.files,
      errorMessage,
      errorCategory: recovery?.errorCategory,
      failedNode: recovery?.failedNode,
      fixAttempts: recovery?.fixAttempts,
      retryAvailable: recovery?.retryAvailable,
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
    trace.finish("failed");
    const entries = await dependencies.logger.entries();
    const recovery = buildFailureRecovery(message, entries, maxAttempts);
    return {
      success: false,
      description: "",
      logs: entries,
      generatedFiles: [],
      errorMessage: message,
      errorCategory: recovery.errorCategory,
      failedNode: recovery.failedNode,
      fixAttempts: recovery.fixAttempts,
      retryAvailable: recovery.retryAvailable,
    };
  } finally {
    if (process.env.KEEP_AGENT_WORKSPACE !== "true") {
      await new AgentWorkspace(tempDir, dependencies.logger, dependencies.sandbox).remove();
    }
  }
}

function createAgentGraph() {
  const wrap = <T extends Partial<AgentGraphState>>(nodeName: string, handler: (state: AgentGraphState) => Promise<T>) => {
    return async (state: AgentGraphState) => {
      const runner = new NodeRunner({ trace: state.context.trace, logger: state.context.logger });
      return runner.run(
        {
          nodeName,
          agentRole: nodeRoles[nodeName] ?? "Agent",
          attempt: state.attempt,
          inputSummary: summarizeStateForNode(state),
        },
        () => handler(state),
      );
    };
  };

  return new StateGraph(AgentState)
    .addNode("brainstormNode", wrap("brainstormNode", brainstormNode))
    .addNode("analyzeAssets", wrap("analyzeAssets", analyzeAssetsNode))
    .addNode("designGameSpecNode", wrap("designGameSpecNode", designGameSpecNode))
    .addNode("generateCodeNode", wrap("generateCodeNode", generateCodeNode))
    .addNode("loadExistingVersion", wrap("loadExistingVersion", loadExistingVersionNode))
    .addNode("writeTempFiles", wrap("writeTempFiles", writeTempFilesNode))
    .addNode("safetyCheckNode", wrap("safetyCheckNode", safetyCheckNode))
    .addNode("testRuntimeNode", wrap("testRuntimeNode", testRuntimeNode))
    .addNode("fixFiles", wrap("fixFiles", fixFilesNode))
    .addNode("packageArtifactNode", wrap("packageArtifactNode", packageArtifactNode))
    .addNode("verifyPublishedArtifactNode", wrap("verifyPublishedArtifactNode", verifyPublishedArtifactNode))
    .addNode("markFailed", wrap("markFailed", markFailedNode))
    .addEdge(START, "brainstormNode")
    .addEdge("brainstormNode", "analyzeAssets")
    .addEdge("analyzeAssets", "designGameSpecNode")
    .addConditionalEdges("designGameSpecNode", (state) => (state.context.request.spec.taskType === "edit" ? "loadExistingVersion" : "generateCodeNode"))
    .addEdge("loadExistingVersion", "generateCodeNode")
    .addEdge("generateCodeNode", "writeTempFiles")
    .addEdge("writeTempFiles", "safetyCheckNode")
    .addConditionalEdges("safetyCheckNode", routeAfterSafetyCheck)
    .addConditionalEdges("testRuntimeNode", routeAfterRuntimeTest)
    .addEdge("fixFiles", "writeTempFiles")
    .addConditionalEdges("packageArtifactNode", routeAfterPackaging)
    .addConditionalEdges("verifyPublishedArtifactNode", routeAfterPublishedArtifactTest)
    .addEdge("markFailed", END)
    .compile();
}

function summarizeStateForNode(state: AgentGraphState) {
  return {
    taskId: state.taskId,
    taskType: state.context.request.spec.taskType,
    title: state.context.request.spec.title,
    attempt: state.attempt,
    fileCount: state.files.length,
    errors: state.errors.slice(0, 6),
    hasPlannedSpec: Boolean(state.plannedSpec),
    bundleUrl: state.bundleUrl || undefined,
    manifestUrl: state.manifestUrl || undefined,
  };
}

async function brainstormNode(state: AgentGraphState) {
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
    currentStep: "brainstormNode",
    progress: 10,
  }, `Brainstorm Agent prepared ${input.taskType} request with ${input.assets?.length ?? 0} uploaded asset(s).`);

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
  }, `Asset Agent is using ${assetCount} analyzed uploaded asset(s).`);

  await state.context.logger.progress({
    currentStep: "analyzeAssets",
    progress: 22,
  }, "Asset Agent attached analysis to GenerationRequest.");

  return { input: existingInput };
}

async function designGameSpecNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    return { errors: ["Agent input is missing."], failed: true };
  }

  await state.context.logger.progress({
    status: "planning",
    currentStep: "designGameSpecNode",
    progress: input.taskType === "edit" ? 24 : 20,
  }, "Game Designer Agent is producing structured GameSpec.");

  const plannedSpec = await planGameSpec(state.context, input);
  await state.context.logger.event("designGameSpecNode", "GameSpec planned.", "info", {
    title: plannedSpec.title,
    description: plannedSpec.description,
    coreLoop: plannedSpec.coreLoop,
    controls: plannedSpec.controls,
    entities: plannedSpec.entities,
    assetBindings: plannedSpec.assetBindings,
  });

  return {
    plannedSpec,
    input: {
      ...input,
      genre: plannedSpec.genre,
      style: plannedSpec.style,
      gameSpec: plannedSpec,
    },
  };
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
    genre: state.plannedSpec?.genre ?? state.input?.genre ?? spec.genre,
    style: state.plannedSpec?.style ?? state.input?.style ?? spec.style,
    existingFiles: spec.existingFiles,
    gameId: spec.gameId,
    gameSpec: state.plannedSpec ?? undefined,
  };

  return { files: spec.existingFiles, input, gameId: spec.gameId };
}

async function generateCodeNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    return { errors: ["Agent input is missing."], failed: true };
  }

  await state.context.logger.progress({
    status: "generating",
    currentStep: "generateCodeNode",
    progress: input.taskType === "edit" ? 30 : 25,
  }, input.taskType === "edit" ? "Code Agent is applying edit instruction." : "Code Agent is generating static game files.");

  let bundle: GeneratedGameBundle;
  try {
    bundle = await generateBundle(state.context, input, state.errors.join("\n"));
  } catch (error) {
    await state.context.logger.progress(
      {},
      `Code Agent generation failed: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    throw error;
  }
  for (const log of bundle.logs) {
    await state.context.logger.event("generateCodeNode", log);
  }
  await state.context.logger.event("generateCodeNode", "Generated file set received.");
  return {
    files: bundle.files,
    description: bundle.description,
    traceLogs: bundle.logs,
  };
}

async function writeTempFilesNode(state: AgentGraphState) {
  const workspace = new AgentWorkspace(state.tempDir, state.context.logger, state.context.sandbox);
  await workspace.writeFiles(state.files);

  await state.context.logger.progress({
    currentStep: "writeTempFiles",
    progress: 45,
  }, "Wrote generated files to temporary workspace.");

  return {
    errors: state.errors,
    traceLogs: [`Wrote ${state.files.length} files to agent workspace.`],
    toolCalls: workspace.toolCalls,
    artifacts: state.files.map((file) => ({
      name: normalizeGeneratedPath(file.path),
      kind: "file" as const,
      path: path.join(state.tempDir, normalizeGeneratedPath(file.path)),
      summary: { bytes: Buffer.byteLength(file.content) },
    })),
  };
}

async function safetyCheckNode(state: AgentGraphState) {
  await state.context.logger.progress({
    status: "checking",
    currentStep: "safetyCheckNode",
    progress: 58,
    attemptCount: state.attempt,
  }, "Test Agent is running safety checks.");

  const workspace = new AgentWorkspace(state.tempDir, state.context.logger, state.context.sandbox);
  const result = await workspace.runStaticCheck(state.files);
  if (!result.ok) {
    await state.context.logger.event("safetyCheck", `Safety check failed: ${result.errors.join("; ")}`);
    return {
      errors: result.errors,
      toolCalls: workspace.toolCalls,
      artifacts: [{ name: "static-check", kind: "other" as const, summary: result }],
    };
  }

  await state.context.logger.event("safetyCheck", "Safety check passed: required files, manifest, script references, path whitelist, forbidden patterns, and node --check are valid.");
  return {
    errors: [],
    toolCalls: workspace.toolCalls,
    artifacts: [{ name: "static-check", kind: "other" as const, summary: result }],
  };
}

async function testRuntimeNode(state: AgentGraphState) {
  await state.context.logger.progress({
    status: "testing",
    currentStep: "testRuntimeNode",
    progress: 70,
  }, "Test Agent is running browser runtime checks.");

  const workspace = new AgentWorkspace(state.tempDir, state.context.logger, state.context.sandbox);
  const result = await workspace.runBrowserProbe(state.files);
  if (result.runtimeReport) {
    await state.context.logger.event("testRuntimeNode", "RuntimeReport", "info", {
      runtimeReport: summarizeRuntimeReport(result.runtimeReport),
    });
  }
  if (!result.ok) {
    await state.context.logger.event("testRuntimeNode", `Runtime test failed: ${result.errors.join("; ")}`);
    return {
      errors: [
        ...result.errors,
        result.runtimeReport ? `RuntimeReport JSON: ${JSON.stringify(summarizeRuntimeReport(result.runtimeReport))}` : "",
      ].filter(Boolean),
      runtimeReport: result.runtimeReport ?? null,
      toolCalls: workspace.toolCalls,
      artifacts: result.runtimeReport
        ? [{ name: "runtime-report", kind: "runtime-report" as const, summary: summarizeRuntimeReport(result.runtimeReport) }]
        : [],
    };
  }

  await state.context.logger.event("testRuntimeNode", "Runtime test passed: LocalSandboxService completed browser runtime checks.");
  return {
    errors: [],
    runtimeReport: result.runtimeReport ?? null,
    toolCalls: workspace.toolCalls,
    artifacts: result.runtimeReport
      ? [{ name: "runtime-report", kind: "runtime-report" as const, summary: summarizeRuntimeReport(result.runtimeReport) }]
      : [],
  };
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
  const workspace = new AgentWorkspace(state.tempDir, state.context.logger, state.context.sandbox);
  await workspace.applyPatch(bundle.files);
  await state.context.logger.event("fixFiles", "Fix file set received.");

  return {
    attempt: nextAttempt,
    files: bundle.files,
    description: bundle.description,
    traceLogs: bundle.logs,
    errors: [],
    toolCalls: workspace.toolCalls,
    artifacts: bundle.files.map((file) => ({
      name: normalizeGeneratedPath(file.path),
      kind: "file" as const,
      path: path.join(state.tempDir, normalizeGeneratedPath(file.path)),
      summary: { bytes: Buffer.byteLength(file.content), fixAttempt: nextAttempt },
    })),
  };
}

async function packageArtifactNode(state: AgentGraphState) {
  const input = state.input;
  if (!input) {
    throw new Error("Cannot package without input.");
  }

  await state.context.logger.progress({
    status: "packaging",
    currentStep: "packageArtifactNode",
    progress: 86,
  }, "Publisher Agent is packaging artifact into StorageService.");

  const slug = slugify(input.title);
  const baseKey = `games/generated/${state.taskId}-${slug}`;
  let bundleUrl = "";
  let manifestUrl = "";
  let bundleKey = "";
  let manifestKey = "";
  let gameSpecUrl = "";
  let gameSpecKey = "";
  let editSpecUrl = "";
  let editSpecKey = "";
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
    if (normalizedPath === "gameSpec.json") {
      gameSpecUrl = stored.url;
      gameSpecKey = stored.key;
    }
    if (normalizedPath === "editSpec.json") {
      editSpecUrl = stored.url;
      editSpecKey = stored.key;
    }
  }

  const assetCopyLogs = await copyBoundAssetsToBundle(state.context, state.files, input.assets ?? [], baseKey);
  if (assetCopyLogs.length > 0) {
    for (const log of assetCopyLogs) {
      await state.context.logger.event("packageArtifactNode", log);
    }
    await state.context.logger.event("packageArtifactNode", "Copied bound uploaded assets into game bundle.");
  }

  if (!bundleUrl || !manifestUrl || !gameSpecUrl || !editSpecUrl || !bundleKey || !manifestKey || !gameSpecKey || !editSpecKey) {
    throw new Error("GameArtifact URLs were not created.");
  }

  await state.context.logger.progress({
    status: "packaging",
    currentStep: "packageArtifactNode",
    progress: 92,
    bundleUrl,
    bundleKey,
    manifestUrl,
    manifestKey,
    gameSpecUrl,
    gameSpecKey,
    editSpecUrl,
    editSpecKey,
    storageProvider,
  }, "Generation artifact packaged. Platform will persist game records.");

  return {
    bundleUrl,
    bundleKey,
    manifestUrl,
    manifestKey,
    gameSpecUrl,
    gameSpecKey,
    editSpecUrl,
    editSpecKey,
    storageProvider,
    artifacts: [
      { name: "bundle", kind: "bundle" as const, url: bundleUrl, key: bundleKey },
      { name: "manifest", kind: "manifest" as const, url: manifestUrl, key: manifestKey },
      { name: "gameSpec", kind: "other" as const, url: gameSpecUrl, key: gameSpecKey },
      { name: "editSpec", kind: "other" as const, url: editSpecUrl, key: editSpecKey },
    ],
  };
}

async function verifyPublishedArtifactNode(state: AgentGraphState) {
  await state.context.logger.progress({
    status: "testing",
    currentStep: "verifyPublishedArtifactNode",
    progress: 94,
  }, "Test Agent is verifying the packaged artifact through StorageService.");

  const bundleDir = state.bundleKey ? path.posix.dirname(state.bundleKey) : "";
  if (!bundleDir) {
    return { errors: ["Packaged bundle key is missing."] };
  }

  const files: GeneratedGameFile[] = [];
  for (const fileName of ["index.html", "main.js", "style.css", "manifest.json", "gameSpec.json", "editSpec.json"]) {
    try {
      files.push({
        path: fileName,
        content: (await state.context.storage.getObject(`${bundleDir}/${fileName}`)).toString("utf8"),
      });
    } catch (error) {
      return {
        errors: [`Packaged artifact file could not be read: ${fileName}. ${error instanceof Error ? error.message : "unknown error"}`],
      };
    }
  }

  const workspace = new AgentWorkspace(state.tempDir, state.context.logger, state.context.sandbox);
  await workspace.writeFiles(files);

  const staticResult = await workspace.runStaticCheck(files);
  if (!staticResult.ok) {
    await state.context.logger.event("verifyPublishedArtifactNode", `Packaged static check failed: ${staticResult.errors.join("; ")}`, "error");
    return {
      errors: staticResult.errors.map((error) => `Packaged artifact: ${error}`),
      files,
      toolCalls: workspace.toolCalls,
      artifacts: [{ name: "packaged-static-check", kind: "other" as const, summary: staticResult }],
    };
  }

  const runtimeResult = await workspace.runBrowserProbe(files);
  if (runtimeResult.runtimeReport) {
    await state.context.logger.event("verifyPublishedArtifactNode", "PackagedRuntimeReport", "info", {
      runtimeReport: summarizeRuntimeReport(runtimeResult.runtimeReport),
    });
  }
  if (!runtimeResult.ok) {
    await state.context.logger.event("verifyPublishedArtifactNode", `Packaged runtime test failed: ${runtimeResult.errors.join("; ")}`, "error");
    return {
      errors: runtimeResult.errors.map((error) => `Packaged artifact: ${error}`),
      files,
      runtimeReport: runtimeResult.runtimeReport ?? null,
      toolCalls: workspace.toolCalls,
      artifacts: runtimeResult.runtimeReport
        ? [{ name: "packaged-runtime-report", kind: "runtime-report" as const, summary: summarizeRuntimeReport(runtimeResult.runtimeReport) }]
        : [],
    };
  }

  await state.context.logger.event("verifyPublishedArtifactNode", "Packaged artifact test passed: StorageService object reads and browser runtime checks are valid.");
  return {
    errors: [],
    files,
    runtimeReport: runtimeResult.runtimeReport ?? null,
    toolCalls: workspace.toolCalls,
    artifacts: runtimeResult.runtimeReport
      ? [{ name: "packaged-runtime-report", kind: "runtime-report" as const, summary: summarizeRuntimeReport(runtimeResult.runtimeReport) }]
      : [],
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

function routeAfterPackaging(state: AgentGraphState) {
  if (state.errors.length === 0 && state.bundleKey) {
    return "verifyPublishedArtifactNode";
  }
  return "markFailed";
}

function routeAfterPublishedArtifactTest(state: AgentGraphState) {
  if (state.errors.length === 0) {
    return END;
  }

  if (state.attempt < maxAttempts) {
    return "fixFiles";
  }

  return "markFailed";
}

function routeAfterSafetyCheck(state: AgentGraphState) {
  if (state.errors.length === 0) {
    return "testRuntimeNode";
  }

  if (state.attempt < maxAttempts) {
    return "fixFiles";
  }

  return "markFailed";
}

function routeAfterRuntimeTest(state: AgentGraphState) {
  if (state.errors.length === 0) {
    return "packageArtifactNode";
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

async function planGameSpec(context: GenerationContext, input: AgentGameInput): Promise<PlannedGameSpec> {
  if (context.llm.isConfigured()) {
    try {
      return await context.llm.planGameSpec(input);
    } catch (error) {
      if (!allowTemplateFallback(context)) {
        throw error;
      }
      await context.logger.event("planGameSpec", `LLM GameSpec planning failed: ${error instanceof Error ? error.message : "unknown error"}`, "warn");
    }
  }

  const fallback = buildFallbackGameSpec(input);
  await context.logger.event("planGameSpec", "Using controlled fallback GameSpec.", "warn", fallback);
  return fallback;
}

function allowTemplateFallback(context: GenerationContext) {
  return context.allowTemplateFallback ?? !context.llm.isConfigured();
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

function buildFallbackGameSpec(input: AgentGameInput): PlannedGameSpec {
  const genre = input.genre ?? inferGenreLabel(input.prompt);
  const style = input.style ?? inferStyleLabel(input.prompt);
  const imageAsset = input.assets?.find((asset) => asset.type === "image" && asset.bundlePath);
  const audioAsset = input.assets?.find((asset) => asset.type === "audio" && asset.bundlePath);
  const assetBindings: PlannedGameSpec["assetBindings"] = [];
  if (imageAsset) {
    assetBindings.push({
      role: "player_sprite",
      sourceAssetId: imageAsset.id,
      expectedPath: imageAsset.bundlePath ?? "assets/player.png",
      usage: "sprite",
    });
  }
  if (audioAsset) {
    assetBindings.push({
      role: audioAsset.analysis?.possibleUsage?.includes("background_music") ? "background_music" : "sound_effect",
      sourceAssetId: audioAsset.id,
      expectedPath: audioAsset.bundlePath ?? "assets/audio.mp3",
      usage: audioAsset.analysis?.possibleUsage?.includes("background_music") ? "bgm" : "sfx",
    });
  }

  return {
    schemaVersion: "gameforge.gamespec.v1",
    title: input.title,
    description: `${input.title} is a ${genre} mini-game based on the user's prompt.`,
    genre,
    style,
    coreLoop: genre === "collector"
      ? "Collect targets while avoiding hazards before time runs out."
      : genre === "shooter"
        ? "Move, shoot enemies, and survive as long as possible."
        : genre === "platformer"
          ? "Run, jump between platforms, collect rewards, avoid hazards, and reach the goal."
        : "Survive by dodging hazards and collecting score items.",
    controls: genre === "shooter" ? ["Arrow keys to move", "Space to shoot", "Restart button"] : ["Arrow keys to move", "Restart button"],
    entities: [
      { id: "player", type: "player", behavior: "Controlled by keyboard input inside the canvas." },
      { id: "hazard", type: "enemy", behavior: "Moves through the playfield and ends the game on collision." },
      { id: "score_item", type: "collectible", behavior: "Can be collected for points when relevant to the genre." },
    ],
    rules: {
      scoring: "Award points for survival time, collectibles, or defeated enemies.",
      winCondition: "Reach the target score or improve the high score.",
      loseCondition: "Game over on collision with an enemy or hazard.",
      difficultyCurve: "Increase speed and spawn pressure over time.",
    },
    assetBindings,
    runtimeRequirements: {
      requiredEvents: ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"],
      mustRenderWithinMs: 2000,
    },
  };
}

function inferGenreLabel(prompt: string) {
  const value = prompt.toLowerCase();
  if (value.includes("platform") || value.includes("mario") || value.includes("跳跃") || value.includes("闯关")) return "platformer";
  if (value.includes("shoot") || value.includes("射击")) return "shooter";
  if (value.includes("collect") || value.includes("收集") || value.includes("金币")) return "collector";
  if (value.includes("puzzle") || value.includes("解谜")) return "puzzle";
  return "custom";
}

function inferStyleLabel(prompt: string) {
  const value = prompt.toLowerCase();
  if (value.includes("pixel") || value.includes("像素")) return "pixel";
  if (value.includes("neon") || value.includes("霓虹")) return "neon";
  if (value.includes("cartoon") || value.includes("卡通")) return "cartoon";
  if (value.includes("fantasy") || value.includes("奇幻")) return "fantasy";
  return "auto";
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
