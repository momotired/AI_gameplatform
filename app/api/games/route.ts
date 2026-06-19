import { NextResponse } from "next/server";
import { gameService } from "@/services/game-service";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const games = await gameService.listPublishedGames({
    q: url.searchParams.get("q") ?? undefined,
    tag: url.searchParams.get("tag") ?? undefined,
    genre: url.searchParams.get("genre") ?? undefined,
    style: url.searchParams.get("style") ?? undefined,
  });

  return NextResponse.json({ games });
}
