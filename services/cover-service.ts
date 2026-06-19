import type { SessionUser } from "@/lib/auth";
import { canManageGame } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assertCoverUpload, processCoverImage } from "@/lib/image/cover";
import { storageService } from "@/lib/storage";
import { storageProxyUrl } from "@/lib/storage/public-url";
import { gameRepository } from "@/repositories/game-repository";

export class CoverService {
  async updateGameCover(gameId: string, user: SessionUser | null, file: File) {
    if (!user) {
      return { status: 401, error: "Unauthorized." } as const;
    }

    const game = await prisma.game.findUnique({
      where: { id: gameId },
      select: {
        id: true,
        creatorId: true,
      },
    });

    if (!game) {
      return { status: 404, error: "Game not found." } as const;
    }
    if (!canManageGame(user, game.creatorId)) {
      return { status: 403, error: "Forbidden." } as const;
    }

    assertCoverUpload(file);
    const input = Buffer.from(await file.arrayBuffer());
    const processed = await processCoverImage(input);
    const stored = await storageService.putObject({
      key: `covers/${gameId}/cover.webp`,
      content: processed.content,
      contentType: processed.contentType,
    });
    const updated = await gameRepository.updateCover(gameId, storageProxyUrl(stored.key));

    return {
      status: 200,
      game: updated,
    } as const;
  }
}

export const coverService = new CoverService();
