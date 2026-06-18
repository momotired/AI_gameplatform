import { Gamepad2, Play, UserRound } from "lucide-react";
import { LinkButton } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import type { PublicGame } from "@/lib/types";

type GameCardProps = {
  game: PublicGame;
};

export function GameCard({ game }: GameCardProps) {
  return (
    <article className="flex h-full flex-col rounded-lg border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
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
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <UserRound size={16} />
            {game.creator.nickname}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Gamepad2 size={16} />
            {game.playCount} plays
          </span>
        </div>

        <LinkButton href={`/play/${game.id}`} className="w-full">
          <Play size={16} />
          Play
        </LinkButton>
      </div>
    </article>
  );
}
