import type { TaskLogEvent } from "@/lib/creation";

export type AgentTraceStatus = "running" | "success" | "failed" | "skipped";

export type AgentErrorCategory =
  | "llm_error"
  | "gamespec_error"
  | "artifact_error"
  | "safety_error"
  | "runtime_error"
  | "storage_error"
  | "publish_error"
  | "unknown_error";

export type ToolCallTrace = {
  toolName: string;
  status: AgentTraceStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  inputSummary?: unknown;
  outputSummary?: unknown;
  error?: string;
};

export type ArtifactTrace = {
  name: string;
  kind: "file" | "bundle" | "manifest" | "runtime-report" | "screenshot" | "other";
  path?: string;
  url?: string;
  key?: string;
  summary?: unknown;
};

export type AgentNodeRun = {
  runId: string;
  nodeId: string;
  nodeName: string;
  agentRole: string;
  status: AgentTraceStatus;
  attempt: number;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  inputSummary?: unknown;
  outputSummary?: unknown;
  logs: string[];
  toolCalls: ToolCallTrace[];
  artifacts: ArtifactTrace[];
  error?: {
    message: string;
    stack?: string;
    data?: unknown;
  };
};

export type AgentRun = {
  runId: string;
  taskId: string;
  status: AgentTraceStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  nodes: AgentNodeRun[];
};

export type NodeRunPatch = Partial<Pick<AgentNodeRun, "outputSummary" | "logs" | "toolCalls" | "artifacts">>;

type NodeContext = {
  nodeName: string;
  agentRole: string;
  attempt: number;
  inputSummary?: unknown;
};

export class AgentRunTrace {
  readonly run: AgentRun;

  constructor(taskId: string, runId = `${taskId}-${Date.now()}`) {
    this.run = {
      runId,
      taskId,
      status: "running",
      startedAt: new Date().toISOString(),
      nodes: [],
    };
  }

  startNode(context: NodeContext) {
    const startedAt = new Date().toISOString();
    const node: AgentNodeRun = {
      runId: this.run.runId,
      nodeId: `${context.nodeName}-${context.attempt}-${this.run.nodes.length + 1}`,
      nodeName: context.nodeName,
      agentRole: context.agentRole,
      status: "running",
      attempt: context.attempt,
      startedAt,
      inputSummary: context.inputSummary,
      logs: [],
      toolCalls: [],
      artifacts: [],
    };
    this.run.nodes.push(node);
    return node;
  }

  finishNode(node: AgentNodeRun, status: AgentTraceStatus, patch?: NodeRunPatch, error?: unknown) {
    node.status = status;
    node.endedAt = new Date().toISOString();
    node.durationMs = elapsedMs(node.startedAt, node.endedAt);
    if (patch?.outputSummary !== undefined) node.outputSummary = patch.outputSummary;
    if (patch?.logs) node.logs.push(...patch.logs);
    if (patch?.toolCalls) node.toolCalls.push(...patch.toolCalls);
    if (patch?.artifacts) node.artifacts.push(...patch.artifacts);
    if (error) {
      node.error = error instanceof Error
        ? { message: error.message, stack: error.stack }
        : { message: String(error) };
    }
  }

  finish(status: AgentTraceStatus) {
    this.run.status = status;
    this.run.endedAt = new Date().toISOString();
    this.run.durationMs = elapsedMs(this.run.startedAt, this.run.endedAt);
  }

  snapshot() {
    return this.run;
  }
}

export function isTraceLog(log: TaskLogEvent) {
  return log.stage === "agent:node" && log.data && typeof log.data === "object" && "node" in log.data;
}

function elapsedMs(startedAt: string, endedAt: string) {
  return Math.max(0, new Date(endedAt).getTime() - new Date(startedAt).getTime());
}
