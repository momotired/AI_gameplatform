import { gameRepository, type GameListFilters } from "@/repositories/game-repository";
import { genres, styles } from "@/lib/validations";

export class GameService {
  listPublishedGames(filters: GameListFilters = {}) {
    return gameRepository.findPublishedGames(normalizeFilters(filters));
  }

  getGameDetails(gameId: string) {
    return gameRepository.findGameById(gameId);
  }
}

export const gameService = new GameService();

function normalizeFilters(filters: GameListFilters): GameListFilters {
  return {
    q: filters.q?.trim() || undefined,
    tag: filters.tag?.trim() || undefined,
    genre: genres.includes(filters.genre as (typeof genres)[number]) ? filters.genre : undefined,
    style: styles.includes(filters.style as (typeof styles)[number]) ? filters.style : undefined,
  };
}
