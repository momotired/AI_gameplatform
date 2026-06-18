import { NextResponse } from "next/server";
import { canManageGame, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteContext = {
  params: Promise<{ gameId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { gameId } = await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: { id: true, creatorId: true },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (!canManageGame(user, game.creatorId)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const updatedGame = await prisma.game.update({
    where: { id: gameId },
    data: {
      status: "published",
      publishedAt: new Date(),
    },
  });

  return NextResponse.json({ game: updatedGame });
}
