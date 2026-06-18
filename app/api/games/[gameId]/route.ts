import { NextResponse } from "next/server";
import { canManageGame, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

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
      manifestUrl: true,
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
