"use client";

import { ExternalLink, FileText, RotateCcw, Send } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";

type Task = {
  id: string;
  gameId: string | null;
  status: string;
  progress: number;
  currentStep: string | null;
  attemptCount: number;
  logs: TaskLog[];
  errorMessage: string | null;
  errorCategory?: string | null;
  failedNode?: string | null;
  retryAvailable?: boolean | null;
  bundleUrl: string | null;
  bundleKey?: string | null;
  manifestUrl: string | null;
  manifestKey?: string | null;
  gameSpecUrl?: string | null;
  gameSpecKey?: string | null;
  editSpecUrl?: string | null;
  editSpecKey?: string | null;
  storageProvider?: string | null;
  versionId: string | null;
  taskType?: string;
  game: { id: string; title: string; status: string; sourceType?: string; storageProvider?: string } | null;
  version?: { id: string; version: number; sourceType: string; storageProvider?: string } | null;
  assets?: TaskAsset[];
  report?: {
    safetyCheck: string | null;
    sandboxTest: string | null;
    llm: string | null;
    runtime?: string | null;
  };
  request?: {
    title?: string;
    genre?: string;
    style?: string;
    prompt?: string;
  };
};

type TaskLog = {
  timestamp: string;
  level: "info" | "warn" | "error";
  stage: string;
  message: string;
  data?: unknown;
};

type AgentNodeTrace = {
  runId?: string;
  nodeId?: string;
  nodeName: string;
  agentRole?: string;
  status: "running" | "success" | "failed" | "skipped";
  attempt: number;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  inputSummary?: unknown;
  outputSummary?: unknown;
  logs?: string[];
  toolCalls?: Array<{
    toolName: string;
    status: string;
    durationMs?: number;
    inputSummary?: unknown;
    outputSummary?: unknown;
    error?: string;
  }>;
  artifacts?: Array<{
    name: string;
    kind: string;
    path?: string;
    url?: string;
    key?: string;
    summary?: unknown;
  }>;
  error?: string | { message: string; stack?: string; data?: unknown };
};

type RuntimeReportSummary = {
  ok: boolean;
  events?: string[];
  console?: Array<{ type: string; message: string; url?: string }>;
  pageErrors?: string[];
  failedRequests?: Array<{ url: string; failure: string }>;
  missingEvents?: string[];
  pixelSample?: { isBlank: boolean; averageBrightness: number; uniqueColors: number };
  screenshotDataUrl?: string;
  errors?: string[];
};

type TaskAsset = {
  id: string;
  type: string;
  url: string;
  storageKey?: string | null;
  storageProvider?: string | null;
  filename: string | null;
  mimeType: string | null;
  size: number | null;
  status?: string | null;
  analysis?: {
    summary: string;
    tags: string;
    metadata: string;
    semantic: string;
  } | null;
};

type TaskStatusPanelProps = {
  initialTask: Task;
};

const activeStatuses = new Set(["pending", "planning", "generating", "checking", "testing", "fixing", "packaging"]);

