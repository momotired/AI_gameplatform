import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const games = await prisma.game.findMany({
    where: { creatorId: user.id },
    orderBy: { createdAt: "desc" },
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
      createdAt: true,
    },
  });

  return NextResponse.json({ games });
}
