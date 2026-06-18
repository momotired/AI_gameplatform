import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type RouteContext = {
  params: Promise<{ gameId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { gameId } = await context.params;

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: { id: true, status: true },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (game.status !== "published") {
    return NextResponse.json({ error: "This game is not published yet." }, { status: 403 });
  }

  const updatedGame = await prisma.game.update({
    where: { id: gameId },
    data: {
      playCount: {
        increment: 1,
      },
    },
    select: {
      id: true,
      playCount: true,
    },
  });

  return NextResponse.json({ game: updatedGame });
}
