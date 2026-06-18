import { NextResponse } from "next/server";
import { runGenerationTask } from "@/lib/agent";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { taskId } = await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      userId: true,
      status: true,
      logs: true,
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (task.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (task.status !== "failed") {
    return NextResponse.json({ error: "Only failed tasks can be retried." }, { status: 400 });
  }

  const logs = parseLogs(task.logs);
  logs.push(`${new Date().toISOString()} Retry requested.`);

  await prisma.generationTask.update({
    where: { id: task.id },
    data: {
      status: "pending",
      progress: 0,
      currentStep: "queued",
      errorMessage: null,
      attemptCount: 0,
      retryCount: 0,
      startedAt: null,
      finishedAt: null,
      logs: JSON.stringify(logs),
    },
  });

  void runGenerationTask(task.id);

  return NextResponse.json({ success: true });
}

function parseLogs(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
