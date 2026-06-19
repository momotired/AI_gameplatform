export type TaskLogEntry = {
  timestamp: string;
  level: "info" | "warn" | "error";
  stage: string;
  message: string;
  data?: unknown;
};

export function createTaskLog(stage: string, message: string, level: TaskLogEntry["level"] = inferLogLevel(message), data?: unknown): TaskLogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    stage,
    message,
    data,
  };
}

export function parseTaskLogs(value: string): TaskLogEntry[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(normalizeTaskLog) : [];
  } catch {
    return [];
  }
}

export function inferLogLevel(message: string): TaskLogEntry["level"] {
  const lower = message.toLowerCase();
  if (lower.includes("failed") || lower.includes("error")) return "error";
  if (lower.includes("fallback") || lower.includes("warning")) return "warn";
  return "info";
}

function normalizeTaskLog(value: unknown): TaskLogEntry {
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2}T[^\s]+)\s+(.*)$/);
    const message = match?.[2] ?? value;
    return {
      timestamp: match?.[1] ?? new Date().toISOString(),
      level: inferLogLevel(message),
      stage: "legacy",
      message,
    };
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entry = value as Partial<TaskLogEntry>;
    return {
      timestamp: typeof entry.timestamp === "string" ? entry.timestamp : new Date().toISOString(),
      level: entry.level === "warn" || entry.level === "error" ? entry.level : "info",
      stage: typeof entry.stage === "string" ? entry.stage : "agent",
      message: typeof entry.message === "string" ? entry.message : JSON.stringify(value),
      data: entry.data,
    };
  }
  return {
    timestamp: new Date().toISOString(),
    level: "info",
    stage: "legacy",
    message: String(value),
  };
}
