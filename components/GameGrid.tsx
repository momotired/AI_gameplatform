import { EmptyState } from "@/components/EmptyState";
import { GameCard } from "@/components/GameCard";
import type { PublicGame } from "@/lib/types";

type GameGridProps = {
  games: PublicGame[];
};

export function GameGrid({ games }: GameGridProps) {
  if (games.length === 0) {
    return <EmptyState message="No published games yet." />;
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {games.map((game) => (
        <GameCard key={game.id} game={game} />
      ))}
    </div>
  );
}
