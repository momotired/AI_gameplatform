import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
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
      gameId: true,
      prompt: true,
      status: true,
      progress: true,
      currentStep: true,
      logs: true,
      errorMessage: true,
      attemptCount: true,
      retryCount: true,
      taskType: true,
      bundleUrl: true,
      bundleKey: true,
      manifestUrl: true,
      manifestKey: true,
      storageProvider: true,
      versionId: true,
      startedAt: true,
      finishedAt: true,
      createdAt: true,
      assets: {
        select: {
          id: true,
          type: true,
          url: true,
          storageKey: true,
          storageProvider: true,
          filename: true,
          mimeType: true,
          size: true,
          status: true,
          analysis: {
            select: {
              summary: true,
              tags: true,
              metadata: true,
              semantic: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      game: {
        select: {
          id: true,
          title: true,
          status: true,
          sourceType: true,
          storageProvider: true,
        },
      },
      version: {
        select: {
          id: true,
          version: true,
          sourceType: true,
          storageProvider: true,
        },
      },
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (task.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  return NextResponse.json({
    task: {
      ...task,
      logs: parseLogs(task.logs),
      request: parsePrompt(task.prompt),
      report: buildReport(parseLogs(task.logs)),
    },
  });
}

function parseLogs(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parsePrompt(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return { prompt: value };
  }
}

function buildReport(logs: string[]) {
  return {
    safetyCheck: findLast(logs, "Safety check"),
    sandboxTest: findLast(logs, "Sandbox test"),
    llm: findLast(logs, "Generated files with OpenAI-compatible LLM") ?? findLast(logs, "template fallback"),
  };
}

function findLast(logs: string[], text: string) {
  return [...logs].reverse().find((log) => log.toLowerCase().includes(text.toLowerCase())) ?? null;
}
