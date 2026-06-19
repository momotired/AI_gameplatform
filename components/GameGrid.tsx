import { EmptyState } from "@/components/EmptyState";
import { GameCard } from "@/components/GameCard";
import type { Dictionary } from "@/lib/i18n-shared";
import type { PublicGame } from "@/lib/types";

type GameGridProps = {
  games: PublicGame[];
  dictionary: Dictionary["gameCard"];
  emptyMessage: string;
};

export function GameGrid({ games, dictionary, emptyMessage }: GameGridProps) {
  if (games.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {games.map((game) => (
        <GameCard key={game.id} game={game} dictionary={dictionary} />
      ))}
    </div>
  );
}
