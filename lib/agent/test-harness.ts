import type { AgentGameInput, GeneratedGameBundle, GeneratedGameFile, PlannedGameSpec, RuntimeReport } from "@/lib/agent/types";
import { generateTemplateBundle } from "@/lib/agent/template-agent";
import type { GenerationRequest } from "@/lib/creation";
import type { LLMProvider, SandboxRunner, TaskLogger } from "@/lib/creation/ports";
import type { PutObjectInput, StorageService, StoredObject } from "@/lib/storage/types";
import { createTaskLog, type TaskLogEntry } from "@/lib/task-logs";

export type FailureCase =
  | "none"
  | "js-syntax"
  | "missing-manifest"
  | "resource-404"
  | "missing-first-render"
  | "black-screen"
  | "security"
  | "path-traversal"
  | "storage-upload"
  | "llm-invalid-json";

export class MockLLMProvider implements LLMProvider {
  constructor(private readonly failureCase: FailureCase = "none") {}

  isConfigured() {
    return true;
  }

  async planGameSpec(input: AgentGameInput): Promise<PlannedGameSpec> {
    if (this.failureCase === "llm-invalid-json") {
      throw new Error("LLM returned invalid JSON while planning GameSpec.");
    }
    return {
      schemaVersion: "gameforge.gamespec.v1",
      title: input.title,
      description: `Mock spec for ${input.title}.`,
      genre: input.genre ?? "custom",
      style: input.style ?? "auto",
      coreLoop: "Move, score, render, restart.",
      controls: ["Arrow keys", "Restart button"],
      entities: [{ id: "player", type: "player", behavior: "Moves with keyboard input." }],
      rules: {
        scoring: "Score increases over time.",
        winCondition: "Reach a high score.",
        loseCondition: "Game over on hazard collision.",
        difficultyCurve: "Hazards become faster over time.",
      },
      assetBindings: [],
      runtimeRequirements: {
        requiredEvents: ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"],
        mustRenderWithinMs: 2000,
      },
    };
  }

  async generateGame(input: AgentGameInput): Promise<GeneratedGameBundle> {
    const bundle = generateTemplateBundle(input);
    return mutateBundleForFailure(bundle, this.failureCase);
  }

  async fixGame(input: AgentGameInput, _files: GeneratedGameFile[], errors: string[]): Promise<GeneratedGameBundle> {
    const bundle = generateTemplateBundle(input, errors.join("\n"));
    return {
      ...bundle,
      logs: ["Mock fixer returned a corrected template bundle."],
    };
  }
}

export class MockStorageService implements StorageService {
  private objects = new Map<string, Buffer>();

  constructor(private readonly failUploads = false) {}

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    if (this.failUploads) {
      throw new Error("Mock storage upload failed.");
    }
    const key = input.key.replace(/^\/+/, "");
    this.objects.set(key, Buffer.isBuffer(input.content) ? input.content : Buffer.from(input.content));
    return {
      key,
      provider: this.getProvider(),
      url: this.getPublicUrl(key),
    };
  }

  async getObject(key: string) {
    return this.objects.get(key) ?? Buffer.from("");
  }

  async deleteObject(key: string) {
    this.objects.delete(key);
  }

  async deletePrefix(prefix: string) {
    for (const key of this.objects.keys()) {
      if (key.startsWith(prefix)) {
        this.objects.delete(key);
      }
    }
  }

  getPublicUrl(key: string) {
    return `mock://storage/${key}`;
  }

  getProvider() {
    return "mock";
  }
}

export class MockSandboxRunner implements SandboxRunner {
  async test(files: GeneratedGameFile[]) {
    const mainJs = files.find((file) => file.path === "main.js")?.content ?? "";
    const html = files.find((file) => file.path === "index.html")?.content ?? "";
    const errors: string[] = [];

    if (html.includes("missing.png")) {
      errors.push("Request failed: missing.png net::ERR_FILE_NOT_FOUND");
    }
    if (!mainJs.includes("GAME_FIRST_RENDER")) {
      errors.push("Missing runtime event: GAME_FIRST_RENDER");
    }
    if (mainJs.includes("BLACK_SCREEN")) {
      errors.push("Runtime canvas/page appears blank. brightness=0 uniqueColors=1");
    }

    const runtimeReport: RuntimeReport = {
      ok: errors.length === 0,
      events: errors.some((error) => error.includes("GAME_FIRST_RENDER"))
        ? ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED"]
        : ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"],
      console: [],
      pageErrors: [],
      failedRequests: errors.some((error) => error.includes("missing.png")) ? [{ url: "missing.png", failure: "not found" }] : [],
      missingEvents: errors.some((error) => error.includes("GAME_FIRST_RENDER")) ? ["GAME_FIRST_RENDER"] : [],
      pixelSample: {
        isBlank: errors.some((error) => error.includes("blank")),
        averageBrightness: errors.some((error) => error.includes("blank")) ? 0 : 64,
        uniqueColors: errors.some((error) => error.includes("blank")) ? 1 : 12,
      },
      errors,
    };

    return {
      ok: errors.length === 0,
      errors,
      runtimeReport,
    };
  }
}

export class MemoryTaskLogger implements TaskLogger {
  readonly logs: TaskLogEntry[] = [];

  async progress(update: { currentStep?: string | null }, message?: string, data?: unknown) {
    if (message) {
      this.logs.push(createTaskLog(update.currentStep ?? "agent", message, undefined, data));
    }
  }

  async event(stage: string, message: string, level?: TaskLogEntry["level"], data?: unknown) {
    this.logs.push(createTaskLog(stage, message, level, data));
  }

  async entries() {
    return this.logs;
  }
}

export function createMockGenerationRequest(overrides: Partial<GenerationRequest["spec"]> = {}): GenerationRequest {
  return {
    taskId: `dry-run-${Date.now()}`,
    userId: "mock-user",
    spec: {
      title: "Mock Agent Game",
      prompt: "Create a simple dodge game with visible canvas rendering and restart.",
      genre: "dodge",
      style: "neon",
      taskType: "create",
      assets: [],
      ...overrides,
    },
  };
}

function mutateBundleForFailure(bundle: GeneratedGameBundle, failureCase: FailureCase): GeneratedGameBundle {
  if (failureCase === "none") {
    return bundle;
  }
  if (failureCase === "missing-manifest") {
    return { ...bundle, files: bundle.files.filter((file) => file.path !== "manifest.json"), logs: ["Injected failure: missing manifest."] };
  }
  if (failureCase === "path-traversal") {
    return {
      ...bundle,
      logs: ["Injected failure: path traversal."],
      files: [...bundle.files, { path: "../escape.txt", content: "escape" }],
    };
  }
  return {
    ...bundle,
    logs: [`Injected failure: ${failureCase}.`],
    files: bundle.files.map((file) => {
      if (file.path === "main.js" && failureCase === "js-syntax") {
        return { ...file, content: `${file.content}\nfunction brokenSyntax( {` };
      }
      if (file.path === "main.js" && failureCase === "missing-first-render") {
        return { ...file, content: file.content.replaceAll("GAME_FIRST_RENDER", "GAME_RENDER_SKIPPED") };
      }
      if (file.path === "main.js" && failureCase === "black-screen") {
        return { ...file, content: `${file.content}\n// BLACK_SCREEN` };
      }
      if (file.path === "main.js" && failureCase === "security") {
        return { ...file, content: `${file.content}\nfetch('/api/secret')` };
      }
      if (file.path === "index.html" && failureCase === "resource-404") {
        return { ...file, content: file.content.replace("</body>", '<img src="./missing.png" alt="" /></body>') };
      }
      return file;
    }),
  };
}
