import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { startGeneration } from "@/lib/platform/generation";
import { getStringField } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ gameId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { gameId } = await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: {
      id: true,
      creatorId: true,
      title: true,
      prompt: true,
      genre: true,
      style: true,
      currentVersionId: true,
      bundleUrl: true,
    },
  });

  if (!game) {
    return NextResponse.json({ error: "Game not found." }, { status: 404 });
  }

  if (game.creatorId !== user.id) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (!game.bundleUrl) {
    return NextResponse.json({ error: "Game bundle is not available." }, { status: 400 });
  }

  const body = (await request.json()) as { instruction?: unknown };
  const instruction = getStringField(body.instruction);

  if (instruction.length < 5) {
    return NextResponse.json({ error: "Modification instruction must be at least 5 characters." }, { status: 400 });
  }

  const task = await prisma.generationTask.create({
    data: {
      userId: user.id,
      gameId: game.id,
      versionId: game.currentVersionId,
      taskType: "edit",
      currentStep: "queued",
      prompt: JSON.stringify({
        taskType: "edit",
        gameId: game.id,
        versionId: game.currentVersionId,
        title: game.title,
        prompt: game.prompt ?? instruction,
        genre: game.genre,
        style: game.style,
        instruction,
      }),
      status: "pending",
      progress: 0,
      logs: JSON.stringify([`${new Date().toISOString()} Edit task created.`]),
    },
    select: { id: true },
  });

  void startGeneration(task.id);

  return NextResponse.json({ task });
}
