import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseTaskLogs } from "@/lib/task-logs";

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
    select: { userId: true },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (task.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      for (let i = 0; i < 120 && !closed; i += 1) {
        const nextTask = await prisma.generationTask.findUnique({
          where: { id: taskId },
          select: {
            id: true,
            status: true,
            progress: true,
            currentStep: true,
            logs: true,
            errorMessage: true,
            errorCategory: true,
            failedNode: true,
            retryAvailable: true,
            gameId: true,
            versionId: true,
            bundleUrl: true,
            bundleKey: true,
            manifestUrl: true,
            manifestKey: true,
            gameSpecUrl: true,
            gameSpecKey: true,
            editSpecUrl: true,
            editSpecKey: true,
            storageProvider: true,
            attemptCount: true,
            taskType: true,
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

        if (!nextTask) {
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "Task not found." })}\n\n`));
          break;
        }

        const logs = parseTaskLogs(nextTask.logs);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ task: { ...nextTask, logs, report: buildReport(logs) } })}\n\n`));

        if (nextTask.status === "success" || nextTask.status === "failed") {
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      closed = true;
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function buildReport(logs: Array<{ message: string }>) {
  return {
    safetyCheck: findLast(logs, "Safety check"),
    sandboxTest: findLast(logs, "Runtime test") ?? findLast(logs, "Sandbox test"),
    llm: findLast(logs, "Generated files with OpenAI-compatible LLM") ?? findLast(logs, "template fallback"),
    runtime: findLast(logs, "RuntimeReport"),
  };
}

function findLast(logs: Array<{ message: string }>, text: string) {
  return [...logs].reverse().find((log) => log.message.toLowerCase().includes(text.toLowerCase()))?.message ?? null;
}
