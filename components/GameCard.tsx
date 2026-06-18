import { CalendarDays, Gamepad2, Info, Play, Sparkles, UserRound } from "lucide-react";
import { LinkButton } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import type { PublicGame } from "@/lib/types";
import { formatDate, parseJsonArray } from "@/lib/utils";

type GameCardProps = {
  game: PublicGame;
};

export function GameCard({ game }: GameCardProps) {
  const tags = parseJsonArray(game.tags);
  const generated = game.sourceType === "generated";

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[16/9] bg-slate-950">
        {game.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={game.coverUrl} alt={`${game.title} cover`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#67e8f9,transparent_26%),linear-gradient(135deg,#0f172a,#111827_48%,#164e63)]">
            <div className="rounded-md border border-cyan-300/40 bg-slate-950/55 px-4 py-2 text-sm font-black uppercase tracking-normal text-cyan-100">
              {game.genre} · {game.style}
            </div>
          </div>
        )}
        {generated ? (
          <div className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-cyan-400 px-2.5 py-1 text-xs font-black text-slate-950 shadow-sm">
            <Sparkles size={13} />
            Created from prompt
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-950">{game.title}</h3>
          <p className="mt-1 line-clamp-3 text-sm leading-6 text-slate-600">{game.description}</p>
        </div>
        <StatusBadge status={game.status} />
      </div>

      <div className="mt-auto space-y-4">
        <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
          <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-cyan-700">{game.genre}</span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">{game.style}</span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{game.sourceType ?? "seed"}</span>
          {tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded-full bg-violet-50 px-2.5 py-1 text-violet-700">{tag}</span>
          ))}
        </div>

        <div className="grid gap-2 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <UserRound size={16} />
            {game.creator.nickname}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Gamepad2 size={16} />
            {game.playCount} plays
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays size={16} />
            {formatDate(game.publishedAt)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <LinkButton href={`/games/${game.id}`} variant="secondary" className="w-full">
            <Info size={16} />
            Details
          </LinkButton>
          <LinkButton href={`/play/${game.id}`} className="w-full">
            <Play size={16} />
            Play
          </LinkButton>
        </div>
      </div>
      </div>
    </article>
  );
}
