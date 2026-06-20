import type { AgentErrorCategory, AgentNodeRun } from "@/lib/agent/trace";
import type { TaskLogEvent } from "@/lib/creation";

export type FailureRecovery = {
  errorCategory: AgentErrorCategory;
  failedNode: string;
  fixAttempts: number;
  retryAvailable: boolean;
};

export function buildFailureRecovery(message: string | undefined, logs: TaskLogEvent[], maxAttempts: number): FailureRecovery {
  const nodes = extractNodeTraces(logs);
  const failedNode = [...nodes].reverse().find((node) => node.status === "failed")?.nodeName ?? inferFailedNode(message ?? "");
  const fixAttempts = Math.max(
    countFixAttempts(logs),
    ...nodes.filter((node) => node.nodeName === "fixFiles" || node.nodeName === "FixAttempt").map((node) => node.attempt),
    0,
  );
  return {
    errorCategory: classifyFailure(message ?? "", failedNode),
    failedNode,
    fixAttempts,
    retryAvailable: fixAttempts >= maxAttempts || Boolean(message),
  };
}

export function classifyFailure(message: string, failedNode?: string): AgentErrorCategory {
  const text = `${failedNode ?? ""} ${message}`.toLowerCase();
  if (text.includes("storage") || text.includes("putobject") || text.includes("upload")) return "storage_error";
  if (text.includes("publish")) return "publish_error";
  if (text.includes("openai") || text.includes("llm") || text.includes("json")) return "llm_error";
  if (text.includes("gamespec") || text.includes("game spec")) return "gamespec_error";
  if (text.includes("manifest") || text.includes("artifact") || text.includes("required") || text.includes("path")) return "artifact_error";
  if (text.includes("forbidden") || text.includes("safety") || text.includes("node --check")) return "safety_error";
  if (text.includes("runtime") || text.includes("browser") || text.includes("first_render") || text.includes("blank") || text.includes("404")) return "runtime_error";
  return "unknown_error";
}

export function extractNodeTraces(logs: TaskLogEvent[]): AgentNodeRun[] {
  const nodes = new Map<string, AgentNodeRun>();
  for (const log of logs) {
    if (log.stage !== "agent:node" || !log.data || typeof log.data !== "object" || !("node" in log.data)) {
      continue;
    }
    const node = (log.data as { node?: unknown }).node;
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      continue;
    }
    const trace = node as Partial<AgentNodeRun>;
    if (!trace.nodeName || !trace.startedAt) {
      continue;
    }
    nodes.set(`${trace.nodeName}-${trace.startedAt}-${trace.attempt ?? 0}`, trace as AgentNodeRun);
  }
  return Array.from(nodes.values()).sort((left, right) => new Date(left.startedAt).getTime() - new Date(right.startedAt).getTime());
}

function countFixAttempts(logs: TaskLogEvent[]) {
  return logs.filter((log) => log.stage === "fixFiles" && /automatic fix|fix file set/i.test(log.message)).length;
}

function inferFailedNode(message: string) {
  const text = message.toLowerCase();
  if (text.includes("runtime") || text.includes("browser")) return "testRuntimeNode";
  if (text.includes("safety") || text.includes("forbidden") || text.includes("node --check")) return "safetyCheckNode";
  if (text.includes("storage") || text.includes("artifact")) return "packageArtifactNode";
  if (text.includes("gamespec")) return "designGameSpecNode";
  if (text.includes("llm") || text.includes("openai")) return "generateCodeNode";
  return "unknown";
}
