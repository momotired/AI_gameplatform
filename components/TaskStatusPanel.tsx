"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";

type Task = {
  id: string;
  gameId: string | null;
  status: string;
  progress: number;
  logs: string[];
  errorMessage: string | null;
  bundleUrl: string | null;
  manifestUrl: string | null;
  game: { id: string; title: string; status: string } | null;
  request?: {
    title?: string;
    genre?: string;
    style?: string;
    prompt?: string;
  };
};

type TaskStatusPanelProps = {
  initialTask: Task;
};

const activeStatuses = new Set(["pending", "analyzing", "generating", "checking", "fixing"]);

export function TaskStatusPanel({ initialTask }: TaskStatusPanelProps) {
  const [task, setTask] = useState(initialTask);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeStatuses.has(task.status)) {
      return;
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
  }, [task.id, task.status]);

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

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-950">{task.request?.title ?? "Generation Task"}</h1>
            <p className="mt-2 text-sm text-slate-600">
              {task.request?.genre ?? "game"} · {task.request?.style ?? "style"}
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

        <div className="mt-5 flex flex-wrap gap-3">
          {task.status === "success" && task.gameId ? (
            <>
              <LinkButton href={`/preview/${task.gameId}`}>Preview</LinkButton>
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
