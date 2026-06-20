import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { checkGeneratedFiles, normalizeGeneratedPath } from "@/lib/agent/checker";
import type { ToolCallTrace } from "@/lib/agent/trace";
import type { CheckResult, GeneratedGameFile } from "@/lib/agent/types";
import type { SandboxRunner, TaskLogger } from "@/lib/creation";

const allowedRoot = [".tmp", "agent-runs"];

export class AgentWorkspace {
  constructor(
    readonly rootDir: string,
    private readonly logger: TaskLogger,
    private readonly sandbox: SandboxRunner,
  ) {}

  readonly toolCalls: ToolCallTrace[] = [];

  async reset() {
    await rm(this.rootDir, { recursive: true, force: true });
    await mkdir(this.rootDir, { recursive: true });
    await this.logTool("reset_workspace", { rootDir: this.rootDir });
  }

  async remove() {
    await rm(this.rootDir, { recursive: true, force: true });
  }

  async readFile(filePath: string) {
    const fullPath = this.resolve(filePath);
    await this.logTool("read_file", { path: normalizeGeneratedPath(filePath) });
    return readFile(fullPath, "utf8");
  }

  async writeFile(filePath: string, content: string) {
    const normalizedPath = normalizeGeneratedPath(filePath);
    const fullPath = this.resolve(normalizedPath);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content);
    await this.logTool("write_file", { path: normalizedPath, bytes: Buffer.byteLength(content) });
  }

  async writeFiles(files: GeneratedGameFile[]) {
    await this.reset();
    for (const file of files) {
      await this.writeFile(file.path, file.content);
    }
  }

  async applyPatch(files: GeneratedGameFile[]) {
    await this.logTool("apply_patch", { files: files.map((file) => normalizeGeneratedPath(file.path)) });
    await this.writeFiles(files);
  }

  async runStaticCheck(files: GeneratedGameFile[]): Promise<CheckResult> {
    await this.logTool("run_static_check", { files: files.length });
    const result = await checkGeneratedFiles(files);
    await this.logger.event("tool:run_static_check", result.ok ? "Static check passed." : "Static check failed.", result.ok ? "info" : "error", {
      errors: result.errors,
    });
    return result;
  }

  async runBrowserProbe(files: GeneratedGameFile[]): Promise<CheckResult> {
    await this.logTool("run_browser_probe", { files: files.length });
    const result = await this.sandbox.test(files, this.rootDir);
    await this.logger.event("tool:run_browser_probe", result.ok ? "Browser probe passed." : "Browser probe failed.", result.ok ? "info" : "error", {
      errors: result.errors,
      runtimeReport: result.runtimeReport,
    });
    return result;
  }

  private resolve(filePath: string) {
    const normalizedPath = normalizeGeneratedPath(filePath);
    if (!normalizedPath || path.isAbsolute(filePath) || normalizedPath.startsWith("../")) {
      throw new Error(`Unsafe workspace path: ${filePath}`);
    }
    const fullPath = path.join(this.rootDir, normalizedPath);
    if (!fullPath.startsWith(this.rootDir)) {
      throw new Error(`Unsafe workspace path: ${filePath}`);
    }
    return fullPath;
  }

  private async logTool(tool: string, data?: unknown) {
    this.toolCalls.push({
      toolName: tool,
      status: "success",
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      durationMs: 0,
      inputSummary: data,
    });
    await this.logger.event("tool", `tool call: ${tool}`, "info", data);
  }
}

export function agentWorkspaceRoot(taskId: string) {
  return path.join(process.cwd(), ...allowedRoot, safeTaskId(taskId));
}

function safeTaskId(taskId: string) {
  return taskId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "task";
}
