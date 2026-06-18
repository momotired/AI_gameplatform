import { NextResponse } from "next/server";
import { canManageGame, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { storageService } from "@/lib/storage";

type RouteContext = {
  params: Promise<{ gameId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { gameId } = await context.params;
  const user = await getCurrentUser();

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
      bundleUrl: true,
      bundleKey: true,
      manifestUrl: true,
      manifestKey: true,
      storageProvider: true,
      sourceType: true,
      tags: true,
      currentVersionId: true,
      playCount: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      creator: {
        select: {
          nickname: true,
        },
      },
    },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (game.status !== "published" && !canManageGame(user, game.creatorId)) {
    return NextResponse.json({ error: "This game is not published yet." }, { status: 403 });
  }

  return NextResponse.json({ game });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { gameId } = await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: { id: true, creatorId: true, title: true, bundleKey: true, storageProvider: true },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (!canManageGame(user, game.creatorId)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.generationTask.updateMany({
      where: { gameId },
      data: {
        gameId: null,
        versionId: null,
      },
    });
    await tx.asset.updateMany({
      where: { gameId },
      data: { gameId: null },
    });
    await tx.gameLike.deleteMany({ where: { gameId } });
    await tx.gameFavorite.deleteMany({ where: { gameId } });
    await tx.game.updateMany({
      where: { parentGameId: gameId },
      data: { parentGameId: null },
    });
    await tx.game.update({
      where: { id: gameId },
      data: { currentVersionId: null },
    });
    await tx.gameVersion.deleteMany({ where: { gameId } });
    await tx.game.delete({ where: { id: gameId } });
  });

  if (game.bundleKey) {
    await storageService.deletePrefix(game.bundleKey.split("/").slice(0, -1).join("/"));
  }

  return NextResponse.json({
    success: true,
    game: {
      id: game.id,
      title: game.title,
    },
  });
}
