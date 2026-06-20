import type { AgentNodeRun, ArtifactTrace, ToolCallTrace } from "@/lib/agent/trace";
import { AgentRunTrace, type NodeRunPatch } from "@/lib/agent/trace";
import type { TaskLogger } from "@/lib/creation";

type NodeRunnerOptions = {
  trace: AgentRunTrace;
  logger: TaskLogger;
};

type RunNodeOptions = {
  nodeName: string;
  attempt: number;
  inputSummary?: unknown;
};

export class NodeRunner {
  constructor(private readonly options: NodeRunnerOptions) {}

  async run<T>(options: RunNodeOptions, fn: (node: AgentNodeRun) => Promise<T>): Promise<T> {
    const node = this.options.trace.startNode(options);
    await this.options.logger.event("agent:node", `Node ${options.nodeName} started.`, "info", { node });
    try {
      const result = await fn(node);
      const patch = summarizeNodeResult(result);
      this.options.trace.finishNode(node, "success", patch);
      await this.options.logger.event("agent:node", `Node ${options.nodeName} completed in ${node.durationMs ?? 0}ms.`, "info", { node });
      return result;
    } catch (error) {
      this.options.trace.finishNode(node, "failed", undefined, error);
      await this.options.logger.event("agent:node", `Node ${options.nodeName} failed in ${node.durationMs ?? 0}ms.`, "error", { node });
      throw error;
    }
  }
}

function summarizeNodeResult(result: unknown): NodeRunPatch {
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return { outputSummary: result };
  }

  const value = result as Record<string, unknown>;
  const files = Array.isArray(value.files) ? value.files : undefined;
  const errors = Array.isArray(value.errors) ? value.errors : undefined;
  const logs = Array.isArray(value.traceLogs) ? value.traceLogs.map(String) : undefined;
  const toolCalls = Array.isArray(value.toolCalls) ? value.toolCalls as ToolCallTrace[] : undefined;
  const artifacts = Array.isArray(value.artifacts) ? value.artifacts as ArtifactTrace[] : undefined;
  return {
    logs,
    toolCalls,
    artifacts,
    outputSummary: {
      keys: Object.keys(value),
      files: files?.map((file) => file && typeof file === "object" && "path" in file ? String((file as { path: unknown }).path) : "unknown"),
      errors,
      bundleUrl: typeof value.bundleUrl === "string" ? value.bundleUrl : undefined,
      manifestUrl: typeof value.manifestUrl === "string" ? value.manifestUrl : undefined,
    },
  };
}
