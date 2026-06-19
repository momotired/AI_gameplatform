import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { displayStorageUrl } from "@/lib/storage/public-url";

export type GameListFilters = {
  q?: string;
  tag?: string;
  genre?: string;
  style?: string;
};

const publicGameSelect = {
  id: true,
  title: true,
  description: true,
  genre: true,
  style: true,
  status: true,
  coverUrl: true,
  bundleUrl: true,
  bundleKey: true,
  manifestUrl: true,
  manifestKey: true,
  storageProvider: true,
  tags: true,
  sourceType: true,
  publishedAt: true,
  playCount: true,
  creator: {
    select: {
      nickname: true,
    },
  },
} satisfies Prisma.GameSelect;

export class GameRepository {
  async findPublishedGames(filters: GameListFilters = {}) {
    const games = await prisma.game.findMany({
      where: buildPublishedWhere(filters),
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      select: publicGameSelect,
    });
    return games.map(withDisplayCoverUrl);
  }

  async findGameById(gameId: string) {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      select: {
        id: true,
        creatorId: true,
        title: true,
        description: true,
        prompt: true,
        genre: true,
        style: true,
        status: true,
        coverUrl: true,
        tags: true,
        sourceType: true,
        bundleUrl: true,
        bundleKey: true,
        manifestUrl: true,
        manifestKey: true,
        storageProvider: true,
        playCount: true,
        publishedAt: true,
        currentVersionId: true,
        createdAt: true,
        updatedAt: true,
        currentVersion: {
          select: {
            version: true,
            sourceType: true,
            bundleUrl: true,
            bundleKey: true,
            manifestUrl: true,
            manifestKey: true,
            storageProvider: true,
          },
        },
        creator: {
          select: {
            nickname: true,
          },
        },
      },
    });
    return game ? withDisplayCoverUrl(game) : null;
  }

  updateCover(gameId: string, coverUrl: string) {
    return prisma.game.update({
      where: { id: gameId },
      data: { coverUrl },
      select: {
        id: true,
        coverUrl: true,
      },
    });
  }
}

export const gameRepository = new GameRepository();

function withDisplayCoverUrl<T extends { coverUrl?: string | null }>(game: T): T {
  return {
    ...game,
    coverUrl: displayStorageUrl(game.coverUrl),
  };
}

function buildPublishedWhere(filters: GameListFilters): Prisma.GameWhereInput {
  const where: Prisma.GameWhereInput = {
    status: "published",
  };

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q } },
      { description: { contains: filters.q } },
    ];
  }
  if (filters.tag) {
    where.tags = { contains: filters.tag };
  }
  if (filters.genre) {
    where.genre = filters.genre;
  }
  if (filters.style) {
    where.style = filters.style;
  }

  return where;
}
