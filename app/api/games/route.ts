import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const games = await prisma.game.findMany({
    where: { status: "published" },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      description: true,
      genre: true,
      style: true,
      status: true,
      bundleUrl: true,
      manifestUrl: true,
      playCount: true,
      creator: {
        select: {
          nickname: true,
        },
      },
    },
  });

  return NextResponse.json({ games });
}
