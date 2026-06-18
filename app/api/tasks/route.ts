import { NextResponse } from "next/server";
import { runGenerationTask } from "@/lib/agent";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getStringField, genres, styles } from "@/lib/validations";

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = (await request.json()) as {
    title?: unknown;
    prompt?: unknown;
    genre?: unknown;
    style?: unknown;
  };
  const title = getStringField(body.title);
  const prompt = getStringField(body.prompt);
  const genre = getStringField(body.genre);
  const style = getStringField(body.style);

  if (!title) {
    return NextResponse.json({ error: "Game title is required." }, { status: 400 });
  }
  if (prompt.length < 10) {
    return NextResponse.json({ error: "Game idea prompt must be at least 10 characters." }, { status: 400 });
  }
  if (!genres.includes(genre as (typeof genres)[number])) {
    return NextResponse.json({ error: "Invalid genre." }, { status: 400 });
  }
  if (!styles.includes(style as (typeof styles)[number])) {
    return NextResponse.json({ error: "Invalid style." }, { status: 400 });
  }

  const task = await prisma.generationTask.create({
    data: {
      userId: user.id,
      prompt: JSON.stringify({ title, prompt, genre, style }),
      status: "pending",
      progress: 0,
      currentStep: "queued",
      taskType: "create",
      logs: JSON.stringify([`${new Date().toISOString()} Task created.`]),
    },
    select: {
      id: true,
    },
  });

  void runGenerationTask(task.id);

  return NextResponse.json({ task });
}