export function TaskStatusPanel({ initialTask }: TaskStatusPanelProps) {
  const [task, setTask] = useState(initialTask);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [usePolling, setUsePolling] = useState(false);
  const bundleDisplayUrl = taskArtifactUrl(task.bundleKey, task.bundleUrl);
  const manifestDisplayUrl = taskArtifactUrl(task.manifestKey, task.manifestUrl);
  const gameSpecDisplayUrl = taskArtifactUrl(task.gameSpecKey, task.gameSpecUrl);
  const editSpecDisplayUrl = taskArtifactUrl(task.editSpecKey, task.editSpecUrl);

  useEffect(() => {
    if (!activeStatuses.has(task.status)) {
      return;
    }

    if (typeof EventSource !== "undefined" && !usePolling) {
      const events = new EventSource(`/api/tasks/${task.id}/events`);
      events.onmessage = (event) => {
        if (!event.data) {
          return;
        }

        const data = parseEventData(event.data);
        if (!data) {
          return;
        }

        setTask({
          ...data.task,
          logs: normalizeLogs(data.task.logs),
        });
        if (data.task.status === "success" || data.task.status === "failed") {
          events.close();
        }
      };
      events.onerror = () => {
        events.close();
        setUsePolling(true);
      };
      return () => events.close();
    }

    const interval = window.setInterval(async () => {
      const response = await fetch(`/api/tasks/${task.id}`, { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as { task: Task };
      setTask({ ...data.task, logs: normalizeLogs(data.task.logs) });
    }, 1500);

    return () => window.clearInterval(interval);
  }, [task.id, task.status, usePolling]);

  async function retry() {
    setBusy(true);
    try {
      const response = await fetch(`/api/tasks/${task.id}/retry`, { method: "POST" });
      if (!response.ok) {
        return;
      }
      const nextResponse = await fetch(`/api/tasks/${task.id}`, { cache: "no-store" });
      const data = (await nextResponse.json()) as { task: Task };
      setTask({ ...data.task, logs: normalizeLogs(data.task.logs) });
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!task.gameId) {
      return;
    }

    setPublishing(true);
    try {
      const response = await fetch(`/api/games/${task.gameId}/publish`, { method: "POST" });
      if (!response.ok) {
        return;
      }
      const nextResponse = await fetch(`/api/tasks/${task.id}`, { cache: "no-store" });
      const data = (await nextResponse.json()) as { task: Task };
      setTask({ ...data.task, logs: normalizeLogs(data.task.logs) });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-950">{task.request?.title ?? "Generation Task"}</h1>
            <p className="mt-2 text-sm text-slate-600">
              {task.request?.genre ?? "game"} · {task.request?.style ?? "style"} · {task.currentStep ?? "queued"}
            </p>
          </div>
          <StatusBadge status={task.status} />
        </div>

        <div className="mt-6">
          <div className="mb-2 flex justify-between text-sm font-semibold text-slate-600">
            <span>Progress</span>
            <span>{task.progress}%</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-cyan-600 transition-all" style={{ width: `${task.progress}%` }} />
          </div>
        </div>

        {task.errorMessage ? (
          <div className="mt-5 rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <div>{task.errorMessage}</div>
            <div className="mt-2 grid gap-2 text-xs sm:grid-cols-4">
              <span>Category: {task.errorCategory ?? "unknown_error"}</span>
              <span>Failed node: {task.failedNode ?? "unknown"}</span>
              <span>Fix attempts: {task.attemptCount}</span>
              <span>Retry: {task.retryAvailable === false ? "No" : "Available"}</span>
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-md bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">Step</div>
            <div className="mt-1 text-slate-950">{task.currentStep ?? "queued"}</div>
          </div>
          <div className="rounded-md bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">Attempts</div>
            <div className="mt-1 text-slate-950">{task.attemptCount}</div>
          </div>
          <div className="rounded-md bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">Recovery</div>
            <div className="mt-1 text-slate-950">{task.errorCategory ? `${task.errorCategory} · ${task.failedNode ?? "unknown"}` : "Ready"}</div>
          </div>
          <div className="rounded-md bg-slate-50 p-3">
            <div className="font-semibold text-slate-500">Version</div>
            <div className="mt-1 text-slate-950">{task.version?.version ? `v${task.version.version}` : task.versionId ? "Created" : "Pending"}</div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 text-sm lg:grid-cols-2">
          <InfoRow label="Game ID" value={task.gameId ?? "Pending"} />
          <InfoRow label="Version ID" value={task.versionId ?? "Pending"} />
          <InfoRow label="Source type" value={task.game?.sourceType ?? task.version?.sourceType ?? "Pending"} />
          <InfoRow label="Task type" value={task.taskType ?? "create"} />
          <InfoRow label="Storage provider" value={task.storageProvider ?? task.game?.storageProvider ?? task.version?.storageProvider ?? "Pending"} />
          <InfoRow label="Bundle key" value={task.bundleKey ?? "Pending"} />
          <InfoRow label="Manifest key" value={task.manifestKey ?? "Pending"} />
          <InfoRow label="GameSpec key" value={task.gameSpecKey ?? "Pending"} />
          <InfoRow label="EditSpec key" value={task.editSpecKey ?? "Pending"} />
          <InfoRow label="Bundle URL" value={bundleDisplayUrl ?? "Pending"} href={bundleDisplayUrl} />
          <InfoRow label="Manifest URL" value={manifestDisplayUrl ?? "Pending"} href={manifestDisplayUrl} />
          <InfoRow label="GameSpec URL" value={gameSpecDisplayUrl ?? "Pending"} href={gameSpecDisplayUrl} />
          <InfoRow label="EditSpec URL" value={editSpecDisplayUrl ?? "Pending"} href={editSpecDisplayUrl} />
        </div>

        <div className="mt-4 grid gap-3 text-sm lg:grid-cols-3">
          <ReportRow label="LLM / Generator" value={task.report?.llm} />
          <ReportRow label="Safety check" value={task.report?.safetyCheck} />
          <ReportRow label="Sandbox test" value={task.report?.sandboxTest} />
          <ReportRow label="Runtime probe" value={task.report?.runtime} />
        </div>

        <RuntimeReportPanel report={latestRuntimeReport(task.logs)} />
        <AgentTimeline logs={task.logs} />

        {task.assets && task.assets.length > 0 ? (
          <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-950">Uploaded assets</h2>
            <div className="mt-3 grid gap-2">
              {task.assets.map((asset) => (
                <a
                  key={asset.id}
                  href={asset.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
                >
                  <span className="font-semibold">{asset.filename ?? asset.id}</span>
                  <span className="text-xs text-slate-500">
                    {asset.type} · {asset.status ?? "uploaded"} · {asset.mimeType ?? "unknown"} · {asset.size ? formatBytes(asset.size) : "unknown size"}
                  </span>
                  {asset.storageKey ? <span className="basis-full break-all text-xs text-slate-500">{asset.storageProvider ?? "local"}:{asset.storageKey}</span> : null}
                  {asset.analysis ? (
                    <span className="basis-full text-xs leading-5 text-slate-600">
                      {asset.analysis.summary}
                      {formatPossibleUsage(asset.analysis.semantic) ? (
                        <span className="ml-1 font-semibold text-cyan-700">Suggested: {formatPossibleUsage(asset.analysis.semantic)}</span>
                      ) : null}
                      {formatTags(asset.analysis.tags) ? (
                        <span className="ml-1 text-slate-500">Tags: {formatTags(asset.analysis.tags)}</span>
                      ) : null}
                    </span>
                  ) : null}
                </a>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-3">
          {task.status === "success" && task.gameId ? (
            <>
              <LinkButton href={`/preview/${task.gameId}`}>Preview</LinkButton>
              {task.game?.status !== "published" ? (
                <Button onClick={publish} disabled={publishing}>
                  <Send size={16} />
                  Publish
                </Button>
              ) : null}
              {manifestDisplayUrl ? (
                <LinkButton href={manifestDisplayUrl} variant="secondary" target="_blank">
                  <FileText size={16} />
                  View Manifest
                </LinkButton>
              ) : null}
              <LinkButton href="/my-games" variant="secondary">
                My Games
              </LinkButton>
            </>
          ) : null}
          {task.status === "failed" ? (
            <Button onClick={retry} disabled={busy}>
              <RotateCcw size={16} />
              Retry
            </Button>
          ) : null}
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-slate-950 p-5 shadow-sm">
        <h2 className="text-lg font-bold text-white">Logs</h2>
        <div className="mt-4 max-h-96 overflow-auto rounded-md bg-black p-4 font-mono text-xs leading-6 text-cyan-100">
          {task.logs.length > 0 ? task.logs.map((log, index) => (
            <div key={`${log.timestamp}-${index}`} className={log.level === "error" ? "text-rose-200" : log.level === "warn" ? "text-amber-200" : undefined}>
              <span className="text-slate-500">{log.timestamp}</span>{" "}
              <span className="uppercase">{log.level}</span>{" "}
              <span className="text-cyan-300">[{log.stage}]</span>{" "}
              {log.message}
            </div>
          )) : "No logs yet."}
        </div>
      </section>
    </div>
  );
}

function AgentTimeline({ logs }: { logs: TaskLog[] }) {
  const nodes = agentTimeline(logs);
  if (nodes.length === 0) {
    return null;
  }

  return (
    <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-bold text-slate-950">Agent Timeline</h2>
      <div className="mt-3 space-y-2">
        {nodes.map((node, index) => (
          <details key={`${node.nodeName}-${node.startedAt}-${index}`} className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900">
              {node.nodeName} · {node.agentRole ?? "Agent"} · {node.status} · attempt {node.attempt} · {node.durationMs ?? 0}ms
            </summary>
            <div className="mt-3 grid gap-3 text-xs lg:grid-cols-2">
              <JsonBlock title="Trace" value={{ runId: node.runId, nodeId: node.nodeId, startedAt: node.startedAt, endedAt: node.endedAt }} />
              <JsonBlock title="Input" value={node.inputSummary} />
              <JsonBlock title="Output" value={node.outputSummary} />
              <JsonBlock title="Tool calls" value={node.toolCalls ?? []} />
              <JsonBlock title="Artifacts" value={node.artifacts ?? []} />
            </div>
            {node.logs?.length ? (
              <div className="mt-3 rounded-md bg-white p-3 text-xs text-slate-700">
                <div className="font-semibold text-slate-500">Logs</div>
                {node.logs.map((entry, entryIndex) => <div key={`${entry}-${entryIndex}`}>{entry}</div>)}
              </div>
            ) : null}
            {node.error ? (
              <div className="mt-3 rounded-md bg-rose-50 p-3 text-xs text-rose-700">
                {typeof node.error === "string" ? node.error : node.error.message}
                {typeof node.error === "object" && node.error.stack ? <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap">{node.error.stack}</pre> : null}
              </div>
            ) : null}
          </details>
        ))}
      </div>
    </div>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="rounded-md bg-white p-3">
      <div className="font-semibold text-slate-500">{title}</div>
      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-slate-800">
        {JSON.stringify(value ?? null, null, 2)}
      </pre>
    </div>
  );
}

function parseEventData(value: string) {
  try {
    const parsed = JSON.parse(value) as { task?: Omit<Task, "logs"> & { logs: string | TaskLog[] } };
    return parsed.task ? { task: parsed.task } : null;
  } catch {
    return null;
  }
}

function RuntimeReportPanel({ report }: { report?: RuntimeReportSummary | null }) {
  if (!report) {
    return null;
  }
  return (
    <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h2 className="text-sm font-bold text-slate-950">Browser runtime probe</h2>
      <div className="mt-3 grid gap-3 text-xs lg:grid-cols-2">
        <div className="rounded-md bg-white p-3">
          <div className="font-semibold text-slate-500">Events</div>
          <div className="mt-1 text-slate-800">{report.events?.join(", ") || "None"}</div>
          {report.missingEvents?.length ? <div className="mt-1 text-rose-700">Missing: {report.missingEvents.join(", ")}</div> : null}
        </div>
        <div className="rounded-md bg-white p-3">
          <div className="font-semibold text-slate-500">Pixel sample</div>
          <div className="mt-1 text-slate-800">
            blank={String(report.pixelSample?.isBlank)} brightness={report.pixelSample?.averageBrightness?.toFixed?.(1) ?? "n/a"} colors={report.pixelSample?.uniqueColors ?? "n/a"}
          </div>
        </div>
        <div className="rounded-md bg-white p-3">
          <div className="font-semibold text-slate-500">Console</div>
          <div className="mt-1 max-h-28 overflow-auto text-slate-800">
            {report.console?.length ? report.console.map((entry, index) => <div key={`${entry.message}-${index}`}>{entry.type}: {entry.message}</div>) : "No console output"}
          </div>
        </div>
        <div className="rounded-md bg-white p-3">
          <div className="font-semibold text-slate-500">Errors</div>
          <div className="mt-1 max-h-28 overflow-auto text-rose-700">
            {report.errors?.length ? report.errors.map((error, index) => <div key={`${error}-${index}`}>{error}</div>) : "No runtime errors"}
          </div>
        </div>
      </div>
      {report.screenshotDataUrl ? (
        <Image
          src={report.screenshotDataUrl}
          alt="Runtime screenshot"
          width={900}
          height={560}
          unoptimized
          className="mt-4 max-h-64 w-auto rounded-md border border-slate-200 bg-black object-contain"
        />
      ) : null}
    </div>
  );
}

function InfoRow({ label, value, href }: { label: string; value: string; href?: string | null }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <div className="font-semibold text-slate-500">{label}</div>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all font-medium text-cyan-700 hover:underline">
          {value}
          <ExternalLink size={13} />
        </a>
      ) : (
        <div className="mt-1 break-all text-slate-950">{value}</div>
      )}
    </div>
  );
}

function ReportRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="rounded-md bg-emerald-50 p-3 text-emerald-950">
      <div className="font-semibold text-emerald-700">{label}</div>
      <div className="mt-1 text-xs leading-5">{value ?? "Pending"}</div>
    </div>
  );
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function formatTags(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String).slice(0, 6).join(", ") : "";
  } catch {
    return "";
  }
}

function formatPossibleUsage(value: string) {
  try {
    const parsed = JSON.parse(value) as { possibleUsage?: unknown };
    return Array.isArray(parsed.possibleUsage) ? parsed.possibleUsage.map(String).slice(0, 4).join(", ") : "";
  } catch {
    return "";
  }
}

function normalizeLogs(value: string | TaskLog[]): TaskLog[] {
  if (Array.isArray(value)) {
    return value.map(normalizeLog);
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(normalizeLog) : [];
  } catch {
    return [];
  }
}

function normalizeLog(value: unknown): TaskLog {
  if (typeof value === "string") {
    return { timestamp: "", level: "info", stage: "legacy", message: value };
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entry = value as Partial<TaskLog>;
    return {
      timestamp: typeof entry.timestamp === "string" ? entry.timestamp : "",
      level: entry.level === "warn" || entry.level === "error" ? entry.level : "info",
      stage: typeof entry.stage === "string" ? entry.stage : "agent",
      message: typeof entry.message === "string" ? entry.message : "",
      data: entry.data,
    };
  }
  return { timestamp: "", level: "info", stage: "legacy", message: String(value) };
}

function latestRuntimeReport(logs: TaskLog[]) {
  for (const log of [...logs].reverse()) {
    if (log.message === "RuntimeReport" && log.data && typeof log.data === "object" && "runtimeReport" in log.data) {
      return (log.data as { runtimeReport?: RuntimeReportSummary }).runtimeReport;
    }
  }
  return null;
}

function taskArtifactUrl(key?: string | null, url?: string | null) {
  if (key) {
    return `/api/storage/${normalizeStorageKey(key)}`;
  }
  return url ?? null;
}

function normalizeStorageKey(key: string) {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}

function agentTimeline(logs: TaskLog[]) {
  const nodes = new Map<string, AgentNodeTrace>();
  for (const log of logs) {
    if (log.stage !== "agent:node" || !log.data || typeof log.data !== "object" || !("node" in log.data)) {
      continue;
    }
    const node = (log.data as { node?: unknown }).node;
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      continue;
    }
    const trace = node as Partial<AgentNodeTrace>;
    if (!trace.nodeName || !trace.startedAt) {
      continue;
    }
      nodes.set(`${trace.nodeName}-${trace.startedAt}-${trace.attempt ?? 0}`, {
      runId: typeof trace.runId === "string" ? trace.runId : undefined,
      nodeId: typeof trace.nodeId === "string" ? trace.nodeId : undefined,
      nodeName: trace.nodeName,
      agentRole: typeof trace.agentRole === "string" ? trace.agentRole : undefined,
      status: trace.status === "running" || trace.status === "failed" || trace.status === "skipped" ? trace.status : "success",
      attempt: typeof trace.attempt === "number" ? trace.attempt : 0,
      startedAt: trace.startedAt,
      endedAt: trace.endedAt,
      durationMs: trace.durationMs,
      inputSummary: trace.inputSummary,
      outputSummary: trace.outputSummary,
      logs: trace.logs,
      toolCalls: trace.toolCalls,
      artifacts: trace.artifacts,
      error: trace.error,
    });
  }
  return Array.from(nodes.values()).sort((left, right) => new Date(left.startedAt).getTime() - new Date(right.startedAt).getTime());
}
