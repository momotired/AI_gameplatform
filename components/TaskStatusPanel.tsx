"use client";

import { ExternalLink, FileText, RotateCcw, Send } from "lucide-react";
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
  logs: string[];
  errorMessage: string | null;
  bundleUrl: string | null;
  bundleKey?: string | null;
  manifestUrl: string | null;
  manifestKey?: string | null;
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
  };
  request?: {
    title?: string;
    genre?: string;
    style?: string;
    prompt?: string;
  };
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
          logs: parseLogs(data.task.logs),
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
      setTask(data.task);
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
      setTask(data.task);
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
      setTask(data.task);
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
          <div className="mt-5 rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{task.errorMessage}</div>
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
          <InfoRow label="Bundle URL" value={task.bundleUrl ?? "Pending"} href={task.bundleUrl} />
          <InfoRow label="Manifest URL" value={task.manifestUrl ?? "Pending"} href={task.manifestUrl} />
        </div>

        <div className="mt-4 grid gap-3 text-sm lg:grid-cols-3">
          <ReportRow label="LLM / Generator" value={task.report?.llm} />
          <ReportRow label="Safety check" value={task.report?.safetyCheck} />
          <ReportRow label="Sandbox test" value={task.report?.sandboxTest} />
        </div>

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
              {task.manifestUrl ? (
                <LinkButton href={task.manifestUrl} variant="secondary" target="_blank">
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
          {task.logs.length > 0 ? task.logs.map((log, index) => <div key={`${log}-${index}`}>{log}</div>) : "No logs yet."}
        </div>
      </section>
    </div>
  );
}

function parseEventData(value: string) {
  try {
    const parsed = JSON.parse(value) as { task?: Omit<Task, "logs"> & { logs: string } };
    return parsed.task ? { task: parsed.task } : null;
  } catch {
    return null;
  }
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

function parseLogs(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
