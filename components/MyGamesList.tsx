"use client";

import { Gamepad2, Play, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, LinkButton } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { GameCover } from "@/components/GameCover";
import { StatusBadge } from "@/components/StatusBadge";
import { CoverUploadDialog } from "@/features/cover/CoverUploadDialog";
import type { MyGame } from "@/lib/types";

type MyGamesListProps = {
  initialGames: MyGame[];
};

export function MyGamesList({ initialGames }: MyGamesListProps) {
  const router = useRouter();
  const [games, setGames] = useState(initialGames);
  const [error, setError] = useState("");
  const [busyGameId, setBusyGameId] = useState<string | null>(null);

  async function updateStatus(gameId: string, action: "publish" | "unpublish") {
    setBusyGameId(gameId);
    setError("");

    try {
      const response = await fetch(`/api/games/${gameId}/${action}`, {
        method: "POST",
      });
      const data = (await response.json()) as { game?: MyGame; error?: string };

      if (!response.ok || !data.game) {
        setError(data.error ?? "Failed to update game.");
        return;
      }

      setGames((currentGames) =>
        currentGames.map((game) =>
          game.id === gameId
            ? {
                ...game,
                status: data.game?.status ?? game.status,
              }
            : game,
        ),
      );
      router.refresh();
    } finally {
      setBusyGameId(null);
    }
  }

  function updateCover(gameId: string, coverUrl: string) {
    setGames((currentGames) =>
      currentGames.map((game) => game.id === gameId ? { ...game, coverUrl } : game),
    );
  }

  async function deleteGame(gameId: string, title: string) {
    const confirmed = window.confirm(`Delete "${title}"? This removes it from My Games and the public home page.`);
    if (!confirmed) {
      return;
    }

    setBusyGameId(gameId);
    setError("");

    try {
      const response = await fetch(`/api/games/${gameId}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { success?: boolean; error?: string };

      if (!response.ok || !data.success) {
        setError(data.error ?? "Failed to delete game.");
        return;
      }

      setGames((currentGames) => currentGames.filter((game) => game.id !== gameId));
      router.refresh();
    } finally {
      setBusyGameId(null);
    }
  }

  if (games.length === 0) {
    return <EmptyState message="You have not created any games yet." />;
  }

  return (
    <div className="space-y-4">
      {error ? <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
      <div className="grid gap-4">
        {games.map((game) => {
          const published = game.status === "published";
          const createdAt = new Intl.DateTimeFormat("en", {
            year: "numeric",
            month: "short",
            day: "numeric",
          }).format(new Date(game.createdAt));

          return (
            <article key={game.id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 flex-1 gap-4">
                  <div className="hidden w-56 shrink-0 space-y-2 sm:block">
                    <div className="aspect-video overflow-hidden rounded-md border border-slate-200 bg-slate-950">
                      <GameCover src={game.coverUrl} title={game.title} genre={game.genre} style={game.style} sizes="224px" />
                    </div>
                    <div className="rounded-md border border-dashed border-cyan-300 bg-cyan-50 p-2 text-center">
                      <div className="mb-2 text-xs font-semibold text-cyan-800">
                        {game.coverUrl ? "Cover is live" : "Add a cover to improve Home display"}
                      </div>
                      <CoverUploadDialog gameId={game.id} currentCoverUrl={game.coverUrl} onUploaded={(coverUrl) => updateCover(game.id, coverUrl)} compact />
                    </div>
                  </div>
                  <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xl font-bold text-slate-950">{game.title}</h2>
                    <StatusBadge status={game.status} />
                  </div>
                  <p className="max-w-3xl text-sm leading-6 text-slate-600">{game.description}</p>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
                    <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-cyan-700">{game.genre}</span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">{game.style}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                      <Gamepad2 size={14} />
                      {game.playCount} plays
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">Created {createdAt}</span>
                  </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 lg:justify-end">
                  <div className="sm:hidden">
                    <CoverUploadDialog gameId={game.id} currentCoverUrl={game.coverUrl} onUploaded={(coverUrl) => updateCover(game.id, coverUrl)} />
                  </div>
                  {game.bundleUrl ? (
                    <LinkButton href={`/preview/${game.id}`} variant="secondary">
                      Preview
                    </LinkButton>
                  ) : (
                    <Button variant="secondary" disabled>
                      Preview
                    </Button>
                  )}
                  {published ? (
                    <Button
                      variant="secondary"
                      onClick={() => updateStatus(game.id, "unpublish")}
                      disabled={busyGameId === game.id}
                    >
                      <Undo2 size={16} />
                      Unpublish
                    </Button>
                  ) : (
                    <Button onClick={() => updateStatus(game.id, "publish")} disabled={busyGameId === game.id}>
                      <Send size={16} />
                      Publish
                    </Button>
                  )}
                  {published ? (
                    <LinkButton href={`/play/${game.id}`}>
                      <Play size={16} />
                      Play
                    </LinkButton>
                  ) : (
                    <Button disabled>
                      <Play size={16} />
                      Play
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    onClick={() => deleteGame(game.id, game.title)}
                    disabled={busyGameId === game.id}
                  >
                    <Trash2 size={16} />
                    Delete
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <div className="text-sm text-slate-500">
        Published games are visible on the <Link href="/" className="font-semibold text-cyan-700 hover:underline">home page</Link>.
      </div>
    </div>
  );
}
